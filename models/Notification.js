import { Schema, ObjectId, model } from './_helpers.js';

const NotificationSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    kind: { type: String, enum: ['pr', 'achievement', 'sync', 'info'], default: 'info' },
    title: { type: String, maxlength: 120 },
    body: { type: String, maxlength: 400 },
    link: { type: String, maxlength: 200 },
    read: { type: Boolean, default: false },
  },
  { timestamps: true }
);
NotificationSchema.index({ user: 1, createdAt: -1 });

export default model('Notification', NotificationSchema);
