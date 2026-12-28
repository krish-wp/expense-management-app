import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { requireAuth } from '../../shared/http.js';
import { idempotencyMiddleware } from '../../shared/idempotency.js';
import {
  getUserHandler,
  searchHandler,
  updateMeHandler,
  updateUpiHandler,
} from './controller.js';

export const usersRouter = Router();

const searchLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: { error: 'Too many search requests, please try again later' },
  standardHeaders: true,
  legacyHeaders: false,
});

usersRouter.use(requireAuth);

usersRouter.get('/search', searchLimiter, searchHandler);
usersRouter.patch('/me', idempotencyMiddleware, updateMeHandler);
usersRouter.patch('/me/upi', idempotencyMiddleware, updateUpiHandler);
usersRouter.get('/:id', getUserHandler);
