const { MongoMemoryReplSet } = require('mongodb-memory-server');

// Transactions need a replica set, so tests run against a 1-node replica set.
module.exports = async () => {
  const replSet = await MongoMemoryReplSet.create({ replSet: { count: 1, storageEngine: 'wiredTiger' } });
  globalThis.__REPLSET__ = replSet;
  process.env.MONGODB_URI = replSet.getUri('gomtimart_test');
};
