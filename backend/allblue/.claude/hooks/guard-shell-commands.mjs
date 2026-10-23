// PreToolUse 훅(Bash, PowerShell): 파일 도구용 가드레일을 셸 명령으로 우회하지 못하게 막는다.
// - .env 시크릿 읽기 (.env.example은 허용, docker의 --env-file 전달은 허용)
// - Flyway 마이그레이션 파일을 셸로 수정·삭제·이동 (새 파일은 Write 도구로 만들어야 Flyway 훅이 검사한다)
// - git push, docker compose down -v (PowerShell에도 같은 규칙 적용)
import { readFileSync } from 'node:fs';

const ENV_FILE = /(^|[\s"'`=/\\(])\.env(\.(?!example\b)[\w.-]+)?(?=$|[\s"'`;|&)<>])/;
const ENV_FILE_OPTION = /--env-file(=|\s+)\S+/g;
const MIGRATION_PATH = /db[/\\]+migration/;
const SHELL_WRITE = new RegExp([
	String.raw`\bsed\b[^|;&]*\s-[a-zA-Z]*i`,
	String.raw`\bperl\b[^|;&]*\s-[a-zA-Z]*i`,
	String.raw`(^|[^0-9&])>{1,2}(?!&)`,
	String.raw`\b(tee|truncate|rm|mv|cp|touch|dd|install|ln)\b`,
	String.raw`\bgit\s+(checkout|restore|rm|mv|apply|stash)\b`,
	String.raw`\b(Set-Content|Add-Content|Out-File|Clear-Content|Remove-Item|Move-Item|Copy-Item|Rename-Item|New-Item)\b`,
	String.raw`\b(sc|ac|del|erase|rd|ri|mi|ren|move|copy)\s`,
].join('|'), 'i');
const GIT_PUSH = /\bgit\s+push\b/;
const COMPOSE_DOWN_VOLUMES = /\bdocker[\s-]+compose\b[^|;&]*\bdown\b[^|;&]*(\s-v\b|--volumes\b)/;

function deny(reason) {
	process.stdout.write(JSON.stringify({
		hookSpecificOutput: {
			hookEventName: 'PreToolUse',
			permissionDecision: 'deny',
			permissionDecisionReason: reason,
		},
	}));
	process.exit(0);
}

const input = JSON.parse(readFileSync(0, 'utf8'));
const command = input.tool_input?.command;
if (typeof command !== 'string' || command.length === 0) {
	process.exit(0);
}

if (ENV_FILE.test(command.replace(ENV_FILE_OPTION, ''))) {
	deny('.env 계열 시크릿 파일은 셸 명령으로도 읽거나 다룰 수 없습니다. '
		+ '필요한 변수 목록은 .env.example을 참고하고, 값이 필요하면 사용자에게 요청하세요.');
}

if (MIGRATION_PATH.test(command) && SHELL_WRITE.test(command)) {
	deny('Flyway 마이그레이션 파일은 셸 명령으로 수정·삭제·이동할 수 없습니다. '
		+ '새 마이그레이션은 Write 도구로 V{다음 번호}__설명.sql 파일을 만드세요. 읽기(cat, ls, git diff)는 괜찮습니다.');
}

if (GIT_PUSH.test(command)) {
	deny('git push는 사용자가 직접 합니다. push할 브랜치와 명령만 안내하세요.');
}

if (COMPOSE_DOWN_VOLUMES.test(command)) {
	deny('docker compose down -v는 로컬 DB 데이터를 지웁니다. 필요하면 사용자에게 직접 실행해 달라고 요청하세요.');
}

process.exit(0);
