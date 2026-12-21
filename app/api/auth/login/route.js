import bcrypt from 'bcryptjs';
import { route, readJson, parse } from '@/lib/api';
import { loginSchema } from '@/lib/validators';
import { HttpError } from '@/lib/errors';
import { setSessionCookie } from '@/lib/session';
import User from '@/models/User';
import Profile from '@/models/Profile';
import { equaliseTiming } from '@/lib/services/account';

const MAX_FAILS = 5;
const LOCK_MS = 15 * 60 * 1000;

export const POST = route(
  async ({ req }) => {
    const { email, password } = parse(loginSchema, await readJson(req));
    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
    const generic = new HttpError(401, 'Email or password is incorrect.');
    if (!user) {
      await equaliseTiming(password);
      throw generic;
    }
    if (user.lockUntil && user.lockUntil > new Date()) {
      const mins = Math.ceil((user.lockUntil - Date.now()) / 60000);
      throw new HttpError(429, `Too many attempts. Try again in ${mins} minute${mins === 1 ? '' : 's'}.`);
    }
    const ok = await bcrypt.compare(password, user.passwordHash);
    if (!ok) {
      user.failedLogins = (user.failedLogins || 0) + 1;
      if (user.failedLogins >= MAX_FAILS) {
        user.lockUntil = new Date(Date.now() + LOCK_MS);
        user.failedLogins = 0;
      }
      await user.save();
      throw generic;
    }
    user.failedLogins = 0;
    user.lockUntil = undefined;
    await user.save();
    await setSessionCookie(user);
    const profile = await Profile.findOne({ user: user._id }).select('onboarded').lean();
    return { ok: true, onboarded: !!profile?.onboarded, userId: String(user._id) };
  },
  { auth: false }
);
