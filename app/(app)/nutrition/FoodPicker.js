'use client';
import { useEffect, useMemo, useState } from 'react';
import { Search, Star, ArrowLeft, Plus } from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input, NumberInput, Select, Segmented } from '@/components/ui/Form';
import { Skeleton } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/Toast';
import { useApi, invalidate } from '@/lib/client/useApi';
import { post } from '@/lib/client/api';
import { newClientId } from '@/lib/client/ids';
import { macrosFor } from '@/lib/calc/nutrition';
import { MEALS, MEAL_LABEL } from '@/lib/constants';
import { fmtNumber } from '@/lib/units';
import styles from './nutrition.module.css';

export const FOOD_CATEGORIES = [
  { value: 'protein', label: 'Protein' },
  { value: 'dairy', label: 'Dairy' },
  { value: 'carbs', label: 'Carbs' },
  { value: 'legumes', label: 'Legumes' },
  { value: 'vegetables', label: 'Vegetables' },
  { value: 'fruit', label: 'Fruit' },
  { value: 'fats', label: 'Fats & nuts' },
  { value: 'other', label: 'Other' },
];

function useDebounced(value, ms = 250) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export function MacroLine({ m, className }) {
  return (
    <span className={`xs muted ${className || ''}`}>
      {fmtNumber(m.kcal)} kcal · P {fmtNumber(m.protein, 1)} · C {fmtNumber(m.carbs, 1)} · F {fmtNumber(m.fat, 1)}
    </span>
  );
}

function Quantity({ food, meal, setMeal, onBack, onAdd, busy }) {
  const [grams, setGrams] = useState(String(food.servingG || 100));
  const m = macrosFor(food.per100, grams);
  const valid = Number(grams) > 0 && Number(grams) <= 5000;
  return (
    <div className="stack">
      <button type="button" className={styles.back} onClick={onBack}>
        <ArrowLeft size={15} aria-hidden /> Back to results
      </button>
      <div>
        <strong>{food.name}</strong>
        <p className="xs muted">
          Per 100 g: {food.per100.kcal} kcal · P {food.per100.protein} · C {food.per100.carbs} · F {food.per100.fat}
          {food.per100.fibre ? ` · fibre ${food.per100.fibre}` : ''}
        </p>
      </div>
      <div className="grid-2">
        <NumberInput label="Amount" suffix="g" value={grams} onChange={setGrams} autoFocus error={grams !== '' && !valid ? 'Between 1 and 5000 g' : undefined} />
        <Select label="Meal" value={meal} onChange={(e) => setMeal(e.target.value)} options={MEALS.map((x) => ({ value: x.key, label: x.label }))} />
      </div>
      <div className="row-wrap">
        {food.servingG && (
          <button type="button" className="chip chip-sm" onClick={() => setGrams(String(food.servingG))}>
            {food.servingLabel || 'Serving'} ({food.servingG} g)
          </button>
        )}
        {[50, 100, 150, 200].map((g) => (
          <button key={g} type="button" className="chip chip-sm" onClick={() => setGrams(String(g))}>
            {g} g
          </button>
        ))}
      </div>
      <div className={styles.preview}>
        <span>
          <b>{fmtNumber(m.kcal)}</b> kcal
        </span>
        <span>
          <b>{fmtNumber(m.protein, 1)}</b> g protein
        </span>
        <span>
          <b>{fmtNumber(m.carbs, 1)}</b> g carbs
        </span>
        <span>
          <b>{fmtNumber(m.fat, 1)}</b> g fat
        </span>
      </div>
      <Button variant="primary" icon={Plus} disabled={!valid} loading={busy} onClick={() => onAdd(Number(grams), m)}>
        Add to {MEAL_LABEL[meal].toLowerCase()}
      </Button>
    </div>
  );
}

function ManualEntry({ meal, setMeal, onAdd, busy }) {
  const [name, setName] = useState('');
  const [v, setV] = useState({ kcal: '', protein: '', carbs: '', fat: '', fibre: '', grams: '' });
  const [error, setError] = useState('');
  const set = (k) => (x) => setV((s) => ({ ...s, [k]: x }));
  const submit = () => {
    const n = (k) => (v[k] === '' ? 0 : Number(v[k]));
    if (!name.trim()) return setError('Give the entry a name.');
    if (v.kcal === '') return setError('Calories are required.');
    const m = { kcal: n('kcal'), protein: n('protein'), carbs: n('carbs'), fat: n('fat'), fibre: n('fibre') };
    if (Object.values(m).some((x) => !Number.isFinite(x) || x < 0) || m.kcal > 20000) return setError('Check the numbers.');
    // Sanity check: macros should roughly add up to the calories.
    const fromMacros = m.protein * 4 + m.carbs * 4 + m.fat * 9;
    if (fromMacros > 0 && fromMacros > m.kcal * 1.35 + 30) return setError(`Those macros add up to about ${Math.round(fromMacros)} kcal, more than the ${m.kcal} kcal entered.`);
    setError('');
    onAdd({ name: name.trim(), grams: v.grams === '' ? null : n('grams'), ...m });
  };
  return (
    <div className="stack">
      <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Chicken kottu (half portion)" maxLength={120} />
      <div className={styles.manualGrid}>
        <NumberInput label="Calories" suffix="kcal" value={v.kcal} onChange={set('kcal')} decimal={false} />
        <NumberInput label="Protein" suffix="g" value={v.protein} onChange={set('protein')} />
        <NumberInput label="Carbs" suffix="g" value={v.carbs} onChange={set('carbs')} />
        <NumberInput label="Fat" suffix="g" value={v.fat} onChange={set('fat')} />
        <NumberInput label="Fibre" suffix="g" value={v.fibre} onChange={set('fibre')} />
        <NumberInput label="Amount (optional)" suffix="g" value={v.grams} onChange={set('grams')} />
      </div>
      <Select label="Meal" value={meal} onChange={(e) => setMeal(e.target.value)} options={MEALS.map((x) => ({ value: x.key, label: x.label }))} />
      {error && <p className="small" style={{ color: 'var(--red)' }}>{error}</p>}
      <Button variant="primary" icon={Plus} loading={busy} onClick={submit}>
        Add entry
      </Button>
    </div>
  );
}

function NewFood({ initialName, onCreated }) {
  const toast = useToast();
  const [name, setName] = useState(initialName || '');
  const [category, setCategory] = useState('other');
  const [v, setV] = useState({ kcal: '', protein: '', carbs: '', fat: '', fibre: '' });
  const [serving, setServing] = useState({ g: '', label: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k) => (x) => setV((s) => ({ ...s, [k]: x }));
  const save = async () => {
    const per100 = Object.fromEntries(Object.entries(v).map(([k, x]) => [k, x === '' ? 0 : Number(x)]));
    if (!name.trim()) return setError('Name is required.');
    if (v.kcal === '') return setError('Calories per 100 g are required.');
    if (per100.kcal > 1000 || ['protein', 'carbs', 'fat', 'fibre'].some((k) => per100[k] > 100)) return setError('Per 100 g, calories cannot exceed 1000 and each macro cannot exceed 100 g.');
    if (per100.protein + per100.carbs + per100.fat + per100.fibre > 100.5) return setError('Protein, carbs, fat and fibre cannot add up to more than 100 g per 100 g.');
    setBusy(true);
    try {
      const body = { name: name.trim(), category, per100 };
      if (serving.g) {
        body.servingG = Number(serving.g);
        body.servingLabel = serving.label.trim() || undefined;
      }
      const { item } = await post('/api/nutrition/foods', body);
      toast.success(`${item.name} added to your foods.`);
      invalidate('/api/nutrition/foods');
      onCreated(item);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="stack">
      <p className="xs muted">Copy the values per 100 g from the label. Saved foods appear in search every time.</p>
      <div className="grid-2">
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
        <Select label="Category" value={category} onChange={(e) => setCategory(e.target.value)} options={FOOD_CATEGORIES} />
      </div>
      <div className={styles.manualGrid}>
        <NumberInput label="Calories /100 g" suffix="kcal" value={v.kcal} onChange={set('kcal')} />
        <NumberInput label="Protein /100 g" suffix="g" value={v.protein} onChange={set('protein')} />
        <NumberInput label="Carbs /100 g" suffix="g" value={v.carbs} onChange={set('carbs')} />
        <NumberInput label="Fat /100 g" suffix="g" value={v.fat} onChange={set('fat')} />
        <NumberInput label="Fibre /100 g" suffix="g" value={v.fibre} onChange={set('fibre')} />
        <NumberInput label="Serving size" suffix="g" value={serving.g} onChange={(g) => setServing((s) => ({ ...s, g }))} />
      </div>
      {serving.g && <Input label="Serving name" value={serving.label} onChange={(e) => setServing((s) => ({ ...s, label: e.target.value }))} placeholder="1 bowl" maxLength={60} />}
      {error && <p className="small" style={{ color: 'var(--red)' }}>{error}</p>}
      <Button variant="primary" loading={busy} onClick={save}>
        Save food
      </Button>
    </div>
  );
}

/** Search foods, log saved meals, enter macros by hand, or create a custom food. */
export default function FoodPicker({ open, onClose, date, defaultMeal = 'breakfast', onLogged }) {
  const toast = useToast();
  const [tab, setTab] = useState('search');
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [meal, setMeal] = useState(defaultMeal);
  const [food, setFood] = useState(null);
  const [busy, setBusy] = useState(false);
  const dq = useDebounced(q.trim());
  const foods = useApi(open && tab === 'search' ? `/api/nutrition/foods?q=${encodeURIComponent(dq)}${cat ? `&category=${cat}` : ''}` : null);
  const meals = useApi(open && tab === 'meals' ? '/api/nutrition/meals' : null);

  const sortedMeals = useMemo(() => [...(meals.data?.items || [])].sort((a, b) => (a.meal === meal ? -1 : 0) - (b.meal === meal ? -1 : 0)), [meals.data, meal]);

  const log = async (entry, msg) => {
    setBusy(true);
    try {
      const res = await post('/api/nutrition/logs', { kind: 'food', clientId: newClientId(), dateKey: date, meal, ...entry }, { offline: true });
      toast[res.queued ? 'offline' : 'success'](res.queued ? 'Saved on this device. It will sync when you are online.' : msg);
      onLogged();
      setFood(null);
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  const logMeal = async (m) => {
    setBusy(true);
    try {
      const { count } = await post(`/api/nutrition/meals/${m._id}/log`, { dateKey: date, meal });
      toast.success(`${m.name}: ${count} item${count === 1 ? '' : 's'} added.`);
      onLogged();
      onClose();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`Add to ${MEAL_LABEL[meal].toLowerCase()}`} size="lg">
      <div className="stack">
        <Segmented
          block
          size="sm"
          ariaLabel="How to add"
          value={tab}
          onChange={(v) => (setTab(v), setFood(null))}
          options={[
            { value: 'search', label: 'Search' },
            { value: 'meals', label: 'Saved meals' },
            { value: 'manual', label: 'Quick entry' },
            { value: 'new', label: 'New food' },
          ]}
        />

        {tab === 'search' &&
          (food ? (
            <Quantity
              food={food}
              meal={meal}
              setMeal={setMeal}
              busy={busy}
              onBack={() => setFood(null)}
              onAdd={(grams, m) => log({ foodId: food._id, name: food.name, grams, ...m }, `${food.name} added.`)}
            />
          ) : (
            <>
              <label className={styles.search}>
                <Search size={15} aria-hidden />
                <input className="input" type="search" autoFocus placeholder="Search rice, dhal, chicken, eggs…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search foods" />
              </label>
              <div className={styles.cats}>
                <button type="button" className="chip chip-sm" aria-pressed={!cat} onClick={() => setCat('')}>
                  All
                </button>
                {FOOD_CATEGORIES.map((c) => (
                  <button key={c.value} type="button" className="chip chip-sm" aria-pressed={cat === c.value} onClick={() => setCat(cat === c.value ? '' : c.value)}>
                    {c.label}
                  </button>
                ))}
              </div>
              {foods.loading ? (
                <Skeleton h={220} r={14} />
              ) : !foods.data?.items?.length ? (
                <div className="stack-sm" style={{ alignItems: 'flex-start' }}>
                  <p className="small muted">No foods match “{q}”.</p>
                  <Button size="sm" variant="glass" icon={Plus} onClick={() => setTab('new')}>
                    Create “{q || 'a new food'}”
                  </Button>
                </div>
              ) : (
                <ul className={styles.results}>
                  {foods.data.items.map((f) => (
                    <li key={f._id}>
                      <button type="button" onClick={() => setFood(f)}>
                        <span className="grow" style={{ minWidth: 0 }}>
                          <span className="small truncate" style={{ display: 'block' }}>
                            {f.name}
                            {f.user && <span className="badge" style={{ marginLeft: 6 }}>Yours</span>}
                          </span>
                          <MacroLine m={f.per100} />
                        </span>
                        <span className="xs faint">per 100 g</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="xs faint">Built-in values are approximate, from standard food-composition tables. Mixed dishes vary a lot; quick entry or a custom food from the label is more accurate.</p>
            </>
          ))}

        {tab === 'meals' &&
          (meals.loading ? (
            <Skeleton h={160} r={14} />
          ) : !sortedMeals.length ? (
            <p className="small muted">No saved meals yet. Log a meal, then use “Save as meal” on it to reuse it in one tap.</p>
          ) : (
            <>
              <Select label="Log into" value={meal} onChange={(e) => setMeal(e.target.value)} options={MEALS.map((x) => ({ value: x.key, label: x.label }))} />
              <ul className={styles.results}>
                {sortedMeals.map((m) => {
                  const t = m.items.reduce((a, i) => ({ kcal: a.kcal + i.kcal, protein: a.protein + i.protein, carbs: a.carbs + i.carbs, fat: a.fat + i.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
                  return (
                    <li key={m._id}>
                      <button type="button" onClick={() => logMeal(m)} disabled={busy}>
                        <span className="grow" style={{ minWidth: 0 }}>
                          <span className="small">
                            {m.favorite && <Star size={12} className={styles.star} aria-label="Favourite" />} {m.name}
                          </span>
                          <MacroLine m={t} />
                          <span className="xs faint truncate" style={{ display: 'block' }}>
                            {m.items.map((i) => i.name).join(', ')}
                          </span>
                        </span>
                        <Plus size={16} aria-hidden />
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          ))}

        {tab === 'manual' && <ManualEntry meal={meal} setMeal={setMeal} busy={busy} onAdd={(e) => log(e, `${e.name} added.`)} />}
        {tab === 'new' && (
          <NewFood
            initialName={q}
            onCreated={(item) => {
              setTab('search');
              setFood(item);
            }}
          />
        )}
      </div>
    </Modal>
  );
}
