# Code0 Usage Log

How the Code0 VS Code extension was used while building this project, what it got right, what it missed, and what was
checked by hand or by tests before the code was kept.

**History note.** The project started as *GomtiMart Inventory*, a stock and order system for a grocery distributor.
Entries 1–5 come from that version. It was later converted into *Gomti Care*, a clinic booking app, because the
clinic problem is easier for anyone to understand. The inventory screens and modules were removed in that conversion,
but these pieces from the Code0 work live on in the clinic code:

| Entry | What carried over to the clinic app |
|---|---|
| 1 | The append-only model guard, now on `VisitRecord` (medical records can only be added, never edited) |
| 2 | The per-worker test database fix, used by every server test |
| 3 | The frozen state-machine pattern, now for appointments (`BOOKED → ARRIVED → COMPLETED`) |
| 4 | The shared `idempotent()` helper, now used for booking, visit notes and corrections |
| 5 | Nothing directly: the Order Desk page was removed. Its browser-testing approach was repeated for the clinic flow |

---

## 1. Generating the five Mongoose data models

**Task:** Create the `User`, `Location`, `Sku`, `InventoryBalance` and `StockMovement` models from a written field list
(types, enums, required rules, indexes, append-only ledger).

**Prompt given to Code0:** a field-by-field spec for all five models, including the unique `(sku, location)` index,
the two ledger indexes, and pre-hooks that block updates and deletes on the ledger.

**How Code0 helped**
- Produced all five files in the project's style (CommonJS, `module.exports = { Model }`, `timestamps: true`).
- Shared one integer-quantity definition across `availableQty`, `reservedQty` and `reorderLevel` instead of repeating it.
- Went beyond the prompt in a useful way: it blocked the *document* form of `deleteOne()`, not just the query form.
- Flagged its own gap: `replaceOne`, `findOneAndReplace`, `bulkWrite` and direct collection writes could still change the ledger.

**What I verified myself**
- Read every file against the spec: enums, `required` rules, `select: false` on `passwordHash`, both ledger indexes.
- `locationCode` is required only for `STORE_MANAGER` (conditional `required` function).
- The unique `(sku, location)` index exists — proven later against a real (in-memory) MongoDB by the test suite.
- Acted on Code0's warning: wrote `server/tests/ledger.model.test.js`, which tries 11 different ways to change a ledger row.
  It failed on 4 of them (`replaceOne`, `findOneAndReplace`, `bulkWrite`, and editing a loaded row then calling `save()`,
  which Code0 had not mentioned). Added the missing hooks; all 12 tests now pass.

**Outcome:** Models kept with two fixes (extra blocked operations, `save()` on an existing row). Direct writes to the raw
MongoDB collection can't be blocked from application code; that is covered with database user permissions (see `deets.md`).

---

## 2. Debugging a flaky concurrency test (race condition in the *test setup*)

**Task:** The core race test (10 simultaneous orders against 5 units in stock) passed when run alone but failed when run
together with `orders.test.js`: every order returned `409 INSUFFICIENT_STOCK`, and the error message showed a raw SKU id
instead of the SKU code.

**What I gave Code0:** the exact commands that pass and fail, the symptom (seeded data vanishing mid-test — the test
helper's own `Sku.findOne` returned `null`), the relevant files, and the constraint "don't change test assertions".

**How Code0 helped**
- Found the root cause: plain `npx jest a b` runs files in **parallel worker processes**, and every worker used the same
  database (`gomtimart_test`). One file's `afterEach` cleanup (`deleteMany`) was wiping the other file's data mid-test.
  `npm test` hid this because it used `--runInBand` (one file at a time).
- Explained both symptoms: the SKU lookup in `changeStock` found nothing (so the message fell back to the raw id), and the
  guarded `findOneAndUpdate` matched nothing (so every order got 409).
- Its Bug Hunter agent added a second detail: after a wipe, `seedBasic` re-creates SKUs with **new ids**, so ids looked up
  before the orders were sent go stale — which is why nearly every order failed, not just a few.
- Proposed the smallest fix: a separate database per Jest worker (`dbName: gomtimart_test_${JEST_WORKER_ID}`), keeping
  parallel runs, and named the cruder alternative (`maxWorkers: 1`).

**What I verified myself**
- Reproduced the failure before asking (`npx jest tests/race.test.js` passes; with `orders.test.js` it fails 3 tests).
- Checked the explanation covers both facts: passes alone, fails only when files run together.
- Confirmed the fix touches only `server/tests/setup.js` — no application code — so production behaviour is unchanged
  and the stock-reservation logic was never at fault.
- After the fix: the combined command passed 3 runs out of 3, and the full suite passed (52/52) with files now running
  in parallel, so `--runInBand` was removed from `npm test`.

**Outcome:** Test isolation bug fixed in one line. The race test is now trustworthy: it fails only if the app oversells.

---

## 3. Generating the transfer state machine and its unit tests

**Task:** Write the rules for which status a stock transfer may move to
(`REQUESTED -> IN_TRANSIT -> RECEIVED | DISCREPANCY`, `REQUESTED -> CANCELLED`) as a small pure module, plus unit tests.
The API rejects any other move with `409 INVALID_TRANSITION`.

**What I gave Code0:** the five statuses, the five allowed arrows, the exact error to throw (using the project's existing
`AppError`), and the list of cases the unit test must cover.

**How Code0 helped**
- Wrote `transfer.stateMachine.js` (`TRANSFER_STATUSES`, `TRANSITIONS`, `canTransition`, `assertTransition`) and a
  36-case test file, including all 21 disallowed status pairs with a count check so a missing pair would be noticed.
- Two sensible additions beyond the prompt:
  - froze the inner lists, not just the outer object, so no code can `push` a new allowed move at runtime;
  - used `Object.hasOwn`, so inherited names like `'toString'` or `'__proto__'` count as unknown statuses instead of
    crashing.

**What I verified myself**
- Read the transition table line by line against the five arrows in the spec.
- Confirmed the final states (`RECEIVED`, `DISCREPANCY`, `CANCELLED`) allow nothing, so a received transfer can never be
  received twice.
- Ran the new unit tests together with the 12 transfer API tests. That run exposed **one failure in the API test file,
  not in Code0's code**: a test called `.expect(200)` on an `async` helper, which returns a plain Promise. Fixed the
  test; the full suite then passed (100/100).

**Outcome:** Module kept as generated. The service applies each transition with a status-filtered atomic update, so two
people pressing "Receive" at the same moment cannot both succeed.

---

## 4. Refactoring duplicated controller code

**Task:** Five controller functions (`inward`, `adjust`, `place`, transfer `create`, transfer `receive`) repeated the same
block: run the work inside `withIdempotency`, wrap the result as `{ status, body }`, then send it with `sendResult`.

**What I gave Code0:** the five locations, the shape of the helper I wanted, and hard rules: behaviour must not change,
permission checks must still run *before* any idempotent work, and tests/routes/services must not be touched. I asked
for the diff before anything was applied.

**How Code0 helped**
- Added one helper, `idempotent(scope, status, work)`, to `server/src/utils/idempotency.js`, and used it in all five places
  (34 lines added, 31 removed across 4 files).
- Kept each location check as the first line of its handler, and noticed that `receive` never had a check, so it could
  become the helper's handler directly.
- Listed what stays unchanged: scopes, status codes, response shapes, the `Idempotent-Replayed` header, error flow.

**What I verified myself**
- Reviewed the diff before applying: every permission check still runs before `withIdempotency` touches the database
  (if it ran after, a forbidden user could change stock). Status codes stayed 201 / 200.
- Caught that my first test run was against the **unapplied** code: Code0 had only proposed the diff and asked
  "Should I apply it?". Applied it, then re-ran: 106/106 tests pass with files running in parallel.
- `npx eslint .` clean. `npx prettier --check` flagged one over-long line in `inventory.controller.js`; fixed with
  `prettier --write`.

**Outcome:** Refactor kept. Adding another idempotent endpoint is now one line plus its permission check.

---

## 5. Generating the React Order Desk page

**Task:** Build `client/src/pages/Orders.jsx`: a new-order form, the orders table with Dispatch / Cancel, and the
live concurrency tester for admins.

**What I gave Code0:** the exact shared pieces to reuse (API wrapper, auth and permission helpers, data hooks, the
`LinesEditor`, `ConcurrencyTester` and UI components, existing CSS classes), the three API calls with their bodies, the
role rules, and two constraints: keep the idempotency key after a failed request, and add no new CSS or dependencies.

**How Code0 helped**
- Produced a page that matches the structure of the existing `Transfers.jsx`, reusing every shared component.
- Got the role logic right: the form only appears for users who can take orders somewhere; a store manager is limited to
  their own store; Dispatch/Cancel appear only on `RESERVED` orders the user may handle.
- Disabled only the row being acted on while its request runs, instead of the whole table.
- Explained two deliberate choices: no idempotency key on Dispatch/Cancel (the server's atomic status check already
  makes a repeat a harmless 409), and no unused `ApiError` import.

**What I verified myself**
- Read the code: the key is renewed only after success, so a retry after a timeout cannot reserve stock twice.
- `oxlint` clean, `vite build` succeeds.
- Ran the full app in a browser against a throwaway local database and clicked through it:
  - **Concurrency tester** (5 in stock, 10 orders at once): 5 reserved, 5 rejected with 409, stock 0 available / 5
    reserved; "Cancel the test orders" returned the stock.
  - **Short stock:** ordering 999 showed "Not enough stock of BISC-GLU-250G at STORE_ALIGANJ" and created nothing.
  - **Retry after failure:** changing the quantity to 2 and resubmitting placed the order (failed requests are not
    stored against the key, so the corrected request goes through).
  - **Dispatch** moved it to DISPATCHED, and the ledger showed RESERVE then SALE_OUT with correct running balances.
  - **Auditor:** sees the order list, but no form, no buttons and no tester.

**Outcome:** Page kept as generated. Screenshots from this run are in `docs/screenshots/`.

---

## 6. Privacy review of the medical-record access rules (clinic version)

**Task:** Check `record.service.js` and `patient.routes.js` for privacy holes: can a doctor read a patient they never
saw, or a patient read someone else's file by changing the id in the URL? Write a Jest test for any hole found.

**How Code0 helped**
- Confirmed the patient check is sound: `assertCanRead` compares the URL id with the patient id inside the signed
  login token, so a changed id gets `403` (already covered by an existing test).
- **Found a real hole.** The doctor check was `Appointment.exists({ doctor, patient })` with no status filter, so
  *any* appointment counted — including a cancelled one. One booking with a doctor, cancelled a minute later, gave that
  doctor the patient's full history, including notes written by other doctors. The doctor's patient list used the
  same loose rule.
- Wrote the test "a cancelled booking does not give a doctor access to the patient's history" and showed it failing
  (`200` instead of `403`).
- Left the fix to me, because which statuses should count is a product decision, and offered two options.

**What I verified and decided**
- Ran the test myself and saw it fail with `Expected: 403, Received: 200`.
- Chose **BOOKED, ARRIVED and COMPLETED** as the statuses that make someone a doctor's patient: a doctor should be
  able to read the file before a booked visit, but cancelled and no-show bookings give no access.
- Put the list in one constant (`CARE_STATUSES`) used by both the record check and the patient list, so the two rules
  can't drift apart, and extended the test to check the patient list too.
- Full suite: **77/77 passing**; ESLint and Prettier clean.

**Outcome:** Hole fixed and pinned by a test.

---

## 7. Explaining how double-booking is prevented

**Task:** Explain how `book()` and the unique partial index stop double-booking, and look for any order of events
that could still leave two active appointments on one slot.

**How Code0 helped**
- Walked through the layers: the guarded update that flips `isBooked` only if it is still `false` and the slot is in
  the future; the transaction that saves the slot flag and the appointment together; the unique partial index on
  `slot` where `active: true` as a database-level backstop; cancel freeing the slot in the same transaction.
- Concluded that through the API no path leads to two live appointments, and noted the one gap the appointment index
  can't see (two slot records for the same doctor and time) is closed by the unique `(doctor, startsAt)` slot index.
- Pointed out that the seed's `seedUpcoming` claims slots without the guard, so running it against a live system
  could collide with a real booking — and that the index would then make the seed fail rather than store a double
  booking.

**What I verified myself**
- Matched each claim to the code lines it cited.
- Fired 10 parallel bookings at one slot over real HTTP against a local server: exactly 1 × `201`, 9 × `409`.
- The race tests (`tests/race.test.js`) cover both layers, including the index alone.

**Outcome:** No code change needed; the explanation went into `deets.md`.

---

## 8. Generating more realistic seed visits

**Task:** Suggest five more past visits each for the Paediatrician and the Dermatologist, in the `PAST_VISITS` format.

**How Code0 helped**
- Wrote ten visits with matching symptoms, diagnosis and prescription.
- Used the only child among the seeded patients (age 7) for all the paediatric visits, including a follow-up asthma
  review that refers back to an earlier visit, so the timeline reads like a real history.
- Picked the "days ago" values so no two visits for one doctor land on the same slot, allowing for the rule that moves
  a Sunday visit back a day.
- Flagged that a clinician should check the doses before the data is shown to anyone as medical advice.

**What I verified myself**
- Ran the seed against a fresh in-memory database: "Inserted 23 past visits with records" (13 old + 10 new), so no
  unique-index collisions.
- ESLint and Prettier clean.

**Outcome:** All ten visits added. The data is fictional demo content, not medical advice.

---

## 9. Reviewing payments, profile editing and the help chat

**Task:** Review the new payments ledger, the profile editor and the help chat's "do it for me" replies for security
holes, races and misreadings, and suggest tests.

**How Code0 helped**
- **Payments:** found no way to change an amount, pay twice or refund twice. It flagged two smaller points: any
  duplicate-key error was reported as "already paid", including a clash between two receipt numbers, and no test
  fired several refunds at once.
- **Profile:** confirmed that `.strict()` refuses role, email and id fields. It found that a doctor could take another
  doctor's name, and that a patient's name was written to two collections outside a transaction. It suggested edge-case
  tests for ids, number types, phone formats, an empty body and a logged-out request.
- **Help chat:** listed real sentences the helper misread, for example "I want to cancel my appointment" (not seen as a
  request), "I need my booking cancelled" (read as a booking), "I don't want to cancel, just book me" (read as a cancel),
  and dates and times such as "25/12", "monday", "at 11", "10.30", "5 p.m." and "31 February".

**What I verified myself**
- Wrote each suggestion as a test first and watched it fail for the reason Code0 gave: the name test got `200`
  instead of `409`; the receipt-clash test (receipt generator forced to repeat) got `ALREADY_PAID`; all 9 new help-chat
  tests failed.
- The refund race test (5 refunds at once) already passed: exactly one `201`, one refund stored.

**Outcome**
- Staff names must be unique (`409 NAME_TAKEN`). A patient's two name writes now run in one transaction.
- Only the one-payment and one-refund indexes count as "already paid / refunded"; a receipt clash is a real error.
- The help chat now picks the action by its first verb, ignores negated verbs and knows reschedule and refund
  requests. It reads number dates, weekdays, "day after tomorrow", years, dots, "a.m./p.m.", "noon" and a bare
  "at 11", and it rejects dates that do not exist.
- Server 112/112 tests, client 31/31.
- **Not done:** "in the evening" style times, and other languages such as Hindi. These are noted as limits of a
  keyword helper.
