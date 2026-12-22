import { Schema, ObjectId, model } from './_helpers.js';

// `user` is the owner who made the invite, so deleting that account removes its invites too.
const InviteSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true, index: true },
    code: { type: String, required: true, unique: true, maxlength: 40 },
    note: { type: String, default: '', maxlength: 60 },
    maxUses: { type: Number, default: 1, min: 1, max: 10 },
    usedCount: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);
// MongoDB removes an invite once it has expired.
InviteSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default model('Invite', InviteSchema);
