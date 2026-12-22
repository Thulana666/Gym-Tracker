import { after } from 'next/server';
import { z } from 'zod';
import { route, readJson, parse } from '@/lib/api';
import { HttpError } from '@/lib/errors';
import { objectId } from '@/lib/validators';
import { isOwner } from '@/lib/services/invites';
import { coachRules } from '@/lib/coach/provider';
import { countQuestion, countTokens, dailyLimit, usedToday } from '@/lib/coach/limits';
import { beginReply, checkCanAsk, finishReply, stopAsked } from '@/lib/coach/chats';
import { writeReply } from '@/lib/coach/reply';
import { running } from '@/lib/coach/running';

export const maxDuration = 200;
const TIME_LIMIT_MS = 180_000;

const askSchema = z
  .object({
    chatId: objectId.optional(),
    text: z.string().trim().max(2000, 'Keep a question under 2,000 characters.').default(''),
    again: z.boolean().default(false),
  })
  .refine((b) => (b.again ? !!b.chatId : b.text.length > 0), 'Write a question first.');

/**
 * Asks the coach. The answer streams back as one JSON object per line. It is also finished and
 * saved when the page is closed or the phone locks, so nothing already paid for gets lost.
 */
export const POST = route(async ({ req, user, today }) => {
  const ask = parse(askSchema, await readJson(req));
  const { ready, ownerOnly } = coachRules(req);
  if (!ready) throw new HttpError(503, 'The coach is not switched on yet.');
  if (ownerOnly && !(await isOwner(user._id))) throw new HttpError(403, 'Only the owner of this app can use the coach chat.');
  await checkCanAsk(user._id, ask);
  await countQuestion(user._id);
  const { chat, replyId } = await beginReply(user._id, ask);

  const encoder = new TextEncoder();
  let out;
  const send = (text) => {
    try {
      out?.enqueue(encoder.encode(text));
    } catch {
      out = null; // the page went away; keep writing the answer
    }
  };
  const emit = (event) => send(`${JSON.stringify(event)}\n`);

  const work = async () => {
    const control = new AbortController();
    running.set(replyId, control);
    const beat = setInterval(() => send('\n'), 10_000);
    // Stop may arrive at another server instance, so the saved flag is checked as well.
    const watch = setInterval(() => {
      stopAsked(chat._id, replyId)
        .then((stop) => stop && control.abort(new Error('stop')))
        .catch(() => {});
    }, 1500);
    const limit = setTimeout(() => control.abort(new Error('time')), TIME_LIMIT_MS);
    try {
      emit({ t: 'start', chat: { _id: chat._id, title: chat.title, lastAt: chat.lastAt }, question: chat.messages.at(-1) });
      const answer = await writeReply({ req, chat, user, today, emit, signal: control.signal });
      const message = await finishReply(user._id, chat._id, replyId, answer);
      await countTokens(user._id, answer.usage);
      emit({ t: 'done', message, used: await usedToday(user._id), limit: dailyLimit() });
    } catch (err) {
      console.error('[coach] answer not saved', err);
      emit({ t: 'lost', d: 'This answer could not be saved. Try again.' });
    } finally {
      clearInterval(beat);
      clearInterval(watch);
      clearTimeout(limit);
      running.delete(replyId);
      try {
        out?.close();
      } catch {}
    }
  };

  let job;
  const body = new ReadableStream({
    start(controller) {
      out = controller;
      job = work();
    },
    cancel() {
      out = null;
    },
  });
  after(() => job);
  return new Response(body, {
    headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'private, no-store, no-transform', 'X-Accel-Buffering': 'no' },
  });
});
