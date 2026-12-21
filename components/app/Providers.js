'use client';
import { useEffect, useState } from 'react';
import { MotionConfig } from 'motion/react';
import { ToastProvider, useToast } from '@/components/ui/Toast';
import { flushOutbox, outboxItems } from '@/lib/client/outbox';
import { invalidate } from '@/lib/client/useApi';
import { initPwa } from '@/lib/client/pwa';

function useMotionLevel() {
  const [level, setLevel] = useState('full');
  useEffect(() => {
    const root = document.documentElement;
    const read = () => setLevel(root.dataset.motion || 'full');
    read();
    const obs = new MutationObserver(read);
    obs.observe(root, { attributes: true, attributeFilter: ['data-motion'] });
    return () => obs.disconnect();
  }, []);
  return level;
}

/** Replays queued offline changes when the connection returns, and every 30 s while any are waiting. */
function SyncAgent() {
  const toast = useToast();
  useEffect(() => {
    let alive = true;
    const run = async () => {
      if (!outboxItems().length || navigator.onLine === false) return;
      const res = await flushOutbox();
      if (!alive) return;
      if (res.sent) {
        toast.success(`Synced ${res.sent} offline change${res.sent === 1 ? '' : 's'}`);
        invalidate('/api/');
      }
      for (const f of res.failed) toast.error(`A queued change could not be saved: ${f.error}`);
    };
    run();
    const onOnline = () => run();
    window.addEventListener('online', onOnline);
    const id = setInterval(run, 30000);
    return () => {
      alive = false;
      window.removeEventListener('online', onOnline);
      clearInterval(id);
    };
  }, [toast]);

  useEffect(() => initPwa({ onUpdate: () => toast.info('A new version is ready. Apply it from Settings → App, or it loads next time you open the app.', { duration: 8000 }) }), [toast]);
  return null;
}

export default function Providers({ children }) {
  const level = useMotionLevel();
  return (
    <MotionConfig reducedMotion={level === 'full' ? 'user' : 'always'}>
      <ToastProvider>
        <SyncAgent />
        {children}
      </ToastProvider>
    </MotionConfig>
  );
}

