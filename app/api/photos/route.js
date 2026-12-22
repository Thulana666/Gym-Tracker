import { route, parse } from '@/lib/api';
import { photoMetaSchema } from '@/lib/validators';
import { HttpError } from '@/lib/errors';
import { saveImage } from '@/lib/files';
import ProgressPhoto from '@/models/ProgressPhoto';

export const GET = route(async ({ user }) => {
  const items = await ProgressPhoto.find({ user: user._id }).sort({ dateKey: -1, createdAt: -1 }).lean();
  return { items };
});

const optionalNumber = (v) => (v == null || v === '' ? undefined : Number(v));

export const POST = route(async ({ req, user }) => {
  const form = await req.formData().catch(() => null);
  if (!form) throw new HttpError(400, 'Expected a multipart form upload.');
  const meta = parse(photoMetaSchema, {
    dateKey: form.get('dateKey'),
    category: form.get('category'),
    note: form.get('note') || '',
    weightKg: optionalNumber(form.get('weightKg')),
    milestone: form.get('milestone') || undefined,
  });
  const fileId = await saveImage(user._id, form.get('file'), 'progress');
  const item = await ProgressPhoto.create({
    ...meta,
    user: user._id,
    fileId,
    width: Number(form.get('width')) || undefined,
    height: Number(form.get('height')) || undefined,
  });
  return { item: item.toObject() };
});
