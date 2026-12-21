// Which template is planned on a given day, honouring schedule-mode history and reschedules.
import { weekdayOf } from './dates.js';
import { POYA_DAYS } from '../data/poya.js';

/** Why the gym is closed on `dateKey` ("Vesak Poya"), or null when it is open. */
export function gymClosed(dateKey) {
  return POYA_DAYS[dateKey] ? `${POYA_DAYS[dateKey]} Poya` : null;
}

export function modeAt(dateKey, profile) {
  const hist = [...(profile?.scheduleModeHistory || [])].sort((a, b) => a.from.localeCompare(b.from));
  if (!hist.length) return profile?.scheduleMode || 'university';
  let mode = hist[0].mode;
  for (const h of hist) if (h.from <= dateKey) mode = h.mode;
  return mode;
}

/**
 * Returns the template id (string) planned for `dateKey`, or null for a rest day. The gym
 * being closed makes it a rest day, unless a session was put on that day by hand.
 */
export function plannedTemplateId(dateKey, program, profile, overrides = {}) {
  if (Object.prototype.hasOwnProperty.call(overrides, dateKey)) {
    const o = overrides[dateKey];
    return o ? String(o) : null;
  }
  if (gymClosed(dateKey)) return null;
  const mode = modeAt(dateKey, profile);
  const id = program?.schedules?.[mode]?.[weekdayOf(dateKey)];
  return id ? String(id) : null;
}

export function findTemplate(program, id) {
  if (!id) return null;
  return (program?.templates || []).find((t) => String(t._id) === String(id)) || null;
}

/** Estimated minutes: work time + rest per set, plus average cardio. */
export function estimateMinutes(template) {
  if (!template) return 0;
  let sec = 0;
  for (const b of template.blocks || []) {
    const work = 40 * Math.max(1, b.slots?.length || 1);
    sec += (b.sets || 0) * (work + (b.restSec || 0));
  }
  if (template.cardio?.required) sec += ((template.cardio.minMinutes + template.cardio.maxMinutes) / 2) * 60;
  return Math.round(sec / 60 / 5) * 5;
}

export function plannedSets(template) {
  return (template?.blocks || []).reduce((a, b) => a + (b.sets || 0) * Math.max(1, b.slots?.length || 1), 0);
}

export function exerciseCount(template) {
  return (template?.blocks || []).reduce((a, b) => a + Math.max(1, b.slots?.length || 1), 0);
}
