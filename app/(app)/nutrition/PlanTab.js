'use client';
import { useState } from 'react';
import { Plus, X, Star, Trash2, Save } from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button, IconButton } from '@/components/ui/Button';
import { Select } from '@/components/ui/Form';
import { ConfirmDialog } from '@/components/ui/Modal';
import { CardsSkeleton, ErrorState, EmptyState } from '@/components/ui/Feedback';
import { useToast } from '@/components/ui/Toast';
import ShareButton from '@/components/app/ShareButton';
import { useApi, invalidate } from '@/lib/client/useApi';
import { put, del } from '@/lib/client/api';
import { mealPlanCard } from '@/lib/calc/shareCards';
import { MEALS, MEAL_LABEL, WEEKDAYS, WEEKDAY_LABEL } from '@/lib/constants';
import { fmtNumber } from '@/lib/units';
import { MacroLine } from './FoodPicker';
import styles from './nutrition.module.css';

const sum = (items) => items.reduce((a, i) => ({ kcal: a.kcal + i.kcal, protein: a.protein + i.protein, carbs: a.carbs + i.carbs, fat: a.fat + i.fat }), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
const emptyDays = () => Object.fromEntries(WEEKDAYS.map((d) => [d, []]));

export default function PlanTab() {
  const toast = useToast();
  const plan = useApi('/api/nutrition/plan');
  const meals = useApi('/api/nutrition/meals');
  const [days, setDays] = useState(null);
  const [adding, setAdding] = useState({});
  const [busy, setBusy] = useState(false);
  const [remove, setRemove] = useState(null);

  if (plan.loading || meals.loading) return <CardsSkeleton count={3} />;
  if ((plan.error && !plan.data) || (meals.error && !meals.data)) return <ErrorState error={plan.error || meals.error} onRetry={() => (plan.reload(), meals.reload())} />;

  const saved = meals.data.items;
  const byId = new Map(saved.map((m) => [String(m._id), m]));
  const server = { ...emptyDays(), ...(plan.data.plan?.days || {}) };
  const current = days || server;
  const dirty = !!days;
  const edit = (fn) => setDays((d) => fn(structuredClone(d || server)));

  const savePlan = async () => {
    setBusy(true);
    try {
      const body = Object.fromEntries(WEEKDAYS.map((d) => [d, (current[d] || []).filter((s) => byId.has(String(s.savedMealId))).map((s) => ({ meal: s.meal, savedMealId: String(s.savedMealId) }))]));
      await put('/api/nutrition/plan', { days: body });
      toast.success('Meal plan saved.');
      invalidate('/api/nutrition/plan');
      setDays(null);
      plan.reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };
  const toggleFav = async (m) => {
    try {
      await put(`/api/nutrition/meals/${m._id}`, { favorite: !m.favorite });
      meals.mutate((d) => ({ ...d, items: d.items.map((x) => (x._id === m._id ? { ...x, favorite: !m.favorite } : x)) }));
    } catch (e) {
      toast.error(e.message);
    }
  };
  const deleteMeal = async () => {
    setBusy(true);
    try {
      await del(`/api/nutrition/meals/${remove._id}`);
      toast.success(`${remove.name} deleted.`);
      setRemove(null);
      invalidate('/api/nutrition');
      meals.reload();
      plan.reload();
    } catch (e) {
      toast.error(e.message);
    } finally {
      setBusy(false);
    }
  };

  if (!saved.length)
    return (
      <EmptyState title="No saved meals yet">
        Log a meal on the Today tab, then tap the bookmark on that meal to save it. Saved meals can be planned for each weekday here and logged in one tap.
      </EmptyState>
    );

  return (
    <div className="stack-lg">
      <div className="between" style={{ flexWrap: 'wrap', gap: 10 }}>
        <p className="small muted" style={{ maxWidth: '62ch' }}>
          Plan saved meals for each weekday. On the Today tab, “Log planned meals” adds that weekday&rsquo;s plan in one go. Nothing is logged automatically.
        </p>
        <Button variant="primary" icon={Save} disabled={!dirty} loading={busy} onClick={savePlan}>
          Save plan
        </Button>
      </div>

      <div className={styles.week}>
        {WEEKDAYS.map((d) => {
          const slots = (current[d] || []).filter((s) => byId.has(String(s.savedMealId)));
          const t = sum(slots.flatMap((s) => byId.get(String(s.savedMealId)).items));
          const a = adding[d] || { meal: 'breakfast', id: '' };
          const inOrder = MEALS.flatMap((m) => slots.filter((s) => s.meal === m.key)).map((s) => {
            const m = byId.get(String(s.savedMealId));
            return { meal: s.meal, name: m.name, kcal: sum(m.items).kcal };
          });
          return (
            <Card key={d} tight title={WEEKDAY_LABEL[d]} action={!dirty && <ShareButton small card={mealPlanCard({ day: d, meals: inOrder, totals: t })} />}>
              {slots.length ? (
                <ul className={styles.slots}>
                  {MEALS.flatMap((m) =>
                    slots
                      .map((s, i) => ({ s, i }))
                      .filter(({ s }) => s.meal === m.key)
                      .map(({ s }) => {
                        const idx = (current[d] || []).indexOf(s);
                        return (
                          <li key={`${d}-${idx}`}>
                            <span className="xs muted">{MEAL_LABEL[s.meal]}</span>
                            <span className="small grow truncate">{byId.get(String(s.savedMealId)).name}</span>
                            <IconButton icon={X} size="sm" label={`Remove from ${WEEKDAY_LABEL[d]}`} onClick={() => edit((x) => (x[d].splice(idx, 1), x))} />
                          </li>
                        );
                      })
                  )}
                </ul>
              ) : (
                <p className="xs faint">Nothing planned.</p>
              )}
              {slots.length > 0 && <MacroLine m={t} className={styles.mealTotal} />}
              <div className={styles.addSlot}>
                <Select aria-label="Meal" value={a.meal} onChange={(e) => setAdding((s) => ({ ...s, [d]: { ...a, meal: e.target.value } }))} options={MEALS.map((m) => ({ value: m.key, label: m.label }))} />
                <Select
                  aria-label="Saved meal"
                  value={a.id}
                  onChange={(e) => setAdding((s) => ({ ...s, [d]: { ...a, id: e.target.value } }))}
                  options={[{ value: '', label: 'Saved meal…' }, ...saved.map((m) => ({ value: String(m._id), label: m.name }))]}
                />
                <IconButton
                  icon={Plus}
                  size="sm"
                  variant="glass"
                  label={`Add to ${WEEKDAY_LABEL[d]}`}
                  disabled={!a.id}
                  onClick={() => {
                    edit((x) => (x[d].push({ meal: a.meal, savedMealId: a.id }), x));
                    setAdding((s) => ({ ...s, [d]: { ...a, id: '' } }));
                  }}
                />
              </div>
            </Card>
          );
        })}
      </div>

      <Card title="Saved meals" tight>
        <ul className={styles.items}>
          {saved.map((m) => (
            <li key={m._id}>
              <IconButton icon={Star} size="sm" label={m.favorite ? `Unfavourite ${m.name}` : `Favourite ${m.name}`} onClick={() => toggleFav(m)} className={m.favorite ? styles.starOn : ''} />
              <span className="grow" style={{ minWidth: 0 }}>
                <span className="small">{m.name}</span> <span className="xs faint">· {MEAL_LABEL[m.meal]}</span>
                <MacroLine m={sum(m.items)} />
                <span className="xs faint truncate" style={{ display: 'block' }}>
                  {m.items.map((i) => `${i.name}${i.grams ? ` ${fmtNumber(i.grams)} g` : ''}`).join(', ')}
                </span>
              </span>
              <IconButton icon={Trash2} size="sm" label={`Delete ${m.name}`} onClick={() => setRemove(m)} />
            </li>
          ))}
        </ul>
      </Card>

      <ConfirmDialog
        open={!!remove}
        onClose={() => setRemove(null)}
        onConfirm={deleteMeal}
        loading={busy}
        danger
        title="Delete this saved meal?"
        message={remove ? `${remove.name} will be removed from your saved meals and from any weekday it is planned on. Food already logged stays.` : ''}
        confirmLabel="Delete"
      />
    </div>
  );
}
