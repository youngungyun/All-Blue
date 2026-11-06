#!/usr/bin/env node
// measure.mjs가 만든 결과 JSON 두 개를 비교해 마크다운 표로 출력한다.
//
// 사용법:
//   node scripts/perf/compare.mjs <이전> <이후> [--out <파일>]
//   pnpm perf:compare <이전> <이후>
//
// 이전·이후는 라벨(reports/perf/<라벨>.json) 또는 .json 파일 경로다.
//
// 판정 기준:
//   - 번들 크기는 같은 코드면 항상 같은 값이라 그대로 비교한다.
//   - Lighthouse 지표는 중앙값을 비교하되, 변화량이 두 측정의 편차(최대-최소) 이내이면 "편차 이내"로 본다. 개선으로 쓰지 않는다.
//   - 같은 PC, 같은 실행 횟수, 같은 Chrome이 아니면 결과 앞에 경고한다.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { formatBytes, formatMetric, METRICS } from "./metrics.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..", "..");

function fail(message) {
  console.error(`오류: ${message}`);
  process.exit(1);
}

function resolveInput(argument) {
  if (!argument.endsWith(".json") && !/^[a-z0-9][a-z0-9-]*$/.test(argument)) {
    fail(
      `라벨이 올바르지 않습니다: ${argument}\n영문 소문자·숫자·하이픈만 쓰거나 .json 파일 경로를 주세요.`,
    );
  }
  const path = argument.endsWith(".json")
    ? resolve(process.cwd(), argument)
    : join(root, "reports", "perf", `${argument}.json`);
  if (!existsSync(path)) {
    fail(`결과 파일이 없습니다: ${path}`);
  }
  const data = JSON.parse(readFileSync(path, "utf8"));
  if (data.schema !== 1) {
    fail(`지원하지 않는 결과 형식입니다(schema ${data.schema}): ${path}`);
  }
  return data;
}

/** 파일 이름에서 해시를 뗀다. `assets/index-BzpHO6ng.js` → `assets/index.js` */
function normalizeFileName(file) {
  return file.replace(/-[A-Za-z0-9_-]{8}(\.[a-z0-9]+)$/, "$1");
}

function sign(value) {
  return value > 0 ? "+" : value < 0 ? "-" : "";
}

function formatDelta(unit, delta) {
  if (delta === 0) {
    return "0";
  }
  return `${sign(delta)}${formatMetric(unit, Math.abs(delta))}`;
}

function formatPercent(delta, base) {
  if (!base) {
    return "-";
  }
  const percent = (delta / base) * 100;
  return `${percent > 0 ? "+" : ""}${percent.toFixed(1)}%`;
}

function sameList(a, b) {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** 두 결과의 조건이 다르면 경고 문장을 돌려준다. */
function collectWarnings(before, after) {
  const warnings = [];
  const checks = [
    ["실행 횟수(runs)", before.options.runs, after.options.runs],
    [
      "라우트",
      before.options.routes.join(", "),
      after.options.routes.join(", "),
    ],
    [
      "Chrome(User-Agent)",
      before.environment.chromeUserAgent,
      after.environment.chromeUserAgent,
    ],
    ["Lighthouse", before.environment.lighthouse, after.environment.lighthouse],
    [
      "기기 설정(formFactor)",
      before.environment.formFactor,
      after.environment.formFactor,
    ],
    [
      "스로틀링 방식",
      before.environment.throttlingMethod,
      after.environment.throttlingMethod,
    ],
    [
      "CPU 감속 배수",
      before.environment.cpuSlowdownMultiplier,
      after.environment.cpuSlowdownMultiplier,
    ],
    ["CPU", before.environment.cpu, after.environment.cpu],
    ["메모리(GB)", before.environment.memoryGb, after.environment.memoryGb],
    ["운영체제", before.environment.platform, after.environment.platform],
    ["Node", before.environment.node, after.environment.node],
  ];
  for (const [name, left, right] of checks) {
    if (left !== right) {
      warnings.push(`${name}가 다릅니다: ${left} → ${right}`);
    }
  }
  if (Math.min(before.options.runs, after.options.runs) < 3) {
    warnings.push(
      "실행 횟수가 3회 미만이라 편차를 믿을 수 없습니다. 변화량이 작아도 개선·악화로 판정될 수 있습니다.",
    );
  }
  if (!before.options.build || !after.options.build) {
    warnings.push(
      "--no-build로 잰 결과가 있습니다. dist/가 해당 커밋의 빌드인지 확인하세요.",
    );
  }
  return warnings;
}

function judge(metric, before, after) {
  const delta = after.median - before.median;
  const spread = Math.max(before.max - before.min, after.max - after.min);
  if (delta === 0) {
    return "같음";
  }
  if (Math.abs(delta) <= spread) {
    return "편차 이내";
  }
  const improved = metric.better === "low" ? delta < 0 : delta > 0;
  return improved ? "개선" : "악화";
}

function bundleSection(before, after) {
  const lines = [
    "## 번들 크기",
    "",
    "같은 코드면 항상 같은 값이라 편차 없이 비교합니다.",
    "",
  ];
  const totals = [
    ["JS 합계", before.bundle.totals.js, after.bundle.totals.js],
    ["CSS 합계", before.bundle.totals.css, after.bundle.totals.css],
  ];
  lines.push(
    "| 항목 | 이전 | 이후 | 변화 | gzip 이전 | gzip 이후 | gzip 변화 |",
    "|---|---|---|---|---|---|---|",
  );
  for (const [name, left, right] of totals) {
    lines.push(
      `| ${name} | ${formatBytes(left.bytes)} | ${formatBytes(right.bytes)} | ${formatDelta("bytes", right.bytes - left.bytes)} (${formatPercent(right.bytes - left.bytes, left.bytes)}) ` +
        `| ${formatBytes(left.gzipBytes)} | ${formatBytes(right.gzipBytes)} | ${formatDelta("bytes", right.gzipBytes - left.gzipBytes)} (${formatPercent(right.gzipBytes - left.gzipBytes, left.gzipBytes)}) |`,
    );
  }
  lines.push(
    `| dist 전체 | ${formatBytes(before.bundle.totals.all.bytes)} | ${formatBytes(after.bundle.totals.all.bytes)} | ${formatDelta("bytes", after.bundle.totals.all.bytes - before.bundle.totals.all.bytes)} | - | - | - |`,
    "",
    "### 파일별",
    "",
    "| 파일(해시 제외) | 이전 | 이후 | 변화 | gzip 이전 | gzip 이후 |",
    "|---|---|---|---|---|---|",
  );
  const index = (result) => {
    const map = new Map();
    for (const entry of result.bundle.files) {
      let key = normalizeFileName(entry.file);
      while (map.has(key)) {
        key += "'";
      }
      map.set(key, entry);
    }
    return map;
  };
  const left = index(before);
  const right = index(after);
  const names = [...new Set([...left.keys(), ...right.keys()])].sort();
  for (const name of names) {
    const a = left.get(name);
    const b = right.get(name);
    const change = !a
      ? "신규"
      : !b
        ? "삭제"
        : formatDelta("bytes", b.bytes - a.bytes);
    lines.push(
      `| ${name} | ${a ? formatBytes(a.bytes) : "-"} | ${b ? formatBytes(b.bytes) : "-"} | ${change} | ${a?.gzipBytes ? formatBytes(a.gzipBytes) : "-"} | ${b?.gzipBytes ? formatBytes(b.gzipBytes) : "-"} |`,
    );
  }
  return lines;
}

function routeSection(route, before, after) {
  const lines = [
    `### ${route}`,
    "",
    "| 지표 | 이전(중앙값) | 이후(중앙값) | 변화 | 변화율 | 편차 이전·이후 | 판정 |",
    "|---|---|---|---|---|---|---|",
  ];
  for (const metric of METRICS) {
    const left = before.summary[metric.key];
    const right = after.summary[metric.key];
    if (!left || !right) {
      continue;
    }
    const delta = right.median - left.median;
    lines.push(
      `| ${metric.label} | ${formatMetric(metric.unit, left.median)} | ${formatMetric(metric.unit, right.median)} | ${formatDelta(metric.unit, delta)} | ${formatPercent(delta, left.median)} ` +
        `| ${formatMetric(metric.unit, left.max - left.min)} · ${formatMetric(metric.unit, right.max - right.min)} | ${judge(metric, left, right)} |`,
    );
  }
  return lines;
}

function main() {
  const args = process.argv.slice(2);
  const outIndex = args.indexOf("--out");
  const outFile = outIndex === -1 ? null : args[outIndex + 1];
  const positional = args.filter(
    (arg, index) =>
      outIndex === -1 || (index !== outIndex && index !== outIndex + 1),
  );
  if (positional.length !== 2 || (outIndex !== -1 && !outFile)) {
    fail("사용법: node scripts/perf/compare.mjs <이전> <이후> [--out <파일>]");
  }
  const before = resolveInput(positional[0]);
  const after = resolveInput(positional[1]);

  const lines = [
    `# 성능 비교: ${before.label} → ${after.label}`,
    "",
    `- 이전: ${before.label} @ ${before.git.commit} (${before.git.dirty ? "커밋하지 않은 변경 있음" : "깨끗함"}), ${before.createdAt}`,
    `- 이후: ${after.label} @ ${after.git.commit} (${after.git.dirty ? "커밋하지 않은 변경 있음" : "깨끗함"}), ${after.createdAt}`,
    `- 조건: 실행 ${after.options.runs}회(이전 ${before.options.runs}회), 라우트 ${after.options.routes.join(", ")}`,
    "",
  ];
  const warnings = collectWarnings(before, after);
  if (warnings.length > 0) {
    lines.push("## 경고", "", ...warnings.map((warning) => `- ${warning}`), "");
  }
  lines.push(
    ...bundleSection(before, after),
    "",
    "## Lighthouse (라우트별)",
    "",
  );
  lines.push(
    '변화량이 편차(최대-최소) 이내이면 "편차 이내"입니다. 개선으로 쓰지 않습니다.',
    "",
  );
  for (const route of after.options.routes) {
    if (!before.routes[route] || !after.routes[route]) {
      lines.push(
        `### ${route}`,
        "",
        "한쪽에만 있는 라우트라 비교하지 않았습니다.",
        "",
      );
      continue;
    }
    lines.push(
      ...routeSection(route, before.routes[route], after.routes[route]),
      "",
    );
  }
  if (!sameList(before.options.routes, after.options.routes)) {
    lines.push(
      "> 두 결과의 라우트 목록이 달라 공통 라우트만 비교했습니다.",
      "",
    );
  }

  const text = `${lines.join("\n")}\n`;
  process.stdout.write(text);
  if (outFile) {
    writeFileSync(resolve(process.cwd(), outFile), text);
  }
}

main();
