import type { Response } from "express";

export function badRequest(res: Response, error: string) {
  res.status(400).json({ error });
}

export function unauthorized(res: Response, error = "Unauthorized") {
  res.status(401).json({ error });
}

export function forbidden(res: Response, error = "Forbidden") {
  res.status(403).json({ error });
}

export function notFound(res: Response, error = "Not found") {
  res.status(404).json({ error });
}

export function conflict(res: Response, error: string) {
  res.status(409).json({ error });
}
