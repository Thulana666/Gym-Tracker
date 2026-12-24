'use client';
import { useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Copy, CalendarRange, Droplets, Trash2, Pencil, BookmarkPlus, Target, Undo2 } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button, IconButton } from '@/components/ui/Button';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { Input, NumberInput, Select } from '@/components/ui/Form';
import { CardsSkeleton, ErrorState } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/Toast';
import ShareButton from '@/components/app/ShareButton';
import { useApi, invalidate } from '@/lib/client/useApi';
import { post, put, del } from '@/lib/client/api';
import { newClientId } from '@/lib/client/ids';
import { nutritionDayCard } from '@/lib/calc/shareCards';
import { MEALS, MEAL_LABEL } from '@/lib/constants';
import { todayKey, addDays, fmtDate, weekdayOf } from '@/lib/dates';
import { fmtNumber } from '@/lib/units';
import FoodPicker, { MacroLine } from './FoodPicker';
import TargetsModal from './TargetsModal';
import styles from './nutrition.module.css';

const ROWS = [
  { key: 'kcal', target: 'calories', label: 'Calories', unit: 'kcal', d: 0 },
  { key: 'protein', target: 'proteinG', label: 'Protein', unit: 'g', d: 0 },
  { key: 'carbs', target: 'carbsG', label: 'Carbs', unit: 'g', d: 0 },
  { key: 'fat', target: 'fatG', label: 'Fat', unit: 'g', d: 0 },
  { key: 'fibre', target: 'fibreG', label: 'Fibre', unit: 'g', d: 0 },
];

function EditEntry({ item, onClose, onSaved }) {
  const toast = useToast();
  const [grams, setGrams] = useState(item.grams != null ? String(item.grams) : '');
  const [meal, setMeal] = useState(item.meal);
  const [busy, setBusy] = useState(false);
  const scalable = item.grams > 0;
  const g = Number(grams);
  const k = scalable && g > 0 ? g / item.grams : 1;
  const save = async () => {
    if (scalable && !(g > 0 && g <= 5000)) return toast.error('Enter an amount between 1 and 5000 g.');
    setBusy(true);
    try {
      await put(`/api/nutrition/logs/${item._id}`, { grams: scalable ? g : item.grams || 0, meal });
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
      size="sm"
      title={item.name}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} loading={busy}>
            Save
          </Button>
        </>
      }
    >
      <div className="stack">
        {scalable ? (
          <NumberInput label="Amount" suffix="g" value={grams} onChange={setGrams} autoFocus />
        ) : (
          <p className="xs muted">This entry was added without an amount, so only its meal can change.</p>
        )}
        <Select label="Meal" value={meal} onChange={(e) => setMeal(e.target.value)} options={MEALS.map((m) => ({ value: m.key, label: m.label }))} />
        <MacroLine m={{ kcal: item.kcal * k, protein: item.protein * k, carbs: item.carbs * k, fat: item.fat * k }} />
      </div>
    </Modal>
  );
}

function SaveMeal({ meal, items, onClose }) {
  const toast = useToast();
  const [name, setName] = useState(`${MEAL_LABEL[meal]}`);
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (!name.trim()) return toast.error('Name the meal.');
    setBusy(true);
    try {
      await post('/api/nutrition/meals', {
        name: name.trim(),
        meal,
        items: items.map(({ foodId, name: n, grams, kcal, protein, carbs, fat, fibre }) => ({ foodId: foodId || null, name: n, grams: grams ?? null, kcal, protein, carbs, fat, fibre: fibre || 0 })),
      });
      toast.success(`Saved “${name.trim()}”. Find it under Saved meals.`);
      invalidate('/api/nutrition/meals');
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
      size="sm"
      title="Save as a meal"
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="primary" onClick={save} loading={busy}>
            Save meal
          </Button>
        </>
      }
    >
      <div className="stack">
        <Input label="Name" value={name} onChange={(e) => setName(e.target.value)} maxLength={80} autoFocus />
        <p className="xs muted">{items.map((i) => i.name).join(', ')}</p>
      </div>
    </Modal>
  );
}

export default function DayLog({ date, setDate, profile, onTargetsSaved }) {
  const toast = useToast();
  const today = todayKey();
  const { data, error, loading, reload } = useApi(`/api/nutrition/logs?date=${date}`);
  const plan = useApi('/api/nutrition/plan');
  const [picker, setPicker] = useState(null);
  const [edit, setEdit] = useState(null);
  const [saveMeal, setSaveMeal] = useState(null);
  const [targetsOpen, setTargetsOpen] = useState(false);
  const [confirmCopy, setConfirmCopy] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = () => {
    reload();
    invalidate('/api/nutrition/summary');
    invalidate('/api/dashboard');
  };
  const run = async (fn, msg) => {
    setBusy(true);
    try {
      const res = await fn();
      if (res?.queued) toast.offline('Saved on this device. It will sync when you are online.');
      else if (msg) toast.success(typeof msg === 'function' ? msg(res) : msg);
      refresh();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <CardsSkeleton count={3} />;
  if (error && !data) return <ErrorState error={error} onRetry={reload} />;

  const t = data.totals;
  const targets = data.targets || {};
  const hasTargets = targets.calories > 0;
  const foods = data.items.filter((i) => i.kind === 'food');
  const water = data.items.filter((i) => i.kind === 'water');
  const planned = plan.data?.plan?.days?.[weekdayOf(date)] || [];

  const copyYesterday = () =>
    run(() => post('/api/nutrition/copy', { from: addDays(date, -1), to: date }), (r) => `Copied ${r.count} item${r.count === 1 ? '' : 's'} from ${fmtDate(addDays(date, -1), { weekday: 'long' })}.`);

  return (
    <div className="stack-lg">
      <div className={styles.dayBar}>
        <div className="row">
          <IconButton icon={ChevronLeft} size="sm" label="Previous day" onClick={() => setDate(addDays(date, -1))} />
          <label className={styles.dayLabel}>
            <span>{date === today ? 'Today' : date === addDays(today, -1) ? 'Yesterday' : fmtDate(date, { weekday: 'long' })}</span>
            <small>{fmtDate(date, { day: 'numeric', month: 'long', year: 'numeric' })}</small>
            <input type="date" className={styles.dayInput} value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Pick a day" />
          </label>
          <IconButton icon={ChevronRight} size="sm" label="Next day" onClick={() => setDate(addDays(date, 1))} disabled={date >= today} />
        </div>
        <div className="row-wrap">
          <Button size="sm" variant="ghost" icon={Copy} disabled={busy} onClick={() => (foods.length || water.length ? setConfirmCopy(true) : copyYesterday())}>
            Copy previous day
          </Button>
          {planned.length > 0 && (
            <Button size="sm" variant="ghost" icon={CalendarRange} disabled={busy} onClick={() => run(() => post('/api/nutrition/plan/apply', { dateKey: date }), (r) => `Added ${r.count} planned item${r.count === 1 ? '' : 's'}.`)}>
              Log planned meals
            </Button>
          )}
          <Button size="sm" variant="ghost" icon={Target} onClick={() => setTargetsOpen(true)}>
            Targets
          </Button>
          <ShareButton size="sm" variant="ghost" card={nutritionDayCard({ dateKey: date, totals: t, targets, foods: MEALS.flatMap((m) => foods.filter((f) => f.meal === m.key)) })} />
        </div>
      </div>

      <Card tight className={styles.totalsCard}>
        {!hasTargets && (
          <div className={styles.noTargets}>
            <p className="small">No daily targets set. Totals still add up below.</p>
            <Button size="sm" variant="glass" onClick={() => setTargetsOpen(true)}>
              Set targets
            </Button>
          </div>
        )}
        <div className={styles.totals}>
          {ROWS.map((r) => {
            const goal = targets[r.target] || 0;
            const v = t[r.key] || 0;
            const pct = goal ? Math.min(100, (v / goal) * 100) : 0;
            const diff = goal ? Math.round(goal - v) : null;
            return (
              <div key={r.key} className={`${styles.total} ${r.key === 'kcal' ? styles.totalMain : ''}`}>
                <span className="stat-label">{r.label}</span>
                <span className={styles.totalVal}>
                  <b>{fmtNumber(v, r.d)}</b>
                  {goal ? <small> / {fmtNumber(goal)} {r.unit}</small> : <small> {r.unit}</small>}
                </span>
                {goal > 0 && (
                  <>
                    <span className={styles.bar} aria-hidden>
                      <span style={{ width: `${pct}%` }} />
                    </span>
                    <span className="xs muted">{diff >= 0 ? `${fmtNumber(diff)} ${r.unit} to go` : `${fmtNumber(-diff)} ${r.unit} over`}</span>
                  </>
                )}
              </div>
            );
          })}
          <div className={styles.total}>
            <span className="stat-label">
              <Droplets size={12} aria-hidden /> Water
            </span>
            <span className={styles.totalVal}>
              <b>{fmtNumber(t.waterMl / 1000, 2)}</b>
              <small> / {fmtNumber((targets.waterMl || 0) / 1000, 1)} L</small>
            </span>
            {targets.waterMl > 0 && (
              <span className={styles.bar} aria-hidden>
                <span style={{ width: `${Math.min(100, (t.waterMl / targets.waterMl) * 100)}%`, background: 'var(--series-2)' }} />
              </span>
            )}
            <div className="row" style={{ gap: 4 }}>
              {[250, 500].map((ml) => (
                <button
                  key={ml}
                  type="button"
                  className="chip chip-sm"
                  disabled={busy}
                  onClick={() => run(() => post('/api/nutrition/logs', { kind: 'water', clientId: newClientId(), dateKey: date, waterMl: ml }, { offline: true }))}
                >
                  +{ml} ml
                </button>
              ))}
              {water.length > 0 && (
                <IconButton icon={Undo2} size="sm" label="Remove the last water entry" disabled={busy} onClick={() => run(() => del(`/api/nutrition/logs/${water[water.length - 1]._id}`), 'Last water entry removed.')} />
              )}
            </div>
          </div>
        </div>
      </Card>

      <div className={styles.meals}>
        {MEALS.map((m) => {
          const items = foods.filter((i) => i.meal === m.key);
          const mt = items.reduce((a, i) => ({ kcal: a.kcal + i.kcal, protein: a.protein + i.protein, carbs: a.carbs + i.carbs, fat: a.fat + i.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
          return (
            <Card
              key={m.key}
              tight
              title={m.label}
              action={
                <div className="row" style={{ gap: 2 }}>
                  {items.length > 0 && <IconButton icon={BookmarkPlus} size="sm" label={`Save ${m.label.toLowerCase()} as a meal`} onClick={() => setSaveMeal({ meal: m.key, items })} />}
                  <IconButton icon={Plus} size="sm" variant="glass" label={`Add food to ${m.label.toLowerCase()}`} onClick={() => setPicker(m.key)} />
                </div>
              }
            >
              {!items.length ? (
                <button type="button" className={styles.emptyMeal} onClick={() => setPicker(m.key)}>
                  Nothing logged
                </button>
              ) : (
                <>
                  <ul className={styles.items}>
                    {items.map((i) => (
                      <li key={i._id}>
                        <button type="button" className={styles.itemBtn} onClick={() => setEdit(i)}>
                          <span className="small truncate">{i.name}</span>
                          <MacroLine m={i} />
                        </button>
                        <span className="xs muted num">{i.grams ? `${fmtNumber(i.grams)} g` : ''}</span>
                        <IconButton icon={Pencil} size="sm" label={`Edit ${i.name}`} onClick={() => setEdit(i)} />
                        <IconButton icon={Trash2} size="sm" label={`Remove ${i.name}`} disabled={busy} onClick={() => run(() => del(`/api/nutrition/logs/${i._id}`), `${i.name} removed.`)} />
                      </li>
                    ))}
                  </ul>
                  <MacroLine m={mt} className={styles.mealTotal} />
                </>
              )}
            </Card>
          );
        })}
      </div>

      {picker && <FoodPicker key={picker} open date={date} defaultMeal={picker} onClose={() => setPicker(null)} onLogged={refresh} />}
      {edit && <EditEntry item={edit} onClose={() => setEdit(null)} onSaved={refresh} />}
      {saveMeal && <SaveMeal {...saveMeal} onClose={() => setSaveMeal(null)} />}
      {targetsOpen && (
        <TargetsModal
          targets={targets}
          suggestion={data.suggestion}
          weightKg={data.weightKg}
          profile={profile}
          onClose={() => setTargetsOpen(false)}
          onSaved={() => {
            reload();
            onTargetsSaved?.();
          }}
        />
      )}
      <ConfirmDialog
        open={confirmCopy}
        onClose={() => setConfirmCopy(false)}
        onConfirm={() => {
          setConfirmCopy(false);
          copyYesterday();
        }}
        title="Add the previous day's food?"
        message={`Everything logged on ${fmtDate(addDays(date, -1), { weekday: 'long', day: 'numeric', month: 'short' })} will be added on top of what is already logged for this day.`}
        confirmLabel="Copy"
      />
    </div>
  );
}
