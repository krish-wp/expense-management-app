import test from "node:test";
import assert from "node:assert/strict";
import { errorHandler } from "../src/shared/errors.js";
import { Prisma } from "@prisma/client";

// Minimal Express Response mock.
function mockResponse() {
  const headers: Record<string, string> = {};
  let statusCode = 200;
  let body: unknown = null;
  const res = {
    setHeader(name: string, value: string) {
      headers[name] = value;
      return this;
    },
    status(code: number) {
      statusCode = code;
      return this;
    },
    json(data: unknown) {
      body = data;
      return this;
    },
    get headers() {
      return headers;
    },
    get statusCode() {
      return statusCode;
    },
    get body() {
      return body;
    },
    headersSent: false,
  } as unknown;
  return res;
}

test("errorHandler: P2002 unique constraint -> 409", (t) => {
  t.after(() => { /* noop */ });
  const err = new Prisma.PrismaClientKnownRequestError("Unique constraint", {
    code: "P2002",
    clientVersion: "6.0.0",
  });
  const res = mockResponse() as { statusCode: number; body: unknown; headers: Record<string, string>; headersSent: boolean };
  errorHandler(err, {} as any, res, () => {});
  assert.equal(res.statusCode, 409);
  assert.equal((res.body as { error: string }).error, "A record with that value already exists");
});

test("errorHandler: transient DB error P1001 -> 503 with Retry-After", (t) => {
  t.after(() => { /* noop */ });
  const err = new Prisma.PrismaClientKnownRequestError("Can't reach database", {
    code: "P1001",
    clientVersion: "6.0.0",
  });
  const res = mockResponse() as { statusCode: number; body: unknown; headers: Record<string, string>; headersSent: boolean };
  errorHandler(err, {} as any, res, () => {});
  assert.equal(res.statusCode, 503);
  assert.equal(res.headers["Retry-After"], "5");
  assert.equal((res.body as { error: string }).error, "Database is temporarily unavailable. Please try again.");
});

test("errorHandler: unknown error -> 500, no raw error leakage", (t) => {
  t.after(() => { /* noop */ });
  const err = new Error("Something unexpected");
  const res = mockResponse() as { statusCode: number; body: unknown; headersSent: boolean };
  errorHandler(err, {} as any, res, () => {});
  assert.equal(res.statusCode, 500);
  assert.equal((res.body as { error: string }).error, "Internal server error");
  // Raw error message must not appear in response body.
  assert.equal(JSON.stringify(res.body).includes("Something unexpected"), false);
});

test("errorHandler: network error ECONNREFUSED -> 503", (t) => {
  t.after(() => { /* noop */ });
  const err: any = new Error("connect ECONNREFUSED");
  err.code = "ECONNREFUSED";
  const res = mockResponse() as { statusCode: number; body: unknown; headers: Record<string, string>; headersSent: boolean };
  errorHandler(err, {} as any, res, () => {});
  assert.equal(res.statusCode, 503);
  assert.equal(res.headers["Retry-After"], "5");
});

test("errorHandler: SyntaxError in body -> 400", (t) => {
  t.after(() => { /* noop */ });
  const err: any = new SyntaxError("Unexpected token");
  err.body = true;
  const res = mockResponse() as { statusCode: number; body: unknown; headersSent: boolean };
  errorHandler(err, {} as any, res, () => {});
  assert.equal(res.statusCode, 400);
  assert.equal((res.body as { error: string }).error, "Invalid JSON request body");
});
