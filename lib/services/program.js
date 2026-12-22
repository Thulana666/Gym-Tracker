import Exercise from '@/models/Exercise';
import ScheduleOverride from '@/models/ScheduleOverride';
import { WEEKDAYS } from '@/lib/constants';

export const EXERCISE_SUMMARY = '_id key name primary secondary equipment category loadType repMin repMax increment favorite archived isCustom imageFileId';

/** A full week holding only sessions that exist; anything else is a rest day. */
export function cleanWeek(week, templates) {
  const valid = new Set((templates || []).map((t) => String(t._id)));
  return Object.fromEntries(WEEKDAYS.map((d) => [d, week?.[d] && valid.has(String(week[d])) ? week[d] : null]));
}

export function templateOptionIds(template) {
  const ids = new Set();
  for (const b of template?.blocks || []) for (const s of b.slots || []) for (const o of s.options || []) ids.add(String(o));
  return [...ids];
}

export function selectedIds(template) {
  const ids = [];
  for (const b of template?.blocks || [])
    for (const s of b.slots || []) {
      const o = s.options?.[s.selected || 0] ?? s.options?.[0];
      if (o) ids.push(String(o));
    }
  return [...new Set(ids)];
}

export async function exerciseMap(userId, ids, select = EXERCISE_SUMMARY) {
  if (!ids.length) return new Map();
  const docs = await Exercise.find({ user: userId, _id: { $in: ids } }).select(select).lean();
  return new Map(docs.map((d) => [String(d._id), d]));
}

/** Replaces exercise ids in slots with exercise documents (missing ones are dropped). */
export function resolveTemplate(template, exMap) {
  if (!template) return null;
  return {
    ...template,
    blocks: (template.blocks || []).map((b) => ({
      ...b,
      slots: (b.slots || []).map((s) => ({
        selected: Math.min(s.selected || 0, Math.max(0, (s.options || []).length - 1)),
        options: (s.options || []).map((id) => exMap.get(String(id))).filter(Boolean),
      })),
    })),
  };
}

export async function overridesMap(userId, from, to) {
  const list = await ScheduleOverride.find({ user: userId, dateKey: { $gte: from, $lte: to } }).lean();
  return Object.fromEntries(list.map((o) => [o.dateKey, o.templateId ? String(o.templateId) : null]));
}
