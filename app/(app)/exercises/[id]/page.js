'use client';
import { use, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ChevronLeft, Star, Pencil, Archive, ArchiveRestore, GitBranch, Camera, Trash2, Trophy, ListChecks, Lightbulb, TriangleAlert, ArrowLeftRight, StickyNote, Upload } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Modal';
import { Segmented } from '@/components/ui/Form';
import { PageHeader, CardsSkeleton, ErrorState, Stat } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/Toast';
import { ChartFrame, TrendChart } from '@/components/charts/Charts';
import ExerciseForm from '@/components/exercises/ExerciseForm';
import ExerciseCompare from '@/components/exercises/ExerciseCompare';
import ExerciseDemo from '@/components/exercises/ExerciseDemo';
import WeightHint from '@/components/workout/WeightHint';
import ShareButton from '@/components/app/ShareButton';
import { useApi, invalidate } from '@/lib/client/useApi';
import { put, del, api } from '@/lib/client/api';
import { compressImage } from '@/lib/client/media';
import { useUnits } from '@/components/app/ProfileContext';
import { MUSCLE_LABEL, EQUIPMENT_LABEL, RANGES } from '@/lib/constants';
import { PR_LABEL } from '@/lib/calc/prs';
import { exerciseCard } from '@/lib/calc/shareCards';
import { demoSource } from '@/lib/demo/source';
import { kgToDisplay, round, fmtNumber } from '@/lib/units';
import { fmtDate, rangeStart, todayKey } from '@/lib/dates';
import styles from '@/components/exercises/exercises.module.css';
import demoStyles from '@/components/exercises/demo.module.css';

function ExLink({ e }) {
  return (
    <Link href={`/exercises/${e._id}`} className={styles.altItem}>
      <strong className="small">{e.name}</strong>
      <span className="xs muted">
        {EQUIPMENT_LABEL[e.equipment] || e.equipment} · {MUSCLE_LABEL[e.primary]}
      </span>
    </Link>
  );
}

export default function ExerciseDetail({ params }) {
  const { id } = use(params);
  const router = useRouter();
  const toast = useToast();
  const u = useUnits();
  const [range, setRange] = useState('90d');
  const { data, error, loading, reload, mutate } = useApi(`/api/exercises/${id}`);
  const hist = useApi(`/api/exercises/${id}/history?range=all`);
  const [editing, setEditing] = useState(false);
  const [variation, setVariation] = useState(false);
  const [confirmArchive, setConfirmArchive] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);

  if (loading)
    return (
      <div className="page">
        <CardsSkeleton count={4} />
      </div>
    );
  if (error && !data)
    return (
      <div className="page">
        <ErrorState error={error} onRetry={reload} />
      </div>
    );

  const ex = data.exercise;
  const b = data.bests;
  const w = (kg) => round(kgToDisplay(kg || 0, u), 1);

  const patch = async (body, msg) => {
    try {
      const res = await put(`/api/exercises/${id}`, body);
      mutate({ ...data, exercise: res.exercise });
      invalidate('/api/exercises');
      if (msg) toast.success(msg);
    } catch (e) {
      toast.error(e.message);
    }
  };

  const archive = async () => {
    try {
      await del(`/api/exercises/${id}`);
      invalidate('/api/exercises');
      toast.success(`${ex.name} archived. Its history is kept.`);
      setConfirmArchive(false);
      router.replace('/exercises');
    } catch (e) {
      setConfirmArchive(false);
      toast.error(e.message);
    }
  };

  const upload = async (file) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return toast.error('Choose an image file.');
    setUploading(true);
    try {
      const { blob } = await compressImage(file, { maxDim: 1400 });
      const form = new FormData();
      form.append('kind', 'exercise');
      form.append('file', blob, 'reference.jpg');
      const { fileId } = await api('/api/files', { method: 'POST', body: form });
      await patch({ imageFileId: fileId }, 'Reference photo saved.');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  // The whole history is loaded once; the chart shows the part inside the chosen range.
  const history = hist.data?.series || [];
  const chartFrom = rangeStart(todayKey(), RANGES.find((r) => r.key === range)?.days);
  const series = history.filter((p) => p.dateKey >= chartFrom).map((p) => ({ ...p, topWeight: w(p.topWeight), e1rm: w(p.e1rm), volume: Math.round(kgToDisplay(p.volume, u)) }));
  const weighted = ex.loadType === 'weighted';
  const prs = hist.data?.prs || [];
  // Listed alternatives first, then same-muscle exercises of the same type (compound for compound).
  const sameType = data.similar.filter((a) => a.category === ex.category);
  const byEquipment = new Map();
  for (const a of [...data.alternatives, ...(sameType.length ? sameType : data.similar)]) {
    const k = a.equipment || 'none';
    if (!byEquipment.has(k)) byEquipment.set(k, []);
    byEquipment.get(k).push(a);
  }

  return (
    <div className="page">
      <Link href="/exercises" className={`xs muted ${styles.back}`}>
        <ChevronLeft size={14} /> Exercise Library
      </Link>
      <PageHeader
        eyebrow={`${MUSCLE_LABEL[ex.primary]} · ${EQUIPMENT_LABEL[ex.equipment] || ex.equipment}${ex.isCustom ? ' · custom' : ''}${ex.archived ? ' · archived' : ''}`}
        title={ex.name}
        actions={
          <>
            <Button variant={ex.favorite ? 'glass' : 'ghost'} icon={Star} onClick={() => patch({ favorite: !ex.favorite })} aria-pressed={!!ex.favorite}>
              {ex.favorite ? 'Favourite' : 'Add to favourites'}
            </Button>
            <ShareButton card={exerciseCard({ exercise: ex, bests: b, series: history.filter((p) => p.dateKey >= chartFrom), units: u })} />
            <Button variant="glass" icon={Pencil} onClick={() => setEditing(true)}>
              Edit
            </Button>
          </>
        }
      />

      <div className={styles.detailGrid}>
        <div className="stack-lg">
          <div className={styles.badges}>
            <span className="badge">{ex.category}</span>
            <span className="badge">{ex.loadType === 'weighted' ? 'weight' : ex.loadType === 'bodyweight' ? 'bodyweight' : 'timed'}</span>
            <span className="badge">
              {ex.repMin}–{ex.repMax} {ex.loadType === 'duration' ? 'sec' : 'reps'}
            </span>
            {ex.difficulty && <span className="badge">{ex.difficulty}</span>}
            {(ex.secondary || []).map((m) => (
              <span key={m} className="badge badge-blue">
                {MUSCLE_LABEL[m]} · secondary
              </span>
            ))}
            {data.inProgram && <span className="badge badge-orange">In your programme</span>}
          </div>
          <WeightHint exercises={[ex]} label="Log the weight as:" className="small muted" />

          <Card title="How to do it" icon={ListChecks}>
            <div className={demoStyles.howto}>
              {demoSource(ex) ? (
                <ExerciseDemo ex={ex} />
              ) : (
                <div className={`stack-sm ${demoStyles.note}`}>
                  <p className="small muted">No moving figure yet. Choose the built-in exercise that moves most like this one and it will be shown here.</p>
                  <div>
                    <Button size="sm" variant="glass" onClick={() => setEditing(true)}>
                      Choose a movement
                    </Button>
                  </div>
                </div>
              )}
              {ex.instructions?.length > 0 && (
                <ol className={styles.steps}>
                  {ex.instructions.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ol>
              )}
            </div>
          </Card>

          <div className={styles.bests}>
            <Stat label="Heaviest" value={b.maxWeight ? `${w(b.maxWeight)}` : '—'} unit={b.maxWeight ? u : undefined} sub={b.maxWeight ? `for ${b.maxWeightReps} reps` : 'No sets logged yet'} />
            <Stat label="Best estimated 1RM" value={b.maxE1rm ? `${w(b.maxE1rm)}` : '—'} unit={b.maxE1rm ? u : undefined} sub="Estimate from sets of 12 reps or fewer" />
            <Stat label="Best session volume" value={b.maxVolume ? fmtNumber(kgToDisplay(b.maxVolume, u)) : '—'} unit={b.maxVolume ? u : undefined} />
            <Stat label="Sessions" value={b.sessions || 0} sub={b.lastDateKey ? `Last on ${fmtDate(b.lastDateKey)}` : undefined} />
          </div>

          <Card tight>
            <ChartFrame
              title={weighted ? 'Strength trend' : 'Reps trend'}
              caption={weighted ? `Top set weight and estimated 1RM per session, in ${u}.` : 'Best reps per session.'}
              data={series}
              columns={[
                { key: 'dateKey', label: 'Date', format: (v) => fmtDate(v, { day: 'numeric', month: 'short', year: '2-digit' }) },
                { key: 'topWeight', label: `Top set (${u})`, align: 'right', format: (v, r) => `${v} × ${r.topReps}` },
                ...(weighted ? [{ key: 'e1rm', label: `e1RM (${u})`, align: 'right' }] : []),
                { key: 'sets', label: 'Sets', align: 'right' },
              ]}
              actions={<Segmented size="sm" ariaLabel="Time range" options={RANGES.map((r) => ({ value: r.key, label: r.label }))} value={range} onChange={setRange} />}
              empty={<p className="small muted" style={{ padding: '28px 0', textAlign: 'center' }}>{hist.loading ? 'Loading…' : 'No sessions with this exercise in this range.'}</p>}
            >
              <TrendChart
                data={series}
                series={
                  weighted
                    ? [
                        { key: 'e1rm', label: 'Estimated 1RM', unit: u, area: true },
                        { key: 'topWeight', label: 'Top set', unit: u },
                      ]
                    : [{ key: 'topReps', label: 'Top set reps', unit: 'reps', area: true }]
                }
                formatValue={(v) => fmtNumber(v, 1)}
              />
            </ChartFrame>
          </Card>

          <ExerciseCompare series={history} prs={prs} loadType={ex.loadType} units={u} />

          {prs.length > 0 && (
            <Card title="Record timeline" icon={Trophy}>
              <ol className={styles.timeline}>
                {prs.slice(0, 12).map((p) => (
                  <li key={p._id}>
                    <span className={styles.tlDate}>{fmtDate(p.dateKey, { day: 'numeric', month: 'short', year: '2-digit' })}</span>
                    <span className="small">
                      <b>{PR_LABEL[p.type]}</b> · {p.type === 'reps' ? `${p.reps} reps at ${w(p.weightKg)} ${u}` : `${fmtNumber(w(p.value), 1)} ${u}`}
                    </span>
                    <Link href={`/workout/${p.sessionId}`} className="xs muted">
                      Session
                    </Link>
                  </li>
                ))}
              </ol>
            </Card>
          )}

          {(ex.tips?.length > 0 || ex.mistakes?.length > 0) && (
            <div className="grid-2">
              {ex.tips?.length > 0 && (
                <Card title="Tips" icon={Lightbulb}>
                  <ul className={styles.bullets}>
                    {ex.tips.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </Card>
              )}
              {ex.mistakes?.length > 0 && (
                <Card title="Common mistakes" icon={TriangleAlert}>
                  <ul className={styles.bullets}>
                    {ex.mistakes.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ul>
                </Card>
              )}
            </div>
          )}
        </div>

        <aside className="stack-lg">
          <Card title="Reference photo" icon={Camera} tight>
            {ex.imageFileId ? (
              <div className="stack-sm">
                <img src={`/api/files/${ex.imageFileId}`} alt={`Your reference photo for ${ex.name}`} className={styles.refImg} />
                <div className="row">
                  <Button size="sm" variant="ghost" icon={Upload} loading={uploading} onClick={() => fileRef.current?.click()}>
                    Replace
                  </Button>
                  <Button size="sm" variant="ghost" icon={Trash2} onClick={() => patch({ imageFileId: null }, 'Photo removed.')}>
                    Remove
                  </Button>
                </div>
              </div>
            ) : (
              <button type="button" className={styles.dropzone} onClick={() => fileRef.current?.click()} disabled={uploading}>
                <Camera size={22} aria-hidden />
                <span className="small">{uploading ? 'Uploading…' : 'Add your own photo'}</span>
                <span className="xs muted">Machine settings, grip or setup. Stored privately.</span>
              </button>
            )}
            <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => upload(e.target.files?.[0])} />
          </Card>

          {ex.notes && (
            <Card title="Your notes" icon={StickyNote} tight>
              <p className="small" style={{ whiteSpace: 'pre-wrap' }}>
                {ex.notes}
              </p>
            </Card>
          )}

          <Card title="Alternatives" icon={ArrowLeftRight} tight>
            {!byEquipment.size ? (
              <p className="small muted">No other {MUSCLE_LABEL[ex.primary].toLowerCase()} exercises in your library yet.</p>
            ) : (
              <div className="stack">
                {[...byEquipment.entries()].map(([eq, list]) => (
                  <div key={eq} className="stack-sm">
                    <span className="eyebrow">{EQUIPMENT_LABEL[eq] || eq}</span>
                    {list.map((a) => (
                      <ExLink key={a._id} e={a} />
                    ))}
                  </div>
                ))}
              </div>
            )}
          </Card>

          <Card
            title="Variations"
            icon={GitBranch}
            tight
            action={
              <Button size="sm" variant="ghost" onClick={() => setVariation(true)}>
                Add
              </Button>
            }
          >
            {data.variations.length ? (
              <div className="stack-sm">
                {data.variations.map((v) => (
                  <ExLink key={v._id} e={v} />
                ))}
              </div>
            ) : (
              <p className="small muted">Save your own version, such as a different grip or a paused rep, with its own history.</p>
            )}
          </Card>

          {ex.archived ? (
            <Button variant="glass" icon={ArchiveRestore} onClick={() => patch({ archived: false }, 'Exercise restored.')}>
              Restore to library
            </Button>
          ) : (
            <Button variant="ghost" icon={Archive} onClick={() => setConfirmArchive(true)}>
              Archive exercise
            </Button>
          )}
        </aside>
      </div>

      {editing && <ExerciseForm open={editing} exercise={ex} onClose={() => setEditing(false)} onSaved={(e) => (mutate({ ...data, exercise: e }), invalidate('/api/exercises'))} />}
      {variation && (
        <ExerciseForm
          open={variation}
          variationOf={ex}
          onClose={() => setVariation(false)}
          onSaved={(e) => {
            invalidate('/api/exercises');
            router.push(`/exercises/${e._id}`);
          }}
        />
      )}
      <ConfirmDialog
        open={confirmArchive}
        onClose={() => setConfirmArchive(false)}
        onConfirm={archive}
        title={`Archive ${ex.name}?`}
        message={
          data.inProgram
            ? 'It is used in your programme, so it cannot be archived until you replace it there.'
            : 'It leaves the library and pickers. Logged sets and records stay, and you can restore it from the Archived filter.'
        }
        confirmLabel="Archive"
      />
    </div>
  );
}
