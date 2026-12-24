import { Schema, ObjectId, model } from './_helpers.js';

// The short code typed into 666 Sync to link a phone. Works once, for a few minutes.
const SyncCodeSchema = new Schema({
  user: { type: ObjectId, ref: 'User', required: true, index: true },
  codeHash: { type: String, required: true, unique: true },
  expiresAt: { type: Date, required: true },
});
// MongoDB clears codes once they have expired.
SyncCodeSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default model('SyncCode', SyncCodeSchema);
