const { loginAs, seedBasic, PASSWORD, skuId, balance, setStock, newKey } = require('./helpers');
const { StockMovement } = require('../src/modules/ledger/stockMovement.model');

beforeEach(() => seedBasic({ password: PASSWORD }));

async function placeOrder(agent, lines, locationCode = 'STORE_GOMTI_NAGAR', key = newKey()) {
  return agent.post('/api/orders').set('Idempotency-Key', key).send({ locationCode, lines });
}

describe('placing an order', () => {
  test('moves stock from available to reserved and writes a RESERVE row per line', async () => {
    const agent = await loginAs('ORDER_DESK');
    await setStock('ATTA-5KG', 'STORE_GOMTI_NAGAR', 10);
    await setStock('SUGAR-1KG', 'STORE_GOMTI_NAGAR', 10);
    const res = await placeOrder(agent, [
      { skuId: await skuId('ATTA-5KG'), qty: 3 },
      { skuId: await skuId('SUGAR-1KG'), qty: 2 },
    ]);
    expect(res.status).toBe(201);
    expect(res.body.order).toMatchObject({ status: 'RESERVED', locationCode: 'STORE_GOMTI_NAGAR' });
    expect(res.body.order.orderNo).toMatch(/^ORD-/);
    expect(await balance('ATTA-5KG', 'STORE_GOMTI_NAGAR')).toMatchObject({ availableQty: 7, reservedQty: 3 });
    expect(await balance('SUGAR-1KG', 'STORE_GOMTI_NAGAR')).toMatchObject({ availableQty: 8, reservedQty: 2 });
    const moves = await StockMovement.find({ type: 'RESERVE' }).lean();
    expect(moves).toHaveLength(2);
    expect(moves.every((m) => m.refType === 'ORDER' && m.refId.toString() === res.body.order._id)).toBe(true);
  });

  test('a short line rejects the whole order with 409 and leaves every line untouched', async () => {
    const agent = await loginAs('ORDER_DESK');
    await setStock('ATTA-5KG', 'STORE_GOMTI_NAGAR', 10);
    await setStock('SUGAR-1KG', 'STORE_GOMTI_NAGAR', 1);
    const res = await placeOrder(agent, [
      { skuId: await skuId('ATTA-5KG'), qty: 3 },
      { skuId: await skuId('SUGAR-1KG'), qty: 2 },
    ]);
    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_STOCK');
    expect(res.body.error.message).toContain('SUGAR-1KG');
    expect(await balance('ATTA-5KG', 'STORE_GOMTI_NAGAR')).toMatchObject({ availableQty: 10, reservedQty: 0 });
    expect(await StockMovement.countDocuments()).toBe(0);
  });

  test('the same SKU twice in one order is a 400', async () => {
    const agent = await loginAs('ORDER_DESK');
    const id = await skuId('ATTA-5KG');
    const res = await placeOrder(agent, [
      { skuId: id, qty: 1 },
      { skuId: id, qty: 1 },
    ]);
    expect(res.status).toBe(400);
  });

  test('an empty order and more than 20 lines are rejected', async () => {
    const agent = await loginAs('ORDER_DESK');
    expect((await placeOrder(agent, [])).status).toBe(400);
    const id = await skuId('ATTA-5KG');
    expect(
      (
        await placeOrder(
          agent,
          Array.from({ length: 21 }, () => ({ skuId: id, qty: 1 })),
        )
      ).status,
    ).toBe(400);
  });

  test('retrying with the same Idempotency-Key does not reserve twice', async () => {
    const agent = await loginAs('ORDER_DESK');
    await setStock('ATTA-5KG', 'STORE_GOMTI_NAGAR', 10);
    const key = newKey();
    const lines = [{ skuId: await skuId('ATTA-5KG'), qty: 4 }];
    const first = await placeOrder(agent, lines, 'STORE_GOMTI_NAGAR', key);
    const retry = await placeOrder(agent, lines, 'STORE_GOMTI_NAGAR', key);
    expect(retry.body.order._id).toBe(first.body.order._id);
    expect(await balance('ATTA-5KG', 'STORE_GOMTI_NAGAR')).toMatchObject({ availableQty: 6, reservedQty: 4 });
  });

  test('STORE_MANAGER cannot place orders for another store; AUDITOR cannot place orders', async () => {
    const manager = await loginAs('STORE_MANAGER');
    const res = await placeOrder(manager, [{ skuId: await skuId('ATTA-5KG'), qty: 1 }], 'STORE_ALIGANJ');
    expect(res.status).toBe(403);
    const auditor = await loginAs('AUDITOR');
    expect((await placeOrder(auditor, [{ skuId: await skuId('ATTA-5KG'), qty: 1 }])).status).toBe(403);
  });
});

describe('dispatch and cancel', () => {
  async function reservedOrder(agent, qty = 3) {
    await setStock('ATTA-5KG', 'STORE_GOMTI_NAGAR', 10);
    const res = await placeOrder(agent, [{ skuId: await skuId('ATTA-5KG'), qty }]);
    return res.body.order;
  }

  test('dispatch removes the reserved stock and writes SALE_OUT', async () => {
    const agent = await loginAs('ORDER_DESK');
    const order = await reservedOrder(agent);
    const res = await agent.post(`/api/orders/${order._id}/dispatch`);
    expect(res.status).toBe(200);
    expect(res.body.order.status).toBe('DISPATCHED');
    expect(await balance('ATTA-5KG', 'STORE_GOMTI_NAGAR')).toMatchObject({ availableQty: 7, reservedQty: 0 });
    expect(await StockMovement.findOne({ type: 'SALE_OUT' }).lean()).toMatchObject({ qty: -3 });
  });

  test('cancel returns reserved stock to available and writes RELEASE', async () => {
    const agent = await loginAs('ORDER_DESK');
    const order = await reservedOrder(agent);
    const res = await agent.post(`/api/orders/${order._id}/cancel`);
    expect(res.status).toBe(200);
    expect(res.body.order.status).toBe('CANCELLED');
    expect(await balance('ATTA-5KG', 'STORE_GOMTI_NAGAR')).toMatchObject({ availableQty: 10, reservedQty: 0 });
    expect(await StockMovement.findOne({ type: 'RELEASE' }).lean()).toMatchObject({ qty: 3 });
  });

  test('dispatching twice, or cancelling a dispatched order, is a 409 and changes nothing', async () => {
    const agent = await loginAs('ORDER_DESK');
    const order = await reservedOrder(agent);
    await agent.post(`/api/orders/${order._id}/dispatch`).expect(200);
    const again = await agent.post(`/api/orders/${order._id}/dispatch`);
    expect(again.status).toBe(409);
    expect(again.body.error.code).toBe('INVALID_STATE');
    expect((await agent.post(`/api/orders/${order._id}/cancel`)).status).toBe(409);
    expect(await balance('ATTA-5KG', 'STORE_GOMTI_NAGAR')).toMatchObject({ availableQty: 7, reservedQty: 0 });
    expect(await StockMovement.countDocuments({ type: 'SALE_OUT' })).toBe(1);
  });

  test('dispatch and cancel fired at the same time: exactly one wins', async () => {
    const agent = await loginAs('ORDER_DESK');
    const order = await reservedOrder(agent);
    const [a, b] = await Promise.all([
      agent.post(`/api/orders/${order._id}/dispatch`),
      agent.post(`/api/orders/${order._id}/cancel`),
    ]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    const bal = await balance('ATTA-5KG', 'STORE_GOMTI_NAGAR');
    expect(bal.reservedQty).toBe(0);
    expect([7, 10]).toContain(bal.availableQty);
  });

  test('unknown order id is a 404', async () => {
    const agent = await loginAs('ORDER_DESK');
    const res = await agent.post('/api/orders/64b000000000000000000000/dispatch');
    expect(res.status).toBe(404);
    expect(res.body.error.message).toBe('Order not found');
  });
});

describe('GET /api/orders', () => {
  test('lists orders newest first, filterable by status', async () => {
    const agent = await loginAs('ORDER_DESK');
    await setStock('ATTA-5KG', 'STORE_GOMTI_NAGAR', 10);
    const id = await skuId('ATTA-5KG');
    const first = (await placeOrder(agent, [{ skuId: id, qty: 1 }])).body.order;
    const second = (await placeOrder(agent, [{ skuId: id, qty: 1 }])).body.order;
    await agent.post(`/api/orders/${first._id}/cancel`).expect(200);
    const all = await agent.get('/api/orders');
    expect(all.body.items.map((o) => o._id)).toEqual([second._id, first._id]);
    expect(all.body.items[0].lines[0].sku.code).toBe('ATTA-5KG');
    const cancelled = await agent.get('/api/orders?status=CANCELLED');
    expect(cancelled.body.items.map((o) => o._id)).toEqual([first._id]);
  });
});
