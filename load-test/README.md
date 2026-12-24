# Load Test

Scripts for load testing the YUNO expense-sharing API.

## Files

- `load-test.js` — Node.js load test (no install required, uses built-in `http`)
- `k6-load-test.js` — k6 load test (requires `k6` installed separately)

## Prerequisites

The API server must be running:

```bash
npm run dev:server
```

## Create a test user

```bash
curl -X POST http://localhost:3001/auth/signup \
  -H "Content-Type: application/json" \
  -d '{"name":"Load Test","email":"loadtest@example.com","phone":"9876543210","password":"test-pass-12345"}'

curl -X POST http://localhost:3001/auth/login \
  -H "Content-Type: application/json" \
  -d '{"email":"loadtest@example.com","password":"test-pass-12345"}'
```

## Run Node.js load test

```bash
BASE_URL=http://localhost:3001 \
TOKEN=<your-jwt-token> \
CONCURRENT_USERS=50 \
DURATION_SECONDS=30 \
node load-test.js
```

## Run k6 load test

```bash
BASE_URL=http://localhost:3001 k6 run k6-load-test.js
```

## What it tests

- `GET /balances` — reads the user's balance (hits the database)
- Every 5th request: `GET /expenses?friendshipId=nonexistent&limit=50` (reads expenses)
- Every 10th request (k6 version only): `GET /events` (SSE connection)

## Output

The script prints concurrent users, total requests, error rate, average/max latency, and requests per second.
