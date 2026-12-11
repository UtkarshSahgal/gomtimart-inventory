const jwt = require('jsonwebtoken');
const { env } = require('../config/env');
const { ROLES } = require('../config/constants');
const { AppError } = require('../utils/AppError');

function requireAuth(req, res, next) {
  const token = req.cookies?.token;
  if (!token) return next(new AppError(401, 'UNAUTHENTICATED', 'Please log in'));
  try {
    const payload = jwt.verify(token, env().JWT_SECRET, { algorithms: ['HS256'] });
    req.user = { id: payload.sub, role: payload.role, locationCode: payload.loc ?? null };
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

// Who may change stock at a location. AUDITOR is read-only everywhere.
function canActOnLocation(user, locationCode) {
  if (user.role === ROLES.ADMIN || user.role === ROLES.ORDER_DESK) return true;
  if (user.role === ROLES.STORE_MANAGER) return user.locationCode === locationCode;
  return false;
}

function assertCanActOnLocation(user, locationCode) {
  if (!canActOnLocation(user, locationCode)) {
    throw new AppError(403, 'FORBIDDEN', `You cannot change stock at ${locationCode}`);
  }
}

module.exports = { requireAuth, requireRole, canActOnLocation, assertCanActOnLocation };
