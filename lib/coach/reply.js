// Writes one answer: asks the model, runs the look-ups it wants, and repeats until it has text.
import { SYSTEM, TRAINING_SYSTEM, contextBlock, historyFor } from './prompt';
import { coachRules, startStream, isAbort, explain } from './provider';
import { openRecords } from './records';
import { doing, runTool, toolList, usedPersonal } from './tools';
import { toText } from './shape';

const MAX_ROUNDS = 6;
const MAX_TOKENS = 8000;
const MAX_LOOKUPS = 14;
const MAX_PROPOSALS = 3;
const MAX_TEXT = 23000;

/**
 * @param emit    called with progress events for the open page
 * @param signal  aborted when the athlete presses Stop or time runs out
 * @returns the finished answer, ready to be saved. It never throws.
 */
export async function writeReply({ req, chat, user, today, emit, signal }) {
  const out = { text: '', status: 'done', error: '', sources: [], proposals: [] };
  const usage = { input: 0, cached: 0, output: 0 };
  try {
    const { trainingOnly } = coachRules(req);
    const records = await openRecords(user._id, today, { trainingOnly });
    const tools = toolList({ trainingOnly });
    const earlier = trainingOnly ? chat.messages.filter((m) => !usedPersonal(m)) : chat.messages;
    const messages = historyFor(earlier, contextBlock({ today, profile: records.profile, chat, trainingOnly }));
    let lookups = 0;
    for (let round = 0; round < MAX_ROUNDS; round += 1) {
      const last = round === MAX_ROUNDS - 1 || lookups >= MAX_LOOKUPS;
      out.text = '';
      const stream = startStream(req, { system: trainingOnly ? TRAINING_SYSTEM : SYSTEM, messages, tools, toolChoice: last ? { type: 'none' } : undefined, maxTokens: MAX_TOKENS, signal });
      stream.on('text', (delta) => {
        if (out.text.length >= MAX_TEXT) return;
        out.text += delta;
        emit({ t: 'text', d: delta });
      });
      const message = await stream.finalMessage();
      const u = message.usage || {};
      usage.input += (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0);
      usage.cached += u.cache_read_input_tokens || 0;
      usage.output += u.output_tokens || 0;

      if (message.stop_reason === 'pause_turn') {
        messages.push({ role: 'assistant', content: replayable(message.content) });
        continue;
      }
      if (message.stop_reason !== 'tool_use') {
        finish(out, message.stop_reason);
        break;
      }

      // Anything written before a look-up was only the way there, not the answer.
      if (out.text) emit({ t: 'reset' });
      out.text = '';
      const content = replayable(message.content);
      const calls = content.filter((b) => b.type === 'tool_use');
      lookups += calls.length;
      emit({ t: 'doing', d: calls.map((c) => doing(c.name, c.input)) });
      const results = await Promise.all(
        calls.map(async (c) => {
          if (c.name === 'suggest_change' && out.proposals.length >= MAX_PROPOSALS) return { id: c.id, error: 'Three changes are already waiting. Suggest no more in this answer.' };
          const res = await runTool(c.name, c.input, records);
          if (res.source && !out.sources.some((s) => s.title === res.source.title)) {
            out.sources.push(res.source);
            emit({ t: 'source', d: res.source });
          }
          if (res.proposal && out.proposals.length < MAX_PROPOSALS) out.proposals.push(res.proposal);
          return { id: c.id, ...res };
        })
      );
      if (signal.aborted) throw signal.reason;
      messages.push(
        { role: 'assistant', content },
        { role: 'user', content: results.map((r) => ({ type: 'tool_result', tool_use_id: r.id, content: r.error || toText(r.data), ...(r.error ? { is_error: true } : {}) })) }
      );
      emit({ t: 'thinking' });
    }
    if (out.status === 'done' && !out.text.trim()) fail(out, 'The coach did not finish this answer. Try again.');
  } catch (err) {
    if (signal.aborted || isAbort(err)) {
      const late = signal.reason?.message === 'time';
      out.status = 'stopped';
      out.error = late ? 'This answer took too long and was cut off. Try a narrower question.' : '';
    } else fail(out, explain(err));
  }
  return { ...out, text: out.text.slice(0, MAX_TEXT).trim(), usage };
}

/** If another model took over part-way, what the first one was thinking or asking for is dropped. */
function replayable(content) {
  const at = content.findLastIndex((b) => b.type === 'fallback');
  if (at < 1) return content;
  return content.filter((b, i) => i >= at || !['thinking', 'redacted_thinking', 'tool_use'].includes(b.type));
}

function fail(out, message) {
  out.status = 'failed';
  out.error = message;
}

function finish(out, reason) {
  if (reason === 'max_tokens' || reason === 'model_context_window_exceeded') {
    if (!out.text.trim()) return fail(out, 'This question needed more room than one answer has. Try a narrower one.');
    out.status = 'cut';
    out.error = 'This answer reached its length limit. Ask for the rest if you need it.';
  } else if (reason === 'refusal') {
    out.text = '';
    fail(out, 'The AI service declined this question. Try asking it another way.');
  } else if (reason === 'schema_enforcement_failed') {
    out.text = '';
    fail(out, 'The answer came back damaged. Try again.');
  }
}
