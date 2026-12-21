'use client';
import { useMemo, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Search, Star, Plus, Archive, Dumbbell } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Select } from '@/components/ui/Form';
import { PageHeader, CardsSkeleton, ErrorState, EmptyState } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/Toast';
import ExerciseForm from '@/components/exercises/ExerciseForm';
import { useApi } from '@/lib/client/useApi';
import { put } from '@/lib/client/api';
import { useUnits } from '@/components/app/ProfileContext';
import { MUSCLES, MUSCLE_LABEL, EQUIPMENT, EQUIPMENT_LABEL } from '@/lib/constants';
import { kgToDisplay, round } from '@/lib/units';
import { fmtDate } from '@/lib/dates';
import styles from '@/components/exercises/exercises.module.css';

const GROUP_ORDER = MUSCLES.map((m) => m.key);

export default function ExerciseLibrary() {
  const router = useRouter();
  const toast = useToast();
  const u = useUnits();
  const [archived, setArchived] = useState(false);
  const { data, error, loading, reload, mutate } = useApi(`/api/exercises${archived ? '?archived=1' : ''}`);
  const [q, setQ] = useState('');
  const [muscle, setMuscle] = useState('');
  const [equipment, setEquipment] = useState('');
  const [favOnly, setFavOnly] = useState(false);
  const [creating, setCreating] = useState(false);

  const groups = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const list = (data?.exercises || []).filter(
      (e) =>
        (!needle || e.name.toLowerCase().includes(needle)) &&
        (!muscle || e.primary === muscle || (e.secondary || []).includes(muscle)) &&
        (!equipment || e.equipment === equipment) &&
        (!favOnly || e.favorite)
    );
    const by = new Map();
    for (const e of list) {
      const k = muscle || e.primary;
      if (!by.has(k)) by.set(k, []);
      by.get(k).push(e);
    }
    return [...by.entries()].sort((a, b) => GROUP_ORDER.indexOf(a[0]) - GROUP_ORDER.indexOf(b[0]));
  }, [data, q, muscle, equipment, favOnly]);

  const total = groups.reduce((n, [, l]) => n + l.length, 0);

  const toggleFav = async (ex) => {
    const next = !ex.favorite;
    mutate({ ...data, exercises: data.exercises.map((e) => (e._id === ex._id ? { ...e, favorite: next } : e)) });
    try {
      await put(`/api/exercises/${ex._id}`, { favorite: next });
    } catch (e) {
      toast.error(e.message);
      reload();
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Library"
        title="Exercise Library"
        subtitle={data ? `${data.exercises.length} ${archived ? 'archived' : 'active'} exercises` : undefined}
        actions={
          <Button variant="primary" icon={Plus} onClick={() => setCreating(true)}>
            New exercise
          </Button>
        }
      />

      <div className={styles.toolbar}>
        <label className={styles.search}>
          <Search size={16} aria-hidden />
          <input className="input" type="search" placeholder="Search exercises" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search exercises" />
        </label>
        <Select aria-label="Equipment" value={equipment} onChange={(e) => setEquipment(e.target.value)} options={[{ value: '', label: 'All equipment' }, ...EQUIPMENT.filter((e) => e.key !== 'none')]} />
        <button type="button" className="chip" aria-pressed={favOnly} onClick={() => setFavOnly((v) => !v)}>
          <Star size={14} /> Favourites
        </button>
        <button type="button" className="chip" aria-pressed={archived} onClick={() => setArchived((v) => !v)}>
          <Archive size={14} /> Archived
        </button>
      </div>
      <div className={styles.muscles} role="group" aria-label="Filter by muscle">
        <button type="button" className="chip" aria-pressed={!muscle} onClick={() => setMuscle('')}>
          All
        </button>
        {MUSCLES.map((m) => (
          <button key={m.key} type="button" className="chip" aria-pressed={muscle === m.key} onClick={() => setMuscle(muscle === m.key ? '' : m.key)}>
            {m.label}
          </button>
        ))}
      </div>

      {loading ? (
        <CardsSkeleton count={6} h={72} />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={reload} />
      ) : !total ? (
        <EmptyState
          icon={Dumbbell}
          title={archived ? 'Nothing archived' : 'No exercises match'}
          action={
            !archived && (
              <Button variant="glass" icon={Plus} onClick={() => setCreating(true)}>
                {q.trim() ? `Create “${q.trim()}”` : 'New exercise'}
              </Button>
            )
          }
        >
          {archived ? 'Exercises you archive stay here so old workouts keep their history.' : 'Try another filter, or add your own exercise.'}
        </EmptyState>
      ) : (
        <div className="stack-lg">
          {groups.map(([key, list]) => (
            <section key={key}>
              <h2 className="section-title">
                {MUSCLE_LABEL[key]} <span className="xs muted">{list.length}</span>
              </h2>
              <ul className={styles.list}>
                {list.map((e) => (
                  <li key={e._id} className={styles.item}>
                    <Link href={`/exercises/${e._id}`} className={styles.itemMain}>
                      <span className={styles.thumb} aria-hidden>
                        {e.imageFileId ? <img src={`/api/files/${e.imageFileId}`} alt="" loading="lazy" /> : <span>{e.name.slice(0, 1)}</span>}
                      </span>
                      <span className={styles.itemText}>
                        <strong className="small">{e.name}</strong>
                        <span className="xs muted">
                          {EQUIPMENT_LABEL[e.equipment] || e.equipment} · {e.category}
                          {e.isCustom ? ' · custom' : ''}
                          {muscle && e.primary !== muscle ? ` · secondary for ${MUSCLE_LABEL[muscle].toLowerCase()}` : ''}
                        </span>
                      </span>
                      <span className={styles.itemStat}>
                        {e.stat?.maxWeight ? (
                          <>
                            <b className="mono">
                              {round(kgToDisplay(e.stat.maxWeight, u), 1)} {u}
                            </b>
                            <span className="xs faint">last {fmtDate(e.stat.lastDateKey)}</span>
                          </>
                        ) : e.stat?.sessions ? (
                          <span className="xs faint">{e.stat.sessions} sessions</span>
                        ) : (
                          <span className="xs faint">Not logged yet</span>
                        )}
                      </span>
                    </Link>
                    <button
                      type="button"
                      className={`${styles.fav} ${e.favorite ? styles.favOn : ''}`}
                      aria-pressed={!!e.favorite}
                      aria-label={e.favorite ? `Remove ${e.name} from favourites` : `Add ${e.name} to favourites`}
                      onClick={() => toggleFav(e)}
                    >
                      <Star size={17} fill={e.favorite ? 'currentColor' : 'none'} />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}

      {creating && (
        <ExerciseForm
          open={creating}
          defaultName={q.trim()}
          defaultMuscle={muscle}
          onClose={() => setCreating(false)}
          onSaved={(ex) => {
            reload();
            router.push(`/exercises/${ex._id}`);
          }}
        />
      )}
    </div>
  );
}
