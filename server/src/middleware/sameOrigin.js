const { AppError } = require('../utils/AppError');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// CSRF defence on top of the SameSite=Lax cookie: browsers always send Origin on a cross-site POST,
// so a write whose Origin is another website is refused. Requests without Origin (curl, server-to-server)
// carry no browser cookie by accident and pass.
function sameOrigin(req, res, next) {
  const origin = req.get('Origin');
  if (SAFE_METHODS.has(req.method) || !origin) return next();
  let host;
  try {
    host = new URL(origin).host;
  } catch {
    host = null;
  }
  if (host !== req.get('Host')) {
    return next(new AppError(403, 'CROSS_SITE_REQUEST', 'Requests from other websites are not allowed'));
  }
  next();
}

module.exports = { sameOrigin };
