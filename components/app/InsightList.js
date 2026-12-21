import styles from './InsightList.module.css';

export const INSIGHT_KIND = {
  measured: ['Measured', 'badge-blue'],
  estimate: ['Estimate', 'badge-amber'],
  recommendation: ['Suggestion', 'badge-orange'],
};

/** Insights with their kind always visible, so measurements are never mistaken for advice. */
export default function InsightList({ items, columns = 2 }) {
  if (!items?.length) return null;
  return (
    <ul className={styles.list} style={{ '--cols': columns }}>
      {items.map((it, i) => (
        <li key={i}>
          <span className={`badge ${INSIGHT_KIND[it.kind]?.[1] || ''}`}>{INSIGHT_KIND[it.kind]?.[0] || it.kind}</span>
          <div>
            <strong className="small">{it.title}</strong>
            <p className="xs muted">{it.text}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
