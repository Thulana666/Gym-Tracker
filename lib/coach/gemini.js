// Google Gemini for the coach, through Google's Interactions API. It takes and returns the same
// message blocks as the Claude connection, so reply.js works with either.
const HOST = 'https://generativelanguage.googleapis.com';

// Free on Google's free tier, best first. Every model has its own free limit, so when one is used
// up or busy the next one answers.
export const FREE_MODELS = ['gemini-helium', 'gemini-3.8-flash', 'gemini-4-hydrogen', 'gemini-3.6-flash', 'gemini-3.5-flash-lite'];

const MAX_OUTPUT = 16_000; // thinking counts towards this
const SILENCE_MS = 60_000;
const GIVE_UP_MS = 90_000; // no new attempt after this long, so a slow service ends in a clear message
const RETRY_MS = 800;
const REST_MS = 10 * 60_000;
const DECLINED = ['safety', 'recitation', 'language', 'prohibited_content', 'spii', 'blocklist', 'content_blocked'];
const GARBLED = ['malformed_function_call', 'malformed_tool_call', 'unexpected_tool_call', 'too_many_tool_calls', 'missing_thought_signature'];

export class GeminiError extends Error {
  name = 'GeminiError';
  constructor(status, code, message, daily = false) {
    super(message);
    Object.assign(this, { status, code, daily });
  }
}

const wait = (ms, signal) =>
  new Promise((resolve, reject) => {
    const stop = () => {
      clearTimeout(timer);
      reject(signal.reason);
    };
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', stop);
      resolve();
    }, ms);
    if (signal?.aborted) stop();
    else signal?.addEventListener('abort', stop, { once: true });
  });

const text = (t) => ({ type: 'text', text: t });

/**
 * The conversation as Google's steps. Earlier turns go in as one quoted transcript: Google expects
 * its own answers back together with its hidden reasoning, and only the text of them is saved.
 */
export function toSteps(messages) {
  const at = messages.findIndex((m) => Array.isArray(m.content));
  const question = messages[at].content.map((b) => text(b.text));
  const past = messages.slice(0, at).map((m) => `${m.role === 'user' ? 'Athlete' : 'Coach'}: ${m.content}`);
  if (past.length) question.splice(-1, 0, text(`<earlier_conversation>\n${past.join('\n\n')}\n</earlier_conversation>`));
  const steps = [{ type: 'user_input', content: question }];
  const names = new Map();
  for (const m of messages.slice(at + 1)) {
    for (const b of m.content) {
      if (b.type === 'tool_use') names.set(b.id, b.name);
      if (b.type === 'tool_result') steps.push({ type: 'function_result', call_id: b.tool_use_id, name: names.get(b.tool_use_id), result: [text(b.content)], ...(b.is_error ? { is_error: true } : {}) });
      else if (b.step) steps.push(b.step); // exactly as Google sent it
    }
  }
  return steps;
}

/** Turns an error reply, in Google's newer or older format, into one kind of error. */
export function readError(status, body, key = '') {
  const e = [body].flat()[0]?.error || {};
  const code = typeof e.code === 'string' ? e.code : String(e.status || '').toLowerCase();
  const message = key ? String(e.message || '').replaceAll(key, '[key]') : String(e.message || '');
  // Google reports a wrong key and a closed free tier as bad requests as well.
  const known = /api key/i.test(message) ? 401 : code === 'failed_precondition' ? 402 : status;
  const http = known || { quota_exceeded: 429, rate_limit_exceeded: 429, too_many_requests: 429, resource_exhausted: 429, authentication: 401, permission_denied: 403, invalid_request: 400, model_not_found: 404 }[code] || 500;
  const daily = http === 429 && (code === 'quota_exceeded' || /per ?day|daily/i.test(`${message} ${JSON.stringify(e.details || '')}`));
  return new GeminiError(http, code, message, daily);
}

/** The JSON events of a server-sent event stream. */
async function* events(body, touch) {
  let rest = '';
  for await (const chunk of body.pipeThrough(new TextDecoderStream())) {
    touch();
    rest += chunk;
    const parts = rest.split(/\r?\n\r?\n/);
    rest = parts.pop();
    for (const part of parts) {
      const data = part
        .split(/\r?\n/)
        .filter((l) => l.startsWith('data:'))
        .map((l) => l.slice(5).trimStart())
        .join('\n');
      if (data && data !== '[DONE]') yield JSON.parse(data);
    }
  }
}

/** Adds one piece of a step to what has arrived of it. */
function grow(entry, delta) {
  const { step } = entry;
  if (delta.type === 'text') {
    step.content ||= [];
    const last = step.content.at(-1);
    if (last?.type === 'text') last.text += delta.text || '';
    else step.content.push(text(delta.text || ''));
  } else if (delta.type === 'arguments_delta') entry.args += delta.arguments || '';
  else if (delta.type === 'thought_signature') step.signature = delta.signature;
  else if (delta.type === 'thought_summary' && delta.content) (step.summary ||= []).push(delta.content);
}

function toBlock({ step, args }) {
  if (step.type === 'model_output') return { type: 'text', text: (step.content || []).map((c) => c.text || '').join(''), step };
  if (step.type !== 'function_call') return { type: 'thinking', step };
  if (args) {
    try {
      step.arguments = JSON.parse(args);
    } catch {
      throw new GeminiError(502, 'malformed_function_call', 'The look-up request was not valid JSON.');
    }
  }
  return { type: 'tool_use', id: step.id, name: step.name, input: step.arguments || {}, step };
}

const refusal = () => ({ content: [], stop_reason: 'refusal', usage: {} });

/** One request to one model. */
async function ask(model, { key, baseURL, system, steps, tools, noTools, signal, silence }, write) {
  const quiet = new AbortController();
  let timer;
  const touch = () => {
    clearTimeout(timer);
    timer = setTimeout(() => quiet.abort(new GeminiError(504, 'deadline_exceeded', 'No answer in time.')), silence);
  };
  touch();
  try {
    const res = await fetch(`${baseURL}/v1/interactions`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'text/event-stream', 'x-goog-api-key': key },
      signal: AbortSignal.any([signal, quiet.signal]),
      body: JSON.stringify({
        model,
        store: false, // Google would otherwise keep the conversation for a day
        stream: true,
        system_instruction: system,
        input: steps,
        tools,
        generation_config: { max_output_tokens: MAX_OUTPUT, thinking_level: 'medium', thinking_summaries: 'none', ...(noTools ? { tool_choice: 'none' } : {}) },
      }),
    });
    if (!res.ok) throw readError(res.status, await res.json().catch(() => null), key);
    const found = [];
    for await (const e of events(res.body, touch)) {
      if (e.event_type === 'error') throw readError(0, e, key);
      if (e.event_type === 'step.start') {
        found[e.index] = { step: structuredClone(e.step), args: '' };
        if (e.step.type === 'model_output') for (const c of e.step.content || []) if (c.text) write(c.text);
      } else if (e.event_type === 'step.delta' && found[e.index]) {
        grow(found[e.index], e.delta);
        if (e.delta.type === 'text' && e.delta.text) write(e.delta.text);
      } else if (e.event_type === 'interaction.completed') {
        const { status, usage: u = {} } = e.interaction;
        if (!['completed', 'requires_action', 'incomplete'].includes(status)) throw new GeminiError(500, status, 'The answer was not finished.');
        const content = found.filter(Boolean).map(toBlock);
        const calls = content.some((b) => b.type === 'tool_use');
        const cached = u.total_cached_tokens || 0;
        return {
          content,
          stop_reason: status === 'incomplete' ? 'max_tokens' : calls ? 'tool_use' : 'end_turn',
          usage: { input_tokens: Math.max(0, (u.total_input_tokens || 0) - cached), cache_read_input_tokens: cached, output_tokens: (u.total_output_tokens || 0) + (u.total_thought_tokens || 0) },
        };
      }
    }
    throw new GeminiError(502, 'cut_off', 'The answer stopped part-way.');
  } catch (err) {
    if (signal.aborted) throw signal.reason;
    if (DECLINED.includes(err.code)) return refusal();
    if (quiet.signal.aborted) throw quiet.signal.reason;
    throw err instanceof GeminiError ? err : new GeminiError(503, 'network', err.message);
  } finally {
    clearTimeout(timer);
  }
}

// Of several failures, the most useful one to report: what passes soonest, then the daily limit,
// then a request or a model that Google does not accept.
const weight = (e) => (e.status === 404 ? 0 : e.status === 400 ? 1 : e.daily ? 2 : 3);

// Models whose free daily limit is used up, so the next question does not try them again at once.
const resting = new Map();

async function run(opts, write) {
  const steps = toSteps(opts.messages);
  const until = Date.now() + GIVE_UP_MS;
  let wrote = false;
  const put = (t) => {
    wrote = true;
    write(t);
  };
  let failed;
  for (const model of opts.models) {
    if (resting.get(model) > Date.now()) {
      failed ||= new GeminiError(429, 'quota_exceeded', 'Used up for today.', true);
      continue;
    }
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await ask(model, { ...opts, steps }, put);
      } catch (err) {
        if (opts.signal.aborted || wrote || !(err instanceof GeminiError)) throw err;
        const passing = err.status >= 500 || GARBLED.includes(err.code);
        // A wrong key or a closed project fails for every model. Anything else may work with the next.
        if (!passing && ![400, 404, 429].includes(err.status)) throw err;
        console.warn('[coach] google', model, err.status, err.code);
        if (err.daily) resting.set(model, Date.now() + REST_MS);
        if (!failed || weight(err) > weight(failed)) failed = err;
        if (Date.now() > until) throw failed;
        if (!passing || attempt > 0 || err.code === 'deadline_exceeded') break;
        await wait(opts.retry ?? RETRY_MS, opts.signal);
      }
    }
  }
  throw failed;
}

/** Starts one streamed model call: `.on('text', fn)` and `.finalMessage()`, like Claude's stream. */
export function geminiStream(opts) {
  const listeners = [];
  const done = run({ baseURL: HOST, silence: SILENCE_MS, ...opts }, (t) => listeners.forEach((fn) => fn(t)));
  done.catch(() => {}); // reported by finalMessage()
  return {
    on: (event, fn) => event === 'text' && listeners.push(fn),
    finalMessage: () => done,
  };
}

/** Hours until Google's daily limits start again, at midnight in California. */
export function hoursToReset(now = new Date()) {
  const [h, m] = new Intl.DateTimeFormat('en-GB', { timeZone: 'America/Los_Angeles', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
    .format(now)
    .split(':')
    .map(Number);
  return Math.max(1, Math.round(24 - h - m / 60));
}
