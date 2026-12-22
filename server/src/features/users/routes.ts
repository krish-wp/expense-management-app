import { Router } from 'express';
import { requireAuth } from '../../shared/http.js';
import { idempotencyMiddleware } from '../../shared/idempotency.js';
import {
  getUserHandler,
  searchHandler,
  updateMeHandler,
  updateUpiHandler,
} from './controller.js';

export const usersRouter = Router();

usersRouter.use(requireAuth);

usersRouter.get('/search', searchHandler);
usersRouter.patch('/me', idempotencyMiddleware, updateMeHandler);
usersRouter.patch('/me/upi', idempotencyMiddleware, updateUpiHandler);
usersRouter.get('/:id', getUserHandler);
