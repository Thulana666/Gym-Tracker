'use client';
import { forwardRef, useRef } from 'react';
import { motion, useMotionValue, useSpring } from 'motion/react';
import { Loader2 } from 'lucide-react';

const cx = (...c) => c.filter(Boolean).join(' ');

/**
 * Button. `variant`: primary | glass | ghost | danger | success. `magnetic` makes the button
 * drift slightly toward the pointer (desktop only, disabled for reduced motion).
 */
export const Button = forwardRef(function Button(
  { variant, size, block, icon: Icon, iconRight: IconRight, loading, magnetic, className, children, iconOnly, ...props },
  ref
) {
  const local = useRef(null);
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const sx = useSpring(x, { stiffness: 260, damping: 18 });
  const sy = useSpring(y, { stiffness: 260, damping: 18 });
  const onMove = (e) => {
    if (!magnetic || e.pointerType !== 'mouse' || document.documentElement.dataset.motion !== 'full') return;
    const el = local.current;
    const r = el.getBoundingClientRect();
    x.set((e.clientX - (r.left + r.width / 2)) * 0.18);
    y.set((e.clientY - (r.top + r.height / 2)) * 0.25);
  };
  const reset = () => {
    x.set(0);
    y.set(0);
  };
  return (
    <motion.button
      ref={(el) => {
        local.current = el;
        if (typeof ref === 'function') ref(el);
        else if (ref) ref.current = el;
      }}
      style={magnetic ? { x: sx, y: sy } : undefined}
      onPointerMove={onMove}
      onPointerLeave={reset}
      whileTap={{ scale: 0.96 }}
      transition={{ type: 'spring', stiffness: 500, damping: 30 }}
      className={cx(
        'btn',
        variant && `btn-${variant}`,
        size && `btn-${size}`,
        block && 'btn-block',
        iconOnly && 'btn-icon',
        className
      )}
      disabled={loading || props.disabled}
      {...props}
    >
      {loading ? <Loader2 className="spin" aria-hidden /> : Icon ? <Icon aria-hidden /> : null}
      {children}
      {IconRight && !loading ? <IconRight aria-hidden /> : null}
    </motion.button>
  );
});

export function IconButton({ icon: Icon, label, size, variant = 'ghost', ...props }) {
  return (
    <Button variant={variant} size={size} iconOnly aria-label={label} title={label} {...props}>
      <Icon aria-hidden />
    </Button>
  );
}
