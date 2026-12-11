# Code0 Usage Log

How the Code0 VS Code extension was used while building GomtiMart Inventory, what it got right,
what it missed, and what was checked by hand or by tests before the code was kept.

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
