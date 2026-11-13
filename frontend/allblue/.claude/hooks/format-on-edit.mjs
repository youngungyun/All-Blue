// PostToolUse 훅(Edit, Write, MultiEdit): 수정한 파일을 Prettier로 바로 포맷한다.
// 포맷 실패(문법 오류 등)는 작업을 막지 않는다. 남은 문제는 /full-test의 run-lint가 잡는다.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { isAbsolute, join, relative } from "node:path";

const FORMAT_TARGET = /\.(ts|tsx|js|jsx|mjs|cjs|css|json|md|html)$/;
const SKIP_PATH =
  /(^|\/)(node_modules|dist|coverage|public|\.claude\/workspace)\/|pnpm-lock\.yaml$/;

const input = JSON.parse(readFileSync(0, "utf8"));
const filePath = input.tool_input?.file_path;
if (!filePath) {
  process.exit(0);
}

const path = filePath.split("\\").join("/");
if (
  !FORMAT_TARGET.test(path) ||
  SKIP_PATH.test(path) ||
  !existsSync(filePath)
) {
  process.exit(0);
}

// 프로젝트 밖 파일(다른 패키지, 임시 폴더)은 이 프로젝트의 Prettier 설정 대상이 아니다
const projectDir = process.env.CLAUDE_PROJECT_DIR ?? input.cwd;
const fromProject = relative(projectDir, filePath);
if (fromProject.startsWith("..") || isAbsolute(fromProject)) {
  process.exit(0);
}

const prettier = join(
  projectDir,
  "node_modules",
  "prettier",
  "bin",
  "prettier.cjs",
);
if (!existsSync(prettier)) {
  process.exit(0);
}

try {
  execFileSync(
    process.execPath,
    [prettier, "--write", "--ignore-unknown", "--log-level", "warn", filePath],
    { cwd: projectDir, stdio: "ignore", timeout: 25_000 },
  );
} catch {
  // 포맷 실패는 무시한다
}

process.exit(0);
