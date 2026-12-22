// The AI connection. Server only: keys are read here and never leave this file.
//
// Set ONE of these (see ARCHITECTURE.md, "666 AI Coach"):
//   GEMINI_API_KEY          Google Gemini on its free tier. Used first when several are set
//   ANTHROPIC_API_KEY       Claude, billed by Anthropic
//   AI_GATEWAY_API_KEY      Claude through Vercel AI Gateway, billed by Vercel
//   COACH_PROVIDER=vercel   the same gateway with the deployment's own identity, so no key at all
// Optional: COACH_MODEL.
import Anthropic from '@anthropic-ai/sdk';
import { FREE_MODELS, GeminiError, geminiStream, hoursToReset } from './gemini';

const GATEWAY = 'https://ai-gateway.vercel.sh';
const DIRECT_MODEL = 'claude-opus-5-6';
const GATEWAY_MODEL = 'anthropic/claude-opus-5.6';
const FALLBACK_BETA = 'server-side-fallback-2026-07-01';

/**
 * Which connection to use, or null when none is set up. Vercel gives every deployment an identity
 * token that could already pay for AI calls, so it is used only when the owner asks for it.
 */
function connection(req) {
  const chosen = process.env.COACH_MODEL?.trim();
  const google = process.env.GEMINI_API_KEY?.trim();
  if (google) return { name: 'google', key: google, models: /^gemini/.test(chosen || '') ? [chosen] : FREE_MODELS, baseURL: process.env.GEMINI_BASE_URL || undefined };
  if (process.env.ANTHROPIC_API_KEY) return { name: 'anthropic', key: process.env.ANTHROPIC_API_KEY, model: chosen || DIRECT_MODEL };
  const gateway = (key) => ({ name: 'vercel', key, model: chosen || GATEWAY_MODEL, baseURL: GATEWAY });
  if (process.env.AI_GATEWAY_API_KEY) return gateway(process.env.AI_GATEWAY_API_KEY);
  if (process.env.COACH_PROVIDER === 'vercel') {
    const token = req?.headers.get('x-vercel-oidc-token') || process.env.VERCEL_OIDC_TOKEN;
    if (token) return gateway(token);
  }
  return null;
}

/**
 * What the connection allows. Google may use what it gets on the free tier to improve its products,
 * so it gets training records only, and only the owner's.
 */
export function coachRules(req) {
  const c = connection(req);
  const free = c?.name === 'google';
  return { ready: !!c, trainingOnly: free, ownerOnly: free };
}

/** Starts one streamed model call: `.on('text', fn)` and `.finalMessage()`. */
export function startStream(req, { system, messages, tools, toolChoice, maxTokens, signal }) {
  const c = connection(req);
  if (!c) throw new CoachUnavailable();
  if (c.name === 'google') {
    const declared = tools.map((t) => ({ type: 'function', name: t.name, description: t.description, parameters: t.input_schema }));
    return geminiStream({ key: c.key, models: c.models, ...(c.baseURL ? { baseURL: c.baseURL } : {}), system, messages, tools: declared, noTools: toolChoice?.type === 'none', signal });
  }
  const client = new Anthropic({ apiKey: c.key, ...(c.baseURL ? { baseURL: c.baseURL } : {}), timeout: 90_000, maxRetries: 2 });
  const direct = c.name === 'anthropic';
  const params = {
    model: c.model,
    max_tokens: maxTokens,
    output_config: { effort: 'medium' },
    // Rules and tools are the same for everyone, so they are cached and cheap to resend.
    system: [{ type: 'text', text: system, cache_control: { type: 'ephemeral' } }],
    tools: direct ? tools.map((t) => ({ ...t, eager_input_streaming: true })) : tools,
    messages,
    cache_control: { type: 'ephemeral' },
    ...(toolChoice ? { tool_choice: toolChoice } : {}),
  };
  // If a safety filter wrongly declines a normal question, Anthropic answers it with another model.
  if (direct && !/haiku/.test(c.model)) return client.beta.messages.stream({ ...params, betas: [FALLBACK_BETA], fallbacks: 'default' }, { signal });
  return client.messages.stream(params, { signal });
}

export class CoachUnavailable extends Error {}

export const isAbort = (err) => err instanceof Anthropic.APIUserAbortError || err?.name === 'AbortError';

/** Only the owner uses the Gemini connection, so these can say what to do about it. */
function explainGemini({ status, code, message, daily }) {
  console.error('[coach] google', status, code, message.replace(/\?\S+/g, '').slice(0, 200)); // links can hold a private token
  if (daily) {
    const h = hoursToReset();
    return `Google’s free limit for today is used up. It starts again at midnight in California, about ${h} ${h === 1 ? 'hour' : 'hours'} after this message.`;
  }
  if (status === 429) return 'Google’s free service allows only a few requests a minute. Try again in a minute.';
  if (status === 403 && /verif/i.test(message)) return 'Google wants your free project verified first. Open aistudio.google.com, go to Projects and choose Verify project.';
  if (status === 401 || status === 403) return 'Google did not accept this app’s key. Check GEMINI_API_KEY. A new key can take a minute to start working.';
  if (status === 402) return 'Google’s free service is not open to this key’s project. Check the project at aistudio.google.com.';
  if (status === 404) return 'Google no longer offers the AI model this app asks for. Check COACH_MODEL, or the list in lib/coach/gemini.js.';
  if (status < 500) return 'Google could not read this request. Starting a new conversation usually helps.';
  return 'Google’s free service is busy or did not answer. Try again in a minute.';
}

/** A message the athlete can act on. The cause goes to the server log, without any key or question. */
export function explain(err) {
  if (err instanceof CoachUnavailable) return 'The coach is not switched on yet.';
  if (err instanceof GeminiError) return explainGemini(err);
  const status = err instanceof Anthropic.APIError ? err.status : undefined;
  console.error('[coach]', status ?? err?.name ?? 'error', status ? err.type || '' : err?.message);
  if (status === 401 || status === 403) return 'The AI service did not accept this app’s key. Whoever runs the app needs to check it.';
  if (status === 402 || (status === 400 && /credit balance/i.test(err.message))) return 'The AI account has no credit left, or its spending limit was reached. Whoever runs the app can add more.';
  if (status === 404) return 'The AI model set for this app was not found. Whoever runs the app needs to check COACH_MODEL.';
  if (status === 400 || status === 413 || status === 422) return 'The AI service could not read this request. Starting a new conversation usually helps.';
  if (status === 429) return 'The AI service is busy, or this app reached its limit. Try again in a minute.';
  if (status === 529 || status === 503) return 'The AI service is very busy right now. Try again in a minute.';
  if (err instanceof Anthropic.APIError) return 'The AI service did not answer. Try again in a moment.';
  return 'Something went wrong while writing this answer. Try again.';
}
