# GomtiMart Inventory & Order Ledger Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** MERN app that reserves stock atomically, tracks inter-branch transfers through a state machine, and records every change in an append-only ledger.

**Architecture:** Monorepo. `server/` is Express + Mongoose split by domain module (`routes -> controller -> service -> model`); services own transactions. `client/` is React (Vite); in production Express serves `client/dist`. One Render service, Atlas DB.

**Tech Stack:** Node 22, Express 4, Mongoose 8, Zod 3, jsonwebtoken, bcryptjs, helmet, express-rate-limit, pino-http, Jest + Supertest + mongodb-memory-server (replica set), React 18, Vite, React Router 6.

**Spec:** `docs/superpowers/specs/2026-12-11-gomtimart-inventory-design.md`

## Global Constraints
- Location codes: `GODOWN_MAIN`, `STORE_GOMTI_NAGAR`, `STORE_INDIRA_NAGAR`, `STORE_ALIGANJ`.
- Roles: `ADMIN`, `STORE_MANAGER`, `ORDER_DESK`, `AUDITOR`.
- Movement types: `PURCHASE_IN`, `RESERVE`, `RELEASE`, `SALE_OUT`, `TRANSFER_OUT`, `TRANSFER_IN`, `DAMAGE_WRITE_OFF`, `CYCLE_COUNT_ADJUSTMENT`.
- Transfer states: `REQUESTED -> IN_TRANSIT -> RECEIVED | DISCREPANCY`; `REQUESTED -> CANCELLED`.
- Order states: `RESERVED -> DISPATCHED | CANCELLED`.
- Error body always `{ error: { code, message, details? } }`. Short stock = `409 INSUFFICIENT_STOCK`.
- Quantities are positive integers. Stock never negative. Ledger never updated or deleted.
- Secrets only via env: `MONGODB_URI`, `JWT_SECRET`, `NODE_ENV`, `PORT`, `CLIENT_ORIGIN` (dev only).

## Review Focus
1. Same idempotency key replayed with a different body -> `409 IDEMPOTENCY_KEY_REUSED`, no stock change (Task 4 test).
2. Multi-line order where line 2 is short -> whole order rejected, line 1 stock untouched (Task 4 test).
3. Receive a transfer twice (network retry) -> second call returns same transfer, stock added once (Task 5 test).
4. STORE_MANAGER acting on another store's location -> `403` (Task 4/5 tests).
5. Malformed ObjectId in URL -> `400`, not `500` (Task 2 test).

---

### Task 1: Server skeleton, config, errors, test harness

**Files:**
- Create: `.gitignore`, `package.json` (root, scripts only), `server/package.json`, `server/src/config/env.js`, `server/src/config/db.js`, `server/src/app.js`, `server/src/server.js`, `server/src/utils/AppError.js`, `server/src/utils/asyncHandler.js`, `server/src/middleware/errorHandler.js`, `server/src/middleware/validate.js`, `server/.env.example`, `server/jest.config.js`, `server/tests/setup.js`, `server/tests/health.test.js`

**Interfaces:**
- Produces: `createApp(): express.Application`; `class AppError(status:number, code:string, message:string, details?)`; `asyncHandler(fn)`; `validate({ body?, query?, params? }: ZodSchemas)` middleware writing parsed values back to `req`; `connectDB(uri)`; test helpers in `tests/setup.js` start a `MongoMemoryReplSet` (1 node) before all, drop DB after each.

- [ ] Step 1: test `GET /api/health` -> `200 {status:"ok"}`; `GET /api/nope` -> `404 {error:{code:"NOT_FOUND"}}`.
- [ ] Step 2: run `npm test --prefix server` -> FAIL.
- [ ] Step 3: implement. `env.js` parses `process.env` with Zod and exits on invalid. `errorHandler` maps `AppError`, `ZodError` (400 `VALIDATION_ERROR`), Mongoose `CastError` (400 `INVALID_ID`), duplicate key 11000 (409 `DUPLICATE`), else 500 with message hidden in production. `app.js`: helmet, `express.json({limit:'100kb'})`, cookie-parser, pino-http (silent in test), rate limit `/api` 300/15min and `/api/auth/login` 10/15min, routes, 404, errorHandler. In production serve `client/dist` + SPA fallback.
- [ ] Step 4: run tests -> PASS.
- [ ] Step 5: commit `chore: server skeleton with error handling and test harness`.

### Task 2: Models, auth, RBAC, seed

**Files:**
- Create: `server/src/modules/{users,locations,skus,inventory,ledger}/*.model.js`, `server/src/modules/auth/{auth.routes,auth.controller,auth.service}.js`, `server/src/middleware/auth.js`, `server/src/seed.js`, `server/tests/auth.test.js`, `server/tests/helpers.js`

**Models:**
- `User {name, email unique lowercase, passwordHash, role, locationCode?}` — `locationCode` required for STORE_MANAGER.
- `Location {code unique, name, type: GODOWN|STORE}`
- `Sku {code unique, name, category, unit, unitPrice}`
- `InventoryBalance {sku, location, availableQty>=0, reservedQty>=0, reorderLevel>=0}` unique `(sku, location)`.
- `StockMovement {sku, location, type, qty, balanceAfter:{available,reserved}, refType: ORDER|TRANSFER|ADJUSTMENT|INWARD, refId, actor, note}` index `(location, createdAt)`, `(sku, createdAt)`; pre-hooks on `updateOne/findOneAndUpdate/deleteOne/deleteMany` throw (append-only).

**Interfaces:**
- Produces: `requireAuth` (reads `token` cookie, sets `req.user = {id, role, locationCode}`), `requireRole(...roles)`, `canActOnLocation(user, locationCode): boolean` (ADMIN true; STORE_MANAGER only own; ORDER_DESK true; AUDITOR false). `recordMovement(session, {...})` in `ledger.service.js`. Test helper `loginAs(role) -> agent` and `seedBasic()`.
- Routes: `POST /api/auth/login {email,password}` sets httpOnly, `sameSite:'lax'`, `secure` in prod cookie, 8h; `POST /api/auth/logout`; `GET /api/auth/me`. Same 401 `INVALID_CREDENTIALS` for unknown email and wrong password.

- [ ] Step 1: tests: login ok sets cookie; wrong password 401; `/me` without cookie 401; AUDITOR hitting an ADMIN-only route 403; `GET /api/skus/not-an-id` 400 `INVALID_ID`.
- [ ] Step 2: run -> FAIL.
- [ ] Step 3: implement. **Code0 activity #1:** user generates the five Mongoose models with Code0 from the field list above; Claude reviews diff.
- [ ] Step 4: `seed.js` (idempotent upsert): 4 locations, 12 SKUs, balances everywhere, 4 users (password from `SEED_PASSWORD` env, default `Password@123` only when not production), 30 days of SALE_OUT history for burn rate.
- [ ] Step 5: run -> PASS. Commit `feat: models, JWT auth, RBAC and seed`.

### Task 3: SKUs, locations, inventory read + inward + adjustment

**Files:** `server/src/modules/{skus,locations,inventory}/*.{routes,controller,service,schema}.js`, `server/tests/inventory.test.js`

**Interfaces:**
- `GET /api/skus`, `GET /api/locations` (all roles).
- `GET /api/inventory?location=&category=&lowOnly=true` -> rows `{sku, location, availableQty, reservedQty, reorderLevel, isLow}`.
- `POST /api/inventory/inward {skuId, locationCode, qty, note?, idempotencyKey}` ADMIN/STORE_MANAGER -> PURCHASE_IN.
- `POST /api/inventory/adjust {skuId, locationCode, type: DAMAGE_WRITE_OFF|CYCLE_COUNT_ADJUSTMENT, qty (signed int, nonzero), note (required), idempotencyKey}`; negative uses `$gte` guard -> 409.
- `IdempotencyRecord {key unique, scope, requestHash, response, createdAt TTL 24h}` + `withIdempotency(key, scope, body, fn)` in `server/src/utils/idempotency.js`: same key+hash returns stored response; same key, different hash -> 409 `IDEMPOTENCY_KEY_REUSED`.

- [ ] Step 1: tests: inward increments and writes one PURCHASE_IN; replay same key -> same response, stock incremented once; write-off beyond available -> 409 and no movement; STORE_MANAGER other store -> 403.
- [ ] Step 2–4: fail, implement (balance update + movement in one `withTransaction`), pass.
- [ ] Step 5: commit `feat: inventory inward, adjustments and idempotency`.

### Task 4: Orders (reserve / dispatch / cancel)

**Files:** `server/src/modules/orders/*`, `server/tests/orders.test.js`, `server/tests/race.test.js`

**Interfaces:**
- `Order {orderNo, locationCode, lines:[{sku, qty}], status, idempotencyKey unique, createdBy}`.
- `POST /api/orders {locationCode, lines[1..20], idempotencyKey}` ADMIN/ORDER_DESK/STORE_MANAGER(own).
- `POST /api/orders/:id/dispatch`, `POST /api/orders/:id/cancel` — only from RESERVED, else 409 `INVALID_STATE`.
- `GET /api/orders?location=&status=`.

- [ ] Step 1: tests: reserve moves available->reserved + RESERVE movement; short line -> 409 and no change to any line; dispatch -> reserved decremented + SALE_OUT; cancel -> RELEASE; dispatch twice -> 409; duplicate SKU in lines merged or rejected 400 (reject).
- [ ] Step 2: race test: balance 5, fire 10 parallel `POST /api/orders` qty 1 distinct keys -> exactly 5 `201`, 5 `409`, final available 0. Transaction write-conflict errors retried by `withTransaction`; anything that still conflicts maps to 409.
- [ ] Step 3: implement per spec guard. **Code0 activity #3:** user runs race test, uses Code0 to debug any failure (likely `TransientTransactionError` handling).
- [ ] Step 4: pass. Commit `feat: atomic order reservation, dispatch and cancel`.

### Task 5: Transfers state machine

**Files:** `server/src/modules/transfers/*`, `server/tests/transfers.test.js`

**Interfaces:**
- `Transfer {transferNo, from, to, lines:[{sku, qty, receivedQty?}], status, history:[{status, at, by}], idempotencyKey unique}`.
- `transitions = {REQUESTED:['IN_TRANSIT','CANCELLED'], IN_TRANSIT:['RECEIVED','DISCREPANCY']}` in `transfer.stateMachine.js`, `assertTransition(from, to)` throws 409 `INVALID_TRANSITION`.
- `POST /api/transfers` (create, REQUESTED, from != to), `POST /:id/dispatch` (guarded decrement at `from`, TRANSFER_OUT), `POST /:id/receive {lines:[{skuId, receivedQty}], idempotencyKey}` (increment `to` by receivedQty, TRANSFER_IN; any mismatch -> DISCREPANCY), `POST /:id/cancel`, `GET /api/transfers?status=`.

- [ ] Step 1: tests: full happy path balances; dispatch short -> 409; receive on REQUESTED -> 409; receive twice same key -> stock added once; receivedQty less -> DISCREPANCY; same from/to -> 400.
- [ ] Step 2–4: fail, implement. **Code0 activity #2:** user generates `transfer.stateMachine.js` + its unit test with Code0.
- [ ] Step 5: commit `feat: transfer state machine`.

### Task 6: Ledger + low-stock report

**Files:** `server/src/modules/ledger/{ledger.routes,ledger.controller}.js`, `server/src/modules/reports/*`, `server/tests/reports.test.js`

**Interfaces:**
- `GET /api/ledger?sku=&location=&type=&page=&limit<=100` newest first, `{items, page, total}`.
- `GET /api/reports/low-stock?location=` aggregation: last 30 days SALE_OUT per (sku, location) -> `burnRate = sum/30`, `daysOfCover = available/burnRate` (null if 0), `suggestedQty = max(0, ceil(burnRate*14 + reorderLevel - available))`; returns rows where `available <= reorderLevel` or `daysOfCover < 7`.

- [ ] Step 1: tests: pagination limit 100 cap; low-stock math for one seeded case.
- [ ] Step 2–4: fail, implement, pass. **Code0 activity #4:** user asks Code0 to refactor controllers to remove duplication; Claude checks tests still pass.
- [ ] Step 5: commit `feat: ledger explorer API and low-stock report`.

### Task 7: React client

**Files:** `client/` (Vite), `client/src/api.js`, `client/src/auth/AuthContext.jsx`, `client/src/pages/{Login,Inventory,Orders,Transfers,Ledger,LowStock}.jsx`, `client/src/components/*`, `client/src/styles.css`, `client/vite.config.js` (proxy `/api` to `:5000`)

**Interfaces:**
- `api(path, {method, body}) -> Promise<data>` throws `ApiError{status, code, message}`; adds `Idempotency` key via `crypto.randomUUID()` generated once per form submit.
- Routes hidden by role; 401 -> redirect to login.
- Orders page: **Concurrency tester** — pick SKU+location, set stock N, fire M parallel orders, show counts of 201/409 and final balance.

- [ ] Step 1: build each page. **Code0 activity #5:** user generates `Orders.jsx` order desk form with Code0.
- [ ] Step 2: `npm run build --prefix client` -> no errors; manual walk: login per role, place order, 409 shown, dispatch, transfer full cycle, ledger shows rows.
- [ ] Step 3: commit `feat: React client`.

### Task 8: Docs, repo, deploy

**Files:** `README.md`, `codezero_usage.md`, `deets.md`, `render.yaml`, `docs/screenshots/*`

- [ ] Step 1: README (all assignment sections), `deets.md`, `codezero_usage.md` from real session notes.
- [ ] Step 2: root `npm run build` builds client and installs server; `npm start` runs server. `render.yaml` with env vars (sync:false for secrets).
- [ ] Step 3: user confirms -> `gh repo create <name> --public --source . --push`.
- [ ] Step 4: Render deploy, seed against Atlas, screenshots, add live link to README, commit `docs: README, deployment and Code0 notes`.
