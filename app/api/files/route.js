import { route } from '@/lib/api';
import { HttpError } from '@/lib/errors';
import { saveImage } from '@/lib/files';

// Generic private image upload (avatar, exercise reference images).
export const POST = route(async ({ req, user }) => {
  const form = await req.formData().catch(() => null);
  if (!form) throw new HttpError(400, 'Expected a multipart form upload.');
  const kind = String(form.get('kind') || 'image');
  if (!['avatar', 'exercise'].includes(kind)) throw new HttpError(400, 'Unknown upload kind.');
  const id = await saveImage(user._id, form.get('file'), kind);
  return { fileId: String(id) };
});
