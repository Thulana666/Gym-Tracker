import mongoose from 'mongoose';
import { HttpError } from './errors.js';

// Cache the connection across hot reloads and warm serverless invocations.
const cache = (globalThis.__t666db ||= { conn: null, promise: null });

export async function connectDB() {
  if (cache.conn && mongoose.connection.readyState === 1) return cache.conn;
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new HttpError(500, 'Database is not configured (MONGODB_URI missing).');
  if (!cache.promise) {
    mongoose.set('strictQuery', true);
    cache.promise = mongoose.connect(uri, {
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
