import { HttpError } from '@/lib/errors';
import CoachUsage from '@/models/CoachUsage';

const PER_MINUTE = 6;
export const dailyLimit = () => Math.max(1, Math.floor(Number(process.env.COACH_DAILY_MESSAGES)) || 40);

// The server's own day: the athlete's local day is sent by the browser and could be changed.
const serverDay = () => new Date().toISOString().slice(0, 10);

export async function usedToday(userId) {
  return (await CoachUsage.findOne({ user: userId, day: serverDay() }).select('messages').lean())?.messages || 0;
}

/** Counts one question, or refuses it. The check and the count are one database step. */
export async function countQuestion(userId) {
  const day = serverDay();
  const max = dailyLimit();
  const now = new Date();
  await CoachUsage.updateOne({ user: userId, day }, { $setOnInsert: { createdAt: now } }, { upsert: true }).catch((err) => {
    if (err.code !== 11000) throw err; // two first questions at once: the counter exists now
  });
  const ok = await CoachUsage.findOneAndUpdate(
    {
      user: userId,
      day,
      messages: { $lt: max },
      $or: [{ [`recent.${PER_MINUTE - 1}`]: { $exists: false } }, { 'recent.0': { $lt: new Date(now - 60_000) } }],
    },
    { $inc: { messages: 1 }, $push: { recent: { $each: [now], $slice: -PER_MINUTE } } }
  ).lean();
  if (ok) return;
  if ((await usedToday(userId)) >= max) throw new HttpError(429, `You have used all ${max} questions for today. They reset at midnight UTC.`);
  throw new HttpError(429, 'That is a lot of questions in one minute. Give it a moment, then ask again.');
}

export async function countTokens(userId, { input, cached, output }) {
  await CoachUsage.updateOne({ user: userId, day: serverDay() }, { $inc: { inputTokens: input, cachedTokens: cached, outputTokens: output } });
}
