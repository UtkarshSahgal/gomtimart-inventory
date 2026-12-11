# GomtiMart Inventory & Order Ledger — Design

## Intent
MERN assignment submission. Show a full-stack app that solves a real inventory problem:
overselling under concurrent orders, lost/double-counted transfers, and no audit trail.
Must be production-ready, deployable, and explainable by the author.

## Goals
- JWT login (httpOnly cookie) with roles ADMIN, STORE_MANAGER, ORDER_DESK, AUDITOR; role checked per route.
- Inventory balance per (sku, location): availableQty, reservedQty, reorderLevel.
- Supplier inward (PURCHASE_IN) and adjustments (DAMAGE_WRITE_OFF, CYCLE_COUNT_ADJUSTMENT).
- Orders: atomic reserve (409 on short stock), multi-line in a transaction, dispatch (SALE_OUT), cancel (RELEASE). Idempotency key.
- Transfers: REQUESTED -> IN_TRANSIT -> RECEIVED | DISCREPANCY, server-enforced; receipt idempotent.
- Append-only StockMovement ledger, filter by sku/location.
- Low-stock report: one aggregation (30-day SALE_OUT burn rate, days of cover, suggested reorder qty).
- Concurrency demo in UI: 10 parallel orders vs 5 units.
- Zod validation, central errors, helmet, rate limit, request logging, Jest+Supertest incl. race test, seed script.
- Docs: README, `codezero_usage`, `deets`.

## Non-goals
Valuation/shrinkage reports, velocity charts, CASHIER role (ORDER_DESK covers it), user management UI.

## Anti-goals
Stock ever negative. Ledger rows ever edited. Secrets in the repo. Fake Code0 usage.

## Constraints
- Atlas M0 (replica set, transactions OK). Tests use mongodb-memory-server replica set.
- Single Render service: Express serves built React. Node 22.

## Approaches
1. **Monorepo `server/` + `client/`, Express serves client build, one Render service** — picked: one URL, no CORS, one deploy.
2. Separate Vercel (client) + Render (API) — two deploys, CORS + cross-site cookies; more moving parts.
3. Next.js full-stack — not MERN as asked.

Auth: option A (real JWT login) picked over a header role switcher, which is unsafe live.

## Decided
- Stack: Express 4, Mongoose 8, Zod, React 18 + Vite, React Router, plain CSS.
- Modules: auth, skus, locations, inventory, orders, transfers, ledger, reports.
- Atomic guard: `findOneAndUpdate({sku, location, availableQty: {$gte: qty}}, {$inc: ...})` inside `withTransaction`.
- Idempotency: unique sparse index on `idempotencyKey` in Order / Transfer receipt / Adjustment; replay returns the stored result.

## Left to builder
Page layout, CSS, exact log format, seed quantities.
