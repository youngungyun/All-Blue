// 수거 기록 API(목록, 요약, 추이, 히트맵) 응답 속도 측정. 사용자 1명이 같은 요청을 여러 번 보내 평균·최대 응답 시간을 잰다.
//
// 직접 실행하기보다 래퍼(run-collections.sh / run-collections.ps1)로 실행한다. 래퍼가 시드 데이터를 넣고
// 결과 파일 경로를 넘겨 준다. 자세한 내용은 README.md의 "부하 테스트 (k6)" 절 참고. 결과는 k6/collections/results/ 에 저장된다.
//
// 상세 조회(/api/collections/{id})는 매번 S3를 호출해 응답 시간이 네트워크에 좌우되므로 측정하지 않는다.
//
// 측정 대상:
//   list           첫 페이지 (기본 정렬 DESC)
//   list_filtered  최근 7일 + 종 필터 첫 페이지
//   list_deep      DEEP_PAGES 페이지 뒤의 커서로 조회 (keyset이라 깊이와 상관없이 빨라야 한다)
//   summary        오늘·이번 주 요약
//   trend_7d       최근 7일 추이
//   trend_30d      최근 30일 추이 (가장 넓은 범위)
//   heatmap_30d    최근 30일 히트맵 (trend와 같은 쿼리, 응답이 가장 크다)
//
// trend_30d·heatmap_30d는 시드 기간(래퍼의 SEED_DAYS, 기본 30일)이 30일이면 시드 전체를 읽는다.
// 범위 조건과 인덱스의 효과를 보려면 SEED_DAYS=90처럼 30일보다 길게 시드한다.
//
// 환경 변수(-e KEY=VALUE):
//   BASE_URL     대상 서버 (기본 http://localhost:8080)
//   ITERATIONS   엔드포인트별 측정 횟수 (기본 100)
//   WARMUP       측정에서 제외할 예열 요청 횟수 (기본 10)
//   PAGE_SIZE    목록 한 페이지 크기 (기본 20)
//   DEEP_PAGES   list_deep의 커서를 얻기 위해 넘길 페이지 수 (기본 100)
//   RESULT_FILE  요약 JSON을 쓸 경로. 없으면 파일을 만들지 않는다.
//   SEED_COUNT   결과 JSON에 기록할 시드 건수 (래퍼가 넘김)
import http from 'k6/http';
import { check, fail } from 'k6';

const BASE_URL = __ENV.BASE_URL || 'http://localhost:8080';
const ITERATIONS = parseInt(__ENV.ITERATIONS || '100', 10);
const WARMUP = parseInt(__ENV.WARMUP || '10', 10);
const PAGE_SIZE = parseInt(__ENV.PAGE_SIZE || '20', 10);
const DEEP_PAGES = parseInt(__ENV.DEEP_PAGES || '100', 10);

const ENDPOINT_NAMES = ['list', 'list_filtered', 'list_deep', 'summary', 'trend_7d', 'trend_30d', 'heatmap_30d'];

const durationThresholds = {
	list: 'p(95)<1000',
	list_filtered: 'p(95)<1000',
	list_deep: 'p(95)<1000',
	summary: 'p(95)<1000',
	trend_7d: 'p(95)<1000',
	trend_30d: 'p(95)<1000',
	heatmap_30d: 'p(95)<1000',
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

function listPath(params) {
	const query = Object.entries({ limit: PAGE_SIZE, ...params })
		.map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
		.join('&');
	return `/api/collections?${query}`;
}

/**
 * 첫 페이지부터 next_cursor를 따라 DEEP_PAGES 페이지를 넘긴 뒤의 커서를 돌려준다.
 * 데이터가 모자라 중간에 끝나면 마지막으로 받은 커서를 쓴다.
 */
function findDeepCursor() {
	let cursor = null;
	for (let page = 0; page < DEEP_PAGES; page++) {
		const path = cursor ? listPath({ cursor }) : listPath({});
		const res = http.get(`${BASE_URL}${path}`, { tags: { endpoint: 'setup' } });
		if (res.status !== 200) {
			fail(`Paging failed: GET ${path} -> ${res.status}`);
		}
		const next = res.json('next_cursor');
		if (!next) {
			break;
		}
		cursor = next;
	}
	return cursor;
}

export function setup() {
	// 최근 7일 범위는 시작 시각에 한 번 정해 측정 내내 같은 조건으로 조회한다.
	const now = new Date();
	const from = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
	const paths = {
		list: listPath({}),
		list_filtered: listPath({ species: 'STARFISH', from: from.toISOString(), to: now.toISOString() }),
		summary: '/api/collections/summary',
		trend_7d: '/api/collections/trend?range=7d',
		trend_30d: '/api/collections/trend?range=30d',
		heatmap_30d: '/api/collections/heatmap?range=30d',
	};

	const deepCursor = findDeepCursor();
	if (!deepCursor) {
		fail('No next_cursor on the first page. Seed more rows than PAGE_SIZE.');
	}
	paths.list_deep = listPath({ cursor: deepCursor });

	// 서버가 떠 있는지 확인하고, JIT·커넥션 풀·캐시 예열을 위해 측정에서 제외할 요청을 먼저 보낸다.
	for (let i = 0; i < WARMUP; i++) {
		for (const path of Object.values(paths)) {
			const res = http.get(`${BASE_URL}${path}`, { tags: { endpoint: 'warmup' } });
			if (i === 0 && res.status !== 200) {
				fail(`Warm-up failed: GET ${path} -> ${res.status}. Is the server running at ${BASE_URL}?`);
			}
		}
	}
	return { paths };
}

export default function (data) {
	for (const name of ENDPOINT_NAMES) {
		const res = http.get(`${BASE_URL}${data.paths[name]}`, { tags: { endpoint: name } });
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

	const result = {
		finishedAt: new Date().toISOString(),
		baseUrl: BASE_URL,
		seedCount: __ENV.SEED_COUNT ? parseInt(__ENV.SEED_COUNT, 10) : null,
		iterations: ITERATIONS,
		pageSize: PAGE_SIZE,
		deepPages: DEEP_PAGES,
		failedRate: data.metrics.http_req_failed ? round(data.metrics.http_req_failed.values.rate) : null,
		endpoints,
	};

	const pad = (value, width) => String(value).padStart(width);
	const lines = [
		'',
		`Response time (ms), ${ITERATIONS} requests per endpoint, seed=${result.seedCount ?? 'n/a'} rows, `
			+ `page size=${PAGE_SIZE}, deep pages=${DEEP_PAGES}`,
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
