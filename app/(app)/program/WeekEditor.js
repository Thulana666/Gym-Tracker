'use client';
import { WEEKDAYS, WEEKDAY_LABEL } from '@/lib/constants';
import styles from './program.module.css';

/** Seven day tiles; tapping one picks its session, or rest. */
export function WeekEditor({ templates, label, week, onChange, active }) {
  const nameOf = (id) => templates.find((t) => String(t._id) === id)?.name;
  return (
    <div className={`${styles.week} ${active ? styles.weekActive : ''}`}>
      {WEEKDAYS.map((d) => {
        const id = week?.[d] ? String(week[d]) : '';
        return (
          <label key={d} className={`${styles.day} ${id ? '' : styles.rest}`}>
            <span className={styles.dayName}>{WEEKDAY_LABEL[d].slice(0, 3)}</span>
            <select className={styles.daySelect} value={id} aria-label={`${WEEKDAY_LABEL[d]} in ${label}`} onChange={(e) => onChange(d, e.target.value || null)}>
              <option value="">Rest</option>
              {templates.map((t) => (
                <option key={t._id} value={String(t._id)}>
                  {t.name}
                </option>
              ))}
            </select>
            <span className={styles.dayValue}>{id ? nameOf(id) : 'Rest'}</span>
          </label>
        );
      })}
    </div>
  );
}
