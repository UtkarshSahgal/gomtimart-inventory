# Deets — production readiness of GomtiMart Inventory

What industry standards the app follows, how it behaves under heavy traffic or attack, what stops it from crashing,
and where its limits are. Each claim points to the code or the test that backs it.

---

## 1. Correctness under concurrency (the core of the system)

| Standard | How it's done here | Proof |
|---|---|---|
| **No read-then-write races** | Stock is checked and changed in a single atomic MongoDB operation: `findOneAndUpdate({ sku, location, availableQty: { $gte: qty } }, { $inc: ... })`. If two requests want the last unit, the database lets one match and the other matches nothing → `409`. No Node.js memory check is involved. | `server/src/modules/inventory/inventory.service.js` (`changeStock`); `tests/race.test.js`: 10 parallel orders vs 5 units → exactly 5 × 201, 5 × 409, stock 0 |
| **All-or-nothing writes** | Each stock change, its ledger row, the order/transfer status change and the idempotency record are written in one **multi-document transaction** (`session.withTransaction`). If any line of an order is short, nothing is saved. Write conflicts between transactions are retried automatically by the driver. | `server/src/utils/transaction.js`; test "a short line rejects the whole order… leaves every line untouched" |
| **State changes can't double-apply** | Dispatch, cancel and receive update with a filter on the *current* status (`{ _id, status: 'RESERVED' }`). Two people clicking at the same moment: one wins, the other gets `409`. | test "dispatch and cancel fired at the same time: exactly one wins" |
| **Server-enforced state machine** | Transfers can only move `REQUESTED → IN_TRANSIT → RECEIVED/DISCREPANCY` or `REQUESTED → CANCELLED`. Anything else → `409 INVALID_TRANSITION`. The rules table is frozen at runtime. | `transfer.stateMachine.js`; 36 unit tests |
| **Idempotent write APIs** | Creating orders and transfers, supplier inward, adjustments and transfer receipts need an `Idempotency-Key` header (the same convention Stripe uses). Dispatch and cancel are protected by the status guard above instead: a repeat changes nothing and returns `409`. The result is stored in the **same transaction** as the stock change, under a unique index. A retry returns the stored response with `Idempotent-Replayed: true`; the same key with a different body → `409 IDEMPOTENCY_KEY_REUSED`. Keys expire after 24 h (TTL index). | `server/src/utils/idempotency.js`; tests: replay, key reuse, **5 simultaneous retries with one key → stock added once** |
| **Immutable audit trail** | `StockMovement` rows can only be inserted. Mongoose hooks reject `updateOne/Many`, `findOneAndUpdate/Delete/Replace`, `replaceOne`, `deleteOne/Many`, `bulkWrite`, and re-saving a loaded row. Each row stores actor, time, reference and the balance after the change. | `stockMovement.model.js`; `tests/ledger.model.test.js` tries 11 ways to change a row |
| **Database-level safety net** | `min: 0` and integer validators on quantities; unique `(sku, location)` index so a balance row can't be duplicated. | `inventoryBalance.model.js` |

## 2. Security — handling malicious or careless input

| Threat | Defence |
|---|---|
| **Stolen session via XSS** | JWT lives in an **httpOnly** cookie (JavaScript can't read it), `secure` in production, 8-hour expiry, signed with HS256 and the algorithm pinned on verify. React escapes all rendered text. |
| **CSRF** | Cookie is `SameSite=Lax`, so browsers don't send it on cross-site POSTs. The API only accepts JSON and has no CORS, so other sites can't make credentialed JSON requests. |
| **Password guessing** | Login is limited to **10 failed attempts per IP per 15 minutes** (successful logins do not count, so demo role switching never locks anyone out); the whole API to 300 per 15 minutes. Passwords are hashed with **bcrypt (cost 12)**. |
| **User enumeration** | Wrong password and unknown email return the *same* `401` message, and an unknown email still runs a bcrypt comparison so response times match. |
| **Privilege escalation** | Roles are checked on the server for every route (`requireRole`), plus a per-location check (`assertCanActOnLocation`): a store manager can't touch another store; the auditor can't change anything. Hiding buttons in the UI is only convenience. Tests cover each case with `403`. |
| **NoSQL injection / bad input** | Every request body and query string, and every URL id on a write route, is parsed by a **Zod schema** before use (the one read-only `GET /api/skus/:id` relies on Mongoose's id check, which also returns `400`): strict types, enums for locations/types/statuses, valid ObjectIds, positive integer quantities with upper bounds, max lengths, max 20 lines per order. Objects like `{ "$gt": "" }` are rejected because a string or number is expected. |
| **Oversized or broken requests** | JSON bodies capped at **100 KB** (`413`); malformed JSON → `400 INVALID_JSON`; malformed ids → `400 INVALID_ID`; page size capped at 100. |
| **Information leaks** | In production, 500 errors return a generic message; details go to the server log only. `x-powered-by` is removed. `passwordHash` is `select: false`, so it's never returned. |
| **HTTP hardening** | `helmet`: Content-Security-Policy (`default-src 'self'`), HSTS, `X-Content-Type-Options`, frame protection and more. Verified in a production-mode smoke test. |
| **Secrets** | Only in environment variables; `.env` is git-ignored; `.env.example` has no real values; `JWT_SECRET` must be 32+ characters or the server refuses to start; Render generates it. |
| **Dependencies** | Latest major versions chosen *because* the older ones had critical advisories. `npm audit --omit=dev` reports **0 vulnerabilities** for server and client, and CI fails on any new high-severity one. |

## 3. Heavy traffic

| Concern | How it's handled |
|---|---|
| **Many orders at once on the same SKU** | Correctness doesn't depend on load: the atomic guard means extra requests get a fast `409`, never an oversell. Proven by the race tests and the live concurrency tester. |
| **Query speed as data grows** | Every hot query is indexed: unique `(sku, location)` for stock lookups, `(location, createdAt)` and `(sku, createdAt)` for the ledger and the 30-day sales lookup, status/date indexes on orders and transfers. |
| **Report cost** | The low-stock report is a **single aggregation pipeline** that runs inside MongoDB, instead of pulling rows into Node. |
| **Big responses** | The ledger is paginated (max 100 rows). Order and transfer lists return the newest 100. |
| **Abuse / floods** | Per-IP rate limits return `429` before any database work. `trust proxy` is set, so the limit uses the real client IP behind Render's proxy. |
| **Static files** | The React build is served with content-hashed file names and `Cache-Control: max-age=1 year, immutable`, so repeat visitors download nothing; `index.html` is not cached, so a deploy shows up immediately. |
| **Scaling out** | The API is stateless (the session is in the cookie, all data in MongoDB), so more instances can be added behind a load balancer. The rate-limit counter would then move to a shared store like Redis (see limits). |

## 4. Staying up — what prevents crashes

| Failure | Behaviour |
|---|---|
| **Exception in a route** | Express 5 forwards async errors to one central error handler, which maps known errors to clean 4xx responses and everything else to a logged 500. One bad request can't take the process down. |
| **Bad configuration** | Environment variables are validated with Zod at startup; the server exits with a clear message instead of failing later at random. |
| **Database unreachable at start** | Connection times out after 10 s and the process exits non-zero, so Render restarts it and the health check keeps traffic away. |
| **Deploy or restart** | On `SIGTERM` the server stops taking new connections, finishes in-flight requests, closes MongoDB cleanly, and force-exits after 10 s. |
| **Transient write conflicts** | `withTransaction` retries `TransientTransactionError` automatically. |
| **Health monitoring** | `GET /api/health` is used by Render's health check (excluded from request logs to keep them clean). |
| **Observability** | Structured JSON request logs (pino) with method, path, status and timing; unexpected errors logged with stack traces. |

## 5. Code quality and process

- **Structure:** business-area modules (`routes → validation → controller → service → model`); services own the
  transactions; no business logic in routes.
- **Tests:** 110 automated tests in 9 files against a **real** MongoDB replica set in memory (not mocks), run in
  parallel with an isolated database per worker. Most were written before the code they check and seen failing first.
- **CI:** GitHub Actions runs lint, formatting check, all tests, the client build and a dependency audit on every push.
- **Consistent errors:** one shape, `{ error: { code, message, details? } }`, with stable machine-readable codes
  (`INSUFFICIENT_STOCK`, `INVALID_TRANSITION`, `IDEMPOTENCY_KEY_REUSED`, …).
- **Repeatable setup:** `npm run seed` is idempotent; a one-file Render Blueprint describes the deployment.

## 6. Ready to go live — checklist

- [x] Secrets only in environment variables; strong JWT secret enforced
- [x] HTTPS-only cookie in production; HSTS
- [x] Input validation on every endpoint
- [x] Role and location permissions enforced on the server
- [x] Rate limiting on login and the whole API
- [x] Atomic stock updates + transactions + idempotency
- [x] Append-only audit ledger
- [x] Indexes for every frequent query
- [x] Central error handling; no stack traces leaked
- [x] Health check, graceful shutdown, structured logs
- [x] Automated tests + CI; 0 known production vulnerabilities

## 7. Honest limits, and what a real launch would add

| Limit today | Upgrade path |
|---|---|
| Rate-limit counters are in memory, per instance | Redis store for `express-rate-limit` when running 2+ instances |
| JWT can't be revoked before its 8 h expiry | Short-lived access token + refresh token, or a token-version field checked per request |
| The ledger is protected by application code; someone with direct database credentials could still edit it | Give the app's Atlas user a custom role with insert-only rights on `stockmovements`; enable Atlas auditing |
| Free hosting: Render sleeps when idle; Atlas M0 is shared and small | Paid Render instance (no sleep, more RAM) and an M10+ Atlas cluster with backups |
| No automatic alerts | Ship logs to a log service; uptime monitor on `/api/health`; alerts on 5xx rate |
| `DISCREPANCY` transfers need manual follow-up | A resolution workflow (write off as transit loss, or return to source) |
| No user-management UI | Admin screens for users and SKUs |
