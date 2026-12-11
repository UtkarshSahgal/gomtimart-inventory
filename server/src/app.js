const path = require('node:path');
const fs = require('node:fs');
const express = require('express');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const pinoHttp = require('pino-http');
const { rateLimit } = require('express-rate-limit');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { requireAuth } = require('./middleware/auth');
const authRoutes = require('./modules/auth/auth.routes');
const skuRoutes = require('./modules/skus/sku.routes');
const locationRoutes = require('./modules/locations/location.routes');
const inventoryRoutes = require('./modules/inventory/inventory.routes');
const orderRoutes = require('./modules/orders/order.routes');
const transferRoutes = require('./modules/transfers/transfer.routes');
const ledgerRoutes = require('./modules/ledger/ledger.routes');
const reportRoutes = require('./modules/reports/report.routes');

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

  app.get('/api/health', (req, res) => res.json({ status: 'ok' }));
  app.use('/api/auth', authRoutes);
  app.use('/api/skus', requireAuth, skuRoutes);
  app.use('/api/locations', requireAuth, locationRoutes);
  app.use('/api/inventory', requireAuth, inventoryRoutes);
  app.use('/api/orders', requireAuth, orderRoutes);
  app.use('/api/transfers', requireAuth, transferRoutes);
  app.use('/api/ledger', requireAuth, ledgerRoutes);
  app.use('/api/reports', requireAuth, reportRoutes);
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
