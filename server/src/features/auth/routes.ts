import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { requireAuth } from '../../shared/http.js';
import {
  changePasswordHandler,
  loginHandler,
  meHandler,
  signupHandler,
} from './controller.js';

export const authRouter = Router();

// const authLimiter = rateLimit({
//   windowMs: 15 * 60 * 1000,
//   max: 5000,
//   message: { error: 'Too many attempts, please try again later' },
//   standardHeaders: true,
//   legacyHeaders: false,
// });

authRouter.post('/signup', signupHandler);
authRouter.post('/login', loginHandler);
authRouter.get('/me', requireAuth, meHandler);
authRouter.patch('/password', requireAuth, changePasswordHandler);
