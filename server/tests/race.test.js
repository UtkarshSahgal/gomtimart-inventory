const { loginAs, seedBasic, PASSWORD, skuId, balance, setStock, newKey } = require('./helpers');
const { StockMovement } = require('../src/modules/ledger/stockMovement.model');

beforeEach(() => seedBasic({ password: PASSWORD }));

// The core promise of the system: concurrent orders can never oversell.
test('10 simultaneous orders for 1 unit each against 5 in stock: exactly 5 succeed', async () => {
  const agent = await loginAs('ORDER_DESK');
  await setStock('BISC-GLU-250G', 'STORE_ALIGANJ', 5);
  const id = await skuId('BISC-GLU-250G');

  const results = await Promise.all(
    Array.from({ length: 10 }, () =>
      agent
        .post('/api/orders')
        .set('Idempotency-Key', newKey())
        .send({ locationCode: 'STORE_ALIGANJ', lines: [{ skuId: id, qty: 1 }] }),
    ),
  );

  const statuses = results.map((r) => r.status);
  expect(statuses.filter((s) => s === 201)).toHaveLength(5);
  expect(statuses.filter((s) => s === 409)).toHaveLength(5);
  expect(await balance('BISC-GLU-250G', 'STORE_ALIGANJ')).toMatchObject({ availableQty: 0, reservedQty: 5 });
  expect(await StockMovement.countDocuments({ type: 'RESERVE' })).toBe(5);
});

test('overlapping multi-line orders never push any SKU negative', async () => {
  const agent = await loginAs('ORDER_DESK');
  await setStock('BISC-GLU-250G', 'STORE_ALIGANJ', 6);
  await setStock('BISC-CRM-100G', 'STORE_ALIGANJ', 6);
  const a = await skuId('BISC-GLU-250G');
  const b = await skuId('BISC-CRM-100G');

  const results = await Promise.all(
    Array.from({ length: 8 }, (_, i) =>
      agent
        .post('/api/orders')
        .set('Idempotency-Key', newKey())
        .send({
          locationCode: 'STORE_ALIGANJ',
          lines:
            i % 2
              ? [
                  { skuId: a, qty: 2 },
                  { skuId: b, qty: 1 },
                ]
              : [
                  { skuId: b, qty: 2 },
                  { skuId: a, qty: 1 },
                ],
        }),
    ),
  );

  expect(results.every((r) => [201, 409].includes(r.status))).toBe(true);
  for (const code of ['BISC-GLU-250G', 'BISC-CRM-100G']) {
    const bal = await balance(code, 'STORE_ALIGANJ');
    expect(bal.availableQty).toBeGreaterThanOrEqual(0);
    expect(bal.availableQty + bal.reservedQty).toBe(6);
  }
});
