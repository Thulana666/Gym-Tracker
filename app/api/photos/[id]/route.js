import { route, readJson, parse, notFound } from '@/lib/api';
import { photoMetaSchema, patchOf } from '@/lib/validators';
import { imageResponse, deleteImage } from '@/lib/files';
import ProgressPhoto from '@/models/ProgressPhoto';

// Image bytes are only ever served to the owner.
export const GET = route(async ({ req, user, params }) => {
  const photo = await ProgressPhoto.findOne({ _id: params.id, user: user._id }).lean();
  if (!photo) throw notFound('Photo');
  return imageResponse(user._id, photo.fileId, req);
});

export const PUT = route(async ({ req, user, params }) => {
  const body = parse(patchOf(photoMetaSchema), await readJson(req));
  const item = await ProgressPhoto.findOneAndUpdate({ _id: params.id, user: user._id }, { $set: body }, { returnDocument: 'after' }).lean();
  if (!item) throw notFound('Photo');
  return { item };
});

export const DELETE = route(async ({ user, params }) => {
  const photo = await ProgressPhoto.findOneAndDelete({ _id: params.id, user: user._id }).lean();
  if (!photo) throw notFound('Photo');
  await deleteImage(user._id, photo.fileId);
  return { ok: true };
});
