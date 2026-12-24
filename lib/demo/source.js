/**
 * The key of the built-in exercise whose movement is shown for `ex`: itself, or for one of your own
 * the movement you chose ('' for none), or else the built-in exercise it varies.
 */
export function demoSource(ex) {
  if (!ex) return '';
  if (!ex.isCustom) return ex.key || '';
  return ex.demo ?? (ex.parentKey?.startsWith('custom-') ? '' : ex.parentKey) ?? '';
}
