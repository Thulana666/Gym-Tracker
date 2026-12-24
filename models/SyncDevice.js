import { Schema, ObjectId, model } from './_helpers.js';

// A phone with the 666 Sync app, linked to one account. Only a hash of its key is stored.
const SyncDeviceSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, default: '', maxlength: 60 },
    tokenHash: { type: String, required: true, unique: true },
    syncedAt: { type: Date, default: null },
    lastDay: { type: String, default: null }, // newest day that came with data
  },
  { timestamps: true }
);

export default model('SyncDevice', SyncDeviceSchema);
