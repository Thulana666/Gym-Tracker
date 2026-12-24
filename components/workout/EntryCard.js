'use client';
import { useState } from 'react';
import { AnimatePresence, motion, Reorder, useDragControls } from 'motion/react';
import {
  GripVertical,
  Ellipsis,
  Check,
  Plus,
  Trophy,
  TrendingUp,
  Info,
  ArrowLeftRight,
  SkipForward,
  Trash2,
  Copy,
  Flame,
  StickyNote,
  Timer,
  CornerDownRight,
  X,
  Undo2,
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Textarea, Stepper } from '@/components/ui/Form';
import { CheckDraw } from '@/components/ui/Motion';
import { previousSets, newSet, addWorkingSet, liveComparison } from '@/lib/client/workoutState';
import { statsOfSets } from '@/lib/calc/compare';
import Delta from '@/components/exercises/Delta';
import compare from '@/components/exercises/compare.module.css';
import { displayToKg, fmtNumber, kgToDisplay, round } from '@/lib/units';
import { fmtDate } from '@/lib/dates';
import { MUSCLE_LABEL } from '@/lib/constants';
import ExerciseDemo from '@/components/exercises/ExerciseDemo';
import WeightHint from './WeightHint';
import styles from './workout.module.css';

const LETTERS = 'ABCD';
const TECH = {
  dropset_last: 'Dropset on the last set',
  dropset_all: 'Dropset on every set',
  optional_dropset_or_21s: 'Optional dropset or 21s',
};
const clean = (v, decimal = true) => v.replace(',', '.').replace(decimal ? /[^0-9.]/g : /[^0-9]/g, '');

function prevText(stage, units) {
  if (!stage) return '—';
  const w = stage.weightKg ? round(kgToDisplay(stage.weightKg, units), 2) : 0;
  return w ? `${w}×${stage.reps}` : `${stage.reps}`;
}

/** What changed against the same set last time, once the set is ticked off. */
function SetDelta({ stage, prev, units }) {
  if (!prev) return null;
  const kg = round((displayToKg(Number(stage.weight) || 0, units) || 0) - (prev.weightKg || 0), 1);
  const reps = (Number(stage.reps) || 0) - prev.reps;
  if (kg) return <Delta value={kgToDisplay(kg, units)} />;
  return <Delta value={reps} unit={reps ? (Math.abs(reps) === 1 ? 'rep' : 'reps') : ''} />;
}

/** One quiet line under the sets: last session's totals, then the running comparison. */
function LiveCompare({ entry, prefill, units }) {
  return entry.exercises.map((x, i) => {
    if (x.loadType === 'duration') return null;
    const last = statsOfSets(previousSets(prefill, x.exerciseId), x.loadType);
    if (!last) return null;
    const c = liveComparison(entry, i, prefill, units);
    const weighted = x.loadType === 'weighted';
    const disp = (kg) => kgToDisplay(kg, units);
    return (
      <p key={x.exerciseId + i} className={compare.live}>
        {entry.exercises.length > 1 && <b>{LETTERS[i]}</b>}
        {c ? (
          <>
            <span>{c.sets === 1 ? 'Set 1' : `First ${c.sets} sets`} vs last time</span>
            {c.metrics.topWeight.diff !== 0 && <Delta value={disp(c.metrics.topWeight.diff)} unit={`${units} top`} />}
            <Delta value={c.metrics.reps.diff} unit={Math.abs(c.metrics.reps.diff) === 1 ? 'rep' : 'reps'} same="same reps" />
            {weighted && c.metrics.volume.diff !== 0 && <Delta value={disp(c.metrics.volume.diff)} unit={`${units} volume`} decimals={0} />}
          </>
        ) : (
          <span>
            Last time: {last.sets} {last.sets === 1 ? 'set' : 'sets'}, {last.reps} reps{weighted ? `, ${fmtNumber(disp(last.volume))} ${units} volume` : ''}
          </span>
        )}
      </p>
    );
  });
}

/** Inputs for one exercise within a set: top stage, optional RIR/RPE, and drop stages. */
function PartInputs({ part, partIndex, entry, prev, done, units, onChange, trackRpe, superset, placeholder, loadType }) {
  const setStage = (j, key, val) =>
    onChange((s) => {
      s.parts[partIndex].stages[j][key] = clean(val, key === 'weight');
    });
  const weightLabel = loadType === 'bodyweight' ? `+${units}` : units;
  const repsLabel = loadType === 'duration' ? 'sec' : 'reps';
  return (
    <div className={styles.part}>
      {superset && <span className={styles.partLetter}>{LETTERS[partIndex]}</span>}
      <span className={styles.prev} title="Last time">
        {prevText(prev?.stages?.[0], units)}
        {done && <SetDelta stage={part.stages[0]} prev={prev?.stages?.[0]} units={units} />}
      </span>
      <label className={styles.cell}>
        <span className="sr-only">
          {entry.exercises[partIndex].name} weight in {units}
        </span>
        <input
          className={styles.num}
          inputMode="decimal"
          value={part.stages[0].weight}
          placeholder={placeholder.weight}
          onChange={(e) => setStage(0, 'weight', e.target.value)}
          onFocus={(e) => e.target.select()}
          aria-label={`${weightLabel}`}
        />
        <span className={styles.unit}>{weightLabel}</span>
      </label>
      <label className={styles.cell}>
        <span className="sr-only">{entry.exercises[partIndex].name} reps</span>
        <input
          className={styles.num}
          inputMode="numeric"
          value={part.stages[0].reps}
          placeholder={placeholder.reps}
          onChange={(e) => setStage(0, 'reps', e.target.value)}
          onFocus={(e) => e.target.select()}
          aria-label={repsLabel}
        />
        <span className={styles.unit}>{repsLabel}</span>
      </label>
      <label className={`${styles.cell} ${styles.small}`}>
        <input
          className={styles.num}
          inputMode="numeric"
          value={trackRpe ? part.rpe : part.rir}
          placeholder={trackRpe ? 'RPE' : 'RIR'}
          onChange={(e) =>
            onChange((s) => {
              const v = clean(e.target.value).slice(0, 4);
              s.parts[partIndex][trackRpe ? 'rpe' : 'rir'] = v;
            })
          }
          aria-label={trackRpe ? 'RPE (1 to 10)' : 'Reps in reserve'}
        />
      </label>
      {part.stages.slice(1).map((st, k) => (
        <div key={k} className={styles.drop}>
          <CornerDownRight size={14} aria-hidden className="faint" />
          <span className={styles.dropLabel}>Drop {part.stages.length > 2 ? k + 1 : ''}</span>
          <label className={styles.cell}>
            <input
              className={styles.num}
              inputMode="decimal"
              value={st.weight}
              placeholder={prev?.stages?.[k + 1] ? String(round(kgToDisplay(prev.stages[k + 1].weightKg, units), 2)) : '−25%'}
              onChange={(e) => setStage(k + 1, 'weight', e.target.value)}
              onFocus={(e) => e.target.select()}
              aria-label={`Drop ${k + 1} weight`}
            />
            <span className={styles.unit}>{units}</span>
          </label>
          <label className={styles.cell}>
            <input
              className={styles.num}
              inputMode="numeric"
              value={st.reps}
              placeholder={prev?.stages?.[k + 1] ? String(prev.stages[k + 1].reps) : ''}
              onChange={(e) => setStage(k + 1, 'reps', e.target.value)}
              onFocus={(e) => e.target.select()}
              aria-label={`Drop ${k + 1} reps`}
            />
            <span className={styles.unit}>reps</span>
          </label>
          <button
            type="button"
            className={styles.dropX}
            onClick={() =>
              onChange((s) => {
                s.parts[partIndex].stages.splice(k + 1, 1);
              })
            }
            aria-label="Remove drop stage"
          >
            <X size={14} />
          </button>
        </div>
      ))}
    </div>
  );
}

function SetRow({ entry, set, label, workIndex, prevByPart, units, onChange, onComplete, onMenu, trackRpe, placeholders }) {
  const superset = entry.kind === 'superset';
  return (
    <motion.div
      layout="position"
      className={`${styles.set} ${set.completed ? styles.setDone : ''} ${set.isWarmup ? styles.setWarm : ''} ${superset ? styles.setRound : ''}`}
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0 }}
    >
      <button type="button" className={styles.setLabel} onClick={onMenu} aria-label={`Set ${label} options`}>
        {label}
        {set.prTypes?.length > 0 && <Trophy size={11} className={styles.prMark} aria-label="Personal record" />}
      </button>
      <div className={styles.parts}>
        {set.parts.map((p, i) => (
          <PartInputs
            key={i}
            part={p}
            partIndex={i}
            entry={entry}
            prev={set.isWarmup ? null : prevByPart[i]?.[workIndex]}
            done={set.completed}
            units={units}
            onChange={onChange}
            trackRpe={trackRpe}
            superset={superset}
            placeholder={placeholders(i, workIndex, set.isWarmup)}
            loadType={entry.exercises[i].loadType}
          />
        ))}
        {set.notes && <p className={styles.setNote}>{set.notes}</p>}
      </div>
      <button
        type="button"
        className={`${styles.check} ${set.completed ? styles.checkOn : ''}`}
        onClick={onComplete}
        aria-pressed={set.completed}
        aria-label={set.completed ? `Set ${label} completed. Tap to undo` : `Complete set ${label}`}
      >
        {set.completed ? <CheckDraw size={20} strokeWidth={3.2} /> : <Check size={20} />}
      </button>
    </motion.div>
  );
}

export default function EntryCard({
  entry,
  index,
  units,
  prefill,
  exerciseInfo,
  focused,
  trackRpe,
  onUpdate,
  onComplete,
  onRemove,
  onReplace,
  onSuggestion,
  onFocus,
}) {
  const controls = useDragControls();
  const [menu, setMenu] = useState(false);
  const [setMenuId, setSetMenu] = useState(null);
  const [info, setInfo] = useState(null);
  const [notes, setNotes] = useState(false);
  const superset = entry.kind === 'superset';
  const prevByPart = entry.exercises.map((x) => previousSets(prefill, x.exerciseId));
  const lastDate = prefill?.[entry.exercises[0].exerciseId]?.last?.dateKey;
  const working = entry.sets.filter((s) => !s.isWarmup);
  const doneCount = working.filter((s) => s.completed).length;
  const allDone = working.length > 0 && doneCount === working.length;
  const sugg = entry.suggestion;

  const placeholders = (partIndex, workIndex, warm) => {
    const prev = warm ? null : prevByPart[partIndex]?.[workIndex] || prevByPart[partIndex]?.[prevByPart[partIndex].length - 1];
    const accepted = sugg && sugg.status === 'accepted' && !superset;
    const weight = accepted ? String(sugg.display) : prev?.stages?.[0] ? String(round(kgToDisplay(prev.stages[0].weightKg, units), 2)) : '';
    const reps = prev?.stages?.[0]?.reps ? String(prev.stages[0].reps) : '';
    return { weight: warm ? '' : weight, reps: warm ? '' : reps };
  };

  const updateSet = (setUid) => (fn) =>
    onUpdate((e) => {
      const s = e.sets.find((x) => x.uid === setUid);
      if (s) fn(s);
    });

  // Weights are filled in from the start; this brings back ones that were cleared, and last
  // time's drop stages. `apply` false only reports whether there is anything to bring back.
  const copyPrevious = (e, apply = true) => {
    let found = false;
    e.sets
      .filter((s) => !s.isWarmup)
      .forEach((s, wi) => {
        if (s.completed) return;
        s.parts.forEach((p, i) =>
          prevByPart[i]?.[wi]?.stages.forEach((st, j) => {
            if (!(st.weightKg > 0) || p.stages[j]?.weight) return;
            found = true;
            if (!apply) return;
            const weight = String(round(kgToDisplay(st.weightKg, units), 2));
            p.stages[j] = { reps: '', ...p.stages[j], weight, auto: weight };
          })
        );
      });
    return found;
  };

  let workCounter = 0;
  let warmCounter = 0;
  const labels = entry.sets.map((s) => (s.isWarmup ? `W${++warmCounter > 1 ? warmCounter : ''}` : String(++workCounter)));
  const workIndexes = (() => {
    let n = -1;
    return entry.sets.map((s) => (s.isWarmup ? -1 : ++n));
  })();

  const menuSet = setMenuId ? entry.sets.find((s) => s.uid === setMenuId) : null;
  const hasAlternatives = (entry.options || []).some((o) => o.length > 1);

  return (
    <Reorder.Item value={entry} dragListener={false} dragControls={controls} className={styles.entryWrap} id={`entry-${entry.uid}`}>
      <section className={`${styles.entry} ${focused ? styles.entryFocus : ''} ${entry.skipped ? styles.entrySkipped : ''} ${allDone ? styles.entryDone : ''}`} onFocusCapture={onFocus}>
        <header className={styles.entryHead}>
          <button type="button" className={styles.grip} onPointerDown={(e) => controls.start(e)} aria-label="Drag to reorder" style={{ touchAction: 'none' }}>
            <GripVertical size={18} />
          </button>
          <div className={styles.entryTitle}>
            <span className={styles.entryMeta}>
              {entry.section && <span>{entry.section}</span>}
              {superset && <span className="badge badge-blue">Superset</span>}
              {TECH[entry.technique] && (
                <span className="badge badge-red">
                  <Flame size={11} /> {TECH[entry.technique]}
                </span>
              )}
            </span>
            {entry.exercises.map((x, i) => (
              <button key={x.exerciseId + i} type="button" className={styles.exName} onClick={() => setInfo(x.exerciseId)}>
                {superset && <span className={styles.exLetter}>{LETTERS[i]}</span>}
                {x.name}
                <Info size={13} className="faint" aria-hidden />
              </button>
            ))}
            <span className="xs muted">
              {entry.targetSets} × {entry.repMin}–{entry.repMax} · rest {entry.restSec}s{lastDate ? ` · last ${fmtDate(lastDate)}` : ''}
            </span>
            <WeightHint exercises={entry.exercises} />
          </div>
          <div className={styles.entryRight}>
            <span className={`${styles.count} ${allDone ? styles.countDone : ''}`}>
              {doneCount}/{working.length}
            </span>
            <button type="button" className={styles.iconBtn} onClick={() => setMenu(true)} aria-label={`Options for ${entry.exercises.map((x) => x.name).join(' and ')}`}>
              <Ellipsis size={18} />
            </button>
          </div>
        </header>

        {entry.notes && <p className={styles.entryNotes}>{entry.notes}</p>}

        {sugg && sugg.status === 'pending' && !entry.skipped && (
          <div className={styles.suggest}>
            <TrendingUp size={16} aria-hidden />
            <div className="grow">
              <strong className="small">
                Ready for {sugg.display} {units}
              </strong>
              <p className="xs muted">{sugg.message}</p>
            </div>
            <div className="row">
              <Button size="sm" variant="ghost" onClick={() => onSuggestion('rejected')}>
                Not yet
              </Button>
              <Button size="sm" variant="primary" onClick={() => onSuggestion('accepted')}>
                Use it
              </Button>
            </div>
          </div>
        )}
        {sugg && sugg.status === 'accepted' && !entry.skipped && (
          <p className={styles.suggestOn}>
            <TrendingUp size={14} aria-hidden /> Progressing to {sugg.display} {units} this session
          </p>
        )}

        {entry.skipped ? (
          <div className={styles.skippedBar}>
            <span className="small muted">Skipped</span>
            <Button size="sm" variant="ghost" icon={Undo2} onClick={() => onUpdate((e) => void (e.skipped = false))}>
              Restore
            </Button>
          </div>
        ) : (
          <>
            <div className={styles.setHead} aria-hidden>
              <span>Set</span>
              <span className={styles.parts}>
                <span className={`${styles.part} ${superset ? styles.partRound : ''}`}>
                  {superset && <span className={styles.partLetter} />}
                  <span className={styles.prev}>Last</span>
                  <span className={styles.cellHead}>{entry.exercises.every((x) => x.loadType === 'bodyweight') ? `+${units}` : units}</span>
                  <span className={styles.cellHead}>{entry.exercises.every((x) => x.loadType === 'duration') ? 'Sec' : 'Reps'}</span>
                  <span className={`${styles.cellHead} ${styles.small}`}>{trackRpe ? 'RPE' : 'RIR'}</span>
                </span>
              </span>
              <span />
            </div>
            <AnimatePresence initial={false}>
              {entry.sets.map((s, i) => (
                <SetRow
                  key={s.uid}
                  entry={entry}
                  set={s}
                  label={labels[i]}
                  workIndex={workIndexes[i]}
                  prevByPart={prevByPart}
                  units={units}
                  trackRpe={trackRpe}
                  placeholders={placeholders}
                  onChange={updateSet(s.uid)}
                  onComplete={() => onComplete(s.uid)}
                  onMenu={() => setSetMenu(s.uid)}
                />
              ))}
            </AnimatePresence>
            <LiveCompare entry={entry} prefill={prefill} units={units} />
            <div className={styles.entryActions}>
              <button type="button" className={styles.addSet} onClick={() => onUpdate((e) => addWorkingSet(e, prefill, units))}>
                <Plus size={15} /> Add set
              </button>
              <button type="button" className={styles.addSet} onClick={() => onUpdate((e) => void e.sets.unshift(newSet(e.exercises.length, { warmup: true })))}>
                <Plus size={15} /> Warm-up
              </button>
              {copyPrevious(entry, false) && (
                <button type="button" className={styles.addSet} onClick={() => onUpdate((e) => void copyPrevious(e))}>
                  <Copy size={14} /> Copy last weights
                </button>
              )}
            </div>
          </>
        )}
      </section>

      {/* Exercise options */}
      <Modal open={menu} onClose={() => setMenu(false)} title={entry.exercises.map((x) => x.name).join(' + ')} size="sm">
        <div className={styles.menu}>
          {hasAlternatives && (
            <button
              type="button"
              onClick={() => {
                setMenu(false);
                onReplace('alternatives');
              }}
            >
              <ArrowLeftRight size={17} /> Swap for a programme alternative
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setMenu(false);
              onReplace('library');
            }}
          >
            <ArrowLeftRight size={17} /> Replace from library
          </button>
          <button
            type="button"
            onClick={() => {
              setMenu(false);
              setNotes(true);
            }}
          >
            <StickyNote size={17} /> {entry.notes ? 'Edit notes' : 'Add notes'}
          </button>
          <div className={styles.menuRow}>
            <span>
              <Timer size={17} /> Rest
            </span>
            <Stepper
              value={entry.restSec}
              step={15}
              min={0}
              max={600}
              format={(v) => `${v}s`}
              onChange={(v) => onUpdate((e) => void (e.restSec = v))}
              label="Rest seconds"
            />
          </div>
          <button
            type="button"
            onClick={() => {
              setMenu(false);
              onUpdate((e) => void (e.skipped = !e.skipped));
            }}
          >
            <SkipForward size={17} /> {entry.skipped ? 'Restore exercise' : 'Skip exercise'}
          </button>
          <button
            type="button"
            className={styles.menuDanger}
            onClick={() => {
              setMenu(false);
              onRemove();
            }}
          >
            <Trash2 size={17} /> Remove from this workout
          </button>
          <p className="xs muted">Changes here only affect today&apos;s session. Edit the programme in My Program.</p>
        </div>
      </Modal>

      {/* Set options */}
      <Modal open={!!menuSet} onClose={() => setSetMenu(null)} title={menuSet ? `Set ${labels[entry.sets.indexOf(menuSet)]}` : ''} size="sm">
        {menuSet && (
          <div className={styles.menu}>
            <button
              type="button"
              onClick={() =>
                updateSet(menuSet.uid)((s) => {
                  s.parts.forEach((p) => p.stages.push({ weight: '', reps: '' }));
                })
              }
            >
              <CornerDownRight size={17} /> Add drop stage
            </button>
            <button type="button" onClick={() => updateSet(menuSet.uid)((s) => void (s.isWarmup = !s.isWarmup))}>
              <Flame size={17} /> {menuSet.isWarmup ? 'Mark as working set' : 'Mark as warm-up'}
            </button>
            <Textarea
              label="Set note"
              rows={2}
              maxLength={300}
              value={menuSet.notes}
              placeholder="e.g. paused reps, grip felt off"
              onChange={(e) => updateSet(menuSet.uid)((s) => void (s.notes = e.target.value))}
            />
            <button
              type="button"
              className={styles.menuDanger}
              onClick={() => {
                const id = menuSet.uid;
                setSetMenu(null);
                onUpdate((e) => void (e.sets = e.sets.filter((s) => s.uid !== id)));
              }}
            >
              <Trash2 size={17} /> Delete set
            </button>
          </div>
        )}
      </Modal>

      {/* Notes */}
      <Modal open={notes} onClose={() => setNotes(false)} title="Exercise notes" size="sm" footer={<Button variant="primary" onClick={() => setNotes(false)}>Done</Button>}>
        <Textarea rows={4} maxLength={500} value={entry.notes} onChange={(e) => onUpdate((x) => void (x.notes = e.target.value))} placeholder="Seat height, grip, cues…" />
      </Modal>

      {/* Exercise info */}
      <Modal open={!!info} onClose={() => setInfo(null)} title={exerciseInfo?.[info]?.name || entry.exercises.find((x) => x.exerciseId === info)?.name} size="md">
        {info && <ExerciseInfo ex={exerciseInfo?.[info]} snapshot={entry.exercises.find((x) => x.exerciseId === info)} bests={prefill?.[info]?.bests} history={prefill?.[info]?.history} units={units} />}
      </Modal>
    </Reorder.Item>
  );
}

function ExerciseInfo({ ex, snapshot, bests, history, units }) {
  const e = ex || snapshot;
  if (!e) return null;
  return (
    <div className="stack">
      <div className="row-wrap">
        <span className="badge badge-orange">{MUSCLE_LABEL[e.primary]}</span>
        {(e.secondary || []).map((m) => (
          <span key={m} className="badge">
            {MUSCLE_LABEL[m]}
          </span>
        ))}
      </div>
      <ExerciseDemo ex={ex} />
      {bests?.hasHistory && (
        <div className="row-wrap small">
          <span>
            Best: <b>{round(kgToDisplay(bests.maxWeight, units), 2)} {units}</b> × {bests.maxWeightReps}
          </span>
          {bests.maxE1rm > 0 && (
            <span className="muted">
              e1RM {round(kgToDisplay(bests.maxE1rm, units), 1)} {units}
            </span>
          )}
        </div>
      )}
      {history?.length > 0 && (
        <div>
          <h4 className="small" style={{ marginBottom: 6 }}>
            Recent sessions
          </h4>
          <ul className={styles.recent}>
            {[...history].reverse().map((h) => (
              <li key={h.sessionId}>
                <span className="xs muted">{fmtDate(h.dateKey)}</span>
                <span className="mono xs">{h.sets.map((s) => prevText(s, units)).join('  ')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {ex?.instructions?.length > 0 && (
        <div>
          <h4 className="small" style={{ marginBottom: 6 }}>
            How to
          </h4>
          <ol className={styles.howto}>
            {ex.instructions.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </div>
      )}
      {ex?.tips?.length > 0 && (
        <div>
          <h4 className="small" style={{ marginBottom: 6 }}>
            Cues
          </h4>
          <ul className={styles.howto}>
            {ex.tips.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}
      {ex?.mistakes?.length > 0 && (
        <div>
          <h4 className="small" style={{ marginBottom: 6 }}>
            Common mistakes
          </h4>
          <ul className={styles.howto}>
            {ex.mistakes.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ul>
        </div>
      )}
      {ex?.imageFileId && (
         
        <img src={`/api/files/${ex.imageFileId}`} alt={`Reference for ${e.name}`} className={styles.refImg} />
      )}
    </div>
  );
}
