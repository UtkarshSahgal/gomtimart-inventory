const request = require('supertest');
const { createApp } = require('../src/app');
const { seedBasic } = require('../src/seedData');

const app = createApp();
const PASSWORD = 'Password@123';

// Seeds the base data set and returns a supertest agent logged in as the given role.
async function loginAs(role) {
  const emails = {
    ADMIN: 'admin@gomtimart.test',
    STORE_MANAGER: 'manager.gomtinagar@gomtimart.test',
    ORDER_DESK: 'orderdesk@gomtimart.test',
    AUDITOR: 'auditor@gomtimart.test',
  };
  const agent = request.agent(app);
  const res = await agent.post('/api/auth/login').send({ email: emails[role], password: PASSWORD });
  if (res.status !== 200) throw new Error(`login as ${role} failed: ${res.status} ${JSON.stringify(res.body)}`);
  return agent;
}

module.exports = { app, loginAs, seedBasic, PASSWORD };

const { Sku } = require('../src/modules/skus/sku.model');
const { InventoryBalance } = require('../src/modules/inventory/inventoryBalance.model');

async function skuId(code) {
  const sku = await Sku.findOne({ code }).lean();
  return sku._id.toString();
}

async function balance(code, location) {
  const sku = await Sku.findOne({ code }).lean();
  return InventoryBalance.findOne({ sku: sku._id, location }).lean();
}

async function setStock(code, location, availableQty, reservedQty = 0) {
  const sku = await Sku.findOne({ code }).lean();
  await InventoryBalance.updateOne({ sku: sku._id, location }, { availableQty, reservedQty });
}

let keyCounter = 0;
const newKey = () => `test-key-${Date.now()}-${++keyCounter}`;

module.exports.skuId = skuId;
module.exports.balance = balance;
module.exports.setStock = setStock;
module.exports.newKey = newKey;
