# Expense Sharing App

One-to-one expense sharing (no groups). See [agents.md](./agents.md).

## Stack

- `client/` — React + Vite + TypeScript + Tailwind
- `server/` — Express + Prisma + PostgreSQL
- `docker-compose.yml` — Postgres

## Setup

1. Start Docker Desktop, then:

```bash
docker compose up -d
```

2. Server:

```bash
cd server
cp .env.example .env   # already present for local dev
npm install
npx prisma migrate dev --name init
npm run dev
```

3. Client (new terminal):

```bash
cd client
npm install
npm run dev
```

- App: http://localhost:5173  
- API health: http://localhost:3001/health  

Client proxies `/api/*` → `http://localhost:3001/*`.
