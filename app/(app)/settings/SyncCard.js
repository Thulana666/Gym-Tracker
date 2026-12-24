'use client';
import { useEffect, useState } from 'react';
import { Copy, KeyRound, Smartphone, Trash2, X } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { useApi, invalidate } from '@/lib/client/useApi';
import { post, del, get } from '@/lib/client/api';
import styles from './settings.module.css';

const when = (date) => new Date(date).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const spaced = (code) => `${code.slice(0, 4)}-${code.slice(4)}`;

/** Links the 666 Sync phone app, which copies Health Connect data to the Recovery page. */
export default function SyncCard() {
  const toast = useToast();
  const { data, mutate } = useApi('/api/sync');
  const [code, setCode] = useState(null);
  const [asking, setAsking] = useState(null); // a phone to disconnect, or 'data'
  const [busy, setBusy] = useState(false);
  const phones = data?.phones || [];
  const known = phones.map((p) => p._id).join();

  // While a code is on the screen, look for the phone it links. The code goes away once used or expired.
  useEffect(() => {
    if (!code) return;
    const timer = setInterval(async () => {
      if (Date.now() > new Date(code.expiresAt).getTime()) return setCode(null);
      const next = await get('/api/sync').catch(() => null);
      const added = next?.phones.find((p) => !known.includes(p._id));
      if (!added) return;
      mutate(() => next);
      setCode(null);
      toast.success(`${added.name || 'Your phone'} is linked.`);
    }, 3000);
    return () => clearInterval(timer);
  }, [code, known, mutate, toast]);

  const run = async (work) => {
    setBusy(true);
    try {
      await work();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  };
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(spaced(code.code));
      toast.success('Code copied.');
    } catch {
      toast.error('Could not copy it. Type the code instead.');
    }
  };
  const confirm = () =>
    run(async () => {
      if (asking === 'data') {
        await del('/api/sync/data');
        mutate((cur) => ({ ...cur, hasData: false }));
        toast.success('Synced data deleted.');
      } else {
        await del(`/api/sync/${asking._id}`);
        mutate((cur) => ({ ...cur, phones: cur.phones.filter((p) => p._id !== asking._id) }));
        toast.success('Phone disconnected.');
      }
      invalidate('/api/recovery');
      invalidate('/api/dashboard');
      setAsking(null);
    });

  return (
    <Card title="666 Sync" icon={Smartphone}>
      <div className="stack">
        <p className="small muted">
          666 Sync is a small Android app that copies your sleep, steps, resting heart rate and heart rate variability from Health Connect to the Recovery page. It never replaces what you type yourself.
        </p>
        {phones.length > 0 && (
          <ul className={styles.invites}>
            {phones.map((p) => (
              <li key={p._id} className={styles.invite}>
                <div className={styles.inviteText}>
                  <span className="small">{p.name || 'Android phone'}</span>
                  <span className="xs muted">{p.syncedAt ? `Last sync ${when(p.syncedAt)}` : 'Linked. Nothing synced yet.'}</span>
                </div>
                <button type="button" className={styles.inviteX} aria-label={`Disconnect ${p.name || 'Android phone'}`} onClick={() => setAsking(p)}>
                  <X size={16} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        )}
        {code ? (
          <div className={styles.syncCode} role="status">
            <span className="small">Type this code in 666 Sync</span>
            <strong>{spaced(code.code)}</strong>
            <span className="xs muted">Works once, until {new Date(code.expiresAt).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })}.</span>
            <Button size="sm" variant="glass" icon={Copy} onClick={copy}>
              Copy code
            </Button>
          </div>
        ) : (
          <div className="row-wrap">
            <Button variant={phones.length ? 'glass' : 'primary'} icon={KeyRound} loading={busy && !asking} disabled={!data} onClick={() => run(async () => setCode(await post('/api/sync')))}>
              {phones.length ? 'Link another phone' : 'Get a code'}
            </Button>
            {data?.hasData && (
              <Button variant="ghost" icon={Trash2} onClick={() => setAsking('data')}>
                Delete synced data
              </Button>
            )}
          </div>
        )}
      </div>
      <ConfirmDialog
        open={!!asking}
        onClose={() => setAsking(null)}
        onConfirm={confirm}
        loading={busy}
        danger
        title={asking === 'data' ? 'Delete synced data?' : `Disconnect ${asking?.name || 'this phone'}?`}
        message={
          asking === 'data'
            ? `Steps, heart rate and sleep that came from 666 Sync are removed. Your own check-ins stay.${phones.length ? ' A linked phone sends the last days again at its next sync, so disconnect it first if you want them gone for good.' : ''}`
            : 'It stops sending data straight away. What is already on the Recovery page stays.'
        }
        confirmLabel={asking === 'data' ? 'Delete' : 'Disconnect'}
      />
    </Card>
  );
}
