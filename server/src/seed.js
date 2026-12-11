// Usage: npm run seed  (reads MONGODB_URI and SEED_PASSWORD from server/.env)
const mongoose = require('mongoose');
const { connectDB } = require('./config/db');
const { seedBasic } = require('./seedData');
const { InventoryBalance } = require('./modules/inventory/inventoryBalance.model');
const { StockMovement } = require('./modules/ledger/stockMovement.model');
const { User } = require('./modules/users/user.model');

const DAY = 24 * 60 * 60 * 1000;

// 30 days of past store sales so the low-stock report has a burn rate to work with.
async function seedSalesHistory() {
  if (await StockMovement.exists({})) return console.log('Ledger already has rows, skipping sales history');
  const admin = await User.findOne({ role: 'ADMIN' });
  const storeRows = await InventoryBalance.find({ location: { $ne: 'GODOWN_MAIN' } }).lean();
  const now = Date.now();
  const rows = [];
  storeRows.forEach((b, i) => {
    for (let day = 1; day <= 30; day++) {
      const qty = 1 + ((i + day) % 4);
      rows.push({
        sku: b.sku,
        location: b.location,
        type: 'SALE_OUT',
        qty: -qty,
        refType: 'ORDER',
        refId: new mongoose.Types.ObjectId(),
        actor: admin._id,
        note: 'Seeded sales history',
        createdAt: new Date(now - day * DAY),
        updatedAt: new Date(now - day * DAY),
      });
    }
  });
  // Raw driver insert keeps the back-dated createdAt values (Mongoose timestamps would overwrite them).
  await StockMovement.collection.insertMany(rows);
  console.log(`Inserted ${rows.length} historical SALE_OUT rows`);
}

async function main() {
  const { MONGODB_URI, SEED_PASSWORD, NODE_ENV } = process.env;
  if (!MONGODB_URI) throw new Error('MONGODB_URI is required');
  if (NODE_ENV === 'production' && !SEED_PASSWORD) throw new Error('SEED_PASSWORD is required in production');
  if (SEED_PASSWORD && SEED_PASSWORD.length < 8) throw new Error('SEED_PASSWORD must be at least 8 characters');

  await connectDB(MONGODB_URI);
  await mongoose.connection.syncIndexes();
  await seedBasic({ password: SEED_PASSWORD || 'Password@123' });
  await seedSalesHistory();
  console.log('Seed complete');
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});
