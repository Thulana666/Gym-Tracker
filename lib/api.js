import { NextResponse } from 'next/server';
import { ZodError } from 'zod';
import { connectDB } from './db.js';
import { HttpError } from './errors.js';
import { getSessionUser, clearStaleSessionCookie } from './session.js';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

export function json(data, init) {
  return NextResponse.json(data, init);
}

/** The athlete's local calendar day, sent by the client as `x-today`. */
export function getToday(req) {
  const h = req.headers.get('x-today');
  if (h && DATE_RE.test(h)) return h;
  return new Date().toISOString().slice(0, 10);
}

function assertSameOrigin(req) {
  const site = req.headers.get('sec-fetch-site');
  if (site === 'cross-site') throw new HttpError(403, 'Cross-site request blocked.');
  const origin = req.headers.get('origin');
  if (!origin) return;
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host');
  let originHost;
  try {
    originHost = new URL(origin).host;
  } catch {
    throw new HttpError(403, 'Invalid origin.');
  }
  if (host && originHost !== host) throw new HttpError(403, 'Cross-origin request blocked.');
}

/**
 * Wraps a route handler: same-origin check for mutations, DB connection, auth, params,
 * and uniform error responses. The handler receives { req, user, params, url, today }.
 * Return a plain object (sent as JSON) or a Response.
 */
export function route(handler, { auth = true } = {}) {
  return async (req, ctx) => {
    try {
      if (MUTATING.has(req.method)) assertSameOrigin(req);
      await connectDB();
      const user = auth ? await getSessionUser() : null;
      if (auth && !user) {
        await clearStaleSessionCookie();
        throw new HttpError(401, 'Please sign in.');
      }
      const params = ctx?.params ? await ctx.params : {};
      const result = await handler({ req, user, params, url: new URL(req.url), today: getToday(req) });
      if (result instanceof Response) return result;
      return NextResponse.json(result ?? { ok: true }, {
        headers: { 'Cache-Control': 'private, no-store' },
      });
    } catch (err) {
      return errorResponse(err);
    }
  };
}

export function errorResponse(err) {
  if (err instanceof HttpError) {
    return NextResponse.json({ error: err.message, details: err.details }, { status: err.status });
  }
  if (err instanceof ZodError) {
    const issues = err.issues.map((i) => ({ path: i.path.join('.'), message: i.message }));
    return NextResponse.json({ error: issues[0]?.message || 'Invalid input', issues }, { status: 400 });
  }
  if (err?.name === 'CastError') {
    return NextResponse.json({ error: 'Not found' }, { status: 404 });
  }
  if (err?.code === 11000) {
    return NextResponse.json({ error: 'That record already exists.' }, { status: 409 });
  }
  console.error('[api]', err);
  return NextResponse.json({ error: 'Something went wrong on the server.' }, { status: 500 });
}

export async function readJson(req) {
  try {
    return await req.json();
  } catch {
    throw new HttpError(400, 'Request body must be valid JSON.');
  }
}

export function parse(schema, data) {
  return schema.parse(data);
}

export function notFound(what = 'Record') {
  return new HttpError(404, `${what} not found.`);
}

export function isObjectId(id) {
  return typeof id === 'string' && /^[a-f0-9]{24}$/i.test(id);
}
