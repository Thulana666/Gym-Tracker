'use client';
import { useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input, NumberInput, Select, Textarea, Segmented } from '@/components/ui/Form';
import { useToast } from '@/components/ui/Toast';
import { post, put } from '@/lib/client/api';
import { useApi } from '@/lib/client/useApi';
import { MUSCLES, MUSCLE_LABEL, EQUIPMENT, DIFFICULTIES } from '@/lib/constants';
import { DEFAULT_FACTOR, FACTORS } from '@/lib/calc/muscles';
import { demoSource } from '@/lib/demo/source';
import styles from './exercises.module.css';

const lines = (s) =>
  s
    .split('\n')
    .map((x) => x.trim())
    .filter(Boolean);

const SHARE = { 0.25: '¼', 0.5: '½', 0.75: '¾', 1: 'Full' };
/** The usual shares, plus a stored one that is not among them (e.g. from an edited backup). */
const shareOptions = (stored) => [...new Set([...FACTORS, stored ?? DEFAULT_FACTOR])].sort((a, b) => a - b).map((v) => ({ value: v, label: SHARE[v] || String(v) }));

function initial(ex, variationOf, defaultName, defaultMuscle) {
  const base = ex || variationOf || {};
  return {
    name: ex ? ex.name : variationOf ? `${variationOf.name} (variation)` : defaultName || '',
    primary: base.primary || defaultMuscle || 'chest',
    secondary: base.secondary || [],
    factors: Object.fromEntries((base.involvement || []).map((i) => [i.muscle, i.factor])),
    equipment: base.equipment || 'machine',
    category: base.category || 'isolation',
    loadType: base.loadType || 'weighted',
    difficulty: base.difficulty || 'intermediate',
    repMin: String(base.repMin ?? 10),
    repMax: String(base.repMax ?? 15),
    increment: base.increment != null ? String(base.increment) : '',
    instructions: (ex?.instructions || []).join('\n'),
    tips: (ex?.tips || []).join('\n'),
    mistakes: (ex?.mistakes || []).join('\n'),
    notes: ex?.notes || '',
    // A variation moves like the exercise it comes from.
    demo: demoSource(ex || variationOf),
  };
}

/**
 * Create or edit an exercise. With `variationOf`, the new exercise is saved as a custom
 * variation of that one and inherits its muscles and equipment.
 */
export default function ExerciseForm({ open, onClose, exercise, variationOf, onSaved, defaultName, defaultMuscle }) {
  const toast = useToast();
  const [f, setF] = useState(() => initial(exercise, variationOf, defaultName, defaultMuscle));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const helpers = f.secondary.filter((m) => m !== f.primary);
  const own = !exercise || exercise.isCustom; // built-in exercises have their own movement
  const library = useApi('/api/exercises', { skip: !own || !open }).data?.exercises || [];
  const movements = library.filter((x) => !x.isCustom).map((x) => ({ value: x.key, label: x.name }));
  if (f.demo && !movements.some((o) => o.value === f.demo)) movements.unshift({ value: f.demo, label: 'Current movement' });
  const set = (k) => (v) => setF((cur) => ({ ...cur, [k]: v?.target ? v.target.value : v }));

  const submit = async () => {
    const e = {};
    if (!f.name.trim()) e.name = 'Name is required.';
    const min = Number(f.repMin);
    const max = Number(f.repMax);
    if (!(min >= 1 && min <= 100)) e.repMin = '1 to 100';
    if (!(max >= 1 && max <= 100)) e.repMax = '1 to 100';
    if (!e.repMin && !e.repMax && min > max) e.repMax = 'Must be at least the minimum.';
    if (f.increment !== '' && !(Number(f.increment) >= 0 && Number(f.increment) <= 50)) e.increment = '0 to 50 kg';
    setErrors(e);
    if (Object.keys(e).length) return;
    const body = {
      name: f.name.trim(),
      primary: f.primary,
      secondary: helpers,
      // Only shares that differ from the default are stored.
      involvement: helpers.map((muscle) => ({ muscle, factor: f.factors[muscle] ?? DEFAULT_FACTOR })).filter((i) => i.factor !== DEFAULT_FACTOR),
      equipment: f.equipment,
      category: f.category,
      loadType: f.loadType,
      difficulty: f.difficulty,
      repMin: min,
      repMax: max,
      ...(f.increment !== '' ? { increment: Number(f.increment) } : {}),
      instructions: lines(f.instructions).slice(0, 12),
      tips: lines(f.tips).slice(0, 12),
      mistakes: lines(f.mistakes).slice(0, 12),
      notes: f.notes,
      ...(own ? { demo: f.demo } : {}),
      ...(variationOf ? { parentKey: variationOf.key } : {}),
    };
    setSaving(true);
    try {
      const res = exercise ? await put(`/api/exercises/${exercise._id}`, body) : await post('/api/exercises', body);
      toast.success(exercise ? 'Exercise updated.' : `${body.name} added to your library.`);
      onSaved?.(res.exercise);
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={exercise ? 'Edit exercise' : variationOf ? `New variation of ${variationOf.name}` : 'New exercise'}
      size="lg"
      quietOnTouch
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" loading={saving} onClick={submit}>
            {exercise ? 'Save changes' : 'Add exercise'}
          </Button>
        </>
      }
    >
      <div className="stack">
        <Input label="Name" maxLength={100} value={f.name} onChange={set('name')} error={errors.name} />
        <div className="form-grid">
          <Select label="Primary muscle" value={f.primary} onChange={set('primary')} options={MUSCLES} />
          <Select label="Equipment" value={f.equipment} onChange={set('equipment')} options={EQUIPMENT} />
        </div>
        <div className="field">
          <span className="label">Secondary muscles</span>
          <div className={styles.chipWrap}>
            {MUSCLES.filter((m) => m.key !== f.primary && m.key !== 'cardio').map((m) => {
              const on = f.secondary.includes(m.key);
              return (
                <button
                  key={m.key}
                  type="button"
                  className="chip chip-sm"
                  aria-pressed={on}
                  onClick={() => set('secondary')(on ? f.secondary.filter((x) => x !== m.key) : [...f.secondary, m.key].slice(0, 6))}
                >
                  {m.label}
                </button>
              );
            })}
          </div>
          <span className="hint">Muscles that help with this exercise.</span>
        </div>
        {helpers.length > 0 && (
          <div className="field">
            <span className="label">Share of a set</span>
            <ul className={styles.shares}>
              {helpers.map((m) => (
                <li key={m}>
                  <span className="small">{MUSCLE_LABEL[m]}</span>
                  <Segmented
                    size="sm"
                    ariaLabel={`Share of a set for ${MUSCLE_LABEL[m]}`}
                    options={shareOptions(f.factors[m])}
                    value={f.factors[m] ?? DEFAULT_FACTOR}
                    onChange={(v) => set('factors')({ ...f.factors, [m]: v })}
                  />
                </li>
              ))}
            </ul>
            <span className="hint">
              How much of each set counts as indirect work for that muscle in the analytics. {MUSCLE_LABEL[f.primary]} always gets the full set. Half is the default; these are estimates, not measurements.
            </span>
          </div>
        )}
        <div className="form-grid">
          <div className={styles.choices}>
            <div className="field">
              <span className="label">Type</span>
              <Segmented
                ariaLabel="Exercise type"
                block
                options={[
                  { value: 'compound', label: 'Compound' },
                  { value: 'isolation', label: 'Isolation' },
                  { value: 'cardio', label: 'Cardio' },
                ]}
                value={f.category}
                onChange={set('category')}
              />
            </div>
            <div className="field">
              <span className="label">Load</span>
              <Segmented
                ariaLabel="How the exercise is loaded"
                block
                options={[
                  { value: 'weighted', label: 'Weight' },
                  { value: 'bodyweight', label: 'Bodyweight' },
                  { value: 'duration', label: 'Time' },
                ]}
                value={f.loadType}
                onChange={set('loadType')}
              />
            </div>
          </div>
          <div className={styles.reps}>
            <NumberInput label="Reps min" decimal={false} value={f.repMin} onChange={set('repMin')} error={errors.repMin} />
            <NumberInput label="Reps max" decimal={false} value={f.repMax} onChange={set('repMax')} error={errors.repMax} />
          </div>
          <NumberInput
            label="Weight increment"
            suffix="kg"
            value={f.increment}
            onChange={set('increment')}
            error={errors.increment}
            hint="Smallest jump your gym allows. Blank uses the equipment default."
          />
          <Select label="Difficulty" value={f.difficulty} onChange={set('difficulty')} options={DIFFICULTIES.map((d) => ({ value: d, label: d[0].toUpperCase() + d.slice(1) }))} />
        </div>
        {own && (
          <Select
            label="Moving figure"
            hint="The built-in exercise that moves most like this one. Its figure is shown with your steps."
            value={f.demo}
            onChange={set('demo')}
            options={[{ value: '', label: 'None' }, ...movements]}
          />
        )}
        <Textarea label="How to do it" hint="One step per line." rows={3} value={f.instructions} onChange={set('instructions')} />
        <div className="form-grid">
          <Textarea label="Tips" hint="One per line." rows={3} value={f.tips} onChange={set('tips')} />
          <Textarea label="Common mistakes" hint="One per line." rows={3} value={f.mistakes} onChange={set('mistakes')} />
        </div>
        <Textarea label="Personal notes" rows={2} maxLength={2000} value={f.notes} onChange={set('notes')} placeholder="Seat height, grip width, cues that work for you" />
      </div>
    </Modal>
  );
}
