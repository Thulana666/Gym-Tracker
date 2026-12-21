// Local development database: a real mongod process (via mongodb-memory-server's binary
// manager) with a persistent data directory, so data survives restarts.
// Usage: npm run db   (keep it running while you use `npm run dev`)
import { MongoMemoryServer } from 'mongodb-memory-server';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const dbPath = process.env.T666_DB_PATH || path.join(homedir(), '.thulana666', 'mongo-data');
const port = Number(process.env.T666_DB_PORT || 27017);
mkdirSync(dbPath, { recursive: true });

const server = await MongoMemoryServer.create({
  instance: { port, dbPath, storageEngine: 'wiredTiger', ip: '127.0.0.1' },
});

console.log(`\nTHULANA_666 local MongoDB running`);
console.log(`  URI:     ${server.getUri()}thulana666`);
console.log(`  Data in: ${dbPath}`);
console.log(`Press Ctrl+C to stop.\n`);

async function shutdown() {
  await server.stop({ doCleanup: false });
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
setInterval(() => {}, 1 << 30);
