import bcrypt from 'bcryptjs';
import { route, readJson, parse } from '@/lib/api';
import { registerSchema } from '@/lib/validators';
import { HttpError } from '@/lib/errors';
import { setSessionCookie } from '@/lib/session';
import { createDefaultProgram, ensureFoods } from '@/lib/seed';
import User from '@/models/User';
import Profile from '@/models/Profile';
import { registrationOpen } from '@/lib/services/account';

export const POST = route(
  async ({ req, today }) => {
    if (!(await registrationOpen())) throw new HttpError(403, 'Registration is closed for this personal app.');
    const body = parse(registerSchema, await readJson(req));
    const email = body.email.toLowerCase();
    if (await User.exists({ email })) throw new HttpError(409, 'An account with this email already exists.');
    const passwordHash = await bcrypt.hash(body.password, 12);
    const user = await User.create({ email, passwordHash });
    await Profile.create({ user: user._id, name: body.name, scheduleModeHistory: [{ mode: 'university', from: today }] });
    await createDefaultProgram(user._id);
    await ensureFoods();
    await setSessionCookie(user);
    return { ok: true, onboarded: false, userId: String(user._id) };
  },
  { auth: false }
);
