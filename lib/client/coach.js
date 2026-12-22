import { todayKey } from '../dates.js';
import { ApiError, get, post, del, api } from './api.js';
import { programBody } from './program.js';

const POLL_MS = 2000;
const FLUSH_MS = 45;

/** Asks the coach and yields its events as they arrive. Throws ApiError when the question is refused. */
async function* askCoach(body, signal) {
  let res;
  try {
    res = await fetch('/api/coach/messages', {
      method: 'POST',
      signal,
      credentials: 'same-origin',
      headers: { 'x-today': todayKey(), 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
  } catch (err) {
    if (err?.name === 'AbortError') throw err;
    throw new ApiError('You appear to be offline. Your question was not sent.', 0);
  }
  if (res.status === 401) {
    window.location.href = `/login?next=${encodeURIComponent(window.location.pathname + window.location.search)}`;
    throw new ApiError('Please sign in.', 401);
  }
  if (!res.headers.get('content-type')?.includes('ndjson')) {
    const data = await res.json().catch(() => null);
    throw new ApiError(data?.error || `Request failed (${res.status})`, res.status, data);
  }
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  for (;;) {
    const { value, done } = await reader.read();
    if (done) return;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop();
    for (const line of lines) if (line.trim()) yield JSON.parse(line);
  }
}

const EMPTY = { id: null, chat: null, live: null, loading: false, error: null };

/**
 * One open conversation: loads it, asks questions, shows the answer as it is written, and picks it
 * up again after a lost connection. The server finishes and saves every answer by itself, so
 * leaving the page or locking the phone loses nothing.
 */
export function createCoach() {
  let state = EMPTY;
  let tell = {}; // who wants to know when an answer starts and when it is saved
  let run = null;
  let poll = null;
  const subs = new Set();
  const set = (patch) => {
    state = { ...state, ...patch };
    subs.forEach((fn) => fn());
  };
  const halt = () => {
    run?.abort();
    run = null;
    clearTimeout(poll);
  };

  async function load(id, waiting) {
    try {
      const { chat } = await get(`/api/coach/chats/${id}`);
      if (state.id !== id || run) return;
      set({ chat, loading: false, error: null });
      if (chat.writing) poll = setTimeout(() => load(id, true), POLL_MS);
      else if (waiting) tell.settled?.();
    } catch (err) {
      if (state.id !== id || run) return;
      // Offline while waiting for an answer: keep what is on screen and try again.
      if (waiting && !err.status) poll = setTimeout(() => load(id, true), POLL_MS * 2);
      else set({ loading: false, error: err });
    }
  }

  /** @returns {Promise<{ refused?: string }>} the reason when the question was not accepted */
  async function ask({ text = '', again = false }) {
    if (run || state.chat?.writing) return { refused: 'The coach is still answering your last question.' };
    clearTimeout(poll);
    const before = state.chat;
    const old = before?.messages || [];
    const messages = again ? old.slice(0, old.findLastIndex((m) => m.role === 'user') + 1) : [...old, { _id: `new-${old.length}`, role: 'user', text }];
    const mine = new AbortController();
    run = mine;
    let live = { phase: 'thinking', text: '', doing: [], sources: [] };
    let timer = null;
    const show = (patch, soon) => {
      live = { ...live, ...patch };
      if (!soon) {
        clearTimeout(timer);
        timer = null;
        set({ live });
      } else if (!timer) {
        timer = setTimeout(() => {
          timer = null;
          if (run === mine) set({ live });
        }, FLUSH_MS);
      }
    };
    set({ chat: { ...before, messages }, live, error: null });
    let done = false;
    let lost = '';
    try {
      for await (const e of askCoach({ ...(before?._id ? { chatId: before._id } : {}), ...(again ? { again } : { text }) }, mine.signal)) {
        if (run !== mine) return {};
        if (e.t === 'start') {
          set({ id: e.chat._id, chat: { ...state.chat, ...e.chat } });
          tell.start?.(e.chat);
        } else if (e.t === 'doing') show({ phase: 'reading', doing: e.d });
        else if (e.t === 'source') show({ sources: [...live.sources, e.d] });
        else if (e.t === 'thinking') show({ phase: 'thinking', doing: [] });
        else if (e.t === 'reset') show({ phase: 'reading', text: '' });
        else if (e.t === 'text') show({ phase: 'writing', text: live.text + e.d }, true);
        else if (e.t === 'lost') lost = e.d;
        else if (e.t === 'done') {
          done = true;
          clearTimeout(timer);
          run = null;
          // No message means the conversation was deleted while it was being answered.
          set({ live: null, chat: e.message ? { ...state.chat, messages: [...state.chat.messages, e.message] } : state.chat });
          tell.settled?.({ used: e.used, limit: e.limit });
        }
      }
    } catch (err) {
      if (run !== mine) return {};
      if (err instanceof ApiError) {
        clearTimeout(timer);
        run = null;
        set({ live: null, chat: before });
        return { refused: err.message };
      }
    }
    clearTimeout(timer);
    if (done || run !== mine) return {};
    run = null;
    if (!state.id) {
      set({ live: null, chat: before });
      tell.settled?.();
      return { refused: 'The connection dropped before the coach received this.' };
    }
    // The connection broke part-way. The server is still writing, so wait for the saved answer.
    set({ live: null, chat: { ...state.chat, writing: !lost } });
    load(state.id, true);
    return {};
  }

  return {
    subscribe: (fn) => {
      subs.add(fn);
      return () => subs.delete(fn);
    },
    listen(handlers) {
      tell = handlers;
    },
    get: () => state,
    initial: () => EMPTY,
    open(id) {
      if (id === state.id) return;
      halt();
      set({ ...EMPTY, id, loading: !!id });
      if (id) load(id);
    },
    reload() {
      if (!state.id) return;
      set({ loading: true, error: null });
      load(state.id);
    },
    ask,
    async stop() {
      if (state.id) await post(`/api/coach/chats/${state.id}/stop`).catch(() => {});
    },
    rename(title) {
      if (state.chat) set({ chat: { ...state.chat, title } });
    },
    decided(proposalId, status) {
      if (!state.chat) return;
      const messages = state.chat.messages.map((m) => (m.proposals?.some((p) => p._id === proposalId) ? { ...m, proposals: m.proposals.map((p) => (p._id === proposalId ? { ...p, status } : p)) } : m));
      set({ chat: { ...state.chat, messages } });
    },
    close: halt,
  };
}

export const renameChat = (id, title) => api(`/api/coach/chats/${id}`, { method: 'PATCH', body: { title } });
export const deleteChat = (id) => del(`/api/coach/chats/${id}`);

const changed = () => new ApiError('Your plan has changed since this was suggested. Ask the coach again.', 409);

/** Carries out an approved suggestion through the same requests the rest of the app uses. */
const APPLY = {
  move_workout: ({ from, to }) => post('/api/schedule/reschedule', { from, to }),
  rest_day: ({ date }) => post('/api/schedule', { dateKey: date, templateId: null, note: 'Rest day' }),
  async change_sets({ blockId, before, after }) {
    const { program } = await get('/api/program');
    let found = false;
    const templates = program.templates.map((t) => ({
      ...t,
      blocks: t.blocks.map((b) => {
        if (String(b._id) !== blockId) return b;
        if (Object.keys(before).some((k) => b[k] !== before[k])) throw changed();
        found = true;
        return { ...b, ...after };
      }),
    }));
    if (!found) throw changed();
    await api('/api/program', { method: 'PUT', body: programBody({ ...program, templates }) });
  },
  use_weight: ({ exerciseId, basedOnSessionId, fromWeightKg, toWeightKg }) => post('/api/progress/recommendations', { exerciseId, basedOnSessionId, fromWeightKg, toWeightKg, status: 'accepted' }),
};

/** True when the day a suggestion was about has passed. */
export const isPast = (p) => [p.data?.from, p.data?.to, p.data?.date].some((d) => d && d < todayKey());

export async function decideProposal(chatId, p, status) {
  if (status === 'applied') await APPLY[p.kind](p.data);
  const save = () => api(`/api/coach/chats/${chatId}/proposals/${p._id}`, { method: 'PATCH', body: { status } });
  // The change itself is done by now, so noting the decision gets a second chance.
  await save().catch((err) => {
    if (!err.status) return save();
    if (err.status !== 409) throw err;
  });
}
