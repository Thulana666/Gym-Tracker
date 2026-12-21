// Calendar-day helpers. A "dateKey" is a local calendar day as 'YYYY-MM-DD'.
// Arithmetic happens at UTC noon so DST and server timezones never shift the day.

const pad = (n) => String(n).padStart(2, '0');
const DOW = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export function toKey(date) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}
export function todayKey() {
  return toKey(new Date());
}
export function parseKey(key) {
  const [y, m, d] = String(key).split('-').map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1, 12));
}
function fromUTC(date) {
  return date.toISOString().slice(0, 10);
}
export function addDays(key, n) {
  const d = parseKey(key);
  d.setUTCDate(d.getUTCDate() + n);
  return fromUTC(d);
}
export function weekdayOf(key) {
  return DOW[parseKey(key).getUTCDay()];
}
/** Monday of the week containing `key`. */
export function startOfWeek(key) {
  const dow = (parseKey(key).getUTCDay() + 6) % 7;
  return addDays(key, -dow);
}
export function startOfMonth(key) {
  return `${key.slice(0, 7)}-01`;
}
export function addMonths(key, n) {
  const d = parseKey(startOfMonth(key));
  d.setUTCMonth(d.getUTCMonth() + n);
  return fromUTC(d);
}
export function daysInMonth(key) {
  const d = parseKey(startOfMonth(key));
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
}
/** Whole days from a to b (positive when b is later). */
export function diffDays(a, b) {
  return Math.round((parseKey(b) - parseKey(a)) / 86400000);
}
export function rangeKeys(from, to) {
  const out = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}
export function rangeStart(todayKeyValue, days) {
  return days == null ? '0000-01-01' : addDays(todayKeyValue, -(days - 1));
}
export function fmtDate(key, opts = { day: 'numeric', month: 'short' }) {
  if (!key) return '';
  return parseKey(key).toLocaleDateString('en-GB', { timeZone: 'UTC', ...opts });
}
export function fmtDuration(sec) {
  sec = Math.max(0, Math.round(sec || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h) return `${h}h ${pad(m)}m`;
  if (!m && sec) return `${sec}s`;
  return `${m}m`;
}
export function fmtClock(sec) {
  sec = Math.max(0, Math.floor(sec || 0));
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}
