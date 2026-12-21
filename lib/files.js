import mongoose from 'mongoose';
import { HttpError } from './errors.js';

const MAX_BYTES = 4 * 1024 * 1024;
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

function bucket() {
  return new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'uploads' });
}

function sniff(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (buf.slice(0, 4).toString('ascii') === 'RIFF' && buf.slice(8, 12).toString('ascii') === 'WEBP') return 'image/webp';
  return null;
}

/** Stores an uploaded image (validated by magic bytes, ≤ 4 MB) and returns its id. */
export async function saveImage(userId, file, kind) {
  if (!file || typeof file.arrayBuffer !== 'function') throw new HttpError(400, 'No image received.');
  if (file.size > MAX_BYTES) throw new HttpError(413, 'Image is larger than 4 MB.');
  const buf = Buffer.from(await file.arrayBuffer());
  const type = sniff(buf);
  if (!type) throw new HttpError(415, 'Only JPEG, PNG or WebP images are supported.');
  return new Promise((resolve, reject) => {
    const up = bucket().openUploadStream(`${kind}-${Date.now()}.${TYPES[type]}`, {
      metadata: { user: String(userId), kind, contentType: type },
    });
    up.on('finish', () => resolve(up.id));
    up.on('error', reject);
    up.end(buf);
  });
}

async function findOwned(userId, id) {
  let oid;
  try {
    oid = new mongoose.Types.ObjectId(String(id));
  } catch {
    throw new HttpError(404, 'Image not found.');
  }
  const [file] = await bucket().find({ _id: oid }).toArray();
  if (!file || file.metadata?.user !== String(userId)) throw new HttpError(404, 'Image not found.');
  return file;
}

/**
 * Streams a private image to its owner. `no-cache` makes the browser revalidate every time, so a
 * signed-out browser cannot show a cached photo; the ETag keeps those revalidations to a 304.
 */
export async function imageResponse(userId, id, req) {
  const file = await findOwned(userId, id);
  const etag = `"${String(file._id)}"`;
  const headers = {
    'Cache-Control': 'private, no-cache',
    ETag: etag,
    'X-Content-Type-Options': 'nosniff',
  };
  if (req?.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers });
  const chunks = [];
  for await (const chunk of bucket().openDownloadStream(file._id)) chunks.push(chunk);
  return new Response(Buffer.concat(chunks), {
    headers: { ...headers, 'Content-Type': file.metadata?.contentType || 'application/octet-stream' },
  });
}

export async function deleteImage(userId, id) {
  if (!id) return;
  try {
    const file = await findOwned(userId, id);
    await bucket().delete(file._id);
  } catch {
    /* already gone */
  }
}

export async function deleteAllImages(userId) {
  const files = await bucket().find({ 'metadata.user': String(userId) }).toArray();
  for (const f of files) await bucket().delete(f._id);
}
