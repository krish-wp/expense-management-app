const http = require('http');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3001';
const TOKEN = process.env.TOKEN || '';
const CONCURRENT_USERS = parseInt(process.env.CONCURRENT_USERS, 10) || 50;
const DURATION_SECONDS = parseInt(process.env.DURATION_SECONDS, 10) || 30;
const REQUEST_TIMEOUT_MS = parseInt(process.env.REQUEST_TIMEOUT_MS, 10) || 5000;

if (!TOKEN) {
  console.error('ERROR: Set TOKEN env var. Get one by logging in:');
  console.error(`  curl -X POST ${BASE_URL}/auth/login -H 'Content-Type: application/json' -d '{"email":"...","password":"..."}'`);
  process.exit(1);
}

let totalRequests = 0;
let totalLatency = 0;
let maxLatency = 0;
let apiErrors = 0;

function httpRequest(method, path, body, token) {
  return new Promise((resolve) => {
    const start = Date.now();
    const opts = {
      hostname: 'localhost',
      port: 3001,
      path,
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { 'Authorization': `Bearer ${token}` } : {}),
      },
      timeout: REQUEST_TIMEOUT_MS,
    };
    const req = http.request(opts, (res) => {
      let data = '';
      res.on('data', (c) => data += c);
      res.on('end', () => {
        const latency = Date.now() - start;
        totalLatency += latency;
        if (latency > maxLatency) maxLatency = latency;
        totalRequests++;
        if (res.statusCode >= 400) apiErrors++;
        resolve({ status: res.statusCode, body: data, latency });
      });
    });
    req.on('error', () => {
      totalRequests++;
      apiErrors++;
      resolve({ status: 0, body: '', latency: Date.now() - start });
    });
    req.on('timeout', () => {
      req.destroy();
      totalRequests++;
      apiErrors++;
      resolve({ status: 0, body: '', latency: Date.now() - start, timedOut: true });
    });
    if (body) req.write(JSON.stringify(body));
    req.end();
  });
}

async function userCycle(vuId) {
  const endTime = Date.now() + DURATION_SECONDS * 1000;
  let requestCount = 0;

  while (Date.now() < endTime) {
    // Hit balances (read-heavy, DB intensive)
    const bal = await httpRequest('GET', '/balances', null, TOKEN);
    requestCount++;

    // Every 5th request, also hit expenses
    if (requestCount % 5 === 0) {
      await httpRequest('GET', '/expenses?friendshipId=nonexistent&limit=50', null, TOKEN);
    }

    await new Promise((r) => setTimeout(r, 1000));
  }

  console.log(`User ${vuId}: completed ${requestCount} requests`);
}

async function main() {
  console.log(`Starting ${CONCURRENT_USERS} concurrent users for ${DURATION_SECONDS}s...\n`);

  const startTime = Date.now();
  const users = [];

  for (let i = 0; i < CONCURRENT_USERS; i++) {
    users.push(userCycle(i));
  }

  await Promise.all(users);

  const elapsed = (Date.now() - startTime) / 1000;
  const avgLatency = totalRequests > 0 ? totalLatency / totalRequests : 0;

  console.log('\n=== RESULTS ===');
  console.log(`Concurrent users: ${CONCURRENT_USERS}`);
  console.log(`Duration: ${elapsed.toFixed(1)}s`);
  console.log(`Total requests: ${totalRequests}`);
  console.log(`API errors: ${apiErrors}`);
  console.log(`Error rate: ${((apiErrors / totalRequests) * 100).toFixed(2)}%`);
  console.log(`Avg latency: ${avgLatency.toFixed(1)}ms`);
  console.log(`Max latency: ${maxLatency}ms`);
  console.log(`Requests/sec: ${(totalRequests / elapsed).toFixed(1)}`);
}

main().catch((err) => {
  console.error('Fatal error:', err.message);
  process.exit(1);
});
