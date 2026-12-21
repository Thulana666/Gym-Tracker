import mongoose from 'mongoose';

export const { Schema } = mongoose;
export const ObjectId = Schema.Types.ObjectId;

export function model(name, schema) {
  return mongoose.models[name] || mongoose.model(name, schema);
}

/** Idempotency key for creates that may be replayed from the offline outbox. */
export function addClientIdIndex(schema) {
  schema.add({ clientId: { type: String, maxlength: 64 } });
  schema.index(
    { user: 1, clientId: 1 },
    { unique: true, partialFilterExpression: { clientId: { $type: 'string' } } }
  );
}
