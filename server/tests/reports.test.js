const mongoose = require('mongoose');
const { loginAs, seedBasic, PASSWORD, skuId, setStock, newKey } = require('./helpers');
const { StockMovement } = require('../src/modules/ledger/stockMovement.model');
const { InventoryBalance } = require('../src/modules/inventory/inventoryBalance.model');

beforeEach(() => seedBasic({ password: PASSWORD }));

const DAY = 24 * 60 * 60 * 1000;

async function pastSales(code, location, entries) {
  const sku = new mongoose.Types.ObjectId(await skuId(code));
  const actor = new mongoose.Types.ObjectId();
  await StockMovement.collection.insertMany(
    entries.map(([daysAgo, qty]) => ({
      sku,
      location,
      type: 'SALE_OUT',
      qty: -qty,
      refType: 'ORDER',
      refId: new mongoose.Types.ObjectId(),
      actor,
      createdAt: new Date(Date.now() - daysAgo * DAY),
    })),
  );
}

describe('GET /api/ledger', () => {
  test('returns movements newest first with SKU and actor names, filtered by location and type', async () => {
    const admin = await loginAs('ADMIN');
    const id = await skuId('TEA-500G');
    for (const qty of [5, 6, 7]) {
      await admin
        .post('/api/inventory/inward')
        .set('Idempotency-Key', newKey())
        .send({ skuId: id, locationCode: 'GODOWN_MAIN', qty });
    }
    await admin
      .post('/api/inventory/inward')
      .set('Idempotency-Key', newKey())
      .send({ skuId: id, locationCode: 'STORE_ALIGANJ', qty: 1 });

    const res = await admin.get('/api/ledger?location=GODOWN_MAIN&type=PURCHASE_IN');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(3);
    expect(res.body.items.map((m) => m.qty)).toEqual([7, 6, 5]);
    expect(res.body.items[0].sku.code).toBe('TEA-500G');
    expect(res.body.items[0].actor.name).toBe('Asha Verma');
  });

  test('paginates and caps the page size at 100', async () => {
    const auditor = await loginAs('AUDITOR');
    await pastSales(
      'ATTA-5KG',
      'STORE_ALIGANJ',
      Array.from({ length: 130 }, (_, i) => [i / 10, 1]),
    );
    const page2 = await auditor.get('/api/ledger?limit=50&page=2');
    expect(page2.body).toMatchObject({ page: 2, limit: 50, total: 130 });
    expect(page2.body.items).toHaveLength(50);
    expect((await auditor.get('/api/ledger?limit=500')).status).toBe(400);
  });

  test('filters by SKU', async () => {
    const auditor = await loginAs('AUDITOR');
    await pastSales('ATTA-5KG', 'STORE_ALIGANJ', [[1, 1]]);
    await pastSales('SUGAR-1KG', 'STORE_ALIGANJ', [
      [1, 1],
      [2, 1],
    ]);
    const res = await auditor.get(`/api/ledger?sku=${await skuId('SUGAR-1KG')}`);
    expect(res.body.total).toBe(2);
  });
});

describe('GET /api/reports/low-stock', () => {
  test('computes burn rate, days of cover and a suggested reorder quantity from the last 30 days of sales', async () => {
    const auditor = await loginAs('AUDITOR');
    await setStock('ATTA-5KG', 'STORE_ALIGANJ', 10);
    // 60 units sold in the last 30 days -> 2/day. A sale 40 days ago is ignored.
    await pastSales('ATTA-5KG', 'STORE_ALIGANJ', [...Array.from({ length: 30 }, (_, i) => [i + 0.5, 2]), [40, 500]]);

    const res = await auditor.get('/api/reports/low-stock?location=STORE_ALIGANJ');
    expect(res.status).toBe(200);
    const row = res.body.items.find((r) => r.sku.code === 'ATTA-5KG');
    // suggested = ceil(burn 2 x 14 days + reorderLevel 12 - available 10) = 30
    expect(row).toMatchObject({
      location: 'STORE_ALIGANJ',
      availableQty: 10,
      soldLast30Days: 60,
      burnRate: 2,
      daysOfCover: 5,
      suggestedQty: 30,
    });
  });

  test('includes rows at or below reorder level even with no sales, and excludes healthy rows', async () => {
    const auditor = await loginAs('AUDITOR');
    await InventoryBalance.updateMany({}, { availableQty: 500 });
    await setStock('SALT-1KG', 'STORE_GOMTI_NAGAR', 3);
    const res = await auditor.get('/api/reports/low-stock');
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({ availableQty: 3, burnRate: 0, daysOfCover: null, suggestedQty: 9 });
  });

  test('lists the most urgent rows first: rows with no sales history go last', async () => {
    const auditor = await loginAs('AUDITOR');
    await InventoryBalance.updateMany({}, { availableQty: 500 });
    await setStock('SALT-1KG', 'STORE_GOMTI_NAGAR', 3); // low, but no sales -> no days-of-cover figure
    await setStock('OIL-MUST-1L', 'STORE_INDIRA_NAGAR', 10);
    await pastSales(
      'OIL-MUST-1L',
      'STORE_INDIRA_NAGAR',
      Array.from({ length: 30 }, (_, i) => [i + 0.5, 5]),
    );
    const res = await auditor.get('/api/reports/low-stock');
    expect(res.body.items.map((r) => r.sku.code)).toEqual(['OIL-MUST-1L', 'SALT-1KG']);
  });

  test('flags a row above reorder level that will run out within 7 days', async () => {
    const auditor = await loginAs('AUDITOR');
    await InventoryBalance.updateMany({}, { availableQty: 500 });
    await setStock('OIL-MUST-1L', 'STORE_INDIRA_NAGAR', 30);
    await pastSales(
      'OIL-MUST-1L',
      'STORE_INDIRA_NAGAR',
      Array.from({ length: 30 }, (_, i) => [i + 0.5, 5]),
    );
    const res = await auditor.get('/api/reports/low-stock');
    expect(res.body.items).toHaveLength(1);
    expect(res.body.items[0]).toMatchObject({ availableQty: 30, burnRate: 5, daysOfCover: 6 });
  });
});
