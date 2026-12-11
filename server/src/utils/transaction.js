const mongoose = require('mongoose');

// Runs fn(session) in a MongoDB transaction. withTransaction retries automatically on
// transient errors such as write conflicts between concurrent requests.
async function runInTransaction(fn) {
  const session = await mongoose.startSession();
  try {
    return await session.withTransaction(() => fn(session));
  } finally {
    await session.endSession();
  }
}

module.exports = { runInTransaction };
