'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Gauge, Pause, Play, RotateCw } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { MUSCLE_LABEL } from '@/lib/constants';
import { bodyShapes } from '@/lib/demo/body';
import { MOVES, cycle, frame, moveKey, phase } from '@/lib/demo/moves';
import { framePoints } from '@/lib/demo/play';
import { createStage, fit } from '@/lib/demo/stage';
import styles from './demo.module.css';

const calm = () => document.documentElement.dataset.motion !== 'full' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const list = (keys) => keys.map((k) => MUSCLE_LABEL[k].toLowerCase()).join(', ');

/**
 * The moving figure. It draws only while it is playing or being turned, and stops when it is
 * scrolled away or the app is in the background. With reduced motion it waits for Play.
 */
export default function DemoPlayer({ ex }) {
  const move = MOVES[moveKey(ex)];
  const box = useRef(null);
  const live = useRef({}); // what the drawing loop reads, and how the buttons reach it
  const [playing, setPlaying] = useState(() => !calm());
  const [slow, setSlow] = useState(false);
  const [failed, setFailed] = useState(false);
  const main = ex.primary === 'cardio' ? [] : [ex.primary];
  const help = useMemo(() => (ex.secondary || []).filter((m) => m !== ex.primary && m !== 'cardio'), [ex.secondary, ex.primary]);
  const helpKey = help.join();

  useEffect(() => {
    Object.assign(live.current, { playing, slow });
    live.current.refresh?.();
  }, [playing, slow]);

  useEffect(() => {
    if (!move) return undefined;
    const holder = box.current;
    const root = document.documentElement;
    // A canvas of its own for every start: one whose graphics were released cannot be used again.
    const canvas = document.createElement('canvas');
    holder.append(canvas);
    const stage = createStage(canvas);
    if (!stage) {
      canvas.remove();
      const id = setTimeout(() => setFailed(true));
      return () => clearTimeout(id);
    }
    const points = framePoints(move);
    const lit = [ex.primary, ...(move.lit || [])];
    const soft = helpKey ? helpKey.split(',') : [];
    const span = cycle(move);
    const s = live.current;
    let [yaw, pitch] = move.view;
    let goal = yaw; // the Turn button moves this, and the camera follows
    let clock = s.clock ?? (s.playing || move.loop ? 0 : span * 0.35); // a still shows the working position
    let seen = true;
    let lost = false;
    let dirty = true;
    let raf = 0;
    let last = 0;
    let sharp = Math.min(window.devicePixelRatio || 1, root.dataset.perf === 'low' ? 1.25 : 2);
    let late = 0;

    const draw = () => {
      const { J, gear } = frame(move, phase(move, clock));
      stage.draw([...bodyShapes(J), ...gear], { ...fit(points, yaw, pitch, canvas.width / canvas.height), yaw, pitch, theme: root.dataset.theme, lit, help: soft });
    };
    const tick = (now) => {
      raf = 0;
      if (lost) return;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      if (s.playing) clock += dt * (s.slow ? 0.5 : 1);
      // A phone that cannot keep up gets a slightly softer picture instead of a jerky one.
      late = dt > 0.03 ? late + 1 : 0;
      if (late > 20 && sharp > 1) {
        late = 0;
        sharp = Math.max(1, sharp * 0.75);
        resize();
      }
      if (goal !== yaw) {
        yaw += (goal - yaw) * Math.min(1, dt * 9);
        if (Math.abs(goal - yaw) < 0.2) yaw = goal;
        dirty = true;
      }
      if (s.playing || dirty) draw();
      dirty = false;
      if (s.playing || goal !== yaw) wake();
    };
    const wake = () => {
      if (raf || lost || !seen || document.hidden) return;
      raf = requestAnimationFrame(tick);
    };
    const refresh = () => {
      dirty = true;
      if (!raf) last = performance.now();
      wake();
    };
    s.refresh = refresh;
    s.turn = () => {
      goal = Math.round((goal + 45) * 10) / 10;
      if (calm()) yaw = goal;
      refresh();
    };

    const resize = () => {
      const w = Math.round(holder.clientWidth * sharp);
      const h = Math.round(holder.clientHeight * sharp);
      if (!w || !h || (w === canvas.width && h === canvas.height)) return;
      canvas.width = w;
      canvas.height = h;
      if (!lost) draw(); // at once, so the picture does not flash while the size changes
      refresh();
    };
    const size = new ResizeObserver(resize);
    size.observe(holder);
    const sight = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      if (seen) refresh();
    });
    sight.observe(holder);
    const theme = new MutationObserver(refresh);
    theme.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    const onShow = () => !document.hidden && refresh();
    document.addEventListener('visibilitychange', onShow);

    // Dragging sideways turns the figure. Up and down still scrolls the page on a touch screen.
    let from = null;
    const down = (e) => {
      if (e.button) return;
      from = { x: e.clientX, y: e.clientY, yaw, pitch, id: e.pointerId };
      canvas.setPointerCapture?.(e.pointerId);
    };
    const drag = (e) => {
      if (!from || e.pointerId !== from.id) return;
      yaw = goal = from.yaw - (e.clientX - from.x) * 0.55;
      if (e.pointerType === 'mouse') pitch = Math.max(-4, Math.min(60, from.pitch + (e.clientY - from.y) * 0.3));
      refresh();
    };
    const up = () => {
      from = null;
    };
    canvas.addEventListener('pointerdown', down);
    canvas.addEventListener('pointermove', drag);
    canvas.addEventListener('pointerup', up);
    canvas.addEventListener('pointercancel', up);

    // Phones can take the graphics away while the app is in the background.
    const onLost = (e) => {
      e.preventDefault();
      lost = true;
    };
    const onBack = () => {
      lost = !stage.restore();
      refresh();
    };
    canvas.addEventListener('webglcontextlost', onLost);
    canvas.addEventListener('webglcontextrestored', onBack);

    return () => {
      cancelAnimationFrame(raf);
      size.disconnect();
      sight.disconnect();
      theme.disconnect();
      document.removeEventListener('visibilitychange', onShow);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onBack);
      s.clock = clock;
      s.refresh = null;
      s.turn = null;
      canvas.remove();
      stage.free();
    };
  }, [move, ex.primary, helpKey]);

  if (!move) return null;
  if (failed) return <p className={`small muted ${styles.note}`}>This browser cannot draw the moving figure. The written steps still apply.</p>;

  return (
    <figure className={styles.demo}>
      <div ref={box} className={styles.stage} role="img" aria-label={`Moving figure showing ${ex.name}${main.length ? `. Working muscle: ${list(main)}` : ''}${help.length ? `. Helping: ${list(help)}` : ''}.`} />
      <div className={styles.controls}>
        <Button size="sm" variant="glass" icon={playing ? Pause : Play} onClick={() => setPlaying((v) => !v)}>
          {playing ? 'Pause' : 'Play'}
        </Button>
        <Button size="sm" variant={slow ? 'glass' : 'ghost'} icon={Gauge} aria-pressed={slow} onClick={() => setSlow((v) => !v)}>
          Slow
        </Button>
        <Button size="sm" variant="ghost" icon={RotateCw} onClick={() => live.current.turn?.()}>
          Turn
        </Button>
      </div>
      <figcaption className={styles.legend}>
        {main.length > 0 && (
          <span>
            <i className={styles.main} aria-hidden /> {MUSCLE_LABEL[main[0]]}
          </span>
        )}
        {help.length > 0 && (
          <span>
            <i className={styles.help} aria-hidden /> Helping: {list(help)}
          </span>
        )}
        <span className="muted">Drag sideways to see it from any side.</span>
      </figcaption>
    </figure>
  );
}
