import http from 'k6/http';
import { check, sleep } from 'k6';
import { Counter } from 'k6/metrics';

const apiErrors = new Counter('api_errors');

export const options = {
  stages: [
    { duration: '30s', target: 30 },
    { duration: '1m', target: 30 },
    { duration: '30s', target: 60 },
    { duration: '1m', target: 60 },
    { duration: '30s', target: 0 },
  ],
  thresholds: {
    http_req_duration: ['p(95)<3000'],
    http_req_failed: ['rate<0.15'],
  },
};

const BASE_URL = __ENV.BASE_URL || 'http://localhost:3001';
const PASSWORD = 'loadtest-pass-12345';

function randomSuffix() {
  return Math.floor(Math.random() * 9000000000) + 1000000000;
}

function signupOrLogin(vuId) {
  const suffix = randomSuffix();
  const email = `k6_${vuId}_${suffix}@example.com`;
  const phone = `9${String(9000000000 + suffix).slice(-9)}`;

  const signup = http.post(`${BASE_URL}/auth/signup`, JSON.stringify({
    name: `K6 User ${vuId}`,
    email,
    phone,
    password: PASSWORD,
  }), { headers: { 'Content-Type': 'application/json' } });

  if (signup.status === 201) {
    return { token: signup.json('token'), userId: signup.json('user.id') };
  }

  const login = http.post(`${BASE_URL}/auth/login`, JSON.stringify({ email, password: PASSWORD }), {
    headers: { 'Content-Type': 'application/json' },
  });
  if (login.status === 200) {
    return { token: login.json('token'), userId: login.json('user.id') };
  }

  return null;
}

export default function () {
  const user = signupOrLogin(__VU);
  if (!user) return;

  // Hit balances (read-heavy, DB intensive)
  const bal = http.get(`${BASE_URL}/balances`, {
    headers: { Authorization: `Bearer ${user.token}` },
  });
  check(bal, { 'balances 200': (r) => r.status === 200 });

  sleep(2);
}

export function teardown() {
  console.log('\n=== RESULTS ===');
  console.log(`API errors: ${apiErrors.count}`);
}
