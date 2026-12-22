'use client';
import { memo, useMemo } from 'react';
import { INSIGHT_KIND } from '@/components/app/InsightList';
import { parseMarkdown } from '@/lib/coach/markdown';
import styles from './Thread.module.css';

function Inline({ parts }) {
  return parts.map((p, i) => {
    if (p.t === 'text') return <span key={i}>{p.v}</span>;
    if (p.t === 'code') return <code key={i}>{p.v}</code>;
    if (p.t === 'b')
      return (
        <strong key={i}>
          <Inline parts={p.v} />
        </strong>
      );
    if (p.t === 'i')
      return (
        <em key={i}>
          <Inline parts={p.v} />
        </em>
      );
    const [label, tone] = INSIGHT_KIND[p.v];
    return (
      <span key={i} className={`badge ${tone} ${styles.label}`}>
        {label}
      </span>
    );
  });
}

function Block({ b }) {
  if (b.t === 'h')
    return (
      <h3>
        <Inline parts={b.inline} />
      </h3>
    );
  if (b.t === 'hr') return <hr />;
  if (b.t === 'pre') return <pre>{b.v}</pre>;
  if (b.t === 'quote')
    return (
      <blockquote>
        <Inline parts={b.inline} />
      </blockquote>
    );
  if (b.t === 'list') {
    const List = b.ordered ? 'ol' : 'ul';
    return (
      <List start={b.ordered && b.start !== 1 ? b.start : undefined}>
        {b.items.map((item, i) => (
          <li key={i}>
            <Inline parts={item.inline} />
            {item.blocks.map((x, k) => (
              <Block key={k} b={x} />
            ))}
          </li>
        ))}
      </List>
    );
  }
  if (b.t === 'table')
    return (
      <div className={styles.table} role="region" aria-label="Table" tabIndex={0}>
        <table>
          <thead>
            <tr>
              {b.head.map((c, i) => (
                <th key={i} scope="col" style={{ textAlign: b.align[i] }}>
                  <Inline parts={c} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {b.rows.map((r, k) => (
              <tr key={k}>
                {r.map((c, i) => (
                  <td key={i} style={{ textAlign: b.align[i] }}>
                    <Inline parts={c} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  return (
    <p>
      <Inline parts={b.inline} />
    </p>
  );
}

/** An answer's text. Built as React elements from parsed Markdown, so no HTML from it is ever run. */
const Answer = memo(function Answer({ text, streaming }) {
  const blocks = useMemo(() => parseMarkdown(text, { streaming }), [text, streaming]);
  return (
    <div className={`${styles.prose} ${streaming ? styles.streaming : ''}`}>
      {blocks.map((b, i) => (
        <Block key={i} b={b} />
      ))}
    </div>
  );
});
export default Answer;
