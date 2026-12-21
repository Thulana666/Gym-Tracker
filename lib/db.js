import mongoose from 'mongoose';
import { HttpError } from './errors.js';

// Cache the connection across hot reloads and warm serverless invocations.
const cache = (globalThis.__t666db ||= { conn: null, promise: null });

export const DEFAULT_DB = 'thulana666';

/**
 * The database to use when the connection string does not name one. The MongoDB Atlas
 * integration on Vercel sets a URI without a database, which would otherwise put the data
 * in MongoDB's default "test" database. MONGODB_DB overrides both.
 */
export function dbNameFor(uri, env = process.env) {
  if (env.MONGODB_DB) return env.MONGODB_DB;
  try {
    return new URL(uri).pathname.replace(/^\/+/, '') ? undefined : DEFAULT_DB;
  } catch {
    return undefined; // multi-host URIs don't parse as URLs; let the driver read them
  }
}

export async function connectDB() {
  if (cache.conn && mongoose.connection.readyState === 1) return cache.conn;
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new HttpError(500, 'Database is not configured (MONGODB_URI missing).');
  if (!cache.promise) {
    mongoose.set('strictQuery', true);
    const dbName = dbNameFor(uri);
    cache.promise = mongoose.connect(uri, {
      ...(dbName && { dbName }),
      bufferCommands: false,
      maxPoolSize: 10,
      serverSelectionTimeoutMS: 8000,
    });
  }
  try {
    cache.conn = await cache.promise;
  } catch (err) {
    cache.promise = null;
    throw new HttpError(503, 'Could not reach the database. Check MONGODB_URI and that MongoDB is running.', err.message);
  }
  return cache.conn;
}
