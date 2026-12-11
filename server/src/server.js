const mongoose = require('mongoose');
const { env } = require('./config/env');
const { connectDB } = require('./config/db');
const { createApp } = require('./app');
const { ensureSlots } = require('./modules/slots/slot.service');

async function main() {
  const config = env();
  await connectDB(config.MONGODB_URI);
  // Keep two weeks of bookable slots ahead, so the live demo never runs out as days pass.
  console.log(`Slots checked: ${await ensureSlots()}`);
  const server = createApp().listen(config.PORT, () => {
    console.log(`API listening on port ${config.PORT} (${config.NODE_ENV})`);
  });

  // Finish in-flight requests and close the DB cleanly when Render stops the instance.
  const shutdown = (signal) => {
    console.log(`${signal} received, shutting down`);
    server.close(async () => {
      await mongoose.disconnect();
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10000).unref();
  };
  process.on('SIGTERM', shutdown);
  process.on('SIGINT', shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
