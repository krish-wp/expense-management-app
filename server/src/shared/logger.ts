type LogLevel = "debug" | "info" | "warn" | "error";

const LEVELS: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const MIN_LEVEL = process.env.LOG_LEVEL ?? "info";

/**
 * Minimal structured logger. Emits one JSON object per line to stderr
 * (stdout may be redirected/captured in production). No external
 * dependencies — keeps the dependency surface small per project
 * constraints.
 *
 * Example output:
 *   {"level":"info","msg":"API listening","port":3001,"pid":12345,"time":"2026-12-24T23:00:00.000Z"}
 */
export function createLogger(name: string) {
  return {
    debug: (msg: string, meta?: Record<string, unknown>) =>
      log("debug", name, msg, meta),
    info: (msg: string, meta?: Record<string, unknown>) =>
      log("info", name, msg, meta),
    warn: (msg: string, meta?: Record<string, unknown>) =>
      log("warn", name, msg, meta),
    error: (msg: string, meta?: Record<string, unknown>) =>
      log("error", name, msg, meta),
  };
}

function log(level: LogLevel, name: string, msg: string, meta?: Record<string, unknown>) {
  if (LEVELS[level] < LEVELS[MIN_LEVEL as LogLevel]) return;

  const entry: Record<string, unknown> = {
    level,
    msg,
    logger: name,
    pid: process.pid,
    time: new Date().toISOString(),
    ...meta,
  };

  process.stderr.write(JSON.stringify(entry) + "\n");
}
