// PreToolUse 훅(Edit, Write, MultiEdit): 파일 도구로 쓰는 내용을 검사한다.
// - pnpm-lock.yaml 직접 수정 차단 (pnpm 명령으로만 바뀌어야 한다)
// - 클라이언트 번들에 들어가는 파일(src/**, .env.example)에 시크릿성 VITE_ 변수나 계정이 박힌 URL을 쓰면 차단
// - src/**에 린트·타입 검사 억제 주석을 새로 넣거나, eslint.config.js에서 규칙을 끄면 사용자 확인
import { readFileSync } from "node:fs";
import { basename } from "node:path";

const SECRET_ENV_NAME =
  /\bVITE_[A-Z0-9_]*(SECRET|TOKEN|PASSWORD|PASSWD|PRIVATE|API_KEY|CREDENTIAL)[A-Z0-9_]*/;
const URL_WITH_CREDENTIALS =
  /\b[a-z][a-z0-9+.-]*:\/\/[^\s/:@'"`]+:[^\s/@'"`]+@/i;
const SUPPRESSION = /eslint-disable|@ts-ignore|@ts-nocheck|@ts-expect-error/g;
const RULE_OFF = /:\s*(['"]off['"]|0(?![\w.]))/g;

function decide(decision, reason) {
  process.stdout.write(
    JSON.stringify({
      hookSpecificOutput: {
        hookEventName: "PreToolUse",
        permissionDecision: decision,
        permissionDecisionReason: reason,
      },
    }),
  );
  process.exit(0);
}

function count(text, pattern) {
  return (text.match(pattern) ?? []).length;
}

const input = JSON.parse(readFileSync(0, "utf8"));
const toolInput = input.tool_input ?? {};
const filePath = toolInput.file_path;
if (!filePath) {
  process.exit(0);
}

const path = filePath.split("\\").join("/");
const fileName = basename(path);

// 새로 쓰는 내용과, 그 내용이 대체하는 기존 내용
const edits = toolInput.edits ?? [
  { old_string: toolInput.old_string ?? "", new_string: toolInput.new_string },
];
const added =
  toolInput.content ?? edits.map((e) => e.new_string ?? "").join("\n");
const removed =
  toolInput.content === undefined
    ? edits.map((e) => e.old_string ?? "").join("\n")
    : "";

if (fileName === "pnpm-lock.yaml") {
  decide(
    "deny",
    "pnpm-lock.yaml은 직접 수정할 수 없습니다. 의존성 변경은 pnpm add/remove/update로 하세요.",
  );
}

const isClientFile = /(^|\/)src\//.test(path) || fileName === ".env.example";
if (isClientFile) {
  const secret = added.match(SECRET_ENV_NAME);
  if (secret) {
    decide(
      "deny",
      `${secret[0]}: VITE_ 변수는 빌드 결과물에 평문으로 들어가므로 시크릿(토큰, 비밀번호, 키)을 담을 수 없습니다. ` +
        "인증이 필요한 값은 백엔드를 거치도록 설계하세요.",
    );
  }
  if (URL_WITH_CREDENTIALS.test(added)) {
    decide(
      "deny",
      "계정·비밀번호가 포함된 URL은 클라이언트 코드에 쓸 수 없습니다. 빌드 결과물로 노출됩니다.",
    );
  }
}

if (/(^|\/)src\/.+\.(ts|tsx|js|jsx)$/.test(path)) {
  if (count(added, SUPPRESSION) > count(removed, SUPPRESSION)) {
    decide(
      "ask",
      "린트·타입 검사 억제 주석(eslint-disable, @ts-ignore, @ts-expect-error, @ts-nocheck)을 새로 추가합니다. " +
        "원인을 고칠 수 없는 이유가 있을 때만 허용하세요.",
    );
  }
}

if (fileName === "eslint.config.js") {
  if (count(added, RULE_OFF) > count(removed, RULE_OFF)) {
    decide(
      "ask",
      "ESLint 규칙을 끄는 변경입니다. 품질 기준을 완화하는 변경은 사용자 확인이 필요합니다.",
    );
  }
}

process.exit(0);
