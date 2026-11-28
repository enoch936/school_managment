import http from 'k6/http';
import { check, sleep } from 'k6';

const profiles = {
  smoke: [
    { duration: '30s', target: 5 },
    { duration: '30s', target: 0 },
  ],
  ramp: [
    { duration: '30s', target: 50 },
    { duration: '1m', target: 200 },
    { duration: '2m', target: 500 },
    { duration: '1m', target: 1000 },
    { duration: '30s', target: 0 },
  ],
};

const profileName = __ENV.LOAD_TEST_PROFILE || 'ramp';
if (!profiles[profileName]) {
  throw new Error(`Unknown LOAD_TEST_PROFILE: ${profileName}`);
}

export const options = {
  scenarios: {
    [profileName]: {
      executor: 'ramping-vus',
      startVUs: 0,
      stages: profiles[profileName],
      gracefulRampDown: '30s',
    },
  },
  summaryTrendStats: ['min', 'med', 'avg', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    'http_req_duration{expected_response:true}': ['p(95)<300', 'p(99)<800'],
    http_req_failed: ['rate<0.01'],
    checks: ['rate==1'],
  },
};

http.setResponseCallback(http.expectedStatuses({ min: 200, max: 399 }));

const BASE_URL = (__ENV.API_BASE_URL || 'http://localhost:4000/api/v1').replace(/\/+$/, '');
const apiToken = __ENV.API_TOKEN || __ENV.SMS_API_TOKEN || '';
const headers = { Accept: 'application/json' };
if (apiToken) {
  headers.Authorization = `Bearer ${apiToken}`;
}

export default function () {
  const health = http.get(`${BASE_URL}/monitoring/health`, { headers });
  check(health, { 'monitoring health is 200': (r) => r.status === 200 });

  if (apiToken) {
    const students = http.get(`${BASE_URL}/students?page=1&pageSize=20`, { headers });
    check(students, { 'student list is 200': (r) => r.status === 200 });
  }

  sleep(1);
}

export function handleSummary(data) {
  const duration = data.metrics['http_req_duration']?.values ?? {};
  const failed = data.metrics['http_req_failed']?.values ?? {};
  const checks = data.metrics['checks']?.values ?? {};
  const requests = data.metrics['http_reqs']?.values ?? {};

  return {
    stdout: `${JSON.stringify(
      {
        requests: requests.count ?? null,
        p95Ms: duration['p(95)'] ?? null,
        p99Ms: duration['p(99)'] ?? null,
        errorRate: failed.rate ?? null,
        checkRate: checks.rate ?? null,
      },
      null,
      2,
    )}\n`,
  };
}
