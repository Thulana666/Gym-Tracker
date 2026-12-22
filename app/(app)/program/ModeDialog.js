'use client';
import { useState } from 'react';
import { Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Modal, ConfirmDialog } from '@/components/ui/Modal';
import { Input, Select } from '@/components/ui/Form';
import { MODE_ICONS } from '@/lib/constants';
import { describeWeek } from '@/lib/schedule';
import { WeekEditor } from './WeekEditor';
import { MODE_ICON } from './modeIcons';
import styles from './program.module.css';

/** Adds a schedule mode, or edits `mode`: its name, icon and weekly plan. */
export function ModeDialog({ mode, modes, schedules, templates, activeKey, busy, onSave, onDelete, onClose }) {
  const active = !!mode && mode.key === activeKey;
  const [label, setLabel] = useState(mode?.label || '');
  const [icon, setIcon] = useState(mode?.icon || 'calendar');
  const [copyFrom, setCopyFrom] = useState(activeKey);
  const [week, setWeek] = useState(schedules?.[mode?.key || activeKey] || {});
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);

  const startFrom = (key) => {
    setCopyFrom(key);
    setWeek(key ? schedules?.[key] || {} : {});
  };

  const submit = () => {
    const name = label.trim();
    if (!name) return setError('Give the mode a name.');
    if (modes.some((m) => m.key !== mode?.key && m.label.toLowerCase() === name.toLowerCase())) return setError('You already have a mode with this name.');
    onSave({ label: name, icon, week });
  };

  return (
    <>
      <Modal
        open={!confirm}
        onClose={onClose}
        title={mode ? 'Edit schedule mode' : 'New schedule mode'}
        size="lg"
        quietOnTouch
        footer={
          <>
            <Button variant="ghost" onClick={onClose}>
              Cancel
            </Button>
            <Button variant="primary" loading={busy} onClick={submit}>
              {mode ? 'Save mode' : 'Add mode'}
            </Button>
          </>
        }
      >
        <div className="stack">
          <Input
            label="Name"
            placeholder="e.g. Exam weeks"
            maxLength={40}
            value={label}
            error={error}
            onChange={(e) => {
              setLabel(e.target.value);
              setError('');
            }}
          />
          <div className="field">
            <span className="label">Icon</span>
            <div className={styles.icons} role="radiogroup" aria-label="Icon">
              {MODE_ICONS.map((k) => {
                const { icon: Icon, label: name } = MODE_ICON[k];
                return (
                  <button key={k} type="button" role="radio" aria-checked={icon === k} aria-label={name} className={`${styles.iconPick} ${icon === k ? styles.iconOn : ''}`} onClick={() => setIcon(k)}>
                    <Icon size={18} aria-hidden />
                  </button>
                );
              })}
            </div>
          </div>
          {!mode && (
            <Select
              label="Start from"
              value={copyFrom}
              onChange={(e) => startFrom(e.target.value)}
              options={[...modes.map((m) => ({ value: m.key, label: `Same days as ${m.label}` })), { value: '', label: 'Rest every day' }]}
            />
          )}
          <div className="field">
            <span className="label">Weekly plan</span>
            <WeekEditor templates={templates} label="this mode" week={week} active onChange={(d, id) => setWeek((w) => ({ ...w, [d]: id }))} />
            <span className="hint">{describeWeek(week)}. Tap a day to change it.</span>
          </div>
          {mode && (
            <div className={styles.modeDelete}>
              <Button size="sm" variant="ghost" icon={Trash2} onClick={() => setConfirm(true)} disabled={active}>
                Delete mode
              </Button>
              {active && <span className="xs muted">This mode is in use. Switch to another one to delete it.</span>}
            </div>
          )}
        </div>
      </Modal>
      <ConfirmDialog
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={onDelete}
        loading={busy}
        danger
        title={`Delete “${mode?.label}”?`}
        message="Its weekly plan is removed from this page. Days that already used it, and your logged workouts, stay as they are."
        confirmLabel="Delete mode"
      />
    </>
  );
}
