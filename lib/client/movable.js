// Lets something float inside an area, be dragged anywhere in it, and stay where it was left.

const HOME = { x: 1, y: 1 }; // bottom right
const SLOP = 7; // a finger can slide this far and still mean a tap
const STEP = 24;
const ARROWS = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };

const share = (px, room) => (room > 0 ? Math.min(1, Math.max(0, px / room)) : 1);

function readSpot(key) {
  try {
    const { x, y } = JSON.parse(localStorage.getItem(key));
    if ([x, y].every((n) => typeof n === 'number' && n >= 0 && n <= 1)) return { x, y };
  } catch {}
  return HOME;
}

/**
 * The spot is kept as a share of the free room, not in pixels, so it survives a rotated phone
 * or a resized window. `item` must sit in the top left corner of `area`. Returns the clean-up.
 */
export function movable(area, item, key) {
  let spot = readSpot(key);
  let hold = null;
  let droppedAt = -Infinity;

  const room = () => ({ w: area.clientWidth - item.offsetWidth, h: area.clientHeight - item.offsetHeight });
  const px = () => ({ x: spot.x * Math.max(0, room().w), y: spot.y * Math.max(0, room().h) });
  const place = () => {
    const { x, y } = px();
    item.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    item.dataset.side = spot.x < 0.5 ? 'left' : 'right';
  };
  const moveTo = (x, y) => {
    const { w, h } = room();
    spot = { x: share(x, w), y: share(y, h) };
    place();
  };
  const save = () => {
    try {
      localStorage.setItem(key, JSON.stringify(spot));
    } catch {}
  };

  const down = (e) => {
    if (hold || e.button || e.ctrlKey) return;
    const { x, y } = px();
    hold = { id: e.pointerId, fromX: e.clientX, fromY: e.clientY, x, y, moved: false };
    item.setPointerCapture(e.pointerId);
  };
  const move = (e) => {
    if (e.pointerId !== hold?.id) return;
    const dx = e.clientX - hold.fromX;
    const dy = e.clientY - hold.fromY;
    if (!hold.moved && Math.hypot(dx, dy) < SLOP) return;
    hold.moved = true;
    item.dataset.held = '';
    moveTo(hold.x + dx, hold.y + dy);
  };
  const release = (e) => {
    if (e.pointerId !== hold?.id) return;
    if (hold.moved) {
      droppedAt = e.timeStamp;
      save();
    }
    hold = null;
    delete item.dataset.held;
  };
  // Letting go after a drag also counts as a click. That one must not open anything.
  const click = (e) => {
    if (e.timeStamp - droppedAt < 300) e.preventDefault();
  };
  // Holding a finger still would open the phone's link menu instead of starting a drag.
  const menu = (e) => {
    if (hold) e.preventDefault();
  };
  const keydown = (e) => {
    const step = ARROWS[e.key];
    if (!step || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const { x, y } = px();
    moveTo(x + step[0] * STEP, y + step[1] * STEP);
    save();
  };

  const on = { pointerdown: down, pointermove: move, pointerup: release, pointercancel: release, click, contextmenu: menu, keydown };
  Object.entries(on).forEach(([type, fn]) => item.addEventListener(type, fn));
  const resized = new ResizeObserver(place);
  resized.observe(area);

  place();
  void item.offsetWidth; // the first placement must not glide in from the corner
  item.dataset.placed = '';

  return () => {
    resized.disconnect();
    Object.entries(on).forEach(([type, fn]) => item.removeEventListener(type, fn));
  };
}
