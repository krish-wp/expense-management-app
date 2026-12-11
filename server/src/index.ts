import "dotenv/config";
import cors from "cors";
import express from "express";
import { prisma } from "./prisma.js";
import { authRouter } from "./auth/routes.js";
import { friendshipsRouter, usersRouter } from "./friendships/routes.js";

const app = express();
const port = Number(process.env.PORT) || 3001;

app.use(cors({ origin: process.env.CLIENT_ORIGIN || "http://localhost:5173" }));
app.use(express.json());

app.get("/health", async (_req, res) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ ok: true, db: true });
  } catch {
    res.status(503).json({ ok: false, db: false });
  }
});

app.use("/auth", authRouter);
app.use("/users", usersRouter);
app.use("/friendships", friendshipsRouter);

app.listen(port, () => {
  console.log(`API listening on http://localhost:${port}`);
});
