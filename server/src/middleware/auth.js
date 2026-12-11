const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const { AppError } = require('../utils/AppError');

function requireAuth(req, res, next) {
  const token = req.cookies?.token;
  if (!token) return next(new AppError(401, 'UNAUTHENTICATED', 'Please log in'));
  try {
    const payload = jwt.verify(token, env().JWT_SECRET, { algorithms: ['HS256'] });
    req.user = { id: payload.sub, role: payload.role, patientId: payload.pid ?? null };
    next();
  } catch {
    next(new AppError(401, 'UNAUTHENTICATED', 'Session expired, please log in again'));
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!roles.includes(req.user?.role)) {
      return next(new AppError(403, 'FORBIDDEN', 'You do not have permission for this action'));
    }
    next();
  };
}

const forbidden = (message = 'You do not have permission for this action') => new AppError(403, 'FORBIDDEN', message);

module.exports = { requireAuth, requireRole, forbidden };
