'use client';
import { useState } from 'react';
import {
  ResponsiveContainer,
  LineChart,
  Line,
  Area,
  ComposedChart,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
} from 'recharts';
import { Table2, LineChart as LineIcon } from 'lucide-react';
import { fmtDate } from '@/lib/dates';
import { fmtNumber } from '@/lib/units';
import styles from './Charts.module.css';

const SERIES = ['var(--series-1)', 'var(--series-2)', 'var(--series-3)'];
export const seriesColor = (i) => SERIES[i] || SERIES[0];

/** Chart transitions follow the app's animation setting. */
const animated = () => typeof document !== 'undefined' && document.documentElement.dataset.motion === 'full' && document.documentElement.dataset.perf !== 'low';
const motion = () => ({ isAnimationActive: animated(), animationDuration: 420, animationEasing: 'ease-out' });

const axisTick = { fill: 'var(--chart-ink)', fontSize: 11 };
const defaultX = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? fmtDate(v) : v);
const defaultY = (v) => fmtNumber(v, 1);
const compactY = (v) => (Math.abs(v) >= 10000 ? `${fmtNumber(v / 1000, 0)}K` : fmtNumber(v, Math.abs(v) < 10 ? 1 : 0));

/** Tooltip: values lead, series names follow, keyed with a short line in the series colour. */
function TipContent({ active, payload, label, formatX, formatValue, series }) {
  if (!active || !payload?.length) return null;
  const rows = series
    .map((s, i) => {
      const p = payload.find((x) => x.dataKey === s.key);
      return p && p.value != null ? { ...s, value: p.value, color: s.color || seriesColor(i) } : null;
    })
    .filter(Boolean);
  if (!rows.length) return null;
  return (
    <div className={styles.tip}>
      <div className={styles.tipLabel}>{(formatX || defaultX)(label)}</div>
      {rows.map((r) => (
        <div key={r.key} className={styles.tipRow}>
          <span className={styles.tipKey} style={{ background: r.color }} />
          <strong>{(r.format || formatValue || defaultY)(r.value)}</strong>
          {r.unit && <span className={styles.tipUnit}>{r.unit}</span>}
          {rows.length > 1 && <span className={styles.tipName}>{r.label}</span>}
        </div>
      ))}
    </div>
  );
}

export function Legend({ series, shape = 'line' }) {
  if (!series || series.length < 2) return null;
  return (
    <div className={styles.legend}>
      {series.map((s, i) => (
        <span key={s.key} className={styles.legendItem}>
          <span className={s.points ? styles.legendDot : shape === 'line' ? styles.legendLine : styles.legendRect} style={{ background: s.color || seriesColor(i) }} />
          {s.label}
        </span>
      ))}
    </div>
  );
}

/** Wraps a chart with an accessible table view toggle so no value is hover-only. */
export function ChartFrame({ title, caption, data, columns, children, actions, empty }) {
  const [table, setTable] = useState(false);
  return (
    <div className={styles.frame}>
      {(title || columns) && (
        <div className={styles.frameHead}>
          <div>
            {title && <h3 className={styles.frameTitle}>{title}</h3>}
            {caption && <p className="xs muted">{caption}</p>}
          </div>
          <div className="row">
            {actions}
            {columns && data?.length > 0 && (
              <button type="button" className={styles.viewToggle} onClick={() => setTable((t) => !t)} aria-pressed={table}>
                {table ? <LineIcon size={14} /> : <Table2 size={14} />}
                <span>{table ? 'Chart' : 'Table'}</span>
              </button>
            )}
          </div>
        </div>
      )}
      {!data?.length && empty ? (
        empty
      ) : table && columns ? (
        <div className="table-wrap" style={{ maxHeight: 320 }}>
          <table className="table">
            <thead>
              <tr>
                {columns.map((c) => (
                  <th key={c.key} style={{ textAlign: c.align || 'left' }}>
                    {c.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...data].reverse().map((row, i) => (
                <tr key={i}>
                  {columns.map((c) => (
                    <td key={c.key} className={c.align === 'right' ? 'num' : ''} style={{ textAlign: c.align || 'left' }}>
                      {c.format ? c.format(row[c.key], row) : row[c.key] ?? '—'}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        children
      )}
    </div>
  );
}

/**
 * Time series with crosshair tooltip. `series`: [{ key, label, unit, color?, dashed?, area? }].
 * The first series gets a 10% wash when `area` is true.
 */
export function TrendChart({ data, series, xKey = 'dateKey', height = 220, formatX, formatValue, refLines = [], yDomain, compact }) {
  const Chart = series.some((s) => s.area) ? ComposedChart : LineChart;
  return (
    <div className={styles.chart} style={{ height }}>
      <Legend series={series} />
      <ResponsiveContainer width="100%" height="100%">
        <Chart data={data} margin={{ top: 8, right: 12, bottom: 0, left: compact ? -24 : -8 }}>
          <CartesianGrid vertical={false} stroke="var(--chart-grid)" strokeWidth={1} />
          <XAxis
            dataKey={xKey}
            tickFormatter={formatX || defaultX}
            tick={axisTick}
            axisLine={{ stroke: 'var(--chart-axis)' }}
            tickLine={false}
            minTickGap={24}
            tickMargin={8}
          />
          <YAxis
            tick={axisTick}
            axisLine={false}
            tickLine={false}
            width={48}
            tickFormatter={compactY}
            domain={yDomain || ['auto', 'auto']}
            allowDecimals
          />
          <Tooltip
            cursor={{ stroke: 'var(--chart-ink)', strokeWidth: 1 }}
            content={<TipContent formatX={formatX} formatValue={formatValue} series={series} />}
            isAnimationActive={false}
          />
          {refLines.map((r) => (
            <ReferenceLine
              key={r.label}
              y={r.value}
              stroke="var(--chart-ref)"
              strokeWidth={1.5}
              strokeDasharray="6 4"
              label={{ value: `${r.label} ${r.display ?? fmtNumber(r.value, 1)}`, position: 'insideTopRight', fill: 'var(--chart-ink)', fontSize: 11 }}
            />
          ))}
          {series.map((s, i) =>
            s.area ? (
              <Area
                key={`${s.key}-area`}
                type="monotone"
                dataKey={s.key}
                stroke="none"
                fill={s.color || seriesColor(i)}
                fillOpacity={0.1}
                {...motion()}
                connectNulls
                activeDot={false}
                tooltipType="none"
              />
            ) : null
          )}
          {series.map((s, i) => (
            <Line
              key={s.key}
              type="monotone"
              dataKey={s.key}
              stroke={s.points ? 'none' : s.color || seriesColor(i)}
              strokeWidth={2}
              strokeDasharray={s.dashed ? '4 4' : undefined}
              strokeLinecap="round"
              strokeLinejoin="round"
              dot={
                s.points
                  ? { r: 2.5, strokeWidth: 0, fill: s.color || seriesColor(i), fillOpacity: 0.7 }
                  : data.length <= 24 && !s.dashed
                    ? { r: 3.5, strokeWidth: 2, stroke: 'var(--surface)', fill: s.color || seriesColor(i) }
                    : false
              }
              activeDot={{ r: 5, strokeWidth: 2, stroke: 'var(--surface)' }}
              connectNulls
              {...motion()}
            />
          ))}
        </Chart>
      </ResponsiveContainer>
    </div>
  );
}

/** Column chart, grouped when several series are given, or stacked with `stacked`. */
/** Rounds up to a readable axis maximum: 2679 → 3000, 118 → 150. */
function niceCeil(v) {
  if (!(v > 0)) return 1;
  const step = 10 ** Math.floor(Math.log10(v)) / 2;
  return Math.ceil(v / step) * step;
}

export function ColumnChart({ data, series, xKey = 'label', height = 220, formatX, formatValue, refLines = [], layout = 'horizontal', stacked = false }) {
  // Reference lines (targets) always fit inside the value axis.
  const refMax = refLines.length ? Math.max(...refLines.map((r) => r.value)) : null;
  const valueDomain = refMax != null ? [0, (dataMax) => niceCeil(Math.max(dataMax, refMax * 1.08))] : undefined;
  const vertical = layout === 'vertical';
  return (
    <div className={styles.chart} style={{ height }}>
      <Legend series={series} shape="rect" />
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout={vertical ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 16, bottom: 0, left: vertical ? 0 : -8 }} barGap={2} barCategoryGap="22%">
          <CartesianGrid vertical={vertical} horizontal={!vertical} stroke="var(--chart-grid)" strokeWidth={1} />
          {vertical ? (
            <>
              <XAxis type="number" tick={axisTick} axisLine={false} tickLine={false} tickFormatter={compactY} allowDecimals={false} domain={valueDomain} />
              <YAxis type="category" dataKey={xKey} tick={axisTick} axisLine={{ stroke: 'var(--chart-axis)' }} tickLine={false} width={92} tickFormatter={formatX} />
            </>
          ) : (
            <>
              <XAxis dataKey={xKey} tickFormatter={formatX || defaultX} tick={axisTick} axisLine={{ stroke: 'var(--chart-axis)' }} tickLine={false} minTickGap={8} tickMargin={8} />
              <YAxis tick={axisTick} axisLine={false} tickLine={false} width={48} tickFormatter={compactY} allowDecimals={false} domain={valueDomain} />
            </>
          )}
          <Tooltip
            cursor={{ fill: 'var(--glass-highlight)' }}
            content={<TipContent formatX={formatX} formatValue={formatValue} series={series} />}
            isAnimationActive={false}
          />
          {refLines.map((r) => (
            <ReferenceLine
              key={r.label}
              {...(vertical ? { x: r.value } : { y: r.value })}
              stroke="var(--chart-ref)"
              strokeWidth={1.5}
              strokeDasharray="6 4"
              label={{ value: `${r.label} ${r.display ?? fmtNumber(r.value, 1)}`, position: vertical ? 'insideTopRight' : 'insideTopRight', fill: 'var(--chart-ink)', fontSize: 11 }}
            />
          ))}
          {series.map((s, i) => (
            <Bar
              key={s.key}
              dataKey={s.key}
              fill={s.color || seriesColor(i)}
              radius={stacked ? 3 : vertical ? [0, 4, 4, 0] : [4, 4, 0, 0]}
              {...(stacked ? { stackId: 'all', stroke: 'var(--surface)', strokeWidth: 1.5 } : {})}
              maxBarSize={24}
              {...motion()}
            />
          ))}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** 12-ish point trend for stat tiles: no axes, no hover (the tile carries the value). */
export function Sparkline({ data, dataKey = 'value', height = 44, color = 'var(--series-1)' }) {
  if (!data || data.length < 2) return null;
  return (
    <div style={{ height }} aria-hidden>
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data} margin={{ top: 4, right: 4, bottom: 4, left: 4 }}>
          <YAxis hide domain={['dataMin', 'dataMax']} />
          <Area type="monotone" dataKey={dataKey} stroke="none" fill={color} fillOpacity={0.1} isAnimationActive={false} />
          <Line type="monotone" dataKey={dataKey} stroke={color} strokeWidth={2} dot={false} isAnimationActive={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
