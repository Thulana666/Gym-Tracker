'use client';
import { useMemo, useState } from 'react';
import { Camera, ChevronsLeftRight, Columns2, Flag, Images, Trash2, Upload, Lock, SplitSquareHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { Input, NumberInput, Select, Textarea, Segmented } from '@/components/ui/Form';
import { CardsSkeleton, ErrorState, EmptyState } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/Toast';
import { useApi, invalidate } from '@/lib/client/useApi';
import { api, put, del } from '@/lib/client/api';
import { compressImage } from '@/lib/client/media';
import ShareButton from '@/components/app/ShareButton';
import { useUnits } from '@/components/app/ProfileContext';
import { photosCard } from '@/lib/calc/shareCards';
import { PHOTO_CATEGORIES, PHOTO_LABEL, POSE_GROUPS } from '@/lib/constants';
import { todayKey, fmtDate, diffDays } from '@/lib/dates';
import { displayToKg, fmtWeight, kgToDisplay, round } from '@/lib/units';
import styles from './body.module.css';

const src = (p) => `/api/photos/${p._id}`;
const POSES = PHOTO_CATEGORIES.map((c) => ({ value: c.key, label: c.label }));
const full = (k) => fmtDate(k, { day: 'numeric', month: 'short', year: 'numeric' });
/** A filter is a pose ("side_chest") or a whole side ("side"). */
const inPose = (p, filter) => !filter || p.category === filter || p.category.startsWith(`${filter}_`);

/** Reads the optional weight field: { kg } (null when blank) or { error }. */
function readWeight(value, units) {
  if (value === '') return { kg: null };
  const kg = round(displayToKg(value, units), 2);
  return kg >= 25 && kg <= 300 ? { kg } : { error: `Enter a body weight between ${fmtWeight(25, units, 0)} and ${fmtWeight(300, units, 0)} ${units}, or leave it blank.` };
}

/** Date, pose, body weight, milestone and note: the same fields when adding and when editing. */
function PhotoFields({ value, onChange, units }) {
  const set = (k) => (v) => onChange({ ...value, [k]: v?.target ? v.target.value : v });
  return (
    <>
      <div className="grid-2">
        <Select label="Pose" value={value.category} onChange={set('category')} options={POSES} />
        <Input label="Date" type="date" value={value.dateKey} max={todayKey()} onChange={set('dateKey')} />
        <NumberInput label="Body weight (optional)" suffix={units} value={value.weight} onChange={set('weight')} />
        <Input label="Milestone (optional)" maxLength={80} value={value.milestone} onChange={set('milestone')} placeholder="End of lean bulk" />
      </div>
      <Textarea label="Note (optional)" rows={2} maxLength={300} value={value.note} onChange={set('note')} placeholder="Morning, fasted, same spot by the window" />
    </>
  );
}

function UploadModal({ open, onClose, onSaved, defaultCategory }) {
  const toast = useToast();
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const units = useUnits();
  const [f, setF] = useState({ category: defaultCategory || 'front_relaxed', dateKey: todayKey(), weight: '', milestone: '', note: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const pick = (f) => {
    setError('');
    if (!f) return;
    if (!f.type.startsWith('image/')) return setError('Choose an image file.');
    if (preview) URL.revokeObjectURL(preview);
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };
  const close = () => {
    if (preview) URL.revokeObjectURL(preview);
    onClose();
  };
  const save = async () => {
    if (!file) return setError('Choose a photo first.');
    if (!f.dateKey) return setError('Choose the date of the photo.');
    if (f.dateKey > todayKey()) return setError('The date cannot be in the future.');
    const weight = readWeight(f.weight, units);
    if (weight.error) return setError(weight.error);
    setBusy(true);
    try {
      const { blob, width, height } = await compressImage(file, { maxDim: 1600, quality: 0.86 });
      const form = new FormData();
      form.append('file', blob, 'progress.jpg');
      form.append('dateKey', f.dateKey);
      form.append('category', f.category);
      form.append('note', f.note);
      if (weight.kg != null) form.append('weightKg', String(weight.kg));
      if (f.milestone.trim()) form.append('milestone', f.milestone);
      form.append('width', String(width));
      form.append('height', String(height));
      await api('/api/photos', { method: 'POST', body: form });
      toast.success('Photo saved privately.');
      invalidate('/api/photos');
      invalidate('/api/achievements');
      onSaved();
      close();
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={close}
      title="Add progress photo"
      footer={
        <>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} loading={busy} disabled={!file}>
            Save photo
          </Button>
        </>
      }
    >
      <div className="stack">
        <label className={styles.drop}>
          {preview ? <img src={preview} alt="Selected photo preview" /> : (
            <span className="stack-sm" style={{ alignItems: 'center' }}>
              <Upload size={22} aria-hidden />
              <span className="small">Choose a photo</span>
            </span>
          )}
          <input type="file" accept="image/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
        <div className={styles.sources}>
          <label className="btn btn-glass btn-sm">
            <Camera size={16} aria-hidden /> Take photo
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          <label className="btn btn-glass btn-sm">
            <Images size={16} aria-hidden /> From gallery
            <input type="file" accept="image/*" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
          </label>
        </div>
        <PhotoFields value={f} onChange={setF} units={units} />
        {error && <p className="small" style={{ color: 'var(--red)' }}>{error}</p>}
        <p className="xs muted">
          <Lock size={12} aria-hidden style={{ verticalAlign: -1 }} /> Stored in your account only and served to you after sign-in. Large photos are resized to 1600 px before upload.
        </p>
      </div>
    </Modal>
  );
}

function Slider({ a, b }) {
  const [pos, setPos] = useState(50);
  return (
    <div className={styles.slider}>
      <img src={src(b)} alt={`${PHOTO_LABEL[b.category]}, ${fmtDate(b.dateKey)}`} />
      <img src={src(a)} alt={`${PHOTO_LABEL[a.category]}, ${fmtDate(a.dateKey)}`} className={styles.sliderTop} style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }} />
      <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label="Reveal before and after" className={styles.sliderRange} />
      <span className={styles.sliderLine} style={{ left: `${pos}%` }} aria-hidden>
        <span className={styles.sliderKnob}>
          <ChevronsLeftRight size={18} />
        </span>
      </span>
      <span className={`${styles.sliderTag} ${styles.left}`}>Before · {fmtDate(a.dateKey)}</span>
      <span className={`${styles.sliderTag} ${styles.right}`}>After · {fmtDate(b.dateKey)}</span>
    </div>
  );
}

function Caption({ photo, title, units }) {
  return (
    <figcaption className="xs">
      <b>{title}</b> · {full(photo.dateKey)}
      {photo.weightKg ? ` · ${fmtWeight(photo.weightKg, units)} ${units}` : ''}
      {photo.milestone && <span className={styles.milestoneText}>{photo.milestone}</span>}
      {photo.note && <span className="muted">{photo.note}</span>}
    </figcaption>
  );
}

function CompareModal({ pair, all, onClose }) {
  const units = useUnits();
  const [mode, setMode] = useState('side');
  const [chosen, setChosen] = useState(pair);
  const [a, b] = [...chosen].sort((x, y) => x.dateKey.localeCompare(y.dateKey) || (x.createdAt || '').localeCompare(y.createdAt || ''));
  const days = diffDays(a.dateKey, b.dateKey);
  // Oldest first, so the later photo of a pair always comes from further down the list.
  const poses = POSES.map((p) => ({ ...p, photos: all.filter((x) => x.category === p.value).reverse() })).filter((p) => p.photos.length >= 2);
  const same = a.category === b.category ? poses.find((p) => p.value === a.category) : null;
  const list = same?.photos || [];
  const at = (p) => list.findIndex((x) => x._id === p._id);
  const options = (photos) => photos.map((p) => ({ value: p._id, label: full(p.dateKey) }));
  const byId = (id) => list.find((p) => p._id === id);
  const change = a.weightKg && b.weightKg ? round(kgToDisplay(b.weightKg - a.weightKg, units), 1) : null;
  return (
    <Modal open onClose={onClose} size="lg" title={`${full(a.dateKey)} → ${full(b.dateKey)}`} footer={<ShareButton card={photosCard({ photos: [a, b], units })} />}>
      <div className="stack">
        {poses.length > 0 && (
          <div className={styles.comparePick}>
            <Select
              label="Pose"
              value={same?.value || ''}
              onChange={(e) => {
                const next = poses.find((p) => p.value === e.target.value)?.photos;
                if (next) setChosen([next[0], next[next.length - 1]]);
              }}
              options={[...(same ? [] : [{ value: '', label: 'Selected photos' }]), ...poses]}
            />
            {same && (
              <>
                <Select label="Before" value={a._id} onChange={(e) => setChosen([byId(e.target.value), b])} options={options(list.slice(0, at(b)))} />
                <Select label="After" value={b._id} onChange={(e) => setChosen([a, byId(e.target.value)])} options={options(list.slice(at(a) + 1))} />
              </>
            )}
          </div>
        )}
        <div className="between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <span className="small muted">
            {days} day{days === 1 ? '' : 's'} apart{change != null ? ` · ${change > 0 ? '+' : change < 0 ? '−' : ''}${Math.abs(change)} ${units} body weight` : ''}
            {a.category !== b.category ? ' · different poses' : ''}
          </span>
          <Segmented
            size="sm"
            ariaLabel="Compare view"
            value={mode}
            onChange={setMode}
            options={[
              { value: 'side', label: 'Side by side' },
              { value: 'slider', label: 'Slider' },
            ]}
          />
        </div>
        {mode === 'side' ? (
          <div className={styles.side}>
            {[a, b].map((p, i) => (
              <figure key={p._id}>
                <img src={src(p)} alt={`${i ? 'After' : 'Before'}: ${PHOTO_LABEL[p.category]}, ${fmtDate(p.dateKey)}`} />
                <Caption photo={p} title={i ? 'After' : 'Before'} units={units} />
              </figure>
            ))}
          </div>
        ) : (
          <Slider a={a} b={b} />
        )}
        <p className="xs muted">Lighting, pump, time of day, pose and camera angle all change how a photo looks. Compare photos taken under the same conditions.</p>
      </div>
    </Modal>
  );
}

function PhotoModal({ photo, onClose, onChanged }) {
  const toast = useToast();
  const units = useUnits();
  const [start] = useState(() => ({
    category: photo.category,
    dateKey: photo.dateKey,
    weight: photo.weightKg ? fmtWeight(photo.weightKg, units) : '',
    milestone: photo.milestone || '',
    note: photo.note || '',
  }));
  const [f, setF] = useState(start);
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const changed = Object.keys(f).filter((k) => f[k] !== start[k]);
  const save = async () => {
    if (!f.dateKey || f.dateKey > todayKey()) return toast.error('Choose a date that is not in the future.');
    const weight = readWeight(f.weight, units);
    if (weight.error) return toast.error(weight.error);
    setBusy(true);
    try {
      // Only what was changed is sent, so an untouched weight is not rounded again.
      const body = Object.fromEntries(changed.map((k) => (k === 'weight' ? ['weightKg', weight.kg] : [k, f[k]])));
      await put(`/api/photos/${photo._id}`, body);
      toast.success('Photo updated.');
      onChanged();
      onClose();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  const remove = async () => {
    setBusy(true);
    try {
      await del(`/api/photos/${photo._id}`);
      toast.success('Photo deleted.');
      onChanged();
      onClose();
    } catch (e) {
      toast.error(e.message);
      setBusy(false);
    }
  };
  return (
    <Modal
      open
      onClose={onClose}
      title={fmtDate(photo.dateKey, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
      footer={
        <>
          <Button variant="ghost" icon={Trash2} onClick={() => setConfirm(true)} style={{ marginRight: 'auto' }}>
            Delete
          </Button>
          {!changed.length && <ShareButton small variant="glass" size="md" card={photosCard({ photos: [photo], units })} />}
          <Button variant="primary" onClick={save} loading={busy} disabled={!changed.length}>
            Save
          </Button>
        </>
      }
    >
      <div className="stack">
        <img src={src(photo)} alt={`${PHOTO_LABEL[photo.category]}, ${fmtDate(photo.dateKey)}`} className={styles.full} />
        <PhotoFields value={f} onChange={setF} units={units} />
      </div>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={remove} loading={busy} danger title="Delete this photo?" message="The image file is removed from your account for good." confirmLabel="Delete photo" />
    </Modal>
  );
}

export default function PhotosTab() {
  const units = useUnits();
  const { data, error, loading, reload } = useApi('/api/photos');
  const [cat, setCat] = useState('');
  const [month, setMonth] = useState('');
  const [upload, setUpload] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState([]);
  const [pair, setPair] = useState(null);
  const [open, setOpen] = useState(null);

  const items = useMemo(() => (data?.items || []).filter((p) => inPose(p, cat) && (!month || p.dateKey.startsWith(month))), [data, cat, month]);
  const months = useMemo(() => {
    const out = [];
    for (const p of items) {
      const m = p.dateKey.slice(0, 7);
      if (!out.length || out[out.length - 1].m !== m) out.push({ m, items: [] });
      out[out.length - 1].items.push(p);
    }
    return out;
  }, [items]);

  if (loading) return <CardsSkeleton count={2} h={240} />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;

  const all = data.items || [];
  const counts = Object.fromEntries(PHOTO_CATEGORIES.map((c) => [c.key, all.filter((p) => p.category === c.key).length]));
  const groups = POSE_GROUPS.map((g) => ({ ...g, n: all.filter((p) => inPose(p, g.key)).length })).filter((g) => g.n);
  const group = groups.find((g) => cat === g.key || cat.startsWith(`${g.key}_`));
  const groupPoses = group ? PHOTO_CATEGORIES.filter((c) => counts[c.key] && c.key.startsWith(`${group.key}_`)) : [];
  const allMonths = [...new Set(all.map((p) => p.dateKey.slice(0, 7)))];
  // Quick compare: first and latest photo of the busiest pose (or the filtered one).
  const quick = (() => {
    const key = PHOTO_CATEGORIES.map((c) => c.key).filter((k) => inPose({ category: k }, cat)).sort((x, y) => counts[y] - counts[x])[0];
    const list = all.filter((p) => p.category === key);
    return list.length >= 2 ? [list[list.length - 1], list[0]] : null;
  })();

  const tap = (p) => {
    if (!selecting) return setOpen(p);
    setPicked((cur) => {
      if (cur.some((x) => x._id === p._id)) return cur.filter((x) => x._id !== p._id);
      const next = [...cur, p].slice(-2);
      if (next.length === 2) {
        setPair(next);
        setSelecting(false);
        return [];
      }
      return next;
    });
  };

  return (
    <div className="stack-lg">
      <div className="between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div className="row-wrap">
          <button type="button" className="chip chip-sm" aria-pressed={!cat} onClick={() => setCat('')}>
            All {all.length ? <b>{all.length}</b> : null}
          </button>
          {groups.map((g) => (
            <button key={g.key} type="button" className="chip chip-sm" aria-pressed={group?.key === g.key} onClick={() => setCat(group?.key === g.key ? '' : g.key)}>
              {g.label} <b>{g.n}</b>
            </button>
          ))}
          {allMonths.length > 1 && (
            <select className={`select ${styles.month}`} aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)}>
              <option value="">All months</option>
              {allMonths.map((m) => (
                <option key={m} value={m}>
                  {fmtDate(`${m}-01`, { month: 'long', year: 'numeric' })}
                </option>
              ))}
            </select>
          )}
          {groupPoses.length > 1 && (
            <div className={`row-wrap ${styles.poses}`}>
              {groupPoses.map((c) => (
                <button key={c.key} type="button" className="chip chip-sm" aria-pressed={cat === c.key} onClick={() => setCat(cat === c.key ? group.key : c.key)}>
                  {c.label} <b>{counts[c.key]}</b>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="row-wrap">
          {all.length >= 2 && (
            <>
              {quick && !selecting && (
                <Button variant="glass" icon={Columns2} onClick={() => setPair(quick)}>
                  First vs latest
                </Button>
              )}
              <Button variant={selecting ? 'primary' : 'ghost'} icon={SplitSquareHorizontal} onClick={() => (setSelecting(!selecting), setPicked([]))}>
                {selecting ? `Pick ${2 - picked.length} more` : 'Compare two'}
              </Button>
            </>
          )}
          <Button variant="primary" icon={Camera} onClick={() => setUpload(true)}>
            Add photo
          </Button>
        </div>
      </div>

      <p className="note">
        <strong>Before you compare</strong>
        Lighting, pump, food, time of day, pose and camera angle all change how a photo looks. Take them in the same spot, light and pose each time.
      </p>

      {!all.length ? (
        <EmptyState icon={Camera} title="No progress photos yet" action={<Button onClick={() => setUpload(true)}>Add your first photo</Button>}>
          Front, side and back photos every few weeks are the clearest record of a lean bulk. They are private to your account.
        </EmptyState>
      ) : !items.length ? (
        <EmptyState icon={Camera} title="No photos match" action={<Button variant="glass" onClick={() => (setCat(''), setMonth(''))}>Show all photos</Button>}>
          No photo of this pose in the month you chose.
        </EmptyState>
      ) : (
        months.map(({ m, items: list }) => (
          <section key={m}>
            <span className="eyebrow">{fmtDate(`${m}-01`, { month: 'long', year: 'numeric' })}</span>
            <ul className={styles.photoGrid}>
              {list.map((p) => {
                const on = picked.some((x) => x._id === p._id);
                return (
                  <li key={p._id}>
                    <button type="button" className={`${styles.photo} ${on ? styles.picked : ''}`} onClick={() => tap(p)} aria-pressed={selecting ? on : undefined}>
                      <img src={src(p)} alt={`${PHOTO_LABEL[p.category]}, ${fmtDate(p.dateKey)}`} loading="lazy" decoding="async" />
                      {p.milestone && (
                        <span className={styles.milestone}>
                          <Flag size={11} aria-hidden /> <span className="truncate">{p.milestone}</span>
                        </span>
                      )}
                      <span className={styles.photoMeta}>
                        <b>
                          {fmtDate(p.dateKey)}
                          {p.weightKg ? ` · ${fmtWeight(p.weightKg, units)} ${units}` : ''}
                        </b>
                        {PHOTO_LABEL[p.category]}
                      </span>
                    </button>
                    {p.note && <p className={`xs muted ${styles.photoNote}`}>{p.note}</p>}
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      {upload && <UploadModal open onClose={() => setUpload(false)} onSaved={reload} defaultCategory={PHOTO_LABEL[cat] ? cat : PHOTO_CATEGORIES.find((c) => cat && inPose({ category: c.key }, cat))?.key} />}
      {pair && <CompareModal pair={pair} all={all} onClose={() => setPair(null)} />}
      {open && <PhotoModal photo={open} onClose={() => setOpen(null)} onChanged={() => (invalidate('/api/photos'), reload())} />}
    </div>
  );
}
