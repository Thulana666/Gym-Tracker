// All weights are stored in kilograms. Conversion happens only at display/input time.
export const LB_PER_KG = 2.2046226218;

export function kgToDisplay(kg, units = 'kg') {
  if (kg == null || Number.isNaN(Number(kg))) return null;
  return units === 'lb' ? Number(kg) * LB_PER_KG : Number(kg);
}
export function displayToKg(value, units = 'kg') {
  if (value === '' || value == null) return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return units === 'lb' ? n / LB_PER_KG : n;
}
export function round(n, d = 1) {
  if (n == null || !Number.isFinite(Number(n))) return null;
  const f = 10 ** d;
  return Math.round(Number(n) * f) / f;
}
export function roundToStep(n, step) {
  if (!step) return n;
  return Math.round(n / step) * step;
}
/** "42.5" (kg) or "93.7" (lb); trailing zeros removed. */
export function fmtWeight(kg, units = 'kg', d = 1) {
  const v = kgToDisplay(kg, units);
  if (v == null) return '—';
  return String(round(v, d));
}
export function fmtNumber(n, d = 0) {
  if (n == null || !Number.isFinite(Number(n))) return '—';
  return Number(n).toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: 0 });
}
export function unitLabel(units = 'kg') {
  return units === 'lb' ? 'lb' : 'kg';
}
