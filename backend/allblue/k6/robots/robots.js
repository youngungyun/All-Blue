// 로봇 상태 리플레이 API 응답 속도 측정. 사용자 1명이 같은 요청을 여러 번 보내 평균·최대 응답 시간을 잰다.
//
// 직접 실행하기보다 래퍼(run-robots.sh / run-robots.ps1)로 실행한다. 래퍼가 시드 데이터를 넣고
// 결과 파일 경로를 넘겨 준다. 자세한 내용은 README.md의 "부하 테스트 (k6)" 절 참고. 결과는 k6/robots/results/ 에 저장된다.
//
// 측정 대상:
//   replay  최근 1시간 로봇 상태 (0.5초 주기면 표본 7,200개, 응답 약 1MB)
//
// 환경 변수(-e KEY=VALUE):
//   BASE_URL     대상 서버 (기본 http://localhost:8080)
//   ITERATIONS   측정 횟수 (기본 100)
//   WARMUP       측정에서 제외할 예열 요청 횟수 (기본 10)
//   RESULT_FILE  요약 JSON을 쓸 경로. 없으면 파일을 만들지 않는다.
//   SEED_COUNT   결과 JSON에 기록할 시드 행 수 (래퍼가 넘김)
//   SEED_HOURS   결과 JSON에 기록할 시드 시간 (래퍼가 넘김)
import http from 'k6/http';
import { check, fail } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const ITERATIONS = parseInt(__ENV.ITERATIONS || '100', 10);
const WARMUP = parseInt(__ENV.WARMUP || '10', 10);

const ENDPOINT_NAMES = ['replay'];

const durationThresholds = {
	replay: 'p(95)<1000',
};

const thresholds = { http_req_failed: ['rate<0.01'] };
for (const name of ENDPOINT_NAMES) {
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

const PATHS = {
	replay: '/api/robots/replay',
};

export function setup() {
	// 서버가 떠 있는지 확인하고, JIT·커넥션 풀·캐시 예열을 위해 측정에서 제외할 요청을 먼저 보낸다.
	let first = null;
	for (let i = 0; i < WARMUP; i++) {
		const res = http.get(`${BASE_URL}${PATHS.replay}`, { tags: { endpoint: 'warmup' } });
		if (i === 0) {
			if (res.status !== 200) {
				fail(`Warm-up failed: GET ${PATHS.replay} -> ${res.status}. Is the server running at ${BASE_URL}?`);
			}
			first = res;
		}
	}
	// 응답 시간은 표본 수와 응답 크기에 좌우되므로 측정 조건으로 함께 남긴다.
	const sampleCount = WARMUP > 0 ? first.json('samples').length : null;
	const responseBytes = WARMUP > 0 ? first.body.length : null;
	if (sampleCount === 0) {
		fail('Replay returned no samples. Seed robot_states first.');
	}
	return { sampleCount, responseBytes };
}

export default function () {
	for (const name of ENDPOINT_NAMES) {
		const res = http.get(`${BASE_URL}${PATHS[name]}`, { tags: { endpoint: name } });
		check(res, { [`${name} status is 200`]: (r) => r.status === 200 });
	}
}

function round(value) {
	return Math.round(value * 100) / 100;
}

export function handleSummary(data) {
	const endpoints = {};
	for (const name of ENDPOINT_NAMES) {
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

	const setupData = data.setup_data || {};
	const result = {
		finishedAt: new Date().toISOString(),
		baseUrl: BASE_URL,
		seedCount: __ENV.SEED_COUNT ? parseInt(__ENV.SEED_COUNT, 10) : null,
		seedHours: __ENV.SEED_HOURS ? parseInt(__ENV.SEED_HOURS, 10) : null,
		iterations: ITERATIONS,
		sampleCount: setupData.sampleCount ?? null,
		responseBytes: setupData.responseBytes ?? null,
		failedRate: data.metrics.http_req_failed ? round(data.metrics.http_req_failed.values.rate) : null,
		endpoints,
	};

	const pad = (value, width) => String(value).padStart(width);
	const lines = [
		'',
		`Response time (ms), ${ITERATIONS} requests, seed=${result.seedCount ?? 'n/a'} rows `
			+ `(${result.seedHours ?? 'n/a'}h), samples=${result.sampleCount ?? 'n/a'}, `
			+ `response=${result.responseBytes ?? 'n/a'} bytes`,
		`${'endpoint'.padEnd(15)}${['avg', 'min', 'med', 'p90', 'p95', 'max'].map((k) => pad(k, 10)).join('')}`,
	];
	for (const [name, s] of Object.entries(endpoints)) {
		lines.push(`${name.padEnd(15)}${[s.avg, s.min, s.med, s.p90, s.p95, s.max].map((x) => pad(x, 10)).join('')}`);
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
