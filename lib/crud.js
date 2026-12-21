import { route, readJson, parse, notFound } from './api.js';
import { dateKey as dk, patchOf } from './validators.js';

/** Idempotent create: a replayed request with the same clientId returns the original record. */
export async function createIdempotent(Model, user, doc) {
  if (doc.clientId) {
    return Model.findOneAndUpdate(
      { user: user._id, clientId: doc.clientId },
      { $setOnInsert: { ...doc, user: user._id } },
      { upsert: true, returnDocument: 'after', runValidators: true }
    ).lean();
  }
  return (await Model.create({ ...doc, user: user._id })).toObject();
}

/** GET (date-range list) + POST (idempotent create) for a dated collection. */
export function collectionRoutes(Model, schema, { limit = 500, afterCreate } = {}) {
  return {
    GET: route(async ({ user, url }) => {
      const filter = { user: user._id };
      const from = url.searchParams.get('from');
      const to = url.searchParams.get('to');
      if (from || to) filter.dateKey = {};
      if (from) filter.dateKey.$gte = dk.parse(from);
      if (to) filter.dateKey.$lte = dk.parse(to);
      const items = await Model.find(filter)
        .sort({ dateKey: -1, createdAt: -1 })
        .limit(Math.min(limit, Number(url.searchParams.get('limit')) || limit))
        .lean();
      return { items };
    }),
    POST: route(async ({ req, user, today }) => {
      const body = parse(schema, await readJson(req));
      const item = await createIdempotent(Model, user, body);
      if (afterCreate) await afterCreate({ user, item, today });
      return { item };
    }),
  };
}

/** PUT + DELETE for one document of a collection. */
export function itemRoutes(Model, schema, { onDelete } = {}) {
  return {
    PUT: route(async ({ req, user, params }) => {
      const body = parse(patchOf(schema), await readJson(req));
      delete body.clientId;
      const item = await Model.findOneAndUpdate({ _id: params.id, user: user._id }, { $set: body }, { returnDocument: 'after', runValidators: true }).lean();
      if (!item) throw notFound();
      return { item };
    }),
    DELETE: route(async ({ user, params }) => {
      const item = await Model.findOneAndDelete({ _id: params.id, user: user._id }).lean();
      if (!item) throw notFound();
      if (onDelete) await onDelete({ user, item });
      return { ok: true };
    }),
  };
}
