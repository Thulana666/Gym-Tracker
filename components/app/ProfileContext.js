'use client';
import { createContext, useCallback, useContext, useEffect } from 'react';
import { useApi } from '@/lib/client/useApi';
import { put } from '@/lib/client/api';
import { applyPrefs, readLocalPrefs } from '@/lib/client/prefs';
import { claimDevice, deviceOwner } from '@/lib/client/owner';
import { modeName } from '@/lib/schedule';

const Ctx = createContext(null);

export function ProfileProvider({ children }) {
  const { data, error, loading, reload, mutate } = useApi('/api/profile');
  const profile = data?.profile;

  // Tag this device's local data with the account (sessions that began before tagging existed).
  useEffect(() => {
    if (profile?.user && !deviceOwner()) claimDevice(profile.user);
  }, [profile?.user]);

  // Keep <html> attributes in step with the saved preferences (e.g. changed on another device).
  useEffect(() => {
    if (!profile?.prefs) return;
    const local = readLocalPrefs();
    if (local.theme !== profile.prefs.theme || local.animations !== profile.prefs.animations) applyPrefs(profile.prefs);
  }, [profile?.prefs]);

  const update = useCallback(
    async (patch) => {
      const res = await put('/api/profile', patch);
      mutate(res);
      return res.profile;
    },
    [mutate]
  );

  return <Ctx.Provider value={{ profile, modes: data?.modes, email: data?.email, error, loading, reload, update }}>{children}</Ctx.Provider>;
}

export function useProfile() {
  return useContext(Ctx) || {};
}

/** Names a schedule mode by its key: `name('vacation')` → "Vacation schedule". */
export function useModeName() {
  const { modes } = useProfile();
  return useCallback((key, word) => modeName(modes, key, word), [modes]);
}

/** Unit helpers bound to the athlete's preference. */
export function useUnits() {
  const { profile } = useProfile();
  return profile?.units || 'kg';
}
