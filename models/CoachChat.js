import { Schema, ObjectId, model } from './_helpers.js';

const str = (maxlength) => ({ type: String, default: '', maxlength });

// What the coach read to write an answer, so the athlete can check it against their own records.
const SourceSchema = new Schema(
  {
    tool: str(40),
    title: str(140),
    href: str(200),
    rows: [{ _id: false, label: str(120), value: str(200) }],
  },
  { _id: false }
);

// A change the coach suggested. Nothing is applied until the athlete approves it.
const ProposalSchema = new Schema({
  kind: { type: String, enum: ['move_workout', 'rest_day', 'change_sets', 'use_weight'], required: true },
  title: str(200),
  reason: str(400),
  note: str(300),
  before: str(200),
  after: str(200),
  data: { type: Schema.Types.Mixed, default: {} },
  status: { type: String, enum: ['open', 'applied', 'dismissed'], default: 'open' },
  decidedAt: Date,
});

const MessageSchema = new Schema({
  role: { type: String, enum: ['user', 'assistant'], required: true },
  text: str(24000),
  status: { type: String, enum: ['done', 'stopped', 'cut', 'failed'], default: 'done' },
  error: str(300),
  sources: [SourceSchema],
  proposals: [ProposalSchema],
  at: { type: Date, default: Date.now },
});

const ReplySchema = new Schema({ key: String, startedAt: Date, stop: { type: Boolean, default: false } }, { _id: false });

const CoachChatSchema = new Schema(
  {
    user: { type: ObjectId, ref: 'User', required: true },
    title: { type: String, default: 'New conversation', maxlength: 80 },
    messages: [MessageSchema],
    // Set while an answer is being written, so only one is written at a time.
    reply: { type: ReplySchema, default: undefined },
    lastAt: { type: Date, default: Date.now },
  },
  { timestamps: true }
);
CoachChatSchema.index({ user: 1, lastAt: -1 });

export default model('CoachChat', CoachChatSchema);
