import { Schema, ObjectId, model } from './_helpers.js';

// Reschedules: on `dateKey`, train `templateId` (or rest when null) instead of the plan.
const ScheduleOverrideSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    dateKey: { type: String, required: true },
    templateId: { type: ObjectId, default: null },
    note: { type: String, default: '', maxlength: 200 },
  },
  { timestamps: true }
);
ScheduleOverrideSchema.index({ user: 1, dateKey: 1 }, { unique: true });

export default model('ScheduleOverride', ScheduleOverrideSchema);
