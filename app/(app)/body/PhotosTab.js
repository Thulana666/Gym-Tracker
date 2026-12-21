'use client';
import { useMemo, useState } from 'react';
import { Camera, Columns2, Trash2, Upload, Lock, SplitSquareHorizontal } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { Input, Select, Textarea, Segmented } from '@/components/ui/Form';
import { CardsSkeleton, ErrorState, EmptyState } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/Toast';
import { useApi, invalidate } from '@/lib/client/useApi';
import { api, put, del } from '@/lib/client/api';
import { compressImage } from '@/lib/client/media';
import { PHOTO_CATEGORIES, PHOTO_LABEL } from '@/lib/constants';
import { todayKey, fmtDate, diffDays } from '@/lib/dates';
import styles from './body.module.css';

const src = (p) => `/api/photos/${p._id}`;

function UploadModal({ open, onClose, onSaved, defaultCategory }) {
  const toast = useToast();
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState('');
  const [category, setCategory] = useState(defaultCategory || 'front_relaxed');
  const [date, setDate] = useState(todayKey());
  const [note, setNote] = useState('');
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
    if (date > todayKey()) return setError('The date cannot be in the future.');
    setBusy(true);
    try {
      const { blob, width, height } = await compressImage(file, { maxDim: 1600, quality: 0.86 });
      const form = new FormData();
      form.append('file', blob, 'progress.jpg');
      form.append('dateKey', date);
      form.append('category', category);
      form.append('note', note);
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
              <span className="small">Choose or take a photo</span>
            </span>
          )}
          <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
        <div className="grid-2">
          <Select label="Pose" value={category} onChange={(e) => setCategory(e.target.value)} options={PHOTO_CATEGORIES.map((c) => ({ value: c.key, label: c.label }))} />
          <Input label="Date" type="date" value={date} max={todayKey()} onChange={(e) => setDate(e.target.value)} />
        </div>
        <Textarea label="Note" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Morning, fasted, same spot by the window" />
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
      <span className={styles.sliderLine} style={{ left: `${pos}%` }} aria-hidden />
      <span className={`${styles.sliderTag} ${styles.left}`}>{fmtDate(a.dateKey)}</span>
      <span className={`${styles.sliderTag} ${styles.right}`}>{fmtDate(b.dateKey)}</span>
      <input type="range" min={0} max={100} value={pos} onChange={(e) => setPos(Number(e.target.value))} aria-label="Reveal before and after" className={styles.sliderRange} />
    </div>
  );
}

function CompareModal({ pair, onClose }) {
  const [mode, setMode] = useState('side');
  if (!pair) return null;
  const [a, b] = [...pair].sort((x, y) => x.dateKey.localeCompare(y.dateKey));
  const days = diffDays(a.dateKey, b.dateKey);
  return (
    <Modal open onClose={onClose} size="lg" title={`${fmtDate(a.dateKey, { day: 'numeric', month: 'short', year: 'numeric' })} → ${fmtDate(b.dateKey, { day: 'numeric', month: 'short', year: 'numeric' })}`}>
      <div className="stack">
        <div className="between" style={{ flexWrap: 'wrap', gap: 8 }}>
          <span className="small muted">
            {days} day{days === 1 ? '' : 's'} apart{a.category !== b.category ? ' · different poses' : ''}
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
                <figcaption className="xs">
                  <b>{i ? 'After' : 'Before'}</b> · {fmtDate(p.dateKey, { day: 'numeric', month: 'short', year: 'numeric' })}
                </figcaption>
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
  const [category, setCategory] = useState(photo.category);
  const [note, setNote] = useState(photo.note || '');
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const dirty = category !== photo.category || note !== (photo.note || '');
  const save = async () => {
    setBusy(true);
    try {
      await put(`/api/photos/${photo._id}`, { category, note });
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
          <Button variant="primary" onClick={save} loading={busy} disabled={!dirty}>
            Save
          </Button>
        </>
      }
    >
      <div className="stack">
        <img src={src(photo)} alt={`${PHOTO_LABEL[photo.category]}, ${fmtDate(photo.dateKey)}`} className={styles.full} />
        <Select label="Pose" value={category} onChange={(e) => setCategory(e.target.value)} options={PHOTO_CATEGORIES.map((c) => ({ value: c.key, label: c.label }))} />
        <Textarea label="Note" rows={2} maxLength={300} value={note} onChange={(e) => setNote(e.target.value)} />
      </div>
      <ConfirmDialog open={confirm} onClose={() => setConfirm(false)} onConfirm={remove} loading={busy} danger title="Delete this photo?" message="The image file is removed from your account for good." confirmLabel="Delete photo" />
    </Modal>
  );
}

export default function PhotosTab() {
  const { data, error, loading, reload } = useApi('/api/photos');
  const [cat, setCat] = useState('');
  const [upload, setUpload] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState([]);
  const [pair, setPair] = useState(null);
  const [open, setOpen] = useState(null);

  const items = useMemo(() => (data?.items || []).filter((p) => !cat || p.category === cat), [data, cat]);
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
  // Quick compare: first and latest photo of the busiest pose (or the filtered one).
  const quick = (() => {
    const key = cat || PHOTO_CATEGORIES.map((c) => c.key).sort((x, y) => counts[y] - counts[x])[0];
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
          {PHOTO_CATEGORIES.filter((c) => counts[c.key]).map((c) => (
            <button key={c.key} type="button" className="chip chip-sm" aria-pressed={cat === c.key} onClick={() => setCat(cat === c.key ? '' : c.key)}>
              {c.label} <b>{counts[c.key]}</b>
            </button>
          ))}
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
                      <img src={src(p)} alt={`${PHOTO_LABEL[p.category]}, ${fmtDate(p.dateKey)}`} loading="lazy" />
                      <span className={styles.photoMeta}>
                        <b>{fmtDate(p.dateKey)}</b> {PHOTO_LABEL[p.category]}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}

      {upload && <UploadModal open onClose={() => setUpload(false)} onSaved={reload} defaultCategory={cat || undefined} />}
      {pair && <CompareModal pair={pair} onClose={() => setPair(null)} />}
      {open && <PhotoModal photo={open} onClose={() => setOpen(null)} onChanged={() => (invalidate('/api/photos'), reload())} />}
    </div>
  );
}
