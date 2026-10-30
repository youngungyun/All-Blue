// k6/connections/results/ 의 요약 JSON 두 개를 비교해 엔드포인트별 응답 시간 변화를 표로 출력한다.
// 필요한 것: Node.js 18 이상 (외부 패키지 없음)
//
// 보통은 OS에 맞는 래퍼(compare-results.sh / compare-results.ps1)로 실행한다.
// 직접 실행: node k6/connections/compare-results.mjs <이전.json> <이후.json>
import { readFileSync } from 'node:fs';

const [beforePath, afterPath] = process.argv.slice(2);
if (!beforePath || !afterPath) {
	console.error('Usage: node k6/connections/compare-results.mjs <before.json> <after.json>');
	process.exit(1);
}

const before = JSON.parse(readFileSync(beforePath, 'utf8'));
const after = JSON.parse(readFileSync(afterPath, 'utf8'));

console.log(`before: ${beforePath} (seed=${before.seedCount}, iterations=${before.iterations})`);
console.log(`after : ${afterPath} (seed=${after.seedCount}, iterations=${after.iterations})`);
if (before.seedCount !== after.seedCount) {
	console.log('WARNING: seed counts differ, so the results are not directly comparable.');
}
console.log('');

const stats = ['avg', 'p95', 'max'];
const header = ['endpoint', 'stat', 'before(ms)', 'after(ms)', 'change'];
const rows = [];
for (const name of Object.keys(before.endpoints)) {
	const a = after.endpoints[name];
	if (!a) {
		continue;
	}
	for (const stat of stats) {
		const b = before.endpoints[name][stat];
		const change = b === 0 ? 'n/a' : `${(((a[stat] - b) / b) * 100).toFixed(1)}%`;
		rows.push([name, stat, b, a[stat], change]);
	}
}

const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
const format = (cells) => cells.map((c, i) => String(c).padEnd(widths[i])).join('  ');
console.log(format(header));
for (const row of rows) {
	console.log(format(row));
}
