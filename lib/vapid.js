import crypto from 'node:crypto';

const b64url = (buf) => Buffer.from(buf).toString('base64url');

/**
 * The key pair that identifies this server to push services (VAPID), derived from
 * AUTH_SECRET so there is no extra secret to set up. Changing AUTH_SECRET changes the
 * pair; devices then re-register by themselves.
 */
export function vapidKeys(secret = process.env.AUTH_SECRET) {
  if (!secret || secret.length < 32) throw new Error('AUTH_SECRET must be set to at least 32 characters.');
  for (let i = 0; ; i++) {
    const privateKey = Buffer.from(crypto.hkdfSync('sha256', secret, 't666-push', `vapid-${i}`, 32));
    const ecdh = crypto.createECDH('prime256v1');
    try {
      ecdh.setPrivateKey(privateKey);
    } catch {
      continue; // outside the curve's range (about 1 in 4 billion): take the next one
    }
    return { publicKey: b64url(ecdh.getPublicKey()), privateKey: b64url(privateKey) };
  }
}
