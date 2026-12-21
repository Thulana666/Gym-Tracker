// Display preferences mirrored to localStorage so the right theme/motion level applies
// before React hydrates (see the inline script in app/layout.js).
export const PREFS_KEY = 't666:prefs';

export function readLocalPrefs() {
  try {
    return JSON.parse(localStorage.getItem(PREFS_KEY) || '{}');
  } catch {
    return {};
  }
}

export function systemReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}

/** Applies theme + motion attributes to <html>. Theme changes use a circular wipe when supported. */
export function applyPrefs({ theme, animations }, origin) {
  const root = document.documentElement;
  const motion = systemReducedMotion() && animations === 'full' ? 'reduced' : animations || 'full';
  root.dataset.motion = motion;
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...readLocalPrefs(), theme, animations }));
  } catch {}
  if (!theme || root.dataset.theme === theme) return;
  const set = () => {
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme === 'light' ? '#f3f1ee' : '#080808');
  };
  if (!origin || motion !== 'full' || !document.startViewTransition) return set();
  const { x, y } = origin;
  const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
  const t = document.startViewTransition(set);
  t.ready.then(() =>
    root.animate(
      { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
      { duration: 520, easing: 'cubic-bezier(0.22, 1, 0.36, 1)', pseudoElement: '::view-transition-new(root)' }
    )
  );
}

export const PREFS_BOOT_SCRIPT = `(function(){try{var p=JSON.parse(localStorage.getItem('${PREFS_KEY}')||'{}');var r=document.documentElement;r.dataset.theme=p.theme||'dark';var a=p.animations||'full';if(a==='full'&&window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches)a='reduced';r.dataset.motion=a;var c=navigator.hardwareConcurrency||8,m=navigator.deviceMemory||8;if(c<=4||m<=2)r.dataset.perf='low';}catch(e){}})();`;
