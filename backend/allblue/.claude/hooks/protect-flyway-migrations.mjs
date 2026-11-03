// PreToolUse 훅: 공유 브랜치(develop/main)에 올라간 Flyway 마이그레이션 수정을 막는다.
// - 기존 파일: develop/main에 있으면 차단, 현재 브랜치에서만 새로 만든 파일이면 허용
// - 새 파일: 버전 번호가 기존 파일과 겹치거나 최신 버전보다 작으면 차단
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, relative } from 'node:path';

const MIGRATION_PATTERN = /[\\/]src[\\/]main[\\/]resources[\\/]db[\\/]migration[\\/](V(\d+)__[^\\/]+\.sql)$/;
const BASE_REFS = ['origin/develop', 'develop', 'origin/main', 'main'];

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

function git(args, cwd) {
	return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
}

// develop/main 중 하나라도 이 파일을 가지고 있으면 공유된 마이그레이션으로 본다.
// git 정보를 읽을 수 없으면 안전하게 공유된 것으로 취급한다.
function isShared(filePath) {
	const dir = dirname(filePath);
	let repoPath;
	try {
		const root = git(['rev-parse', '--show-toplevel'], dir);
		repoPath = relative(root, filePath).split('\\').join('/');
	} catch {
		return true;
	}

	let anyRefFound = false;
	for (const ref of BASE_REFS) {
		try {
			git(['rev-parse', '--verify', '--quiet', ref], dir);
		} catch {
			continue;
		}
		anyRefFound = true;
		try {
			git(['cat-file', '-e', `${ref}:${repoPath}`], dir);
			return true;
		} catch {
			// 이 ref에는 없음
		}
	}
	return !anyRefFound;
}

const input = JSON.parse(readFileSync(0, 'utf8'));
const filePath = input.tool_input?.file_path;
if (!filePath) {
	process.exit(0);
}

const match = filePath.match(MIGRATION_PATTERN);
if (!match) {
	process.exit(0);
}

const [, fileName, versionText] = match;
const version = Number(versionText);
const dir = dirname(filePath);

if (existsSync(filePath)) {
	if (isShared(filePath)) {
		deny(`${fileName}은 develop/main에 이미 반영된 Flyway 마이그레이션이라 수정할 수 없습니다. `
			+ '변경 내용은 새 파일 V{다음 번호}__설명.sql로 추가하세요.');
	}
	process.exit(0);
}

const existingVersions = existsSync(dir)
	? readdirSync(dir)
		.map((name) => name.match(/^V(\d+)__.+\.sql$/))
		.filter(Boolean)
		.map((m) => Number(m[1]))
	: [];

if (existingVersions.includes(version)) {
	deny(`V${version} 버전의 마이그레이션이 이미 있습니다. 다른 버전 번호를 쓰세요.`);
}

const latest = Math.max(0, ...existingVersions);
if (version < latest) {
	deny(`새 마이그레이션 버전(V${version})이 최신 버전(V${latest})보다 작습니다. V${latest + 1}을 쓰세요.`);
}

process.exit(0);
