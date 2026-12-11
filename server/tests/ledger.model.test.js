const mongoose = require('mongoose');
const { StockMovement } = require('../src/modules/ledger/stockMovement.model');

const id = () => new mongoose.Types.ObjectId();

async function makeMovement() {
  return StockMovement.create({
    sku: id(),
    location: 'GODOWN_MAIN',
    type: 'PURCHASE_IN',
    qty: 5,
    refType: 'INWARD',
    refId: id(),
    actor: id(),
  });
}

const blocked = {
  updateOne: (m) => StockMovement.updateOne({ _id: m._id }, { qty: 1 }),
  updateMany: () => StockMovement.updateMany({}, { qty: 1 }),
  findOneAndUpdate: (m) => StockMovement.findOneAndUpdate({ _id: m._id }, { qty: 1 }),
  findOneAndDelete: (m) => StockMovement.findOneAndDelete({ _id: m._id }),
  findOneAndReplace: (m) => StockMovement.findOneAndReplace({ _id: m._id }, { qty: 1 }),
  replaceOne: (m) => StockMovement.replaceOne({ _id: m._id }, { qty: 1 }),
  deleteOne: (m) => StockMovement.deleteOne({ _id: m._id }),
  deleteMany: () => StockMovement.deleteMany({}),
  'document deleteOne': (m) => m.deleteOne(),
  'document save after edit': (m) => {
    m.qty = 99;
    return m.save();
  },
  bulkWrite: (m) => StockMovement.bulkWrite([{ deleteOne: { filter: { _id: m._id } } }]),
};

test.each(Object.entries(blocked))('ledger rejects %s and the row is unchanged', async (_name, op) => {
  const m = await makeMovement();
  await expect(op(m)).rejects.toThrow('StockMovement ledger is append-only');
  const stored = await StockMovement.findById(m._id).lean();
  expect(stored.qty).toBe(5);
});

test('new ledger rows can still be inserted', async () => {
  await makeMovement();
  await StockMovement.insertMany([
    { sku: id(), location: 'STORE_ALIGANJ', type: 'SALE_OUT', qty: -1, refType: 'ORDER', refId: id(), actor: id() },
  ]);
  expect(await StockMovement.countDocuments()).toBe(2);
});
