const { loginAs, seedBasic, PASSWORD, skuId, balance, setStock, newKey } = require('./helpers');
const { StockMovement } = require('../src/modules/ledger/stockMovement.model');

beforeEach(() => seedBasic({ password: PASSWORD }));

describe('GET /api/inventory', () => {
  test('lists every (sku, location) row with an isLow flag, readable by AUDITOR', async () => {
    const agent = await loginAs('AUDITOR');
    const res = await agent.get('/api/inventory');
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(48);
    const row = res.body.items[0];
    expect(row).toEqual(
      expect.objectContaining({
        location: expect.any(String),
        availableQty: expect.any(Number),
        reservedQty: expect.any(Number),
        reorderLevel: expect.any(Number),
        isLow: expect.any(Boolean),
      }),
    );
    expect(row.sku).toEqual(expect.objectContaining({ code: expect.any(String), name: expect.any(String) }));
  });

  test('filters by location, category and lowOnly', async () => {
    const agent = await loginAs('ADMIN');
    const byLoc = await agent.get('/api/inventory?location=GODOWN_MAIN');
    expect(byLoc.body.items).toHaveLength(12);
    const byCat = await agent.get('/api/inventory?category=Cooking%20Oil');
    expect(byCat.body.items).toHaveLength(8);
    const low = await agent.get('/api/inventory?lowOnly=true');
    expect(low.body.items.length).toBeGreaterThan(0);
    expect(low.body.items.every((r) => r.availableQty <= r.reorderLevel)).toBe(true);
  });

  test('rejects an unknown location code', async () => {
    const agent = await loginAs('ADMIN');
    const res = await agent.get('/api/inventory?location=MOON_BASE');
    expect(res.status).toBe(400);
  });
});

describe('POST /api/inventory/inward', () => {
  test('adds stock and writes one PURCHASE_IN ledger row', async () => {
    const agent = await loginAs('ADMIN');
    const before = await balance('ATTA-5KG', 'GODOWN_MAIN');
    const res = await agent
      .post('/api/inventory/inward')
      .set('Idempotency-Key', newKey())
      .send({ skuId: await skuId('ATTA-5KG'), locationCode: 'GODOWN_MAIN', qty: 50, note: 'Supplier invoice 991' });
    expect(res.status).toBe(201);
    expect(res.body.balance.availableQty).toBe(before.availableQty + 50);
    const moves = await StockMovement.find({ type: 'PURCHASE_IN' }).lean();
    expect(moves).toHaveLength(1);
    expect(moves[0]).toMatchObject({
      qty: 50,
      location: 'GODOWN_MAIN',
      balanceAfter: { available: before.availableQty + 50, reserved: 0 },
    });
  });

  test('replaying the same Idempotency-Key returns the first result and adds stock only once', async () => {
    const agent = await loginAs('ADMIN');
    const key = newKey();
    const body = { skuId: await skuId('ATTA-5KG'), locationCode: 'GODOWN_MAIN', qty: 10 };
    const before = await balance('ATTA-5KG', 'GODOWN_MAIN');
    const first = await agent.post('/api/inventory/inward').set('Idempotency-Key', key).send(body);
    const second = await agent.post('/api/inventory/inward').set('Idempotency-Key', key).send(body);
    expect(second.status).toBe(first.status);
    expect(second.body).toEqual(first.body);
    expect(second.headers['idempotent-replayed']).toBe('true');
    expect((await balance('ATTA-5KG', 'GODOWN_MAIN')).availableQty).toBe(before.availableQty + 10);
    expect(await StockMovement.countDocuments({ type: 'PURCHASE_IN' })).toBe(1);
  });

  test('five simultaneous requests with the same key add stock exactly once', async () => {
    const agent = await loginAs('ADMIN');
    const key = newKey();
    const body = { skuId: await skuId('TEA-500G'), locationCode: 'GODOWN_MAIN', qty: 7 };
    const before = await balance('TEA-500G', 'GODOWN_MAIN');
    const results = await Promise.all(
      Array.from({ length: 5 }, () => agent.post('/api/inventory/inward').set('Idempotency-Key', key).send(body)),
    );
    expect(results.every((r) => r.status === 201)).toBe(true);
    expect((await balance('TEA-500G', 'GODOWN_MAIN')).availableQty).toBe(before.availableQty + 7);
    expect(await StockMovement.countDocuments({ type: 'PURCHASE_IN' })).toBe(1);
  });

  test('reusing a key with a different body is a 409 and changes nothing', async () => {
    const agent = await loginAs('ADMIN');
    const key = newKey();
    const id = await skuId('ATTA-5KG');
    await agent
      .post('/api/inventory/inward')
      .set('Idempotency-Key', key)
      .send({ skuId: id, locationCode: 'GODOWN_MAIN', qty: 10 });
    const res = await agent
      .post('/api/inventory/inward')
      .set('Idempotency-Key', key)
      .send({ skuId: id, locationCode: 'GODOWN_MAIN', qty: 99 });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await StockMovement.countDocuments({ type: 'PURCHASE_IN' })).toBe(1);
  });

  test('a missing Idempotency-Key header is a 400', async () => {
    const agent = await loginAs('ADMIN');
    const res = await agent
      .post('/api/inventory/inward')
      .send({ skuId: await skuId('ATTA-5KG'), locationCode: 'GODOWN_MAIN', qty: 1 });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  test('zero, negative and fractional quantities are rejected', async () => {
    const agent = await loginAs('ADMIN');
    const id = await skuId('ATTA-5KG');
    for (const qty of [0, -5, 1.5, '10']) {
      const res = await agent
        .post('/api/inventory/inward')
        .set('Idempotency-Key', newKey())
        .send({ skuId: id, locationCode: 'GODOWN_MAIN', qty });
      expect(res.status).toBe(400);
    }
  });

  test('unknown SKU is a 404', async () => {
    const agent = await loginAs('ADMIN');
    const res = await agent
      .post('/api/inventory/inward')
      .set('Idempotency-Key', newKey())
      .send({ skuId: '64b000000000000000000000', locationCode: 'GODOWN_MAIN', qty: 1 });
    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('SKU not found');
  });

  test('STORE_MANAGER can receive at their own store but not at another', async () => {
    const agent = await loginAs('STORE_MANAGER');
    const id = await skuId('SUGAR-1KG');
    const own = await agent
      .post('/api/inventory/inward')
      .set('Idempotency-Key', newKey())
      .send({ skuId: id, locationCode: 'STORE_GOMTI_NAGAR', qty: 5 });
    expect(own.status).toBe(201);
    const other = await agent
      .post('/api/inventory/inward')
      .set('Idempotency-Key', newKey())
      .send({ skuId: id, locationCode: 'STORE_ALIGANJ', qty: 5 });
    expect(other.status).toBe(403);
  });

  test('AUDITOR and ORDER_DESK cannot receive stock', async () => {
    for (const role of ['AUDITOR', 'ORDER_DESK']) {
      const agent = await loginAs(role);
      const res = await agent
        .post('/api/inventory/inward')
        .set('Idempotency-Key', newKey())
        .send({ skuId: await skuId('SUGAR-1KG'), locationCode: 'GODOWN_MAIN', qty: 5 });
      expect(res.status).toBe(403);
    }
  });
});

describe('POST /api/inventory/adjust', () => {
  test('damage write-off removes stock and records a negative movement with the note', async () => {
    const agent = await loginAs('ADMIN');
    await setStock('OIL-SUN-1L', 'STORE_ALIGANJ', 10);
    const res = await agent
      .post('/api/inventory/adjust')
      .set('Idempotency-Key', newKey())
      .send({
        skuId: await skuId('OIL-SUN-1L'),
        locationCode: 'STORE_ALIGANJ',
        type: 'DAMAGE_WRITE_OFF',
        qty: -3,
        note: 'Leaking pouches',
      });
    expect(res.status).toBe(201);
    expect(res.body.balance.availableQty).toBe(7);
    const move = await StockMovement.findOne({ type: 'DAMAGE_WRITE_OFF' }).lean();
    expect(move).toMatchObject({ qty: -3, note: 'Leaking pouches' });
  });

  test('writing off more than is available is a 409 and leaves stock and ledger untouched', async () => {
    const agent = await loginAs('ADMIN');
    await setStock('OIL-SUN-1L', 'STORE_ALIGANJ', 2);
    const res = await agent
      .post('/api/inventory/adjust')
      .set('Idempotency-Key', newKey())
      .send({
        skuId: await skuId('OIL-SUN-1L'),
        locationCode: 'STORE_ALIGANJ',
        type: 'DAMAGE_WRITE_OFF',
        qty: -5,
        note: 'Broken',
      });
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect((await balance('OIL-SUN-1L', 'STORE_ALIGANJ')).availableQty).toBe(2);
    expect(await StockMovement.countDocuments()).toBe(0);
  });

  test('a damage write-off must be negative; a cycle count may go either way; a note is required', async () => {
    const agent = await loginAs('ADMIN');
    const id = await skuId('TEA-500G');
    const positiveWriteOff = await agent
      .post('/api/inventory/adjust')
      .set('Idempotency-Key', newKey())
      .send({ skuId: id, locationCode: 'GODOWN_MAIN', type: 'DAMAGE_WRITE_OFF', qty: 3, note: 'x' });
    expect(positiveWriteOff.status).toBe(400);
    const countUp = await agent.post('/api/inventory/adjust').set('Idempotency-Key', newKey()).send({
      skuId: id,
      locationCode: 'GODOWN_MAIN',
      type: 'CYCLE_COUNT_ADJUSTMENT',
      qty: 4,
      note: 'Found 4 extra in rack B',
    });
    expect(countUp.status).toBe(201);
    const noNote = await agent
      .post('/api/inventory/adjust')
      .set('Idempotency-Key', newKey())
      .send({ skuId: id, locationCode: 'GODOWN_MAIN', type: 'CYCLE_COUNT_ADJUSTMENT', qty: 4 });
    expect(noNote.status).toBe(400);
  });
});
