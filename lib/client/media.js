// Browser helpers: image compression before upload, rest-timer sound and vibration.

/** Downscales an image to fit maxDim and re-encodes as JPEG (keeps uploads well under 4 MB). */
export async function compressImage(file, { maxDim = 1600, quality = 0.85 } = {}) {
  const bitmap = await createImageBitmap(file).catch(() => null);
  if (!bitmap) throw new Error('That file could not be read as an image.');
  const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
  const w = Math.round(bitmap.width * scale);
  const h = Math.round(bitmap.height * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d').drawImage(bitmap, 0, 0, w, h);
  bitmap.close?.();
  const blob = await new Promise((res) => canvas.toBlob(res, 'image/jpeg', quality));
  return { blob, width: w, height: h };
}

let ctx;
export function beep({ times = 3, freq = 880 } = {}) {
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
    for (let i = 0; i < times; i++) {
      const t = ctx.currentTime + i * 0.28;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.frequency.value = i === times - 1 ? freq * 1.5 : freq;
      gain.gain.setValueAtTime(0.0001, t);
      gain.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.22);
    }
  } catch {}
}

/** Unlocks audio on iOS: must be called from a user gesture before the first beep. */
export function primeAudio() {
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume();
  } catch {}
}

export function vibrate(pattern = [200, 100, 200]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {}
}

/**
 * Shows a system notification while the app is in the background (rest timer finished).
 * Uses the service worker when one is active, which mobile browsers require.
 */
export async function notifyInBackground(title, body) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted' || document.visibilityState === 'visible') return;
    const reg = await navigator.serviceWorker?.getRegistration();
    const opts = { body, tag: 't666-rest', renotify: true, icon: '/icons/icon-192.png', badge: '/icons/icon-192.png' };
    if (reg) await reg.showNotification(title, opts);
    else new Notification(title, opts);
  } catch {}
}
