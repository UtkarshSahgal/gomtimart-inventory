# Deets — production readiness of Gomti Care

What industry standards the app follows, how it behaves under heavy traffic or attack, what stops it from crashing,
and where its limits are. Each claim points to the code or the test that backs it.

---

## 1. Correctness under concurrency (the core of the system)

| Standard | How it's done here | Proof |
|---|---|---|
| **No read-then-write races** | A slot is claimed in a single atomic MongoDB operation: `findOneAndUpdate({ _id, isBooked: false, startsAt: { $gt: now } }, { isBooked: true })`. If two requests want the same slot, the database lets one match and the other matches nothing → `409 SLOT_TAKEN`. No Node.js memory check is involved. | `server/src/modules/appointments/appointment.service.js` (`book`); `tests/race.test.js`: 10 parallel bookings → exactly 1 × 201, 9 × 409 |
| **A second, independent safety net** | A **unique partial index** on `appointments.slot` where `active: true` means the database itself refuses a second live appointment for one slot, even if a code path skipped the guard above. Cancelled and no-show appointments are inactive, so the slot can be booked again. | `appointment.model.js`; race test "the database itself refuses a second live appointment for one slot" |
| **All-or-nothing writes** | Claiming the slot, creating the appointment and storing the idempotency record happen in one **multi-document transaction** (`session.withTransaction`). Writing notes and completing the visit are also one transaction. Write conflicts are retried automatically by the driver. | `server/src/utils/transaction.js` |
| **State changes can't double-apply** | Arrive, no-show, cancel and complete update with a filter on the *current* status. Two people clicking at the same moment: one wins, the other gets `409`. | `appointments.test.js` |
| **Server-enforced state machine** | Appointments can only move `BOOKED → ARRIVED → COMPLETED` or `BOOKED → CANCELLED / NO_SHOW`. Anything else → `409 INVALID_TRANSITION`. The rules table is frozen at runtime and checked with `Object.hasOwn`, so input like `'__proto__'` can't slip through. | `appointment.stateMachine.js`; `appointmentStateMachine.test.js` |
| **Idempotent write APIs** | Booking, writing notes and adding a correction need an `Idempotency-Key` header (the same convention Stripe uses). The result is stored in the **same transaction** as the change, under a unique index. A retry returns the stored response with `Idempotent-Replayed: true`; the same key with a different body → `409 IDEMPOTENCY_KEY_REUSED`. Keys expire after 24 h (TTL index). | `server/src/utils/idempotency.js`; replay tests |
| **Immutable medical records** | `VisitRecord` rows can only be inserted. Mongoose hooks reject `updateOne/Many`, `findOneAndUpdate/Delete/Replace`, `replaceOne`, `deleteOne/Many`, `bulkWrite` and re-saving a loaded record. A mistake is fixed by a new record with `isCorrection: true` that points at the original; only the doctor who wrote the original may add one. One original record per appointment is enforced by a unique partial index. | `visitRecord.model.js`; `tests/visitRecord.model.test.js` tries 12 ways to change a record |

## 2. Security and privacy — handling malicious or careless input

| Threat | Defence |
|---|---|
| **Reading someone else's medical record** | Checked on the server for every request (`assertCanRead`): a patient may read only their own file (the patient id comes from the signed token, not the URL); a doctor only patients with a booked, arrived or completed appointment with them (a cancelled or no-show booking does not count, so booking and cancelling cannot open a file); the receptionist gets `403`. The slot list never says *who* booked a slot. Tests cover each case. |
| **Booking or cancelling for someone else** | A patient's booking always uses the patient id from their token, whatever the request body says. A patient can cancel only their own appointment. Only the treating doctor can write notes for a visit. |
| **Stolen session via XSS** | JWT lives in an **httpOnly** cookie (JavaScript can't read it), `secure` in production, 8-hour expiry, signed with HS256 and the algorithm pinned on verify. React escapes all rendered text. |
| **CSRF** | Cookie is `SameSite=Lax`, so browsers don't send it on cross-site POSTs. The API only accepts JSON and has no CORS, so other sites can't make credentialed JSON requests. |
| **Password guessing** | Login is limited to **10 failed attempts per IP per 15 minutes** (successful logins do not count, so demo role switching never locks anyone out); the whole API to 300 per 15 minutes. Passwords are hashed with **bcrypt (cost 12)**. |
| **User enumeration** | Wrong password and unknown email return the *same* `401` message, and an unknown email still runs a bcrypt comparison so response times match. |
| **Privilege escalation** | Roles are checked on the server for every route (`requireRole`). Hiding buttons in the UI is only convenience. Tests cover each case with `403`. |
| **NoSQL injection / bad input** | Every request body, query string and URL id is parsed by a **Zod schema** before use: strict types, enums for statuses, valid ObjectIds, real calendar dates (`2026-02-30` is refused), max lengths. Objects like `{ "$gt": "" }` are rejected because a string is expected. |
| **Oversized or broken requests** | JSON bodies capped at **100 KB** (`413`); malformed JSON → `400 INVALID_JSON`; malformed ids → `400 VALIDATION_ERROR`. |
| **Information leaks** | In production, 500 errors return a generic message; details go to the server log only. `x-powered-by` is removed. `passwordHash` is `select: false`, so it's never returned. |
| **HTTP hardening** | `helmet`: Content-Security-Policy (`default-src 'self'`), HSTS, `X-Content-Type-Options`, frame protection and more. |
| **Secrets** | Only in environment variables; `.env` is git-ignored; `.env.example` has no real values; `JWT_SECRET` must be 32+ characters or the server refuses to start; Render generates it. |
| **Dependencies** | `npm audit --omit=dev` reports **0 vulnerabilities** for server and client, and CI fails on any new high-severity one. |

## 3. Heavy traffic

| Concern | How it's handled |
|---|---|
| **Many people booking the same slot** | Correctness doesn't depend on load: the atomic guard means extra requests get a fast `409`, never a double booking. Proven by the race test and the in-app double-booking test. |
| **Query speed as data grows** | Every hot query is indexed: unique `(doctor, startsAt)` for slots, `(doctor, startsAt)` and `(patient, startsAt)` on appointments, `(patient, createdAt)` on visit records. |
| **Slot generation** | Slots for the next 14 days are created at server start with idempotent upserts, so restarts and several instances never create duplicates (the unique index guarantees it). |
| **Big responses** | A day's slot list is at most 20 rows per doctor; appointment lists are filtered by date and capped at 300 rows. |
| **Abuse / floods** | Per-IP rate limits return `429` before any database work. `trust proxy` is set, so the limit uses the real client IP behind Render's proxy. |
| **Static files** | The React build is served with content-hashed file names and `Cache-Control: max-age=1 year, immutable`; `index.html` is not cached, so a deploy shows up immediately. |
| **Scaling out** | The API is stateless (the session is in the cookie, all data in MongoDB), so more instances can be added behind a load balancer. The rate-limit counter would then move to a shared store like Redis (see limits). |

## 4. Staying up — what prevents crashes

| Failure | Behaviour |
|---|---|
| **Exception in a route** | Express 5 forwards async errors to one central error handler, which maps known errors to clean 4xx responses and everything else to a logged 500. One bad request can't take the process down. |
| **Bad configuration** | Environment variables are validated with Zod at startup; the server exits with a clear message instead of failing later at random. |
| **Database unreachable at start** | Connection times out after 10 s and the process exits non-zero, so Render restarts it and the health check keeps traffic away. |
| **Deploy or restart** | On `SIGTERM` the server stops taking new connections, finishes in-flight requests, closes MongoDB cleanly, and force-exits after 10 s. |
| **Transient write conflicts** | `withTransaction` retries `TransientTransactionError` automatically. |
| **Health monitoring** | `GET /api/health` is used by Render's health check (excluded from request logs). |
| **Observability** | Structured JSON request logs (pino) with method, path, status and timing; unexpected errors logged with stack traces. |

## 5. Code quality and process

- **Structure:** business-area modules (`routes → validation → controller → service → model`); services own the
  transactions; no business logic in routes.
- **Tests:** 77 server tests in 7 files against a **real** MongoDB replica set in memory (not mocks), run in parallel
  with an isolated database per worker, plus 12 client tests for the help assistant.
- **CI:** GitHub Actions runs lint, formatting check, all tests, the client build and a dependency audit on every push.
- **Consistent errors:** one shape, `{ error: { code, message, details? } }`, with stable machine-readable codes
  (`SLOT_TAKEN`, `SLOT_IN_PAST`, `INVALID_TRANSITION`, `IDEMPOTENCY_KEY_REUSED`, …).
- **Repeatable setup:** `npm run seed` is idempotent; a one-file Render Blueprint describes the deployment.

## 6. Ready to go live — checklist

- [x] Secrets only in environment variables; strong JWT secret enforced
- [x] HTTPS-only cookie in production; HSTS
- [x] Input validation on every endpoint
- [x] Role and per-patient record access enforced on the server
- [x] Rate limiting on login and the whole API
- [x] Atomic slot claim + unique index + transactions + idempotency
- [x] Append-only medical records with linked corrections
- [x] Indexes for every frequent query
- [x] Central error handling; no stack traces leaked
- [x] Health check, graceful shutdown, structured logs
- [x] Automated tests + CI; 0 known production vulnerabilities

## 7. Honest limits, and what a real launch would add

| Limit today | Upgrade path |
|---|---|
| Rate-limit counters are in memory, per instance | Redis store for `express-rate-limit` when running 2+ instances |
| JWT can't be revoked before its 8 h expiry | Short-lived access token + refresh token, or a token-version field checked per request |
| Records are protected by application code; someone with direct database credentials could still edit them | Give the app's Atlas user insert-only rights on `visitrecords`; enable Atlas auditing and encryption at rest |
| Real health data has legal duties (consent, retention, access logs) | Log every record read, add consent capture, and follow India's DPDP Act before storing real patients |
| Clinic hours and doctors are fixed in code | Admin screens for schedules, leave and holidays |
| Free hosting: Render sleeps when idle; Atlas M0 is shared and small | Paid Render instance and an M10+ Atlas cluster with backups |
| No automatic alerts or reminders | Uptime monitor on `/api/health`, alerts on 5xx rate; SMS/e-mail reminders through a queue |
