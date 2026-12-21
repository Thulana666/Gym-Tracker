import { cookies } from 'next/headers';
import { connectDB } from './db.js';
import { SESSION_COOKIE, SESSION_MAX_AGE, signSession, verifySession } from './jwt.js';
import User from '@/models/User';

export async function setSessionCookie(user) {
  const token = await signSession(user);
  const jar = await cookies();
  jar.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_MAX_AGE,
  });
}

export async function clearSessionCookie() {
  const jar = await cookies();
  jar.delete(SESSION_COOKIE);
}

/**
 * Drops a cookie that no longer maps to a valid session (revoked by "sign out everywhere",
 * a password change, or a deleted account). Without this the page proxy, which only checks
 * the signature, would keep treating the browser as signed in and bounce /login away.
 */
export async function clearStaleSessionCookie() {
  const jar = await cookies();
  if (jar.get(SESSION_COOKIE)) jar.delete(SESSION_COOKIE);
}

/** Returns the signed-in user ({ _id, email, tokenVersion }) or null. */
export async function getSessionUser() {
  const jar = await cookies();
  const payload = await verifySession(jar.get(SESSION_COOKIE)?.value);
  if (!payload?.sub) return null;
  await connectDB();
  const user = await User.findById(payload.sub).select('_id email tokenVersion').lean();
  if (!user || (user.tokenVersion || 0) !== (payload.ver || 0)) return null;
  return user;
}
