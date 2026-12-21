'use client';
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, Check } from 'lucide-react';
import { Input, NumberInput, Select, Segmented } from '@/components/ui/Form';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { get, post, put } from '@/lib/client/api';
import { clearApiCache } from '@/lib/client/useApi';
import { newClientId } from '@/lib/client/ids';
import { GOALS, EXPERIENCE } from '@/lib/constants';
import { suggestTargets } from '@/lib/calc/nutrition';
import { displayToKg, kgToDisplay, round } from '@/lib/units';
import { todayKey } from '@/lib/dates';
import styles from './onboarding.module.css';

const STEPS = ['About you', 'Training', 'Reps and rest', 'Nutrition'];

const num = (v) => (v === '' || v == null ? undefined : Number(v));

export default function Onboarding() {
  const toast = useToast();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [f, setF] = useState({
    name: 'Thulana De Silva',
    brand: 'THULANA_666',
    age: '',
    sex: 'unspecified',
    heightCm: '163',
    weight: '',
    target: '',
    units: 'kg',
    goal: 'lean_bulk',
    trainingStyle: 'Bodybuilding / Hypertrophy',
    experience: 'intermediate',
    trainingDays: '5–6 days depending on university schedule',
    scheduleMode: 'university',
    cMin: '8',
    cMax: '12',
    iMin: '10',
    iMax: '15',
    calMin: '15',
    calMax: '25',
    restC: '120',
    restI: '75',
    restS: '90',
    rir: '2',
    calories: '',
    proteinG: '',
    carbsG: '',
    fatG: '',
    waterMl: '',
    surplus: '250',
  });

  useEffect(() => {
    get('/api/profile')
      .then(({ profile: p }) => {
        if (p.onboarded) return window.location.replace('/dashboard');
        setF((s) => ({ ...s, name: p.name || s.name, brand: p.brand || s.brand }));
      })
      .catch(() => {});
  }, []);

  const set = (k) => (v) => setF((s) => ({ ...s, [k]: v?.target ? v.target.value : v }));
  const weightKg = f.weight ? displayToKg(Number(f.weight), f.units) : null;
  const suggestion = useMemo(
    () =>
      weightKg
        ? suggestTargets({ weightKg, heightCm: Number(f.heightCm), age: num(f.age), sex: f.sex, goal: f.goal, surplusKcal: Number(f.surplus) })
        : null,
    [weightKg, f.heightCm, f.age, f.sex, f.goal, f.surplus]
  );

  const validate = (s) => {
    const e = {};
    if (s === 0) {
      if (!f.name.trim()) e.name = 'Enter your name.';
      const h = Number(f.heightCm);
      if (!(h >= 100 && h <= 250)) e.heightCm = 'Height must be between 100 and 250 cm.';
      if (f.age && !(Number(f.age) >= 10 && Number(f.age) <= 100)) e.age = 'Age must be between 10 and 100.';
      if (f.weight && !(weightKg >= 25 && weightKg <= 300)) e.weight = 'Enter a realistic bodyweight.';
      if (f.target && !(displayToKg(Number(f.target), f.units) >= 25 && displayToKg(Number(f.target), f.units) <= 300)) e.target = 'Enter a realistic target.';
    }
    if (s === 2) {
      for (const [a, b, k] of [
        ['cMin', 'cMax', 'compound'],
        ['iMin', 'iMax', 'isolation'],
        ['calMin', 'calMax', 'calves'],
      ]) {
        const lo = Number(f[a]);
        const hi = Number(f[b]);
        if (!(lo >= 1 && hi <= 50 && lo <= hi)) e[k] = 'Minimum must be 1 or more and not above the maximum.';
      }
    }
    setErrors(e);
    return !Object.keys(e).length;
  };

  const go = (d) => {
    if (d > 0 && !validate(step)) return;
    setDir(d);
    setStep((s) => Math.max(0, Math.min(STEPS.length - 1, s + d)));
  };

  const applySuggestion = () => {
    if (!suggestion) return;
    setF((s) => ({
      ...s,
      calories: String(suggestion.calories),
      proteinG: String(suggestion.proteinG),
      carbsG: String(suggestion.carbsG),
      fatG: String(suggestion.fatG),
      waterMl: String(suggestion.waterMl),
    }));
  };

  const finish = async () => {
    setBusy(true);
    try {
      const profile = {
        name: f.name.trim(),
        brand: f.brand.trim() || 'THULANA_666',
        sex: f.sex,
        heightCm: Number(f.heightCm),
        units: f.units,
        goal: f.goal,
        trainingStyle: f.trainingStyle,
        experience: f.experience,
        trainingDays: f.trainingDays,
        repRanges: {
          compound: { min: Number(f.cMin), max: Number(f.cMax) },
          isolation: { min: Number(f.iMin), max: Number(f.iMax) },
          calves: { min: Number(f.calMin), max: Number(f.calMax) },
        },
        restDefaults: { compound: Number(f.restC), isolation: Number(f.restI), superset: Number(f.restS) },
        intensity: { targetRir: Number(f.rir), trackRpe: false },
        nutrition: {
          calories: Number(f.calories) || 0,
          proteinG: Number(f.proteinG) || 0,
          carbsG: Number(f.carbsG) || 0,
          fatG: Number(f.fatG) || 0,
          waterMl: Number(f.waterMl) || 3000,
          surplusKcal: Number(f.surplus) || 0,
        },
        onboarded: true,
      };
      if (f.age) profile.age = Number(f.age);
      if (weightKg) profile.startWeightKg = round(weightKg, 2);
      if (f.target) profile.targetWeightKg = round(displayToKg(Number(f.target), f.units), 2);
      if (weightKg) await post('/api/body/measurements', { clientId: newClientId(), dateKey: todayKey(), weightKg: round(weightKg, 2), heightCm: Number(f.heightCm) });
      if (f.scheduleMode !== 'university') await put('/api/program/mode', { mode: f.scheduleMode });
      await put('/api/profile', profile);
      clearApiCache();
      window.location.assign('/dashboard');
    } catch (e) {
      toast.error(e);
      setBusy(false);
    }
  };

  const unit = f.units;

  return (
    <div className={styles.wrap}>
      <header className={styles.head}>
        <span className="eyebrow">Setup · step {step + 1} of {STEPS.length}</span>
        <h1 className={styles.title}>{STEPS[step]}</h1>
        <div className={styles.progress} role="progressbar" aria-valuemin={1} aria-valuemax={STEPS.length} aria-valuenow={step + 1}>
          {STEPS.map((s, i) => (
            <span key={s} className={i <= step ? styles.on : ''} />
          ))}
        </div>
      </header>

      <div className={`${styles.card} glass`}>
        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div
            key={step}
            custom={dir}
            initial={{ opacity: 0, x: dir * 28 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: dir * -28 }}
            transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
            className="stack"
          >
            {step === 0 && (
              <>
                <div className="form-grid">
                  <Input label="Name" value={f.name} onChange={set('name')} error={errors.name} autoComplete="name" />
                  <Input label="Brand name" value={f.brand} onChange={set('brand')} hint="Shown in the sidebar and header." />
                </div>
                <div className="field">
                  <span className="label">Units</span>
                  <Segmented
                    ariaLabel="Units"
                    options={[
                      { value: 'kg', label: 'Kilograms' },
                      { value: 'lb', label: 'Pounds' },
                    ]}
                    value={f.units}
                    onChange={(u) => {
                      setF((s) => ({
                        ...s,
                        units: u,
                        weight: s.weight ? String(round(kgToDisplay(displayToKg(Number(s.weight), s.units), u), 1)) : '',
                        target: s.target ? String(round(kgToDisplay(displayToKg(Number(s.target), s.units), u), 1)) : '',
                      }));
                    }}
                  />
                </div>
                <div className="form-grid">
                  <NumberInput label="Height" suffix="cm" value={f.heightCm} onChange={set('heightCm')} error={errors.heightCm} />
                  <NumberInput label="Age (optional)" value={f.age} onChange={set('age')} decimal={false} error={errors.age} hint="Needed for the calorie estimate." />
                  <NumberInput
                    label="Current bodyweight"
                    suffix={unit}
                    value={f.weight}
                    onChange={set('weight')}
                    error={errors.weight}
                    hint="Saved as your first weigh-in."
                  />
                  <NumberInput label="Target bodyweight (optional)" suffix={unit} value={f.target} onChange={set('target')} error={errors.target} />
                </div>
                <div className="field">
                  <span className="label">Sex (optional, used only for the calorie estimate)</span>
                  <Segmented
                    ariaLabel="Sex"
                    options={[
                      { value: 'male', label: 'Male' },
                      { value: 'female', label: 'Female' },
                      { value: 'unspecified', label: 'Prefer not to say' },
                    ]}
                    value={f.sex}
                    onChange={set('sex')}
                  />
                </div>
              </>
            )}

            {step === 1 && (
              <>
                <div className="form-grid">
                  <Select label="Goal" value={f.goal} onChange={set('goal')} options={GOALS} />
                  <Select label="Experience" value={f.experience} onChange={set('experience')} options={EXPERIENCE} />
                  <Input label="Training style" value={f.trainingStyle} onChange={set('trainingStyle')} />
                  <Input label="Training days" value={f.trainingDays} onChange={set('trainingDays')} />
                </div>
                <div className="field">
                  <span className="label">Current schedule</span>
                  <div className={styles.modes}>
                    {[
                      { value: 'university', title: 'Regular University', text: 'Mon–Fri training, Sat and Sun rest. Cardio on Tue, Wed and Fri.' },
                      { value: 'vacation', title: 'Vacation', text: 'Six days a week, Friday complete rest. Cardio on Tue, Wed, Sat and Sun.' },
                    ].map((m) => (
                      <button
                        type="button"
                        key={m.value}
                        className={`${styles.mode} ${f.scheduleMode === m.value ? styles.modeOn : ''}`}
                        onClick={() => set('scheduleMode')(m.value)}
                        aria-pressed={f.scheduleMode === m.value}
                      >
                        <strong>{m.title}</strong>
                        <span className="small muted">{m.text}</span>
                        {f.scheduleMode === m.value && (
                          <span className={styles.modeCheck}>
                            <Check size={14} />
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                  <span className="hint">You switch modes manually from My Program. The app never changes it on its own.</span>
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <p className="small muted">Double progression uses these ranges: once every working set reaches the top of the range, the app suggests a heavier weight.</p>
                {[
                  ['Compound lifts', 'cMin', 'cMax', 'compound'],
                  ['Isolation exercises', 'iMin', 'iMax', 'isolation'],
                  ['Calves', 'calMin', 'calMax', 'calves'],
                ].map(([label, a, b, k]) => (
                  <div key={k}>
                    <div className={styles.rangeRow}>
                      <span className="small">{label}</span>
                      <NumberInput aria-label={`${label} minimum reps`} value={f[a]} onChange={set(a)} decimal={false} />
                      <span className="muted">to</span>
                      <NumberInput aria-label={`${label} maximum reps`} value={f[b]} onChange={set(b)} decimal={false} />
                      <span className="small muted">reps</span>
                    </div>
                    {errors[k] && <span className="error-text">{errors[k]}</span>}
                  </div>
                ))}
                <div className="divider" />
                <div className="form-grid">
                  <NumberInput label="Rest after compound sets" suffix="sec" value={f.restC} onChange={set('restC')} decimal={false} />
                  <NumberInput label="Rest after isolation sets" suffix="sec" value={f.restI} onChange={set('restI')} decimal={false} />
                  <NumberInput label="Rest after a superset round" suffix="sec" value={f.restS} onChange={set('restS')} decimal={false} />
                  <Select
                    label="Target reps in reserve"
                    value={f.rir}
                    onChange={set('rir')}
                    options={[0, 1, 2, 3, 4].map((v) => ({ value: String(v), label: v === 0 ? '0 (to failure)' : `${v} RIR` }))}
                  />
                </div>
              </>
            )}

            {step === 3 && (
              <>
                {suggestion ? (
                  <div className="note">
                    <strong className="small">Estimate, not a prescription</strong>
                    <p className="small muted">
                      Mifflin-St Jeor puts your resting energy near {suggestion.bmr} kcal and daily needs near {suggestion.tdee} kcal at a moderate activity level.
                      With a {suggestion.surplus >= 0 ? '+' : ''}
                      {suggestion.surplus} kcal adjustment that is about {suggestion.calories} kcal. Check your weekly average weight after two or three weeks and adjust.
                    </p>
                    <div className="row" style={{ marginTop: 10 }}>
                      <Button size="sm" variant="glass" onClick={applySuggestion}>
                        Use these numbers
                      </Button>
                    </div>
                  </div>
                ) : (
                  <p className="small muted">Add your bodyweight and age on the first step to get an estimate, or enter your own targets below. You can leave them blank and set them later.</p>
                )}
                <div className="form-grid">
                  <Select
                    label="Daily surplus for the estimate"
                    value={f.surplus}
                    onChange={set('surplus')}
                    options={[0, 150, 250, 350].map((v) => ({ value: String(v), label: v ? `+${v} kcal` : 'Maintenance' }))}
                    hint="A small surplus keeps fat gain low on a lean bulk."
                  />
                  <NumberInput label="Calories" suffix="kcal" value={f.calories} onChange={set('calories')} decimal={false} />
                  <NumberInput label="Protein" suffix="g" value={f.proteinG} onChange={set('proteinG')} decimal={false} />
                  <NumberInput label="Carbohydrates" suffix="g" value={f.carbsG} onChange={set('carbsG')} decimal={false} />
                  <NumberInput label="Fat" suffix="g" value={f.fatG} onChange={set('fatG')} decimal={false} />
                  <NumberInput label="Water" suffix="ml" value={f.waterMl} onChange={set('waterMl')} decimal={false} />
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>

        <div className={styles.actions}>
          {step > 0 ? (
            <Button variant="ghost" icon={ArrowLeft} onClick={() => go(-1)} disabled={busy}>
              Back
            </Button>
          ) : (
            <span />
          )}
          {step < STEPS.length - 1 ? (
            <Button variant="primary" iconRight={ArrowRight} onClick={() => go(1)}>
              Continue
            </Button>
          ) : (
            <Button variant="primary" icon={Check} onClick={finish} loading={busy}>
              Finish setup
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
