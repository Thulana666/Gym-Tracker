'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { NumberInput, Select } from '@/components/ui/Form';
import { useToast } from '@/components/ui/Toast';
import { useProfile } from '@/components/app/ProfileContext';
import { invalidate } from '@/lib/client/useApi';
import { suggestTargets } from '@/lib/calc/nutrition';
import { fmtNumber } from '@/lib/units';
import styles from './nutrition.module.css';

const ACTIVITY = [
  { value: '1.2', label: 'Mostly sitting, little training' },
  { value: '1.375', label: 'Light: 1–3 sessions a week' },
  { value: '1.55', label: 'Moderate: 4–6 sessions a week' },
  { value: '1.725', label: 'High: hard training plus an active job' },
];
const FIELDS = [
  { key: 'calories', label: 'Calories', suffix: 'kcal', min: 800, max: 10000 },
  { key: 'proteinG', label: 'Protein', suffix: 'g', min: 0, max: 600 },
  { key: 'carbsG', label: 'Carbs', suffix: 'g', min: 0, max: 1500 },
  { key: 'fatG', label: 'Fat', suffix: 'g', min: 0, max: 500 },
  { key: 'fibreG', label: 'Fibre', suffix: 'g', min: 0, max: 150 },
  { key: 'waterMl', label: 'Water', suffix: 'ml', min: 0, max: 10000 },
];

export default function TargetsModal({ targets, weightKg, profile, onClose, onSaved }) {
  const toast = useToast();
  const { update } = useProfile();
  const [vals, setVals] = useState(() => Object.fromEntries(FIELDS.map((f) => [f.key, targets?.[f.key] ? String(targets[f.key]) : ''])));
  const [activity, setActivity] = useState(String(targets?.activityFactor || 1.55));
  const [surplus, setSurplus] = useState(String(targets?.surplusKcal ?? 250));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  const s = Number(surplus);
  const est =
    weightKg && profile
      ? suggestTargets({ weightKg, heightCm: profile.heightCm, age: profile.age, sex: profile.sex, goal: profile.goal, activityFactor: Number(activity), surplusKcal: Number.isFinite(s) ? s : 250 })
      : null;
  const n = (k) => Number(vals[k]) || 0;
  const macroKcal = n('proteinG') * 4 + n('carbsG') * 4 + n('fatG') * 9;

  const useEstimate = () =>
    setVals({ calories: String(est.calories), proteinG: String(est.proteinG), carbsG: String(est.carbsG), fatG: String(est.fatG), fibreG: String(est.fibreG), waterMl: String(est.waterMl) });

  const save = async () => {
    const errs = {};
    const out = {};
    for (const f of FIELDS) {
      const v = vals[f.key] === '' ? 0 : Number(vals[f.key]);
      if (!Number.isFinite(v) || (v !== 0 && (v < f.min || v > f.max))) errs[f.key] = `Between ${f.min} and ${f.max}`;
      else out[f.key] = Math.round(v);
    }
    if (!Number.isFinite(s) || s < -1500 || s > 1500) errs.surplus = 'Between -1500 and 1500';
    setErrors(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    try {
      await update({ nutrition: { ...out, activityFactor: Number(activity), surplusKcal: Math.round(s) } });
      toast.success('Targets saved.');
      invalidate('/api/nutrition');
      invalidate('/api/dashboard');
      onSaved();
      onClose();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title="Daily targets"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} loading={busy}>
            Save targets
          </Button>
        </>
      }
    >
      <div className="stack">
        <div className={styles.estimate}>
          <div className="grid-2">
            <Select label="Activity level" value={activity} onChange={(e) => setActivity(e.target.value)} options={ACTIVITY} />
            <NumberInput label="Surplus over maintenance" suffix="kcal" value={surplus} onChange={setSurplus} decimal={false} error={errors.surplus} />
          </div>
          {est ? (
            <>
              <p className="small">
                <span className="badge badge-amber">Estimate</span> Resting burn about <b>{fmtNumber(est.bmr)}</b> kcal (Mifflin–St Jeor), maintenance about <b>{fmtNumber(est.tdee)}</b> kcal at this
                activity level, plus {fmtNumber(est.surplus)} kcal → <b>{fmtNumber(est.calories)} kcal</b>, {est.proteinG} g protein (1.8 g/kg), {est.fatG} g fat, {est.carbsG} g carbs.
              </p>
              <Button size="sm" variant="glass" onClick={useEstimate}>
                Use this estimate
              </Button>
            </>
          ) : (
            <p className="small muted">
              {weightKg ? (
                <>
                  Add your age in <Link href="/settings">Settings</Link> to see a starting estimate.
                </>
              ) : (
                'Log your bodyweight to see a starting estimate.'
              )}
            </p>
          )}
          {s > 500 && <p className="xs" style={{ color: 'var(--amber)' }}>That is a large surplus. Lean-bulk guidance usually starts around 200–300 kcal and adjusts from your weekly weight trend.</p>}
          <p className="xs muted">Formulas are a starting point, not a prescription. After 2–3 weeks, adjust by 100–150 kcal based on your 7-day average weight.</p>
        </div>

        <div className={styles.manualGrid}>
          {FIELDS.map((f) => (
            <NumberInput
              key={f.key}
              label={f.label}
              suffix={f.suffix}
              value={vals[f.key]}
              onChange={(v) => setVals((x) => ({ ...x, [f.key]: v }))}
              error={errors[f.key]}
              decimal={false}
            />
          ))}
        </div>
        {n('calories') > 0 && macroKcal > 0 && Math.abs(macroKcal - n('calories')) > 75 && (
          <p className="xs muted">
            Protein, carbs and fat add up to {fmtNumber(macroKcal)} kcal, {macroKcal > n('calories') ? 'above' : 'below'} the {fmtNumber(n('calories'))} kcal target.
          </p>
        )}
        <p className="xs faint">Leave a field empty to stop tracking a target for it.</p>
      </div>
    </Modal>
  );
}
