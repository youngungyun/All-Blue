// PreToolUse 훅(Bash, PowerShell): 파일 도구용 가드레일을 셸 명령으로 우회하지 못하게 막는다.
// - .env 시크릿 읽기 (.env.example은 허용)
// - pnpm-lock.yaml을 셸로 직접 수정 (lockfile은 pnpm 명령으로만 바뀌어야 한다)
// - npm, yarn, npx 사용 (패키지 매니저는 pnpm만 쓴다)
// - git push (PowerShell에도 같은 규칙 적용)
// - ESLint --output-file/-o, Vitest --outputFile로 .claude/workspace/ 밖에 파일 쓰기
//   (allow된 명령이라 확인 없이 실행되므로, 설정 파일·lockfile을 결과 JSON으로 덮어쓰지 못하게 한다)
import { readFileSync } from "node:fs";

const ENV_FILE =
  /(^|[\s"'`=/\\(])\.env(\.(?!example\b)[\w.-]+)?(?=$|[\s"'`;|&)<>])/;
const LOCKFILE = /pnpm-lock\.yaml/;
const SHELL_WRITE = new RegExp(
  [
    String.raw`\bsed\b[^|;&]*\s-[a-zA-Z]*i`,
    String.raw`\bperl\b[^|;&]*\s-[a-zA-Z]*i`,
    // 리다이렉션(>, >>)만. 화살표 함수(=>), ->, 비교(>=)는 제외
    String.raw`(^|[^0-9&=-])>{1,2}(?![&=])`,
    String.raw`\b(tee|truncate|rm|mv|cp|touch|dd|install|ln)\b`,
    String.raw`\bgit\s+(checkout|restore|rm|mv|apply|stash)\b`,
    String.raw`\b(Set-Content|Add-Content|Out-File|Clear-Content|Remove-Item|Move-Item|Copy-Item|Rename-Item|New-Item)\b`,
    String.raw`\b(sc|ac|del|erase|rd|ri|mi|ren|move|copy)\s`,
  ].join("|"),
  "i",
);
const OTHER_PACKAGE_MANAGER =
  /(^|[\s;|&(])(npm\s+(install|i|ci|add|uninstall|remove|rm|update|up)\b|yarn\b|npx\b)/;
const GIT_PUSH = /\bgit\s+push\b/;
// --output-file, --outputFile, --outputFile.json 뒤의 경로 (=, 공백 모두)
const OUTPUT_FILE_FLAG =
  /--output-?file(?:\.[\w-]+)?(?:=|\s+)("[^"]*"|'[^']*'|[^\s;|&)]+)/gi;
// eslint의 짧은 옵션 -o. 다른 명령의 -o는 뜻이 달라 eslint 명령 안에서만 본다.
const ESLINT_SHORT_OUTPUT =
  /\beslint\b[^;|&]*?\s-o(?:=|\s+)("[^"]*"|'[^']*'|[^\s;|&)]+)/gi;

// .claude/workspace/ 아래 상대 경로인지. ..로 빠져나가는 경로와 절대 경로는 허용하지 않는다.
function isWorkspacePath(raw) {
  const path = raw
    .replace(/^["']|["']$/g, "")
    .replaceAll("\\", "/")
    .replace(/^\.\//, "");
  return (
    path.startsWith(".claude/workspace/") && !path.split("/").includes("..")
  );
}

function outputPaths(text) {
  return [
    ...text.matchAll(OUTPUT_FILE_FLAG),
    ...text.matchAll(ESLINT_SHORT_OUTPUT),
  ].map((match) => match[1]);
}

function deny(reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: "deny",
        permissionDecisionReason: reason,
      },
    }),
  );
  process.exit(0);
}

const input = JSON.parse(readFileSync(0, "utf8"));
const command = input.tool_input?.command;
if (typeof command !== "string" || command.length === 0) {
  process.exit(0);
}

if (ENV_FILE.test(command)) {
  deny(
    ".env 계열 시크릿 파일은 셸 명령으로도 읽거나 다룰 수 없습니다. " +
      "필요한 변수 목록은 .env.example을 참고하고, 값이 필요하면 사용자에게 요청하세요.",
  );
}

if (LOCKFILE.test(command) && SHELL_WRITE.test(command)) {
  deny(
    "pnpm-lock.yaml은 셸로 수정·삭제·이동할 수 없습니다. " +
      "의존성 변경은 pnpm add/remove/update로 하세요. 읽기(cat, git diff)는 괜찮습니다.",
  );
}

if (OTHER_PACKAGE_MANAGER.test(command)) {
  deny(
    "이 프로젝트는 pnpm만 씁니다. npm install → pnpm install, npx → pnpm exec(로컬) 또는 pnpm dlx(원격)로 바꾸세요.",
  );
}

if (GIT_PUSH.test(command)) {
  deny("git push는 사용자가 직접 합니다. push할 브랜치와 명령만 안내하세요.");
}

const outsideOutput = outputPaths(command).find(
  (path) => !isWorkspacePath(path),
);
if (outsideOutput) {
  deny(
    `결과 파일(${outsideOutput})은 .claude/workspace/ 아래에만 쓸 수 있습니다. ` +
      "실행 폴더의 상대 경로(예: --output-file .claude/workspace/test-20261028-120000/eslint.json)를 쓰세요.",
  );
}

process.exit(0);
