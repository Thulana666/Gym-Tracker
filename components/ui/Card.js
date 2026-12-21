'use client';
import { useRef } from 'react';
import { motion, useMotionValue, useSpring, useTransform } from 'motion/react';

const cx = (...c) => c.filter(Boolean).join(' ');

/**
 * Glass card with a pointer spotlight. `tilt` adds a subtle 3D tilt that follows pointer
 * velocity/position on desktop; it is skipped on touch devices and when motion is reduced.
 */
export function Card({ as = 'section', className, tilt, hero, flat, tight, children, title, icon: Icon, action, ...props }) {
  const ref = useRef(null);
  const rx = useMotionValue(0);
  const ry = useMotionValue(0);
  const srx = useSpring(rx, { stiffness: 180, damping: 20 });
  const sry = useSpring(ry, { stiffness: 180, damping: 20 });
  const transform = useTransform([srx, sry], ([a, b]) => `perspective(900px) rotateX(${a}deg) rotateY(${b}deg)`);

  const onMove = (e) => {
    const el = ref.current;
    if (!el || e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    el.style.setProperty('--mx', `${px * 100}%`);
    el.style.setProperty('--my', `${py * 100}%`);
    if (tilt && document.documentElement.dataset.motion === 'full') {
      rx.set((0.5 - py) * 5);
      ry.set((px - 0.5) * 6);
    }
  };
  const onLeave = () => {
    rx.set(0);
    ry.set(0);
  };
  const Comp = motion[as] || motion.section;
  return (
    <Comp
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={onLeave}
      style={tilt ? { transform } : undefined}
      className={cx('card', 'spotlight', hero && 'hero', flat && 'flat', tight && 'tight', className)}
      {...props}
    >
      {(title || action) && (
        <div className="card-head">
          {title && (
            <h2 className="card-title">
              {Icon && <Icon size={17} aria-hidden />}
              {title}
            </h2>
          )}
          {action}
        </div>
      )}
      {children}
    </Comp>
  );
}
