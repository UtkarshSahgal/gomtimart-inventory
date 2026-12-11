const os = require('node:os');
const mongoose = require('mongoose');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters-long';

beforeAll(async () => {
  // Jest blocks the driver's dynamic import('os'), so pass it in (mongoose issue #16596). Test-only.
  await mongoose.connect(process.env.MONGODB_URI, {
    runtimeAdapters: { os },
    dbName: `gomtimart_test_${process.env.JEST_WORKER_ID}`, // workers run in parallel; isolate their data
  });
  await mongoose.connection.syncIndexes();
});

afterEach(async () => {
  const { collections } = mongoose.connection;
  await Promise.all(Object.values(collections).map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
});
