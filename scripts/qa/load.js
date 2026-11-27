import http from 'k6/http';
import { check, sleep } from 'k6';
import exec from 'k6/execution';

const base = 'http://host.docker.internal:3001/api';
const sessions = JSON.parse(__ENV.EVENTRENT_K6_SESSIONS);
const stages = [1, 10, 25, 50].flatMap((target) => [
  { target, duration: '8s' },
  { target, duration: '25s' },
]);

export const options = {
  stages: [...stages, { target: 0, duration: '10s' }],
  summaryTrendStats: ['avg', 'med', 'p(90)', 'p(95)', 'p(99)', 'max'],
  thresholds: {
    http_req_failed: ['rate<0.01'],
    checks: ['rate>0.99'],
    'http_req_duration{name:dashboard}': ['p(95)<3000'],
    'http_req_duration{name:equipment}': ['p(95)<3000'],
    'http_req_duration{name:availability}': ['p(95)<3000'],
    'http_req_duration{name:reservations}': ['p(95)<3000'],
    'http_req_duration{name:customers}': ['p(95)<3000'],
    'http_req_duration{name:incidents}': ['p(95)<3000'],
    'http_req_duration{name:charges}': ['p(95)<3000'],
    'http_req_duration{name:maintenance}': ['p(95)<3000'],
  },
};

export function setup() {
  if (http.get(base + '/health', { timeout: '5s' }).status !== 200)
    exec.test.abort('API local indisponível a partir do k6');
}

export default function run() {
  const { token, equipmentId } =
    sessions[(exec.vu.idInTest - 1) % sessions.length];
  const now = Date.now();
  const start = encodeURIComponent(new Date(now + 86_400_000).toISOString());
  const end = encodeURIComponent(new Date(now + 90_000_000).toISOString());
  const paths = {
    dashboard: '/dashboard',
    equipment: '/equipment',
    availability: `/equipment/${equipmentId}/availability?start=${start}&end=${end}`,
    reservations: '/reservations',
    customers: '/clients',
    incidents: '/incidents',
    charges: '/additional-charges',
    maintenance: '/maintenance',
  };
  for (const [name, path] of Object.entries(paths)) {
    const response = http.get(base + path, {
      headers: { Authorization: 'Bearer ' + token },
      tags: { name },
      timeout: '10s',
    });
    check(response, { [name + ' HTTP 200']: (res) => res.status === 200 });
    sleep(0.2);
  }
  sleep(0.8);
}
