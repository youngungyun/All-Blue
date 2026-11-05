#!/usr/bin/env node
// 프로덕션 빌드를 Lighthouse로 여러 번 재서 지표의 중앙값과 번들 크기를 JSON으로 남긴다.
// Windows, macOS, Linux에서 같게 동작한다. 로컬 전용이다(CI, develop·main 서버에서 돌리지 않는다).
//
// 사용법:
//   node scripts/perf/measure.mjs <라벨> [--runs 5] [--routes root,/stats,/admin] [--port 4173] [--no-build] [--force]
//   pnpm perf:measure <라벨> ...
//
// 순서:
//   1. VITE_API_BASE_URL을 빈 값으로 두고 pnpm build (--no-build면 건너뜀)
//   2. dist/ 파일별 크기(raw, gzip) 수집
//   3. vite preview 실행
//   4. 라우트마다 Lighthouse(성능 카테고리)를 --runs번 실행해 지표 수집
//   5. preview 종료, reports/perf/<라벨>.json 저장
//
// 라벨은 영문 소문자·숫자·하이픈(예: before, after-split-routes). 같은 라벨이 이미 있으면 --force 없이는 덮어쓰지 않는다.
// 백엔드 없이 preview로 재므로 /api 요청이 실패한 상태의 화면을 잰다.

import { spawn, spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import http from "node:http";
import os from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { formatMetric, median, METRICS } from "./metrics.mjs";

/** pnpm dlx로 내려받는 Lighthouse 버전. `pnpm lighthouse`, `scripts/lighthouse.ps1`과 같아야 한다. */
const LIGHTHOUSE_VERSION = "12.6.1";
const GZIP_EXTENSIONS = new Set([".js", ".css", ".html", ".svg", ".json"]);

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

function parseArgs(argv) {
  const options = {
    label: null,
    runs: 5,
    routes: ["/", "/stats", "/admin"],
    port: 4173,
    build: true,
    force: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "--runs") {
      options.runs = Number(argv[++index]);
    } else if (arg === "--routes") {
      options.routes = String(argv[++index])
        .split(",")
        .map((route) => route.trim())
        .filter(Boolean);
    } else if (arg === "--port") {
      options.port = Number(argv[++index]);
    } else if (arg === "--no-build") {
      options.build = false;
    } else if (arg === "--force") {
      options.force = true;
    } else if (arg.startsWith("--")) {
      fail(`알 수 없는 옵션입니다: ${arg}`);
    } else if (options.label === null) {
      options.label = arg;
    } else {
      fail(`인자가 너무 많습니다: ${arg}`);
    }
  }
  if (options.label === null || !/^[a-z0-9][a-z0-9-]*$/.test(options.label)) {
    fail("라벨이 필요합니다. 영문 소문자·숫자·하이픈만 씁니다(예: before).");
  }
  if (
    !Number.isInteger(options.runs) ||
    options.runs < 1 ||
    options.runs > 20
  ) {
    fail("--runs는 1~20의 정수입니다.");
  }
  if (
    !Number.isInteger(options.port) ||
    options.port < 1024 ||
    options.port > 65535
  ) {
    fail("--port는 1024~65535의 정수입니다.");
  }
  // Git Bash(MSYS)는 `/`로 시작하는 인자를 Windows 경로로 바꿔 버린다. 그래서 `root`를 `/`의 다른 이름으로 받는다.
  options.routes = options.routes.map((route) =>
    route === "root" ? "/" : route,
  );
  for (const route of options.routes) {
    if (!/^\/[\w\-/]*$/.test(route)) {
      fail(
        `라우트가 올바르지 않습니다: ${route}\n` +
          "루트는 root로 쓰고(예: --routes root,/stats), Git Bash에서는 MSYS_NO_PATHCONV=1을 앞에 붙이거나 --routes를 생략하세요.",
      );
    }
  }
  return options;
}

function fail(message) {
  console.error(`오류: ${message}`);
  process.exit(1);
}

/** 명령 하나를 셸로 실행한다. Windows에서 pnpm.cmd를 실행하려면 셸이 필요하다. */
function runShell(command, { env = {}, inherit = false } = {}) {
  return spawnSync(command, {
    cwd: root,
    shell: true,
    encoding: "utf8",
    stdio: inherit ? "inherit" : "pipe",
    env: { ...process.env, ...env },
    maxBuffer: 64 * 1024 * 1024,
  });
}

function git(args) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8" });
  return result.status === 0 ? result.stdout.trim() : null;
}

function collectGit() {
  return {
    commit: git(["rev-parse", "--short", "HEAD"]),
    branch: git(["branch", "--show-current"]),
    dirty: (git(["status", "--porcelain", "--", "."]) ?? "") !== "",
  };
}

/** dist/ 아래 파일의 크기를 모은다. 텍스트 파일은 gzip 크기도 잰다. */
function collectBundle() {
  const dist = join(root, "dist");
  if (!existsSync(dist)) {
    fail("dist/가 없습니다. --no-build를 빼고 다시 실행하세요.");
  }
  const files = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        walk(path);
        continue;
      }
      const bytes = statSync(path).size;
      const extension = entry.name
        .slice(entry.name.lastIndexOf("."))
        .toLowerCase();
      files.push({
        file: relative(dist, path).replaceAll("\\", "/"),
        bytes,
        gzipBytes: GZIP_EXTENSIONS.has(extension)
          ? gzipSync(readFileSync(path)).length
          : null,
      });
    }
  };
  walk(dist);
  files.sort((a, b) => a.file.localeCompare(b.file));
  const sum = (extension) => {
    const matched = files.filter((entry) => entry.file.endsWith(extension));
    return {
      bytes: matched.reduce((total, entry) => total + entry.bytes, 0),
      gzipBytes: matched.reduce(
        (total, entry) => total + (entry.gzipBytes ?? 0),
        0,
      ),
    };
  };
  return {
    files,
    totals: {
      js: sum(".js"),
      css: sum(".css"),
      all: { bytes: files.reduce((total, entry) => total + entry.bytes, 0) },
    },
  };
}

/** preview 서버가 응답할 때까지 기다린다. */
function waitForServer(url, child, timeoutMs = 30_000) {
  const started = Date.now();
  return new Promise((resolvePromise, rejectPromise) => {
    const attempt = () => {
      if (child.exitCode !== null) {
        rejectPromise(
          new Error(
            "preview 서버가 시작되지 않았습니다. 포트를 다른 프로세스가 쓰고 있는지 확인하세요.",
          ),
        );
        return;
      }
      const request = http.get(url, (response) => {
        response.resume();
        resolvePromise();
      });
      request.on("error", () => {
        if (Date.now() - started > timeoutMs) {
          rejectPromise(
            new Error("preview 서버가 30초 안에 응답하지 않았습니다."),
          );
        } else {
          setTimeout(attempt, 500);
        }
      });
      request.setTimeout(2000, () => request.destroy());
    };
    attempt();
  });
}

/** Lighthouse를 한 번 실행하고 지표와 환경을 뽑는다. */
function runLighthouse(url, directory, sequence) {
  const outputPath = join(directory, `lighthouse-${sequence}.json`);
  const command = [
    `pnpm dlx lighthouse@${LIGHTHOUSE_VERSION}`,
    `"${url}"`,
    "--output json",
    `--output-path "${outputPath}"`,
    "--only-categories=performance",
    '--chrome-flags="--headless=new"',
    "--quiet",
  ].join(" ");
  const result = runShell(command);
  if (!existsSync(outputPath)) {
    const tail = `${result.stdout ?? ""}${result.stderr ?? ""}`
      .trim()
      .split("\n")
      .slice(-8)
      .join("\n");
    throw new Error(
      `Lighthouse가 결과를 만들지 못했습니다(종료 코드 ${result.status}).\n${tail}`,
    );
  }
  const lhr = JSON.parse(readFileSync(outputPath, "utf8"));
  rmSync(outputPath, { force: true });
  if (lhr.runtimeError) {
    throw new Error(
      `Lighthouse 오류 ${lhr.runtimeError.code}: ${lhr.runtimeError.message}\n` +
        "NO_FCP이면 VITE_API_BASE_URL이 빌드에 빈 값으로 전달되지 않은 것입니다.",
    );
  }
  const metrics = {};
  for (const metric of METRICS) {
    if (metric.key === "score") {
      metrics.score = (lhr.categories.performance.score ?? 0) * 100;
    } else if (metric.key === "requests") {
      metrics.requests =
        lhr.audits["network-requests"]?.details?.items?.length ?? null;
    } else {
      metrics[metric.key] = lhr.audits[metric.audit]?.numericValue ?? null;
    }
  }
  return {
    metrics,
    environment: {
      chromeUserAgent: lhr.environment?.hostUserAgent ?? null,
      lighthouse: lhr.lighthouseVersion ?? null,
      formFactor: lhr.configSettings?.formFactor ?? null,
      throttlingMethod: lhr.configSettings?.throttlingMethod ?? null,
      cpuSlowdownMultiplier:
        lhr.configSettings?.throttling?.cpuSlowdownMultiplier ?? null,
    },
    warnings: lhr.runWarnings ?? [],
  };
}

function summarize(runs) {
  const summary = {};
  for (const metric of METRICS) {
    const values = runs
      .map((run) => run.metrics[metric.key])
      .filter((value) => typeof value === "number" && !Number.isNaN(value));
    summary[metric.key] =
      values.length === 0
        ? null
        : {
            median: median(values),
            min: Math.min(...values),
            max: Math.max(...values),
          };
  }
  return summary;
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const outputDirectory = join(root, "reports", "perf");
  const outputFile = join(outputDirectory, `${options.label}.json`);
  if (existsSync(outputFile) && !options.force) {
    fail(
      `${relative(root, outputFile)}가 이미 있습니다. 다른 라벨을 쓰거나 --force로 덮어쓰세요.`,
    );
  }

  if (options.build) {
    console.log("==> 빌드 (VITE_API_BASE_URL은 빈 값)");
    // Windows에서도 환경 변수를 빈 값으로 넘기기 위해 spawn의 env를 쓴다. 빈 값은 정상 값이다.
    const build = runShell("pnpm build", {
      env: { VITE_API_BASE_URL: "" },
      inherit: true,
    });
    if (build.status !== 0) {
      fail(`빌드에 실패했습니다(종료 코드 ${build.status}).`);
    }
  }
  const bundle = collectBundle();
  const gitInfo = collectGit();

  const viteBin = join(root, "node_modules", "vite", "bin", "vite.js");
  if (!existsSync(viteBin)) {
    fail("node_modules/vite가 없습니다. pnpm install을 먼저 실행하세요.");
  }
  console.log(`==> preview 서버 시작 (포트 ${options.port})`);
  const preview = spawn(
    process.execPath,
    [viteBin, "preview", "--port", String(options.port), "--strictPort"],
    { cwd: root, stdio: "ignore" },
  );
  const stopPreview = () => {
    if (preview.exitCode === null) {
      preview.kill();
    }
  };
  const workDirectory = mkdtempSync(join(os.tmpdir(), "allblue-perf-"));
  // Ctrl+C나 종료 신호로 끊겨도 preview와 임시 폴더를 정리한다. (Windows에서 프로세스를 강제로 끝내면 신호가 오지 않는다.)
  for (const signal of ["SIGINT", "SIGTERM"]) {
    process.on(signal, () => {
      stopPreview();
      rmSync(workDirectory, { recursive: true, force: true });
      process.exit(130);
    });
  }
  try {
    const baseUrl = `http://localhost:${options.port}`;
    await waitForServer(baseUrl, preview);

    const routes = {};
    let environment = null;
    for (const route of options.routes) {
      const runs = [];
      for (let sequence = 1; sequence <= options.runs; sequence += 1) {
        const run = runLighthouse(
          `${baseUrl}${route}`,
          workDirectory,
          sequence,
        );
        environment ??= run.environment;
        runs.push(run);
        console.log(
          `    ${route} ${sequence}/${options.runs}  점수 ${formatMetric("score", run.metrics.score)}  ` +
            `LCP ${formatMetric("ms", run.metrics.lcp)}  TBT ${formatMetric("ms", run.metrics.tbt)}`,
        );
      }
      routes[route] = {
        runs: runs.map((run) => run.metrics),
        warnings: [...new Set(runs.flatMap((run) => run.warnings))],
        summary: summarize(runs),
      };
    }

    const result = {
      schema: 1,
      label: options.label,
      createdAt: new Date().toISOString(),
      git: gitInfo,
      environment: {
        ...environment,
        node: process.version,
        platform: `${os.platform()} ${os.release()}`,
        cpu: `${os.cpus()[0]?.model ?? "unknown"} x${os.cpus().length}`,
        memoryGb: Math.round(os.totalmem() / 1024 ** 3),
      },
      options: {
        runs: options.runs,
        routes: options.routes,
        build: options.build,
      },
      bundle,
      routes,
    };
    mkdirSync(outputDirectory, { recursive: true });
    writeFileSync(outputFile, `${JSON.stringify(result, null, 2)}\n`);

    console.log("\n==> 중앙값 요약");
    for (const route of options.routes) {
      const { summary } = routes[route];
      console.log(
        `    ${route}  점수 ${formatMetric("score", summary.score?.median)}  ` +
          `FCP ${formatMetric("ms", summary.fcp?.median)}  LCP ${formatMetric("ms", summary.lcp?.median)}  ` +
          `TBT ${formatMetric("ms", summary.tbt?.median)}  전송량 ${formatMetric("bytes", summary.totalByteWeight?.median)}`,
      );
    }
    console.log(`\n==> 저장: ${relative(root, outputFile)}`);
  } finally {
    stopPreview();
    rmSync(workDirectory, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(`오류: ${error.message}`);
  process.exit(1);
});
