import bcrypt from 'bcryptjs';
import User from '@/models/User';
import Profile from '@/models/Profile';

export async function registrationOpen() {
  if (process.env.ALLOW_REGISTRATION === 'true') return true;
  return (await User.estimatedDocumentCount()) === 0;
}

let dummyHash;
/** Runs a bcrypt comparison even for unknown emails so response time does not leak accounts. */
export async function equaliseTiming(password) {
  dummyHash ||= await bcrypt.hash('t666-timing-equaliser', 12);
  await bcrypt.compare(password, dummyHash);
}

export async function loadProfile(userId, today) {
  let profile = await Profile.findOne({ user: userId }).lean();
  if (!profile) {
    await Profile.create({ user: userId, scheduleModeHistory: [{ mode: 'university', from: today }] });
    profile = await Profile.findOne({ user: userId }).lean();
  }
  return profile;
}
