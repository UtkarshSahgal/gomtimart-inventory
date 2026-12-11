# GomtiMart Inventory — Multi-Branch Inventory & Order Ledger (MERN)

A stock system for a grocery distributor with **one central godown and three retail stores** in Lucknow.
It makes three promises:

1. **Stock is never oversold.** Even when many orders hit the last few units at the same moment.
2. **Transfers are never lost or counted twice.** Stock moving between branches follows a fixed set of steps, and a
   repeated "received" click or network retry has no extra effect.
3. **Every stock change can be traced.** Each change is written to a ledger that can never be edited, with who did it,
   when, and why.

**Live demo:** _add your Render URL here after deploying_ · **Demo password:** `GomtiMart@Demo1` (demo data only)

| Role | Email | Can do |
|---|---|---|
| Admin | `admin@gomtimart.test` | Everything, including the live concurrency tester |
| Store manager (Gomti Nagar) | `manager.gomtinagar@gomtimart.test` | Receive, adjust, order and transfer — only for their store |
| Store manager (Aliganj) | `manager.aliganj@gomtimart.test` | Same, for the Aliganj store |
| Order desk | `orderdesk@gomtimart.test` | Place, dispatch and cancel orders at any branch |
| Auditor | `auditor@gomtimart.test` | Read everything, change nothing |

---

## The problem

| Problem at the business | What goes wrong | How this app prevents it |
|---|---|---|
| Two counters sell the last packet at the same time | Both see "1 in stock", both sell → stock goes to −1 | Check-and-subtract happens as **one atomic database step** (`findOneAndUpdate` with `availableQty >= qty`). The loser gets `409 Conflict`. |
| A transfer receipt is retried after a network drop | Stock is added twice at the store | Create and receive requests carry an **Idempotency-Key**, so a repeat returns the first answer and changes nothing. Dispatch and cancel only act on a record in the right status, so a repeat is refused. |
| Godown dispatches but the store never confirms | Stock "disappears" | Transfers move through `REQUESTED → IN_TRANSIT → RECEIVED / DISCREPANCY`; a short receipt is flagged, not hidden |
| Someone overwrites `stock = 45` | Nobody knows why stock changed | Stock is never overwritten. Each change appends a `StockMovement` row; the ledger blocks every update and delete |

## Features

- **One-click demo** — the **Open demo** button signs you in as Admin; the **Viewing as** menu in the top bar switches
  to Store manager, Order desk or Auditor instantly. A **Start here** page explains the app in plain words.
- **Help assistant** — a "Need help?" chat in the corner answers questions about using the app and links to the
  right page. It is rule-based (keyword matching, no AI, no network calls), so it is free, instant and predictable.
- **Login and roles** — secure cookie login; four roles enforced by the server on every request.
- **Inventory matrix** — available, reserved and reorder level for every SKU at every branch; filter by branch,
  category or "low only"; receive supplier stock and record damage or count corrections (with a required reason).
- **Order desk** — placing an order *reserves* stock; dispatch turns it into a sale; cancel releases it. A multi-line
  order is all-or-nothing.
- **Concurrency tester (admin)** — sets stock to N and fires M orders at the same instant, then shows that exactly N
  succeeded and stock never went below zero.
- **Transfers** — request, dispatch (stock leaves the source), receive (count what arrived). Shortfalls are marked
  `DISCREPANCY`.
- **Low stock & reorder queue** — daily sales rate over the last 30 days, days of cover, and a suggested order quantity.
- **Ledger explorer** — every movement, newest first, filter by branch, SKU and type, with balances after each change.

## Screenshots

| Concurrency tester: 10 orders vs 5 units | Low-stock reorder queue |
|---|---|
| ![Concurrency tester](docs/screenshots/concurrency-tester.jpg) | ![Low stock](docs/screenshots/low-stock.jpg) |

| Stock ledger | Transfer received short (DISCREPANCY) |
|---|---|
| ![Ledger](docs/screenshots/ledger.jpg) | ![Transfer discrepancy](docs/screenshots/transfer-discrepancy.jpg) |

## Technologies

| Layer | Choice |
|---|---|
| Database | MongoDB Atlas (replica set — needed for transactions), Mongoose 9 |
| API | Node.js 22, Express 5, Zod 4 validation, JWT in an httpOnly cookie, bcrypt |
| Security & ops | helmet, express-rate-limit, pino request logging, graceful shutdown |
| Frontend | React 19, React Router 8, Vite 8, plain CSS |
| Testing | Jest 30, Supertest, mongodb-memory-server (real MongoDB replica set in memory) |
| Quality | ESLint, Prettier, oxlint, GitHub Actions CI |
| Hosting | Render (one web service) + MongoDB Atlas |

## Architecture

```
Browser (React SPA)
   │  same origin, httpOnly cookie
   ▼
Express app (one Render service)
   ├─ /assets, /*          → built React app (client/dist)
   └─ /api/*               → helmet → rate limit → auth → role check → Zod validation → controller
                                                                               │
                                       service: transaction { guarded stock update + ledger row + idempotency record }
                                                                               ▼
                                                                    MongoDB Atlas (replica set)
```

The server is split by **business area**, each folder holding its routes, validation, controller, service and model:

```
server/src/
  config/        env validation (fails fast on bad config), DB connection, constants
  middleware/    auth + roles, Zod validation, central error handler
  utils/         AppError, transactions, idempotency
  modules/
    auth/        login, logout, me
    inventory/   balances, supplier inward, adjustments, the atomic changeStock() guard
    orders/      reserve, dispatch, cancel
    transfers/   state machine, dispatch, receive, cancel
    ledger/      append-only StockMovement model + explorer API
    reports/     low-stock aggregation pipeline
    skus/ locations/ users/
  seed.js        idempotent demo data loader
client/src/
  pages/         Start, Inventory, Orders, Transfers, LowStock, Ledger, Login
  components/    Layout, Modal, LinesEditor, ConcurrencyTester, shared UI
  help/          rule-based help assistant (answer.js + its tests, HelpChat panel)
  hooks/         useApi, useCatalog, useIdempotencyKey
```

### Data model

| Collection | Key fields | Indexes |
|---|---|---|
| `inventorybalances` | sku, location, availableQty, reservedQty, reorderLevel | **unique** (sku, location) |
| `stockmovements` | sku, location, type, qty, balanceAfter, refType, refId, actor, note | (location, createdAt), (sku, createdAt) |
| `orders` | orderNo, locationCode, lines, status, history | (locationCode, status, createdAt) |
| `transfers` | transferNo, from, to, lines (qty, receivedQty), status, history | (status, createdAt), (from…), (to…) |
| `idempotencyrecords` | key, scope, requestHash, status, response | **unique** key, TTL 24 h |

Ledger `qty` is the change to the bucket it affects: `RESERVE −n` (available), `RELEASE +n` (available),
`SALE_OUT −n` (reserved), `TRANSFER_OUT −n`, `TRANSFER_IN +n`, `PURCHASE_IN +n`, adjustments ±n.

### API

Creating an order or transfer, receiving supplier stock, adjusting stock and receiving a transfer require an
`Idempotency-Key` header. Dispatch and cancel don't need one: they only apply to a record in the right status, so a
repeat changes nothing and returns `409`. Errors always look like
`{ "error": { "code", "message", "details?" } }`.

| Method & path | Who | What |
|---|---|---|
| `POST /api/auth/login` · `POST /api/auth/logout` · `GET /api/auth/me` | anyone / logged in | Session |
| `GET /api/inventory?location&category&lowOnly` | all roles | Stock matrix |
| `POST /api/inventory/inward` | admin, manager (own store) | Supplier stock in |
| `POST /api/inventory/adjust` | admin, manager (own store) | Damage write-off / count correction |
| `GET /api/orders?location&status` · `POST /api/orders` | all read / admin, desk, manager | List / reserve (409 if short) |
| `POST /api/orders/:id/dispatch` · `/cancel` | admin, desk, manager | Sale / release |
| `GET /api/transfers?status&location` · `POST /api/transfers` | all read / admin, manager | List / request |
| `POST /api/transfers/:id/dispatch` · `/receive` · `/cancel` | source side / destination side / either | State machine |
| `GET /api/ledger?sku&location&type&page&limit` | all roles | Paginated ledger (max 100 per page) |
| `GET /api/reports/low-stock?location` | all roles | Reorder queue |
| `GET /api/skus` · `POST /api/skus` · `GET /api/locations` | all / admin / all | Catalogue |

## Setup and installation

**You need:** Node.js 22+, a free [MongoDB Atlas](https://www.mongodb.com/atlas) cluster (M0 is fine — it is a replica
set, which transactions need).

```bash
git clone https://github.com/UtkarshSahgal/gomtimart-inventory.git
cd gomtimart-inventory
npm install --prefix server
npm install --prefix client
cp server/.env.example server/.env
```

Fill in `server/.env`:

| Variable | Value |
|---|---|
| `MONGODB_URI` | Atlas → Connect → Drivers. Add the database name before `?`, e.g. `...mongodb.net/gomtimart?retryWrites=true&w=majority` |
| `JWT_SECRET` | 32+ random characters: `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `SEED_PASSWORD` | Password for the demo users (8+ characters) |

In Atlas → **Network Access**, allow your current IP.

## Running the application

```bash
npm run seed --prefix server   # loads 4 branches, 12 SKUs, 5 users, 30 days of sales history (safe to re-run)
npm run dev --prefix server    # API on http://localhost:5000
npm run dev --prefix client    # app on http://localhost:5173 (calls to /api are proxied to :5000)
```

**Tests** (no Atlas needed — they start a real MongoDB replica set in memory):

```bash
npm test --prefix server       # 110 tests in 9 files, run in parallel
npm test --prefix client       # 12 tests for the help assistant's question matching
```

What they cover: login and roles; atomic reservation; all-or-nothing multi-line orders; **10 simultaneous orders against
5 units → exactly 5 succeed**; overlapping multi-line orders never go negative; dispatch-vs-cancel race; idempotent
replay, key reuse with a different body, and 5 simultaneous retries with one key; the full transfer cycle, shortfalls
and double receipts; 11 ways of trying to edit or delete a ledger row; low-stock maths; pagination limits; bad ids and
bad JSON returning 4xx instead of 500.

### Deploying to Render

1. Push this repo to GitHub.
2. Render → **New → Blueprint** → pick the repo. `render.yaml` creates the service.
3. Set `MONGODB_URI` when asked. `JWT_SECRET` is generated for you.
4. In Atlas → Network Access, add `0.0.0.0/0` (Render's outbound IPs change on the free plan; access still needs the
   database password).
5. Seed the Atlas database once from your machine: `SEED_PASSWORD=GomtiMart@Demo1 npm run seed --prefix server`
   (with your `.env` pointing at the same Atlas database).

The free plan sleeps after 15 minutes idle; the first request then takes about 50 seconds.

## AI development experience — Code0

The Code0 VS Code extension was used for five real tasks. Each entry in **[codezero_usage.md](codezero_usage.md)**
records the prompt, what Code0 contributed, what I checked myself, and the outcome.

| # | Task | What Code0 did | What I verified |
|---|---|---|---|
| 1 | Mongoose models | Generated all 5 models; flagged that its own ledger guard missed `replaceOne`, `findOneAndReplace`, `bulkWrite` | Wrote a test trying 11 ways to change a ledger row; it caught 4 gaps (one Code0 hadn't mentioned). Fixed. |
| 2 | Debugging a flaky race test | Found the root cause: parallel Jest workers shared one database and wiped each other's data | Reproduced it first; confirmed the fix touched only test setup; 3/3 combined runs green |
| 3 | Transfer state machine | Wrote the module + 36 unit tests; froze inner lists; guarded against `'__proto__'`-style input | Checked the table against the spec; the run exposed a bug in *my* API test, which I fixed |
| 4 | Refactoring controllers | Replaced 5 copies of the idempotency boilerplate with one helper | Reviewed the diff for permission-check order; caught that my first test run was before the change was applied |
| 5 | React Order Desk page | Built the page from existing components with correct role rules | Clicked through it in a browser: 5/10 orders succeed with 5 in stock, 409 message, dispatch, auditor read-only |

## Known limitations

- **Discrepancy follow-up is manual.** Units missing on a short receipt have already left the source; someone
  investigates and records a cycle-count adjustment. There is no automatic return flow.
- **Seeded history is synthetic.** The seed script gives each branch opening stock without ledger rows, and adds 30
  days of past `SALE_OUT` rows (without balance snapshots) so the reorder report has data. Every change made in the
  app after seeding is fully recorded.
- **Sessions cannot be revoked early.** A login lasts 8 hours; disabling a user takes effect when the token expires.
- **No user-management screen.** Users are created by the seed script.
- **Rate limits are per server instance** (kept in memory). Running several instances would need a shared store such
  as Redis.
- **Reports kept to one.** Inventory valuation, shrinkage and SKU-velocity charts were left out to keep the scope
  finished and tested.
- **Free hosting.** Render free sleeps when idle; Atlas M0 has shared CPU and a 512 MB limit — fine for a demo, not for
  a real chain.

See **[deets.md](deets.md)** for how the app handles heavy traffic, malicious input and failures.
