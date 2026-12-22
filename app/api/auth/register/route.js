import bcrypt from 'bcryptjs';
import { route, readJson, parse } from '@/lib/api';
import { registerSchema } from '@/lib/validators';
import { HttpError } from '@/lib/errors';
import { setSessionCookie } from '@/lib/session';
import { createDefaultProgram, ensureFoods } from '@/lib/seed';
import User from '@/models/User';
import Profile from '@/models/Profile';
import { registrationOpen } from '@/lib/services/account';
import { assertInvite, claimInvite } from '@/lib/services/invites';

export const POST = route(
  async ({ req, today }) => {
    const body = parse(registerSchema, await readJson(req));
    // Everyone after the first account needs an invite. Checked before anything else, so a
    // visitor without one cannot find out which emails have accounts.
    const open = await registrationOpen();
    if (!open) await assertInvite(body.invite);
    const email = body.email.toLowerCase();
    if (await User.exists({ email })) throw new HttpError(409, 'An account with this email already exists.');
    const passwordHash = await bcrypt.hash(body.password, 12);
    const giveBack = open ? null : await claimInvite(body.invite);
    let user;
    try {
      user = await User.create({ email, passwordHash });
    } catch (err) {
      await giveBack?.();
      throw err;
    }
    await Profile.create({ user: user._id, name: body.name, scheduleModeHistory: [{ mode: 'university', from: today }] });
    await createDefaultProgram(user._id);
    await ensureFoods();
    await setSessionCookie(user);
    return { ok: true, onboarded: false, userId: String(user._id) };
  },
  { auth: false }
);
