import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { geminiStream, hoursToReset, readError, toSteps } from '../lib/coach/gemini.js';
import { contextBlock, TRAINING_SYSTEM } from '../lib/coach/prompt.js';
import { trainingOnly } from '../lib/coach/shape.js';
import { buildCards } from '../lib/coach/cards.js';

// A stand-in for Google: each model name maps to what it answers, one entry per request.
const plans = new Map();
const seen = [];
const server = createServer(async (req, res) => {
  let raw = '';
  for await (const c of req) raw += c;
  const body = JSON.parse(raw);
  seen.push({ url: req.url, key: req.headers['x-goog-api-key'], body });
  const plan = plans.get(body.model)?.shift() || { status: 404, error: { code: 'model_not_found', message: 'no such model' } };
  if (plan.hang) return;
  if (plan.error) {
    res.writeHead(plan.status, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: plan.error }));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  const raws = plan.events.map((e) => `event: ${e.event_type}\r\ndata: ${JSON.stringify(e)}\r\n\r\n`).join('') + (plan.cut ? '' : 'event: done\ndata: [DONE]\n\n');
  // Uneven pieces, so events and letters are split across reads.
  const bytes = Buffer.from(raws);
  for (let i = 0; i < bytes.length; i += 37) {
    res.write(bytes.subarray(i, i + 37));
    if (i % 370 === 0) await new Promise((r) => setImmediate(r));
  }
  res.end();
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
after(() => server.close());

const start = (index, step) => ({ event_type: 'step.start', index, step });
const delta = (index, d) => ({ event_type: 'step.delta', index, delta: d });
const stop = (index) => ({ event_type: 'step.stop', index });
const end = (status, usage) => ({ event_type: 'interaction.completed', interaction: { status, usage } });
const say = (t) => ({ events: [start(0, { type: 'model_output' }), delta(0, { type: 'text', text: t }), stop(0), end('completed')] });
const question = [{ role: 'user', content: [{ type: 'text', text: 'context' }, { type: 'text', text: 'How is my bench?' }] }];
let n = 0;
const ask = async (replies, more = {}) => {
  const models = replies.map((list) => {
    const name = `test-${(n += 1)}`;
    plans.set(name, [list].flat());
    return name;
  });
  seen.length = 0;
  let text = '';
  const stream = geminiStream({ key: 'secret-key', baseURL: `http://127.0.0.1:${server.address().port}`, models, system: 'rules', messages: question, tools: [], signal: new AbortController().signal, retry: 1, ...more });
  stream.on('text', (t) => (text += t));
  try {
    return { message: await stream.finalMessage(), text, models };
  } catch (error) {
    return { error, text, models };
  }
};

test('a look-up request arrives whole and is sent back exactly as it came', async () => {
  const { message } = await ask([
    {
      events: [
        { event_type: 'interaction.created', interaction: { status: 'in_progress' } },
        start(0, { type: 'thought' }),
        delta(0, { type: 'thought_signature', signature: 'c2ln' }),
        stop(0),
        start(1, { type: 'function_call', id: 'f1', name: 'get_exercise_history', arguments: {}, signature: 'keep' }),
        delta(1, { type: 'arguments_delta', arguments: '{"exercise":"Přítahy' }),
        delta(1, { type: 'arguments_delta', arguments: '","sessions":6}' }),
        stop(1),
        start(2, { type: 'function_call', id: 'f2', name: 'get_plan', arguments: { days: 7 } }),
        stop(2),
        end('requires_action', { total_input_tokens: 900, total_cached_tokens: 400, total_output_tokens: 20, total_thought_tokens: 80 }),
      ],
    },
  ]);
  assert.equal(message.stop_reason, 'tool_use');
  assert.deepEqual(message.usage, { input_tokens: 500, cache_read_input_tokens: 400, output_tokens: 100 });
  const calls = message.content.filter((b) => b.type === 'tool_use');
  assert.deepEqual(calls.map((c) => [c.id, c.name, c.input]), [['f1', 'get_exercise_history', { exercise: 'Přítahy', sessions: 6 }], ['f2', 'get_plan', { days: 7 }]]);
  const steps = toSteps([
    ...question,
    { role: 'assistant', content: message.content },
    { role: 'user', content: [{ type: 'tool_result', tool_use_id: 'f1', content: '{"found":true}' }, { type: 'tool_result', tool_use_id: 'f2', content: 'No.', is_error: true }] },
  ]);
  assert.deepEqual(steps.slice(1), [
    { type: 'thought', signature: 'c2ln' },
    { type: 'function_call', id: 'f1', name: 'get_exercise_history', arguments: { exercise: 'Přítahy', sessions: 6 }, signature: 'keep' },
    { type: 'function_call', id: 'f2', name: 'get_plan', arguments: { days: 7 } },
    { type: 'function_result', call_id: 'f1', name: 'get_exercise_history', result: [{ type: 'text', text: '{"found":true}' }] },
    { type: 'function_result', call_id: 'f2', name: 'get_plan', result: [{ type: 'text', text: 'No.' }], is_error: true },
  ]);
});

test('an answer streams in order, and Google is told not to keep it', async () => {
  const { message, text } = await ask([{ events: [start(0, { type: 'model_output', content: [{ type: 'text', text: 'Up ' }] }), delta(0, { type: 'text', text: '5 kg ' }), delta(0, { type: 'text', text: '– good.' }), stop(0), end('completed')] }], { noTools: true });
  assert.equal(text, 'Up 5 kg – good.');
  assert.equal(message.stop_reason, 'end_turn');
  const { url, key, body } = seen[0];
  assert.equal(url, '/v1/interactions');
  assert.equal(key, 'secret-key');
  assert.equal(body.store, false);
  assert.equal(body.generation_config.tool_choice, 'none');
  assert.doesNotMatch(JSON.stringify(body), /secret-key/);
});

test('earlier turns go in as one quoted transcript before the question', () => {
  const [only] = toSteps([{ role: 'user', content: 'Hi' }, { role: 'assistant', content: 'Hello' }, ...question]);
  assert.deepEqual(only.content.map((c) => c.text), ['context', '<earlier_conversation>\nAthlete: Hi\n\nCoach: Hello\n</earlier_conversation>', 'How is my bench?']);
});

test('a used-up model hands over to the next one and is left alone for a while', async () => {
  const daily = { status: 429, error: { code: 'quota_exceeded', message: 'daily' } };
  const first = await ask([daily, say('Second model.')]);
  assert.equal(first.text, 'Second model.');
  assert.equal(seen.length, 2);
  plans.set(first.models[1], [say('Again.')]);
  const second = await ask([], { models: first.models });
  assert.equal(second.text, 'Again.');
  assert.equal(seen.length, 1);
});

test('when every model fails, the error says what passes soonest', async () => {
  const daily = { status: 429, error: { code: 'quota_exceeded', message: 'x' } };
  const minute = { status: 429, error: { code: 'rate_limit_exceeded', message: 'x' } };
  assert.equal((await ask([daily, daily])).error.daily, true);
  const mixed = (await ask([daily, minute, daily])).error;
  assert.deepEqual([mixed.status, mixed.daily], [429, false]);
});

test('a short fault is tried again once, a wrong key is not', async () => {
  const busy = { status: 503, error: { code: 'service_unavailable', message: 'x' } };
  assert.equal((await ask([[busy, say('Fine.')]])).text, 'Fine.');
  const cut = { events: [start(0, { type: 'thought' })], cut: true };
  assert.equal((await ask([[cut, say('Fine.')]])).text, 'Fine.');
  const garbled = { events: [{ event_type: 'error', error: { code: 'malformed_function_call', message: 'x' } }] };
  assert.equal((await ask([[garbled, say('Fine.')]])).text, 'Fine.');
  const wrong = await ask([{ status: 401, error: { code: 'authentication', message: 'Key secret-key is not valid' } }, say('Never.')]);
  assert.equal(wrong.error.status, 401);
  assert.equal(wrong.error.message, 'Key [key] is not valid');
  assert.equal(seen.length, 1);
});

test('a model that Google refuses is skipped, and the reason is kept', async () => {
  const refused = { status: 400, error: { code: 'invalid_request', message: 'not for this model' } };
  assert.equal((await ask([refused, say('Fine.')])).text, 'Fine.');
  const gone = { status: 404, error: { code: 'model_not_found', message: 'x' } };
  assert.equal((await ask([gone, refused, gone])).error.status, 400);
});

test('text already shown is never written twice', async () => {
  const half = { events: [start(0, { type: 'model_output' }), delta(0, { type: 'text', text: 'Half ' })], cut: true };
  const res = await ask([[half, say('Whole.')], say('Other.')]);
  assert.equal(res.text, 'Half ');
  assert.equal(res.error.code, 'cut_off');
  assert.equal(seen.length, 1);
});

test('length limit, safety block and Stop are told apart', async () => {
  const long = await ask([{ events: [start(0, { type: 'model_output' }), delta(0, { type: 'text', text: 'Long' }), stop(0), end('incomplete')] }]);
  assert.equal(long.message.stop_reason, 'max_tokens');
  assert.equal((await ask([{ events: [{ event_type: 'error', error: { code: 'safety', message: 'x' } }] }])).message.stop_reason, 'refusal');
  const control = new AbortController();
  setTimeout(() => control.abort(new Error('stop')), 40);
  assert.equal((await ask([{ hang: true }], { signal: control.signal })).error.message, 'stop');
  assert.equal((await ask([{ hang: true }, say('Next model.')], { silence: 60 })).text, 'Next model.');
});

test('the older error format is understood', () => {
  const e = readError(429, [{ error: { code: 429, status: 'RESOURCE_EXHAUSTED', message: 'Quota', details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] } }]);
  assert.deepEqual([e.status, e.code, e.daily], [429, 'resource_exhausted', true]);
  assert.equal(readError(429, { error: { code: 429, status: 'RESOURCE_EXHAUSTED', details: [{ quotaId: 'GenerateRequestsPerMinutePerProject' }] } }).daily, false);
  assert.equal(readError(500, null).status, 500);
  assert.equal(readError(400, { error: { code: 'invalid_request', message: 'API key not valid.' } }).status, 401);
  assert.equal(readError(400, { error: { code: 'failed_precondition', message: 'x' } }).status, 402);
});

test('the daily limit starts again at midnight in California', () => {
  assert.equal(hoursToReset(new Date('2026-12-23T06:00:00Z')), 2);
  assert.equal(hoursToReset(new Date('2026-12-23T08:05:00Z')), 24);
  assert.equal(hoursToReset(new Date('2026-07-01T06:50:00Z')), 1);
});

test('training-only leaves out body weight, notes, goal and what gives them away', () => {
  const pull = { exerciseId: 'p', name: 'Pull-Up', primary: 'back', loadType: 'bodyweight' };
  const s = { dateKey: '2026-12-01', bodyweightKg: 81.5, notes: 'sore knee', totals: { volumeKg: 815 }, entries: [{ notes: 'grip', exercises: [pull], sets: [{ completed: true, parts: [{ stages: [{ weightKg: 5, reps: 10 }] }] }] }] };
  const out = trainingOnly(s);
  assert.equal(out.totals.volumeKg, 50);
  assert.doesNotMatch(JSON.stringify(out), /81\.5|sore|grip|815/);
  const c = contextBlock({ today: '2026-12-22', profile: { units: 'kg', goal: 'fat_loss', experience: 'advanced' }, chat: { messages: [] }, trainingOnly: true });
  assert.doesNotMatch(c, /Goal|Experience/);
  assert.match(c, /in kg/);
  assert.match(TRAINING_SYSTEM, /Records you do not get/);
  assert.doesNotMatch(TRAINING_SYSTEM, /Progress photos|short sleep|check-ins and the equipment/);
});

test('no question about body weight or recovery is offered for a training-only chat', () => {
  const none = { sessions: 0 };
  const report = { week: { now: none, plan: {} }, exercises: { groups: { steady: [], declining: [] } }, strength: { rows: [] }, load: { items: [{ tone: 'attention', kind: 'measured', title: 'More volume than usual', text: 'x' }] } };
  const weights = [{ dateKey: '2026-12-01', value: 80, avg: 80 }, { dateKey: '2026-12-08', value: 79, avg: 79.5 }];
  const asks = (trainingOnly) => Object.fromEntries(buildCards({ report, weights, today: '2026-12-22', trainingOnly }).map((c) => [c.id, c.ask]));
  assert.match(asks(false).weight, /body weight/);
  assert.equal(asks(true).weight, undefined);
  assert.doesNotMatch(asks(true).load, /recovery/);
});
