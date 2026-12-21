export function newClientId() {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

/** 24-hex id for new sub-documents (templates, blocks) created in the browser. */
export function newObjectId() {
  const bytes = new Uint8Array(12);
  crypto.getRandomValues(bytes);
  const ts = Math.floor(Date.now() / 1000).toString(16).padStart(8, '0');
  return ts + Array.from(bytes.slice(4), (b) => b.toString(16).padStart(2, '0')).join('');
}
