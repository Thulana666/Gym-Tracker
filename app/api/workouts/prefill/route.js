import { route, isObjectId } from '@/lib/api';
import { HttpError } from '@/lib/errors';
import { getActiveProgram } from '@/lib/seed';
import { findTemplate } from '@/lib/schedule';
import { loadProfile } from '@/lib/services/account';
import { exerciseMap, resolveTemplate, templateOptionIds } from '@/lib/services/program';
import { exercisePrefill, latestBodyweight } from '@/lib/services/prefill';
import WorkoutSession from '@/models/WorkoutSession';

const FULL = '_id key name primary secondary equipment category loadType repMin repMax increment instructions tips mistakes imageFileId isCustom parentKey demo';

/**
 * Everything the live workout needs, in one request:
 *   ?templateId=…   start a programme template
 *   ?sessionId=…    repeat a previous session
 *   ?exerciseIds=a,b  add exercises mid-workout
 */
export const GET = route(async ({ user, url, today }) => {
  const templateId = url.searchParams.get('templateId');
  const sessionId = url.searchParams.get('sessionId');
  const extra = (url.searchParams.get('exerciseIds') || '').split(',').filter(isObjectId).slice(0, 20);
  const profile = await loadProfile(user._id, today);
  let template = null;

  if (templateId) {
    if (!isObjectId(templateId)) throw new HttpError(400, 'Invalid template.');
    const program = await getActiveProgram(user._id);
    template = findTemplate(program, templateId);
    if (!template) throw new HttpError(404, 'Template not found.');
  } else if (sessionId) {
    if (!isObjectId(sessionId)) throw new HttpError(400, 'Invalid session.');
    const src = await WorkoutSession.findOne({ _id: sessionId, user: user._id }).lean();
    if (!src) throw new HttpError(404, 'Workout not found.');
    template = {
      _id: src.templateId || null,
      name: src.templateName,
      cardio: src.cardio?.type ? { required: true, minMinutes: src.cardio.minutes, maxMinutes: src.cardio.minutes, defaultType: src.cardio.type } : { required: false },
      blocks: (src.entries || [])
        .filter((e) => !e.skipped)
        .map((e) => ({
          _id: e.blockId,
          section: e.section,
          kind: e.kind,
          slots: e.exercises.map((x) => ({ options: [x.exerciseId], selected: 0 })),
          sets: Math.max(1, (e.sets || []).filter((s) => !s.isWarmup).length || e.targetSets || 3),
          repMin: e.repMin,
          repMax: e.repMax,
          restSec: e.restSec,
          technique: e.technique || 'none',
          notes: e.notes || '',
        })),
    };
  }

  const ids = [...new Set([...(template ? templateOptionIds(template) : []), ...extra])];
  const exMap = await exerciseMap(user._id, ids, FULL);
  const [prefill, bodyweight] = await Promise.all([exercisePrefill(user._id, [...exMap.keys()]), latestBodyweight(user._id)]);
  return {
    template: template ? resolveTemplate(template, exMap) : null,
    exercises: Object.fromEntries([...exMap.entries()]),
    prefill,
    bodyweight,
    scheduleMode: profile.scheduleMode,
    settings: {
      units: profile.units,
      restDefaults: profile.restDefaults,
      prefs: profile.prefs,
      repRanges: profile.repRanges,
      targetRir: profile.intensity?.targetRir,
      trackRpe: !!profile.intensity?.trackRpe,
    },
  };
});
