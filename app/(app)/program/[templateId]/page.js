'use client';
import { use, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Reorder, useDragControls } from 'motion/react';
import { ChevronLeft, GripVertical, ChevronUp, ChevronDown, Plus, Trash2, X, Save, Link2, Unlink, Play, Star } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/Modal';
import { Input, NumberInput, Select, Textarea, Toggle } from '@/components/ui/Form';
import { PageHeader, CardsSkeleton, ErrorState, EmptyState } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/Toast';
import ExercisePicker from '@/components/workout/ExercisePicker';
import ShareButton from '@/components/app/ShareButton';
import { useApi, invalidate } from '@/lib/client/useApi';
import { put } from '@/lib/client/api';
import { programBody, blockDefaults } from '@/lib/client/program';
import { useProfile, useModeName } from '@/components/app/ProfileContext';
import { estimateMinutes, plannedSets, exerciseCount } from '@/lib/schedule';
import { planCard } from '@/lib/calc/shareCards';
import { TECHNIQUES, CARDIO_TYPES, MUSCLE_LABEL, WEEKDAYS, WEEKDAY_LABEL } from '@/lib/constants';
import styles from '../program.module.css';

let keySeq = 0;
const newKey = () => `k${Date.now().toString(36)}${(keySeq++).toString(36)}`;
const withKeys = (t) => ({ ...structuredClone(t), blocks: t.blocks.map((b) => ({ ...structuredClone(b), _k: String(b._id || newKey()) })) });

function NumField({ label, value, onChange, min, max, error, suffix }) {
  return (
    <label className={styles.fieldBox}>
      <span>
        {label}
        {suffix ? ` (${suffix})` : ''}
      </span>
      <input
        className={`${styles.mini} ${error ? styles.err : ''}`}
        inputMode="numeric"
        value={value}
        aria-invalid={!!error}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 3))}
        onBlur={(e) => {
          const n = Number(e.target.value);
          if (e.target.value !== '' && (n < min || n > max)) onChange(String(Math.min(max, Math.max(min, n))));
        }}
      />
    </label>
  );
}

function Block({ block, index, count, exMap, onChange, onRemove, onMove, onPick, errors }) {
  const controls = useDragControls();
  const superset = block.slots.length > 1;
  const set = (k) => (v) => onChange((b) => void (b[k] = v));
  return (
    <Reorder.Item value={block} dragListener={false} dragControls={controls} className={`${styles.block} ${superset ? styles.blockSuperset : ''}`} as="li">
      <div className={styles.grip}>
        <span className={styles.gripHandle} onPointerDown={(e) => controls.start(e)} aria-hidden>
          <GripVertical size={16} />
        </span>
        <button type="button" className={styles.moveBtn} disabled={index === 0} onClick={() => onMove(-1)} aria-label="Move up">
          <ChevronUp size={15} />
        </button>
        <button type="button" className={styles.moveBtn} disabled={index === count - 1} onClick={() => onMove(1)} aria-label="Move down">
          <ChevronDown size={15} />
        </button>
      </div>
      <div className={styles.blockBody}>
        <div className={styles.blockHead}>
          <span className={styles.blockNum}>{String(index + 1).padStart(2, '0')}</span>
          <input className={styles.sectionInput} value={block.section} maxLength={40} placeholder="Section" aria-label="Section label" onChange={(e) => set('section')(e.target.value)} />
          {superset && <span className="badge badge-blue">Superset</span>}
          <span className="grow" />
          <Button size="sm" variant="ghost" icon={Trash2} onClick={onRemove} aria-label={`Remove block ${index + 1}`} />
        </div>

        {block.slots.map((slot, si) => {
          const current = exMap[slot.options[slot.selected || 0]];
          return (
            <div key={si} className={styles.slot}>
              <div className={styles.slotHead}>
                {superset && <span className={styles.slotLetter}>{'ABCD'[si]}</span>}
                <span className={`${styles.slotName} truncate`}>{current?.name || 'Unknown exercise'}</span>
                {current && <span className="xs muted">{MUSCLE_LABEL[current.primary]}</span>}
                {superset && (
                  <button type="button" className={styles.optionX} aria-label={`Remove ${current?.name} from the superset`} onClick={() => onChange((b) => void b.slots.splice(si, 1))}>
                    <X size={14} />
                  </button>
                )}
              </div>
              <div className={styles.options} role="group" aria-label="Exercise and alternatives">
                {slot.options.map((id, oi) => {
                  const on = oi === (slot.selected || 0);
                  return (
                    <span key={id} className={`${styles.option} ${on ? styles.optionOn : ''}`}>
                      <button type="button" className={styles.optionPick} aria-pressed={on} onClick={() => onChange((b) => void (b.slots[si].selected = oi))} title={on ? 'Default for this slot' : 'Make this the default'}>
                        {on && <Star size={11} fill="currentColor" aria-hidden />}
                        {exMap[id]?.name || 'Unknown'}
                      </button>
                      {slot.options.length > 1 && (
                        <button
                          type="button"
                          className={styles.optionX}
                          aria-label={`Remove ${exMap[id]?.name} from the options`}
                          onClick={() =>
                            onChange((b) => {
                              const s = b.slots[si];
                              s.options.splice(oi, 1);
                              if ((s.selected || 0) >= oi && s.selected > 0) s.selected -= 1;
                            })
                          }
                        >
                          <X size={12} />
                        </button>
                      )}
                    </span>
                  );
                })}
                {slot.options.length < 6 && (
                  <button type="button" className={styles.optionAdd} onClick={() => onPick({ mode: 'alt', slot: si })}>
                    <Plus size={12} /> Alternative
                  </button>
                )}
              </div>
            </div>
          );
        })}

        <div className={styles.fields}>
          <NumField label="Sets" value={block.sets} min={1} max={12} onChange={set('sets')} error={errors?.sets} />
          <NumField label="Reps min" value={block.repMin} min={1} max={100} onChange={set('repMin')} error={errors?.reps} />
          <NumField label="Reps max" value={block.repMax} min={1} max={100} onChange={set('repMax')} error={errors?.reps} />
          <NumField label="Rest" suffix="s" value={block.restSec} min={0} max={900} onChange={set('restSec')} error={errors?.rest} />
          <label className={styles.fieldBox}>
            <span>Technique</span>
            <select className={styles.mini} value={block.technique || 'none'} onChange={(e) => set('technique')(e.target.value)}>
              {TECHNIQUES.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {errors?.reps && <p className="error-text xs">The minimum reps cannot be higher than the maximum.</p>}
        <input className={styles.blockNotes} value={block.notes || ''} maxLength={300} placeholder="Coaching note shown during the workout (optional)" aria-label="Block note" onChange={(e) => set('notes')(e.target.value)} />
        <div className={styles.blockFoot}>
          {!superset ? (
            block.slots.length < 2 && (
              <Button size="sm" variant="ghost" icon={Link2} onClick={() => onPick({ mode: 'partner' })}>
                Make superset
              </Button>
            )
          ) : (
            <Button size="sm" variant="ghost" icon={Unlink} onClick={() => onChange((b) => void (b.slots = b.slots.slice(0, 1)))}>
              Split superset
            </Button>
          )}
        </div>
      </div>
    </Reorder.Item>
  );
}

function validate(t) {
  const errs = {};
  t.blocks.forEach((b) => {
    const e = {};
    if (!(Number(b.sets) >= 1 && Number(b.sets) <= 12)) e.sets = true;
    if (!(Number(b.repMin) >= 1) || !(Number(b.repMax) >= 1) || Number(b.repMin) > Number(b.repMax)) e.reps = true;
    if (b.restSec === '' || Number(b.restSec) > 900) e.rest = true;
    if (Object.keys(e).length) errs[b._k] = e;
  });
  return errs;
}

export default function TemplateEditor({ params }) {
  const modeName = useModeName();
  const { templateId } = use(params);
  const toast = useToast();
  const { profile } = useProfile();
  const { data, error, loading, reload, mutate } = useApi('/api/program');
  const [draft, setDraft] = useState(null);
  const [extraEx, setExtraEx] = useState({});
  const [picker, setPicker] = useState(null); // { mode: 'add' } | { mode: 'alt', key, slot } | { mode: 'partner', key }
  const [saving, setSaving] = useState(false);
  const [removeKey, setRemoveKey] = useState(null);
  const [showErrors, setShowErrors] = useState(false);

  const template = data?.program?.templates.find((t) => String(t._id) === templateId);
  const t = draft || (template ? withKeys(template) : null);
  const dirty = !!draft;

  // Warn before closing the tab with unsaved edits.
  useEffect(() => {
    if (!dirty) return;
    const fn = (e) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', fn);
    return () => window.removeEventListener('beforeunload', fn);
  }, [dirty]);

  const exMap = useMemo(() => {
    const m = { ...extraEx };
    for (const e of data?.exercises || []) m[String(e._id)] = e;
    return m;
  }, [data, extraEx]);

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
  if (!t)
    return (
      <div className="page">
        <EmptyState title="Session not found" action={<Link href="/program" className="btn btn-primary">Back to My Program</Link>}>
          It may have been deleted.
        </EmptyState>
      </div>
    );

  const edit = (fn) =>
    setDraft((cur) => {
      const next = structuredClone(cur || withKeys(template));
      fn(next);
      return next;
    });
  const editBlock = (key) => (fn) => edit((d) => fn(d.blocks.find((b) => b._k === key)));
  const errors = validate(t);
  const hasErrors = Object.keys(errors).length > 0;

  const onPick = (docs) => {
    const p = picker;
    setPicker(null);
    setExtraEx((m) => ({ ...m, ...Object.fromEntries(docs.map((d) => [String(d._id), d])) }));
    if (p.mode === 'add') {
      const d = blockDefaults(docs[0], profile?.restDefaults);
      edit((dr) =>
        dr.blocks.push({
          _k: newKey(),
          section: MUSCLE_LABEL[docs[0].primary] || '',
          kind: docs.length > 1 ? 'superset' : 'straight',
          slots: docs.map((x) => ({ options: [String(x._id)], selected: 0 })),
          ...d,
          restSec: docs.length > 1 ? profile?.restDefaults?.superset || 90 : d.restSec,
          technique: 'none',
          notes: '',
        })
      );
      toast.info(docs.length > 1 ? 'Superset added at the end.' : `${docs[0].name} added at the end.`);
    } else if (p.mode === 'alt') {
      editBlock(p.key)((b) => {
        if (!b.slots[p.slot].options.includes(String(docs[0]._id))) b.slots[p.slot].options.push(String(docs[0]._id));
      });
    } else if (p.mode === 'partner') {
      editBlock(p.key)((b) => {
        b.slots.push({ options: [String(docs[0]._id)], selected: 0 });
        b.restSec = profile?.restDefaults?.superset || b.restSec;
      });
    }
  };

  const save = async () => {
    setShowErrors(true);
    if (!t.name.trim()) return toast.error('The session needs a name.');
    if (hasErrors) return toast.error('Fix the highlighted fields first.');
    if (t.cardio?.required && Number(t.cardio.minMinutes) > Number(t.cardio.maxMinutes)) return toast.error('Cardio minimum cannot exceed the maximum.');
    setSaving(true);
    try {
      const focus = [...new Set(t.blocks.flatMap((b) => b.slots.map((s) => exMap[s.options[s.selected || 0]]?.primary)).filter(Boolean))];
      const next = { ...data.program, templates: data.program.templates.map((x) => (String(x._id) === templateId ? { ...t, focus } : x)) };
      const res = await put('/api/program', programBody(next));
      mutate({ ...data, program: res.program });
      setDraft(null);
      setShowErrors(false);
      invalidate('/api/dashboard');
      invalidate('/api/workouts/prefill');
      toast.success('Session saved. Future workouts use the new plan; logged workouts are unchanged.');
    } catch (e) {
      toast.error(e.message);
    } finally {
      setSaving(false);
    }
  };

  const mode = profile?.scheduleMode || 'university';
  const days = WEEKDAYS.filter((d) => String(data.program.schedules?.[mode]?.[d] || '') === templateId);
  const pickerBlock = picker?.key ? t.blocks.find((b) => b._k === picker.key) : null;
  const excludeIds =
    picker?.mode === 'alt' ? pickerBlock?.slots[picker.slot]?.options || [] : picker?.mode === 'partner' ? pickerBlock?.slots.flatMap((s) => s.options) || [] : [];
  const suggest = picker?.mode === 'alt' && pickerBlock ? (() => {
    const cur = exMap[pickerBlock.slots[picker.slot].options[0]];
    return Object.values(exMap).filter((e) => e.primary === cur?.primary).map((e) => String(e._id));
  })() : [];

  return (
    <div className="page">
      <Link href="/program" className="xs muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, marginBottom: 12 }}>
        <ChevronLeft size={14} /> My Program
      </Link>
      <PageHeader
        eyebrow={days.length ? `${modeName(mode)} · ${days.map((d) => WEEKDAY_LABEL[d]).join(', ')}` : 'Not on the active schedule'}
        title={t.name || 'Untitled session'}
        subtitle={`${exerciseCount(t)} exercises · ${plannedSets(t)} sets · about ${estimateMinutes(t)} min`}
        actions={
          !dirty && (
            <>
              <ShareButton card={planCard({ template: t, nameOf: (id) => exMap[id], sets: plannedSets(t), minutes: estimateMinutes(t) })} />
              <Link href={`/workout/live?templateId=${templateId}`} className="btn btn-primary">
                <Play size={16} /> Start this session
              </Link>
            </>
          )
        }
      />

      <div className="stack-lg">
        <Card>
          <div className={styles.metaGrid}>
            <Input label="Session name" maxLength={80} value={t.name} error={showErrors && !t.name.trim() ? 'Required' : undefined} onChange={(e) => edit((d) => void (d.name = e.target.value))} />
            <Select
              label="Default cardio"
              value={t.cardio?.defaultType || 'treadmill'}
              options={CARDIO_TYPES}
              onChange={(e) => edit((d) => void (d.cardio = { ...d.cardio, defaultType: e.target.value }))}
            />
          </div>
          <div style={{ marginTop: 14 }}>
            <Toggle
              checked={!!t.cardio?.required}
              onChange={(v) => edit((d) => void (d.cardio = { ...d.cardio, required: v, minMinutes: d.cardio?.minMinutes || 10, maxMinutes: d.cardio?.maxMinutes || 20 }))}
              label="Cardio after lifting"
              description="Shown in the workout and counted in the time estimate."
            />
          </div>
          {t.cardio?.required && (
            <div className="form-grid" style={{ marginTop: 12 }}>
              <NumberInput label="Minimum" suffix="min" decimal={false} value={String(t.cardio.minMinutes ?? '')} onChange={(v) => edit((d) => void (d.cardio.minMinutes = v))} />
              <NumberInput label="Maximum" suffix="min" decimal={false} value={String(t.cardio.maxMinutes ?? '')} onChange={(v) => edit((d) => void (d.cardio.maxMinutes = v))} />
            </div>
          )}
          <div style={{ marginTop: 12 }}>
            <Textarea label="Session notes" rows={2} maxLength={500} value={t.notes || ''} onChange={(e) => edit((d) => void (d.notes = e.target.value))} />
          </div>
        </Card>

        <p className="note note-row xs">
          Drag the handle or use the arrows to reorder. The starred option in each slot is what the workout starts with; the others appear as quick swaps.
        </p>

        {!t.blocks.length ? (
          <EmptyState title="No exercises yet" action={<Button variant="primary" icon={Plus} onClick={() => setPicker({ mode: 'add' })}>Add exercise</Button>}>
            Pick one exercise, or two to pair them as a superset.
          </EmptyState>
        ) : (
          <Reorder.Group axis="y" values={t.blocks} onReorder={(list) => edit((d) => void (d.blocks = list.map((x) => d.blocks.find((b) => b._k === x._k))))} className={styles.blocks}>
            {t.blocks.map((b, i) => (
              <Block
                key={b._k}
                block={b}
                index={i}
                count={t.blocks.length}
                exMap={exMap}
                errors={showErrors || errors[b._k]?.reps ? errors[b._k] : null}
                onChange={editBlock(b._k)}
                onRemove={() => setRemoveKey(b._k)}
                onMove={(dir) =>
                  edit((d) => {
                    const j = i + dir;
                    [d.blocks[i], d.blocks[j]] = [d.blocks[j], d.blocks[i]];
                  })
                }
                onPick={(p) => setPicker({ ...p, key: b._k })}
              />
            ))}
          </Reorder.Group>
        )}

        {t.blocks.length > 0 && t.blocks.length < 40 && (
          <Button variant="glass" icon={Plus} onClick={() => setPicker({ mode: 'add' })}>
            Add exercise
          </Button>
        )}

        {dirty && (
          <div className={styles.saveBar}>
            <span className="small grow">Unsaved changes</span>
            <Button
              variant="ghost"
              onClick={() => {
                setDraft(null);
                setShowErrors(false);
              }}
            >
              Discard
            </Button>
            <Button variant="primary" icon={Save} loading={saving} onClick={save}>
              Save session
            </Button>
          </div>
        )}
      </div>

      <ExercisePicker
        open={!!picker}
        onClose={() => setPicker(null)}
        max={picker?.mode === 'add' ? 2 : 1}
        title={picker?.mode === 'alt' ? 'Add an alternative' : picker?.mode === 'partner' ? 'Pick the superset partner' : 'Add exercise'}
        confirmLabel={picker?.mode === 'alt' ? 'Add alternative' : picker?.mode === 'partner' ? 'Pair as superset' : undefined}
        exclude={excludeIds}
        suggestIds={suggest}
        onPick={onPick}
      />
      <ConfirmDialog
        open={!!removeKey}
        onClose={() => setRemoveKey(null)}
        onConfirm={() => {
          edit((d) => void (d.blocks = d.blocks.filter((b) => b._k !== removeKey)));
          setRemoveKey(null);
        }}
        title="Remove this exercise from the session?"
        message="It is removed from the plan when you save. Past workouts that included it are not changed."
        confirmLabel="Remove"
      />
    </div>
  );
}
