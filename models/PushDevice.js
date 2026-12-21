import { Schema, ObjectId, model } from './_helpers.js';

// One browser or installed app that agreed to notifications. `alertAt` is the rest end time
// (the phone's clock, in ms) it is waiting for; changing or clearing it cancels the old alert.
const PushDeviceSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true, index: true },
    endpoint: { type: String, required: true, unique: true, maxlength: 1000 },
    p256dh: { type: String, required: true, maxlength: 200 },
    auth: { type: String, required: true, maxlength: 100 },
    alertAt: { type: Number, default: null },
  },
  { timestamps: true }
);

export default model('PushDevice', PushDeviceSchema);
