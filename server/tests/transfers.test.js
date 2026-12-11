const { loginAs, seedBasic, PASSWORD, skuId, balance, setStock, newKey } = require('./helpers');
const { StockMovement } = require('../src/modules/ledger/stockMovement.model');

beforeEach(() => seedBasic({ password: PASSWORD }));

async function createTransfer(agent, { from = 'GODOWN_MAIN', to = 'STORE_GOMTI_NAGAR', lines } = {}) {
  return agent
    .post('/api/transfers')
    .set('Idempotency-Key', newKey())
    .send({ fromLocation: from, toLocation: to, lines: lines ?? [{ skuId: await skuId('ATTA-5KG'), qty: 20 }] });
}

async function receive(agent, transfer, receivedQty, key = newKey()) {
  return agent
    .post(`/api/transfers/${transfer._id}/receive`)
    .set('Idempotency-Key', key)
    .send({ lines: transfer.lines.map((l) => ({ skuId: l.sku._id, receivedQty: receivedQty ?? l.qty })) });
}

test('full cycle: request, dispatch, receive moves stock from godown to store with two ledger rows', async () => {
  const admin = await loginAs('ADMIN');
  await setStock('ATTA-5KG', 'GODOWN_MAIN', 100);
  await setStock('ATTA-5KG', 'STORE_GOMTI_NAGAR', 5);

  const created = await createTransfer(admin);
  expect(created.status).toBe(201);
  expect(created.body.transfer).toMatchObject({
    status: 'REQUESTED',
    fromLocation: 'GODOWN_MAIN',
    toLocation: 'STORE_GOMTI_NAGAR',
  });
  expect(created.body.transfer.transferNo).toMatch(/^TRF-/);
  expect((await balance('ATTA-5KG', 'GODOWN_MAIN')).availableQty).toBe(100); // requesting moves nothing

  const dispatched = await admin.post(`/api/transfers/${created.body.transfer._id}/dispatch`);
  expect(dispatched.status).toBe(200);
  expect(dispatched.body.transfer.status).toBe('IN_TRANSIT');
  expect((await balance('ATTA-5KG', 'GODOWN_MAIN')).availableQty).toBe(80);
  expect((await balance('ATTA-5KG', 'STORE_GOMTI_NAGAR')).availableQty).toBe(5); // not there yet

  const received = await receive(admin, dispatched.body.transfer);
  expect(received.status).toBe(200);
  expect(received.body.transfer.status).toBe('RECEIVED');
  expect((await balance('ATTA-5KG', 'STORE_GOMTI_NAGAR')).availableQty).toBe(25);

  const moves = await StockMovement.find({ refType: 'TRANSFER' }).sort({ createdAt: 1 }).lean();
  expect(moves.map((m) => [m.type, m.location, m.qty])).toEqual([
    ['TRANSFER_OUT', 'GODOWN_MAIN', -20],
    ['TRANSFER_IN', 'STORE_GOMTI_NAGAR', 20],
  ]);
  expect(received.body.transfer.history.map((h) => h.status)).toEqual(['REQUESTED', 'IN_TRANSIT', 'RECEIVED']);
});

test('receiving fewer units than sent marks the transfer DISCREPANCY and adds only what arrived', async () => {
  const admin = await loginAs('ADMIN');
  await setStock('ATTA-5KG', 'STORE_GOMTI_NAGAR', 0);
  const { body } = await createTransfer(admin);
  const dispatched = await admin.post(`/api/transfers/${body.transfer._id}/dispatch`);
  const res = await receive(admin, dispatched.body.transfer, 17);
  expect(res.body.transfer.status).toBe('DISCREPANCY');
  expect(res.body.transfer.lines[0]).toMatchObject({ qty: 20, receivedQty: 17 });
  expect((await balance('ATTA-5KG', 'STORE_GOMTI_NAGAR')).availableQty).toBe(17);
});

test('receiving the same transfer twice with the same key adds stock once (network retry)', async () => {
  const admin = await loginAs('ADMIN');
  await setStock('ATTA-5KG', 'STORE_GOMTI_NAGAR', 0);
  const { body } = await createTransfer(admin);
  const dispatched = await admin.post(`/api/transfers/${body.transfer._id}/dispatch`);
  const key = newKey();
  const first = await receive(admin, dispatched.body.transfer, undefined, key);
  const retry = await receive(admin, dispatched.body.transfer, undefined, key);
  expect(retry.status).toBe(200);
  expect(retry.body).toEqual(first.body);
  expect((await balance('ATTA-5KG', 'STORE_GOMTI_NAGAR')).availableQty).toBe(20);
  expect(await StockMovement.countDocuments({ type: 'TRANSFER_IN' })).toBe(1);
});

test('receiving again with a new key is rejected as an invalid transition', async () => {
  const admin = await loginAs('ADMIN');
  const { body } = await createTransfer(admin);
  const dispatched = await admin.post(`/api/transfers/${body.transfer._id}/dispatch`);
  expect((await receive(admin, dispatched.body.transfer)).status).toBe(200);
  const again = await receive(admin, dispatched.body.transfer);
  expect(again.status).toBe(409);
  expect(again.body.error.code).toBe('INVALID_TRANSITION');
});

test('dispatching with too little stock at the source is a 409 and the transfer stays REQUESTED', async () => {
  const admin = await loginAs('ADMIN');
  await setStock('ATTA-5KG', 'GODOWN_MAIN', 3);
  const { body } = await createTransfer(admin);
  const res = await admin.post(`/api/transfers/${body.transfer._id}/dispatch`);
  expect(res.status).toBe(409);
  expect(res.body.error.code).toBe('INSUFFICIENT_STOCK');
  const list = await admin.get('/api/transfers');
  expect(list.body.items[0].status).toBe('REQUESTED');
  expect((await balance('ATTA-5KG', 'GODOWN_MAIN')).availableQty).toBe(3);
});

test('receiving a transfer that was never dispatched is a 409', async () => {
  const admin = await loginAs('ADMIN');
  const { body } = await createTransfer(admin);
  const transfer = { ...body.transfer };
  const res = await receive(admin, transfer);
  expect(res.status).toBe(409);
  expect(res.body.error.code).toBe('INVALID_TRANSITION');
});

test('a REQUESTED transfer can be cancelled; an IN_TRANSIT one cannot', async () => {
  const admin = await loginAs('ADMIN');
  const a = (await createTransfer(admin)).body.transfer;
  const cancelled = await admin.post(`/api/transfers/${a._id}/cancel`);
  expect(cancelled.status).toBe(200);
  expect(cancelled.body.transfer.status).toBe('CANCELLED');

  const b = (await createTransfer(admin)).body.transfer;
  await admin.post(`/api/transfers/${b._id}/dispatch`).expect(200);
  const res = await admin.post(`/api/transfers/${b._id}/cancel`);
  expect(res.status).toBe(409);
});

test('the receipt must list every line once, and cannot receive more than was sent', async () => {
  const admin = await loginAs('ADMIN');
  const lines = [
    { skuId: await skuId('ATTA-5KG'), qty: 5 },
    { skuId: await skuId('SUGAR-1KG'), qty: 5 },
  ];
  const { body } = await createTransfer(admin, { lines });
  const t = (await admin.post(`/api/transfers/${body.transfer._id}/dispatch`)).body.transfer;
  const missingLine = await admin
    .post(`/api/transfers/${t._id}/receive`)
    .set('Idempotency-Key', newKey())
    .send({ lines: [{ skuId: lines[0].skuId, receivedQty: 5 }] });
  expect(missingLine.status).toBe(400);
  const tooMany = await admin
    .post(`/api/transfers/${t._id}/receive`)
    .set('Idempotency-Key', newKey())
    .send({
      lines: [
        { skuId: lines[0].skuId, receivedQty: 6 },
        { skuId: lines[1].skuId, receivedQty: 5 },
      ],
    });
  expect(tooMany.status).toBe(400);
});

test('a transfer naming a SKU that does not exist is a 404 and is not saved', async () => {
  const admin = await loginAs('ADMIN');
  const res = await createTransfer(admin, { lines: [{ skuId: '507f1f77bcf86cd799439011', qty: 1 }] });
  expect(res.status).toBe(404);
  expect(res.body.error.message).toBe('SKU not found');
  expect((await admin.get('/api/transfers')).body.items).toHaveLength(0);
});

test('from and to must differ', async () => {
  const admin = await loginAs('ADMIN');
  const res = await createTransfer(admin, { from: 'GODOWN_MAIN', to: 'GODOWN_MAIN' });
  expect(res.status).toBe(400);
});

test('a store manager can request stock for their store and receive it, but cannot dispatch from the godown', async () => {
  const manager = await loginAs('STORE_MANAGER'); // Gomti Nagar
  const admin = await loginAs('ADMIN');
  const { body, status } = await createTransfer(manager);
  expect(status).toBe(201);
  expect((await manager.post(`/api/transfers/${body.transfer._id}/dispatch`)).status).toBe(403);
  const t = (await admin.post(`/api/transfers/${body.transfer._id}/dispatch`)).body.transfer;
  expect((await receive(manager, t)).status).toBe(200);
});

test('a store manager cannot create a transfer between two other locations; ORDER_DESK and AUDITOR cannot transfer', async () => {
  const manager = await loginAs('STORE_MANAGER');
  expect((await createTransfer(manager, { from: 'GODOWN_MAIN', to: 'STORE_ALIGANJ' })).status).toBe(403);
  for (const role of ['ORDER_DESK', 'AUDITOR']) {
    expect((await createTransfer(await loginAs(role))).status).toBe(403);
  }
});

test('GET /api/transfers filters by status', async () => {
  const admin = await loginAs('ADMIN');
  const a = (await createTransfer(admin)).body.transfer;
  await createTransfer(admin);
  await admin.post(`/api/transfers/${a._id}/dispatch`).expect(200);
  const inTransit = await admin.get('/api/transfers?status=IN_TRANSIT');
  expect(inTransit.body.items.map((t) => t._id)).toEqual([a._id]);
  expect(inTransit.body.items[0].lines[0].sku.code).toBe('ATTA-5KG');
});
