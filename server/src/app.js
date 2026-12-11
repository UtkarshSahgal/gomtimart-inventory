const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const pinoHttp = require('pino-http');
const { rateLimit } = require('express-rate-limit');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { requireAuth } = require('./middleware/auth');
const { sameOrigin } = require('./middleware/sameOrigin');
const authRoutes = require('./modules/auth/auth.routes');
const doctorRoutes = require('./modules/doctors/doctor.routes');
const slotRoutes = require('./modules/slots/slot.routes');
const patientRoutes = require('./modules/patients/patient.routes');
const appointmentRoutes = require('./modules/appointments/appointment.routes');
const recordRoutes = require('./modules/records/record.routes');
const paymentRoutes = require('./modules/payments/payment.routes');
const profileRoutes = require('./modules/profile/profile.routes');

function createApp() {
  const app = express();
  const isTest = process.env.NODE_ENV === 'test';

  app.disable('x-powered-by');
  app.set('trust proxy', 1); // Render sits behind one proxy; needed for correct client IPs in rate limiting
  app.use(helmet());
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use(pinoHttp({ enabled: !isTest, autoLogging: { ignore: (req) => req.url === '/api/health' } }));

  if (!isTest) {
    app.use(
      '/api',
      rateLimit({ windowMs: 15 * 60 * 1000, limit: 300, standardHeaders: 'draft-8', legacyHeaders: false }),
    );
  }

  app.use('/api', sameOrigin);
  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  app.use('/api/auth', authRoutes);
  app.use('/api/doctors', requireAuth, doctorRoutes);
  app.use('/api/slots', requireAuth, slotRoutes);
  app.use('/api/patients', requireAuth, patientRoutes);
  app.use('/api/appointments', requireAuth, appointmentRoutes);
  app.use('/api/records', requireAuth, recordRoutes);
  app.use('/api/payments', requireAuth, paymentRoutes);
  app.use('/api/profile', requireAuth, profileRoutes);
  app.use('/api', notFound);

  // In production the React build is served by this same server.
  const clientDist = path.join(__dirname, '..', '..', 'client', 'dist');
  if (fs.existsSync(clientDist)) {
    // Vite puts a content hash in every asset file name, so those can be cached forever; index.html must not be.
    app.use('/assets', express.static(path.join(clientDist, 'assets'), { maxAge: '1y', immutable: true }));
    app.use(express.static(clientDist, { index: false }));
    app.get('/{*splat}', (req, res) => res.sendFile(path.join(clientDist, 'index.html')));
  }

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
