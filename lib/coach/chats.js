// Saved conversations. Every query includes the user id, so nobody can reach another account's.
import { randomUUID } from 'node:crypto';
import { HttpError } from '@/lib/errors';
import CoachChat from '@/models/CoachChat';
import { titleFrom } from './prompt';

const STALE_MS = 5 * 60_000; // an answer that never finished stops blocking its conversation
const MAX_CHATS = 200;
const MAX_MESSAGES = 120;

const notFound = () => new HttpError(404, 'Conversation not found.');
const writing = (chat) => !!chat.reply?.key && Date.now() - new Date(chat.reply.startedAt) < STALE_MS;
const free = () => ({ $or: [{ 'reply.key': { $exists: false } }, { 'reply.startedAt': { $lt: new Date(Date.now() - STALE_MS) } }] });

const view = ({ reply, user, __v, ...chat }) => ({ ...chat, writing: writing({ reply }) });

export async function listChats(userId) {
  const chats = await CoachChat.find({ user: userId }).sort({ lastAt: -1 }).limit(MAX_CHATS).select('title lastAt reply').lean();
  return chats.map(view);
}

export async function getChat(userId, id) {
  const chat = await CoachChat.findOne({ _id: id, user: userId }).lean();
  if (!chat) throw notFound();
  return view(chat);
}

export async function renameChat(userId, id, title) {
  const chat = await CoachChat.findOneAndUpdate({ _id: id, user: userId }, { $set: { title } }, { returnDocument: 'after' }).select('title lastAt reply').lean();
  if (!chat) throw notFound();
  return view(chat);
}

export async function deleteChat(userId, id) {
  const { deletedCount } = await CoachChat.deleteOne({ _id: id, user: userId });
  if (!deletedCount) throw notFound();
}

/** Checks that a question can be asked here, before it counts towards the daily limit. */
export async function checkCanAsk(userId, { chatId, again }) {
  if (!chatId) {
    if ((await CoachChat.countDocuments({ user: userId })) >= MAX_CHATS) throw new HttpError(409, `You have ${MAX_CHATS} conversations. Delete one to start another.`);
    return;
  }
  const chat = await CoachChat.findOne({ _id: chatId, user: userId }).select('reply messages.role').lean();
  if (!chat) throw notFound();
  if (writing(chat)) throw new HttpError(409, 'The coach is still answering your last question.');
  if (again && !chat.messages.some((m) => m.role === 'user')) throw new HttpError(400, 'There is no question to answer again.');
  if (!again && chat.messages.length >= MAX_MESSAGES) throw new HttpError(409, 'This conversation is full. Start a new one to keep going.');
}

/**
 * Saves the question and marks the conversation as being answered. `again` drops everything after
 * the last question so it can be answered once more.
 */
export async function beginReply(userId, { chatId, text, again }) {
  const now = new Date();
  const reply = { key: randomUUID(), startedAt: now, stop: false };
  if (!chatId) {
    const chat = await CoachChat.create({ user: userId, title: titleFrom(text), messages: [{ role: 'user', text, at: now }], reply, lastAt: now });
    return { chat: chat.toObject(), replyId: reply.key };
  }
  let change = { $push: { messages: { role: 'user', text, at: now } }, $set: { reply, lastAt: now } };
  const where = { _id: chatId, user: userId, ...free() };
  if (again) {
    const old = await CoachChat.findOne({ _id: chatId, user: userId }).lean();
    if (!old) throw notFound();
    const messages = old.messages.slice(0, old.messages.findLastIndex((m) => m.role === 'user') + 1);
    change = { $set: { messages, reply, lastAt: now } };
    where.lastAt = old.lastAt;
  }
  const chat = await CoachChat.findOneAndUpdate(where, change, { returnDocument: 'after', runValidators: true }).lean();
  if (!chat) throw new HttpError(409, 'The coach is still answering your last question.');
  return { chat, replyId: reply.key };
}

/** Saves the answer. Nothing is written if the conversation was deleted meanwhile. */
export async function finishReply(userId, chatId, replyId, answer) {
  const { text, status, error, sources, proposals } = answer;
  const chat = await CoachChat.findOneAndUpdate(
    { _id: chatId, user: userId, 'reply.key': replyId },
    { $push: { messages: { role: 'assistant', text, status, error, sources, proposals, at: new Date() } }, $unset: { reply: 1 }, $set: { lastAt: new Date() } },
    { returnDocument: 'after', runValidators: true }
  ).lean();
  return chat?.messages.at(-1) || null;
}

export async function askToStop(userId, chatId) {
  const chat = await CoachChat.findOneAndUpdate({ _id: chatId, user: userId, 'reply.key': { $exists: true } }, { $set: { 'reply.stop': true } }).select('reply').lean();
  return chat?.reply?.id || null;
}

export async function stopAsked(chatId, replyId) {
  const chat = await CoachChat.findById(chatId).select('reply').lean();
  return !chat || chat.reply?.key !== replyId || chat.reply.stop;
}

/** Records what the athlete decided about a suggested change. A decision is made once. */
export async function decide(userId, chatId, proposalId, status) {
  const res = await CoachChat.updateOne(
    { _id: chatId, user: userId, 'messages.proposals': { $elemMatch: { _id: proposalId, status: 'open' } } },
    { $set: { 'messages.$[].proposals.$[p].status': status, 'messages.$[].proposals.$[p].decidedAt': new Date() } },
    { arrayFilters: [{ 'p._id': proposalId, 'p.status': 'open' }] }
  );
  if (!res.matchedCount) throw new HttpError(409, 'That suggestion was already answered.');
}
