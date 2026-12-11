const express = require('express');
const { z } = require('zod');
const { rateLimit } = require('express-rate-limit');
const { validate } = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const controller = require('./auth.controller');

const router = express.Router();

const loginBody = z.object({ email: z.email().max(200), password: z.string().min(1).max(200) });

// Slows down password guessing: 10 failed attempts per IP per 15 minutes.
// Successful logins are not counted, so switching between demo roles never locks a visitor out.
const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  skipSuccessfulRequests: true,
  skip: () => process.env.NODE_ENV === 'test',
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  message: { error: { code: 'TOO_MANY_REQUESTS', message: 'Too many login attempts, try again later' } },
});

router.post('/login', loginLimiter, validate({ body: loginBody }), controller.login);
router.post('/logout', controller.logout);
router.get('/me', requireAuth, controller.me);

module.exports = router;
