'use client';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { ScrambleText } from './Motion';
import { Button } from './Button';

export function Skeleton({ h = 16, w = '100%', r, className, style }) {
  return <div className={`skeleton ${className || ''}`} style={{ height: h, width: w, borderRadius: r, ...style }} aria-hidden />;
}

export function CardsSkeleton({ count = 4, h = 160 }) {
  return (
    <div className="grid-auto" aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} h={h} r={22} />
      ))}
    </div>
  );
}

export function EmptyState({ icon: Icon, title, children, action }) {
  return (
    <div className="empty">
      {Icon && (
        <span className="empty-icon">
          <Icon size={22} aria-hidden />
        </span>
      )}
      <h3>{title}</h3>
      {children && <p className="muted small">{children}</p>}
      {action}
    </div>
  );
}

export function ErrorState({ error, onRetry }) {
  return (
    <div className="empty" role="alert">
      <span className="empty-icon" style={{ background: 'var(--red-soft)', color: '#ff6b6b' }}>
        <AlertTriangle size={22} aria-hidden />
      </span>
      <h3>Could not load this</h3>
      <p className="muted small">{error?.message || 'Something went wrong.'}</p>
      {onRetry && (
        <Button size="sm" icon={RotateCcw} onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  );
}

export function PageHeader({ eyebrow, title, subtitle, actions, children }) {
  return (
    <header className="page-header">
      <div className="page-header-text">
        {eyebrow && <span className="eyebrow">{eyebrow}</span>}
        <ScrambleText as="h1" text={title} className="page-title" />
        {subtitle && <p className="muted">{subtitle}</p>}
        {children}
      </div>
      {actions && <div className="page-header-actions">{actions}</div>}
    </header>
  );
}

export function Stat({ label, value, unit, sub, size, className }) {
  return (
    <div className={`stat ${className || ''}`}>
      <span className="stat-label">{label}</span>
      <span className={`stat-value ${size || ''}`}>
        {value ?? '—'}
        {unit && value != null && value !== '—' ? <small>{unit}</small> : null}
      </span>
      {sub && <span className="xs muted">{sub}</span>}
    </div>
  );
}
