import { rateLimit } from "express-rate-limit";

// Rate limiter for mutation endpoints (friendship, expense, settlement,
// invitation creation). Lower threshold than auth since mutations are less
// sensitive but still need protection against spam/abuse.
export const mutationLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 30,
  message: { error: "Too many requests, please try again later" },
  standardHeaders: true,
  legacyHeaders: false,
});
