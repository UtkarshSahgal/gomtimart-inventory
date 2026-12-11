const crypto = require('node:crypto');
const mongoose = require('mongoose');
const { AppError } = require('./AppError');
const { runInTransaction } = require('./transaction');

const idempotencyRecordSchema = new mongoose.Schema({
  key: { type: String, required: true, unique: true },
  scope: { type: String, required: true },
  requestHash: { type: String, required: true },
  status: { type: Number, required: true },
  response: { type: mongoose.Schema.Types.Mixed, required: true },
  createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 }, // keys are remembered for 24h
});

const IdempotencyRecord = mongoose.model('IdempotencyRecord', idempotencyRecordSchema);

const KEY_PATTERN = /^[A-Za-z0-9_.:-]{8,100}$/;

// Every stock-changing POST must carry an Idempotency-Key header.
function requireIdempotencyKey(req, res, next) {
  const key = req.get('Idempotency-Key');
  if (!key || !KEY_PATTERN.test(key)) {
    return next(
      new AppError(
        400,
        'VALIDATION_ERROR',
        'Idempotency-Key header is required (8-100 chars: letters, digits, _ . : -)',
      ),
    );
  }
  req.idempotencyKey = key;
  next();
}

function replay(record, scope, requestHash) {
  if (record.scope !== scope || record.requestHash !== requestHash) {
    throw new AppError(409, 'IDEMPOTENCY_KEY_REUSED', 'This Idempotency-Key was already used for a different request');
  }
  return { status: record.status, body: record.response, replayed: true };
}

/**
 * Runs fn(session) once per Idempotency-Key. fn must return { status, body }.
 * The result is saved in the same transaction as the stock change, so a retry after a
 * timeout gets the stored response instead of changing stock a second time.
 */
async function withIdempotency(req, scope, fn) {
  const key = req.idempotencyKey;
  const requestHash = crypto
    .createHash('sha256')
    .update(JSON.stringify({ user: req.user.id, params: req.params, body: req.valid?.body ?? {} }))
    .digest('hex');

  const existing = await IdempotencyRecord.findOne({ key }).lean();
  if (existing) return replay(existing, scope, requestHash);

  try {
    return await runInTransaction(async (session) => {
      const result = await fn(session);
      const body = JSON.parse(JSON.stringify(result.body)); // store exactly what a replay will send
      await IdempotencyRecord.create([{ key, scope, requestHash, status: result.status, response: body }], { session });
      return { status: result.status, body, replayed: false };
    });
  } catch (err) {
    // Two requests with the same key raced; the other one committed first.
    if (err?.code === 11000 && err.keyPattern?.key) {
      const winner = await IdempotencyRecord.findOne({ key }).lean();
      if (winner) return replay(winner, scope, requestHash);
    }
    throw err;
  }
}

function sendResult(res, { status, body, replayed }) {
  if (replayed) res.set('Idempotent-Replayed', 'true');
  res.status(status).json(body);
}

// Express handler: runs work(req, session) once per Idempotency-Key and sends its body with `status`.
function idempotent(scope, status, work) {
  return async (req, res) => {
    const result = await withIdempotency(req, scope, async (session) => ({ status, body: await work(req, session) }));
    sendResult(res, result);
  };
}

module.exports = { IdempotencyRecord, requireIdempotencyKey, withIdempotency, sendResult, idempotent };
