'use client';
import { useEffect, useMemo, useState } from 'react';
import { Search, Check, Star } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Skeleton } from '@/components/ui/Feedback';
import { useApi } from '@/lib/client/useApi';
import { MUSCLES, MUSCLE_LABEL, EQUIPMENT_LABEL } from '@/lib/constants';
import styles from './workout.module.css';

/**
 * Library search. `max` > 1 lets the athlete pick two exercises to pair as a superset.
 * `suggestIds` floats the programme's alternatives to the top.
 */
export default function ExercisePicker({ open, onClose, onPick, title = 'Add exercise', max = 2, exclude = [], suggestIds = [], confirmLabel }) {
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState('');
  const [picked, setPicked] = useState([]);
  const { data, loading } = useApi(open ? '/api/exercises' : null);

  useEffect(() => {
    if (open) {
      setQ('');
      setMuscle('');
      setPicked([]);
    }
  }, [open]);

  const list = useMemo(() => {
    const all = (data?.exercises || []).filter((e) => !exclude.includes(String(e._id)) && e.category !== 'cardio');
    const needle = q.trim().toLowerCase();
    const filtered = all.filter((e) => (!muscle || e.primary === muscle || (e.secondary || []).includes(muscle)) && (!needle || e.name.toLowerCase().includes(needle)));
    const rank = (e) => (suggestIds.includes(String(e._id)) ? 0 : e.favorite ? 1 : 2);
    return filtered.sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  }, [data, q, muscle, exclude, suggestIds]);

  const toggle = (ex) => {
    setPicked((p) => {
      if (p.some((x) => x._id === ex._id)) return p.filter((x) => x._id !== ex._id);
      if (max === 1) return [ex];
      return p.length >= max ? [...p.slice(1), ex] : [...p, ex];
    });
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      size="md"
      quietOnTouch
      footer={
        <>
          <span className="xs muted grow">{picked.length === 2 ? 'Two selected: added as a superset' : picked.length ? '1 selected' : max > 1 ? 'Pick one, or two for a superset' : ''}</span>
          <Button variant="primary" disabled={!picked.length} onClick={() => onPick(picked)}>
            {confirmLabel || (picked.length === 2 ? 'Add superset' : 'Add')}
          </Button>
        </>
      }
    >
      <div className="stack">
        <div className={styles.search}>
          <Search size={16} aria-hidden />
          <input className="input" placeholder="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search exercises" />
        </div>
        <div className={styles.chipRow}>
          <button type="button" className="chip" aria-pressed={!muscle} onClick={() => setMuscle('')}>
            All
          </button>
          {MUSCLES.filter((m) => m.key !== 'cardio').map((m) => (
            <button key={m.key} type="button" className="chip" aria-pressed={muscle === m.key} onClick={() => setMuscle(muscle === m.key ? '' : m.key)}>
              {m.label}
            </button>
          ))}
        </div>
        {loading ? (
          <div className="stack-sm">
            {[0, 1, 2, 3].map((i) => (
              <Skeleton key={i} h={52} r={14} />
            ))}
          </div>
        ) : !list.length ? (
          <p className="muted small">No exercises match. Custom exercises can be created in the Exercise Library.</p>
        ) : (
          <ul className={styles.pickList}>
            {list.map((ex) => {
              const on = picked.some((x) => x._id === ex._id);
              return (
                <li key={ex._id}>
                  <button type="button" className={`${styles.pickItem} ${on ? styles.pickOn : ''}`} onClick={() => toggle(ex)} aria-pressed={on}>
                    <span className="grow">
                      <strong className={`small ${styles.pickName}`}>{ex.name}</strong>
                      <span className="xs muted">
                        {' '}
                        {MUSCLE_LABEL[ex.primary]} · {EQUIPMENT_LABEL[ex.equipment] || ex.equipment}
                      </span>
                      {suggestIds.includes(String(ex._id)) && <span className="badge badge-orange xs" style={{ marginLeft: 6 }}>Alternative</span>}
                    </span>
                    {ex.favorite && <Star size={14} className="text-amber" aria-label="Favourite" />}
                    <span className={styles.pickCheck}>{on && <Check size={14} />}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Modal>
  );
}
