#!/usr/bin/env node
// reports/bundle.json(rollup-plugin-visualizer의 raw-data)을 읽어 청크별로 무엇이 얼마나 차지하는지 합산한다.
// `pnpm analyze`가 이 파일과 dist/를 만든다.
//
// 사용법:
//   node scripts/perf/bundle-summary.mjs [--file reports/bundle.json] [--top 10]
//
// 묶는 기준: node_modules 모듈은 패키지 이름(@scope/name 포함), 프로젝트 소스는 폴더(src/features/stats 등 최대 3단계).
// visualizer의 모듈 크기는 minify 전 크기라 합계가 dist 파일보다 크다. 그래서 비중(%)을 기준으로 보고,
// dist 파일의 실제 크기에 비중을 곱한 값을 "추정 크기"로 함께 적는다. 정확한 값이 아니라 어림이다.

import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";
import { formatBytes } from "./metrics.mjs";

function fail(message) {
  console.error(`오류: ${message}`);
  process.exit(1);
}

const args = process.argv.slice(2);
function option(name, fallback) {
  const index = args.indexOf(name);
  return index === -1 ? fallback : args[index + 1];
}
const file = resolve(process.cwd(), option("--file", "reports/bundle.json"));
const top = Number(option("--top", "10"));
if (!Number.isInteger(top) || top < 1) {
  fail("--top은 1 이상의 정수입니다.");
}
if (!existsSync(file)) {
  fail(`${file}가 없습니다. pnpm analyze를 먼저 실행하세요.`);
}

const data = JSON.parse(readFileSync(file, "utf8"));
if (!data.nodeParts || !data.nodeMetas) {
  fail(
    "raw-data 형식이 아닙니다. vite.config.ts의 visualizer template이 raw-data인지 확인하세요.",
  );
}
const projectRoot = process.cwd().replaceAll("\\", "/").replace(/\/+$/, "");

/** 모듈 경로를 묶는 이름으로 바꾼다. */
function groupOf(id) {
  if (id.startsWith("\0")) {
    return "(빌드 내부)";
  }
  const path = id.replaceAll("\\", "/");
  const marker = "node_modules/";
  const nodeModules = path.lastIndexOf(marker);
  if (nodeModules !== -1) {
    const parts = path.slice(nodeModules + marker.length).split("/");
    return parts[0].startsWith("@") ? `${parts[0]}/${parts[1]}` : parts[0];
  }
  if (path.startsWith(`${projectRoot}/`)) {
    const directories = path
      .slice(projectRoot.length + 1)
      .split("/")
      .slice(0, -1)
      .slice(0, 3);
    return directories.length > 0 ? directories.join("/") : "(프로젝트 루트)";
  }
  return "(기타)";
}

/** dist의 실제 파일 크기. 없으면 null */
function distSize(chunk) {
  const path = join(process.cwd(), "dist", chunk);
  if (!existsSync(path)) {
    return null;
  }
  const content = readFileSync(path);
  return { bytes: content.length, gzipBytes: gzipSync(content).length };
}

/** chunk 파일 → 묶음 이름 → minify 전 크기 */
const chunks = new Map();
for (const meta of Object.values(data.nodeMetas)) {
  const group = groupOf(meta.id);
  for (const [chunk, partUid] of Object.entries(meta.moduleParts)) {
    const part = data.nodeParts[partUid];
    if (!part) {
      continue;
    }
    const groups = chunks.get(chunk) ?? new Map();
    groups.set(group, (groups.get(group) ?? 0) + part.renderedLength);
    chunks.set(chunk, groups);
  }
}

const lines = [
  "# 번들 구성",
  "",
  `- 입력: ${file}`,
  "- 크기는 minify 전 모듈 크기이고, 비중(%)을 기준으로 봅니다. 추정 크기는 dist 파일 크기에 비중을 곱한 어림값입니다.",
  "",
];
const ordered = [...chunks.entries()]
  .map(([chunk, groups]) => ({
    chunk,
    groups,
    total: [...groups.values()].reduce((sum, value) => sum + value, 0),
    actual: distSize(chunk),
  }))
  .sort((a, b) => (b.actual?.bytes ?? b.total) - (a.actual?.bytes ?? a.total));

for (const { chunk, groups, total, actual } of ordered) {
  lines.push(
    `## ${chunk}`,
    "",
    actual
      ? `dist 실제 크기 ${formatBytes(actual.bytes)} (gzip ${formatBytes(actual.gzipBytes)})`
      : `minify 전 합계 ${formatBytes(total)} (dist에 파일 없음)`,
    "",
    "| 묶음 | 원본 크기 | 비중 | 추정 크기 |",
    "|---|---|---|---|",
  );
  const estimate = (size) =>
    actual ? formatBytes((size / total) * actual.bytes) : "-";
  const sorted = [...groups.entries()].sort((a, b) => b[1] - a[1]);
  for (const [name, size] of sorted.slice(0, top)) {
    lines.push(
      `| ${name} | ${formatBytes(size)} | ${((size / total) * 100).toFixed(1)}% | ${estimate(size)} |`,
    );
  }
  if (sorted.length > top) {
    const rest = sorted.slice(top).reduce((sum, [, size]) => sum + size, 0);
    lines.push(
      `| 그 밖 ${sorted.length - top}개 | ${formatBytes(rest)} | ${((rest / total) * 100).toFixed(1)}% | ${estimate(rest)} |`,
    );
  }
  lines.push("");
}
process.stdout.write(`${lines.join("\n")}\n`);
