// 연결 상태 API(summary, timeline) 응답 속도 측정. 사용자 1명이 같은 요청을 여러 번 보내 평균·최대 응답 시간을 잰다.
//
// 직접 실행하기보다 래퍼(run-connections.sh / run-connections.ps1)로 실행한다. 래퍼가 시드 데이터를 넣고
// 결과 파일 경로를 넘겨 준다. 자세한 내용은 README.md의 "부하 테스트 (k6)" 절 참고. 결과는 k6/connections/results/ 에 저장된다.
//
// 환경 변수(-e KEY=VALUE):
//   BASE_URL     대상 서버 (기본 http://localhost:8080)
//   ITERATIONS   엔드포인트별 측정 횟수 (기본 100)
//   WARMUP       측정에서 제외할 예열 요청 횟수 (기본 10)
//   RESULT_FILE  요약 JSON을 쓸 경로. 없으면 파일을 만들지 않는다.
//   SEED_COUNT   결과 JSON에 기록할 시드 이벤트 수 (래퍼가 넘김)
import http from 'k6/http';
import { check, fail } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const ITERATIONS = parseInt(__ENV.ITERATIONS || '100', 10);
const WARMUP = parseInt(__ENV.WARMUP || '10', 10);

const ENDPOINTS = {
	summary: '/api/connections/summary',
	timeline: '/api/connections/timeline',
};

const durationThresholds = { summary: 'p(95)<1000', timeline: 'p(95)<1000' };

const thresholds = { http_req_failed: ['rate<0.01'] };
for (const name of Object.keys(ENDPOINTS)) {
	// 태그별 서브 메트릭은 threshold를 걸어 두어야 요약에 나온다.
	thresholds[`http_req_duration{endpoint:${name}}`] = [durationThresholds[name]];
}

export const options = {
	// 사용자 1명이 순서대로 반복 요청한다. 동시 부하가 아니라 요청 하나의 처리 속도를 보는 것이 목적이다.
	vus: 1,
	iterations: ITERATIONS,
	thresholds,
	summaryTrendStats: ['avg', 'min', 'med', 'p(90)', 'p(95)', 'max'],
};

export function setup() {
	// 서버가 떠 있는지 확인하고, JIT·커넥션 풀·캐시 예열을 위해 측정에서 제외할 요청을 먼저 보낸다.
	for (let i = 0; i < WARMUP; i++) {
		for (const path of Object.values(ENDPOINTS)) {
			const res = http.get(`${BASE_URL}${path}`, { tags: { endpoint: 'warmup' } });
			if (i === 0 && res.status !== 200) {
				fail(`Warm-up failed: GET ${path} -> ${res.status}. Is the server running at ${BASE_URL}?`);
			}
		}
	}
}

export default function () {
	for (const [name, path] of Object.entries(ENDPOINTS)) {
		const res = http.get(`${BASE_URL}${path}`, { tags: { endpoint: name } });
		check(res, { [`${name} status is 200`]: (r) => r.status === 200 });
	}
}

function round(value) {
	return Math.round(value * 100) / 100;
}

export function handleSummary(data) {
	const endpoints = {};
	for (const name of Object.keys(ENDPOINTS)) {
		const metric = data.metrics[`http_req_duration{endpoint:${name}}`];
		if (!metric) {
			continue;
		}
		const v = metric.values;
		endpoints[name] = {
			avg: round(v.avg),
			min: round(v.min),
			med: round(v.med),
			p90: round(v['p(90)']),
			p95: round(v['p(95)']),
			max: round(v.max),
		};
	}

	const result = {
		finishedAt: new Date().toISOString(),
		baseUrl: BASE_URL,
		seedCount: __ENV.SEED_COUNT ? parseInt(__ENV.SEED_COUNT, 10) : null,
		iterations: ITERATIONS,
		failedRate: data.metrics.http_req_failed ? round(data.metrics.http_req_failed.values.rate) : null,
		endpoints,
	};

	const pad = (value, width) => String(value).padStart(width);
	const lines = [
		'',
		`Response time (ms), ${ITERATIONS} requests per endpoint, seed=${result.seedCount ?? 'n/a'} events`,
		`${'endpoint'.padEnd(10)}${['avg', 'min', 'med', 'p90', 'p95', 'max'].map((k) => pad(k, 10)).join('')}`,
	];
	for (const [name, s] of Object.entries(endpoints)) {
		lines.push(`${name.padEnd(10)}${[s.avg, s.min, s.med, s.p90, s.p95, s.max].map((x) => pad(x, 10)).join('')}`);
	}
	lines.push(`failed request rate: ${result.failedRate}`);
	for (const [metricName, metric] of Object.entries(data.metrics)) {
		for (const [expression, outcome] of Object.entries(metric.thresholds || {})) {
			lines.push(`${outcome.ok ? 'PASS' : 'FAIL'} ${metricName} ${expression}`);
		}
	}
	lines.push('');

	const output = { stdout: lines.join('\n') };
	if (__ENV.RESULT_FILE) {
		output[__ENV.RESULT_FILE] = JSON.stringify(result, null, 2);
	}
	return output;
}
