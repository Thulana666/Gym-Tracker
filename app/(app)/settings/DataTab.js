'use client';
import { useRef, useState, useSyncExternalStore } from 'react';
import { Download, Upload, FileJson, FileSpreadsheet, RefreshCw, HardDrive } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { useProfile } from '@/components/app/ProfileContext';
import { post } from '@/lib/client/api';
import { clearApiCache, invalidate } from '@/lib/client/useApi';
import { outboxItems, subscribeOutbox, flushOutbox } from '@/lib/client/outbox';
import { BACKUP_APP_IDS } from '@/lib/constants';
import SyncCard from './SyncCard';
import styles from './settings.module.css';

const CSVS = [
  { type: 'workouts', label: 'Workouts', detail: 'One row per set, drop stage and part of a superset' },
  { type: 'measurements', label: 'Body measurements', detail: 'Weigh-ins, tape measurements and composition' },
  { type: 'nutrition', label: 'Nutrition', detail: 'Every food and water entry' },
  { type: 'cardio', label: 'Cardio', detail: 'Sessions with time, distance and heart rate' },
  { type: 'recovery', label: 'Recovery', detail: 'Daily check-ins, and steps and heart rate from 666 Sync' },
];
// [singular, plural]
const NAMES = {
  profile: ['profile', 'profiles'],
  exercises: ['exercise', 'exercises'],
  programs: ['programme', 'programmes'],
  scheduleOverrides: ['schedule change', 'schedule changes'],
  workouts: ['workout', 'workouts'],
  recommendations: ['progression decision', 'progression decisions'],
  measurements: ['measurement', 'measurements'],
  foods: ['custom food', 'custom foods'],
  nutritionLogs: ['nutrition entry', 'nutrition entries'],
  savedMeals: ['saved meal', 'saved meals'],
  mealPlans: ['meal plan', 'meal plans'],
  cardio: ['cardio session', 'cardio sessions'],
  recovery: ['recovery check-in', 'recovery check-ins'],
  achievements: ['achievement', 'achievements'],
};
const EMPTY = [];
const outboxSnapshot = () => JSON.stringify(outboxItems());

export default function DataTab() {
  const toast = useToast();
  const { reload } = useProfile();
  const file = useRef(null);
  const [backup, setBackup] = useState(null);
  const [busy, setBusy] = useState(false);
  const pendingJson = useSyncExternalStore(subscribeOutbox, outboxSnapshot, () => '[]');
  const pending = pendingJson === '[]' ? EMPTY : JSON.parse(pendingJson);

  const read = async (f) => {
    if (!f) return;
    try {
      if (f.size > 50 * 1024 * 1024) throw new Error('That file is larger than 50 MB.');
      const data = JSON.parse(await f.text());
      if (!BACKUP_APP_IDS.includes(data?.app) || typeof data.collections !== 'object') throw new Error('This is not a 666 Fitness backup file.');
      const counts = Object.entries(data.collections)
        .filter(([k, v]) => Array.isArray(v) && v.length && k !== 'photos' && NAMES[k])
        .map(([k, v]) => `${v.length} ${NAMES[k][v.length === 1 ? 0 : 1]}`);
      setBackup({ data, name: f.name, counts, exportedAt: data.exportedAt, photos: data.collections.photos?.length || 0 });
    } catch (e) {
      toast.error(e instanceof SyntaxError ? 'That file is not valid JSON.' : e.message);
    } finally {
      if (file.current) file.current.value = '';
    }
  };
  const restore = async () => {
    setBusy(true);
    try {
      await post('/api/import', backup.data);
      clearApiCache();
      invalidate('/api');
      reload();
      toast.success('Backup restored.');
      setBackup(null);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack-lg">
      <SyncCard />

      <Card title="Full backup" icon={FileJson}>
        <div className="stack">
          <p className="small muted">
            One JSON file with your profile, programme, exercises, workouts, measurements, nutrition, cardio and recovery logs. Progress photo files are not included, so keep the originals.
          </p>
          <div className="row-wrap">
            <a className="btn btn-primary" href="/api/export?format=json" download>
              <Download size={16} aria-hidden /> Download backup
            </a>
            <Button variant="glass" icon={Upload} onClick={() => file.current?.click()}>
              Restore from backup
            </Button>
            <input ref={file} type="file" accept="application/json,.json" hidden onChange={(e) => read(e.target.files?.[0])} />
          </div>
        </div>
      </Card>

      <Card title="Spreadsheets (CSV)" icon={FileSpreadsheet}>
        <ul className={styles.csvList}>
          {CSVS.map((c) => (
            <li key={c.type}>
              <div>
                <span className="small">{c.label}</span>
                <span className="xs muted" style={{ display: 'block' }}>
                  {c.detail}
                </span>
              </div>
              <a className="btn btn-ghost btn-sm" href={`/api/export?format=csv&type=${c.type}`} download>
                <Download size={14} aria-hidden /> CSV
              </a>
            </li>
          ))}
        </ul>
        <p className="xs faint" style={{ marginTop: 8 }}>
          Weights are in kilograms in every export.
        </p>
      </Card>

      <Card title="This device" icon={HardDrive}>
        <div className="stack">
          <div className="between" style={{ gap: 12, flexWrap: 'wrap' }}>
            <div>
              <span className="small">Waiting to sync</span>
              <span className="xs muted" style={{ display: 'block' }}>
                {pending.length ? `${pending.length} change${pending.length === 1 ? '' : 's'} saved offline will upload when you are back online.` : 'Everything is uploaded.'}
              </span>
            </div>
            <Button
              size="sm"
              variant="ghost"
              icon={RefreshCw}
              disabled={!pending.length}
              onClick={async () => {
                await flushOutbox();
                invalidate('/api');
                toast.info(outboxItems().length ? 'Still offline. Changes stay queued.' : 'All changes uploaded.');
              }}
            >
              Sync now
            </Button>
          </div>
          <div className="between" style={{ gap: 12, flexWrap: 'wrap' }}>
            <div>
              <span className="small">Cached pages</span>
              <span className="xs muted" style={{ display: 'block' }}>
                Recent data is kept on this device so pages open offline. Clearing it does not delete anything from your account.
              </span>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                clearApiCache();
                invalidate('/api');
                toast.success('Cache cleared. Pages will reload from the server.');
              }}
            >
              Clear cache
            </Button>
          </div>
        </div>
      </Card>

      <ConfirmDialog
        open={!!backup}
        onClose={() => setBackup(null)}
        onConfirm={restore}
        loading={busy}
        title="Restore this backup?"
        confirmLabel="Restore"
        message={
          backup ? (
            <span className="stack-sm" style={{ display: 'grid' }}>
              <span>
                {backup.name}
                {backup.exportedAt ? `, exported ${new Date(backup.exportedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}` : ''}.
              </span>
              <span>Contains {backup.counts.join(', ') || 'no records'}.</span>
              <span>
                Records are matched by id: ones in the backup replace the same record here, and nothing else is deleted. Personal records are recalculated afterwards.
                {backup.photos ? ` ${backup.photos} photo entr${backup.photos === 1 ? 'y is' : 'ies are'} skipped because the image files are not in the backup.` : ''}
              </span>
            </span>
          ) : (
            ''
          )
        }
      />
    </div>
  );
}
