// Turns the coach's Markdown into plain data for React to render. Only what the coach is asked to
// use is supported. HTML stays visible text and links lose their address, so an answer can never
// run anything or send the athlete somewhere.
const BULLET = /^(\s*)(?:[-*+•]|(\d{1,3})[.)])\s+(.*)$/;
const HEADING = /^#{1,6}\s+(.*?)\s*#*$/;
const RULE = /^\s*(?:-{3,}|\*{3,}|_{3,})\s*$/;
const DIVIDER = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
const LABELS = { measured: 'measured', estimate: 'estimate', suggestion: 'recommendation' };

const cells = (line) =>
  line
    .trim()
    .replace(/^\||\|$/g, '')
    .split(/(?<!\\)\|/)
    .map((c) => c.replaceAll('\\|', '|').trim());
const isRow = (line) => line?.includes('|') && line.trim().length > 1;

/** Bold, italic, code and the three evidence labels. Returns a list of { t, v } pieces. */
export function inline(text) {
  const out = [];
  const add = (t, v) => {
    if (!v || (Array.isArray(v) && !v.length)) return;
    const last = out[out.length - 1];
    if (t === 'text' && last?.t === 'text') last.v += v;
    else out.push({ t, v });
  };
  let rest = text.replace(/!?\[([^\]]*)\]\((?:[^()]|\([^()]*\))*\)/g, '$1');
  let before = '';
  while (rest) {
    const m =
      /^(\*\*)(?=\S)([\s\S]+?)(?<=\S)\*\*/.exec(rest) ||
      (!/\w$/.test(before) && (/^(\*)(?=[^\s*])([^*]+?)(?<=\S)\*(?!\w)/.exec(rest) || /^(_)(?=[^\s_])([^_]+?)(?<=\S)_(?!\w)/.exec(rest))) ||
      /^(`)([^`]+)`/.exec(rest);
    if (!m) {
      add('text', rest[0]);
      before = rest[0];
      rest = rest.slice(1);
      continue;
    }
    rest = rest.slice(m[0].length);
    before = m[0];
    if (m[1] === '`') add('code', m[2]);
    else if (m[1].length === 2) {
      const label = LABELS[m[2].replace(/:$/, '').trim().toLowerCase()];
      if (label) {
        add('label', label);
        rest = rest.replace(/^\s*:/, '');
      } else add('b', inline(m[2]));
    } else add('i', inline(m[2]));
  }
  return out;
}

function list(lines, start) {
  const items = [];
  const first = BULLET.exec(lines[start]);
  const base = first[1].length;
  let i = start;
  while (i < lines.length) {
    const m = BULLET.exec(lines[i]);
    if (m && m[1].length > base + 1 && items.length) {
      const [child, next] = list(lines, i);
      items[items.length - 1].blocks.push(child);
      i = next;
    } else if (m && m[1].length >= base - 1 && !!m[2] === !!first[2]) {
      items.push({ inline: m[3], blocks: [] });
      i += 1;
    } else if (!m && lines[i].trim() && /^\s+/.test(lines[i]) && items.length) {
      items[items.length - 1].inline += ` ${lines[i].trim()}`;
      i += 1;
    } else if (!lines[i].trim() && BULLET.test(lines[i + 1] || '') && !!BULLET.exec(lines[i + 1])[2] === !!first[2]) i += 1;
    else break;
  }
  return [{ t: 'list', ordered: !!first[2], start: Number(first[2]) || 1, items: items.map((x) => ({ inline: inline(x.inline), blocks: x.blocks })) }, i];
}

/**
 * @param streaming  true while the answer is still arriving: half-written bold and tables are
 *                   held back until they are complete, so the text does not flicker
 */
export function parseMarkdown(source, { streaming = false } = {}) {
  let text = String(source || '').replace(/\r\n?/g, '\n');
  if (streaming) {
    const line = text.slice(text.lastIndexOf('\n') + 1);
    if (((line.match(/\*\*/g) || []).length) % 2) text = text.slice(0, text.lastIndexOf('**'));
    else if (/(^|\s)[*#\-|`]{1,3}$/.test(line)) text = text.slice(0, text.length - /[*#\-|`]{1,3}$/.exec(line)[0].length);
  }
  const lines = text.split('\n');
  const blocks = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      i += 1;
    } else if (/^\s*```/.test(line)) {
      const body = [];
      for (i += 1; i < lines.length && !/^\s*```/.test(lines[i]); i += 1) body.push(lines[i]);
      i += 1;
      blocks.push({ t: 'pre', v: body.join('\n') });
    } else if (HEADING.test(line)) {
      blocks.push({ t: 'h', inline: inline(HEADING.exec(line)[1]) });
      i += 1;
    } else if (RULE.test(line)) {
      blocks.push({ t: 'hr' });
      i += 1;
    } else if (isRow(line) && (DIVIDER.test(lines[i + 1] || '-x') || (streaming && i + 1 >= lines.length - 1 && line.trim().startsWith('|') && !/[^\s|:-]/.test(lines[i + 1] || '')))) {
      if (!lines[i + 1] || !DIVIDER.test(lines[i + 1])) break; // still arriving
      const head = cells(line);
      const align = cells(lines[i + 1]).map((c) => (/^:-+:$/.test(c) ? 'center' : /-:$/.test(c) ? 'right' : undefined));
      const rows = [];
      for (i += 2; i < lines.length && isRow(lines[i]); i += 1) {
        if (streaming && i === lines.length - 1 && !/\|\s*$/.test(lines[i])) continue;
        const c = cells(lines[i]);
        rows.push(head.map((_, k) => inline(c[k] || '')));
      }
      blocks.push({ t: 'table', head: head.map(inline), align, rows });
    } else if (BULLET.test(line)) {
      const [block, next] = list(lines, i);
      blocks.push(block);
      i = next;
    } else if (/^\s*>\s?/.test(line)) {
      const body = [];
      for (; i < lines.length && /^\s*>\s?/.test(lines[i]); i += 1) body.push(lines[i].replace(/^\s*>\s?/, ''));
      blocks.push({ t: 'quote', inline: inline(body.join(' ')) });
    } else {
      const body = [line.trim()];
      for (i += 1; i < lines.length && lines[i].trim() && !BULLET.test(lines[i]) && !HEADING.test(lines[i]) && !RULE.test(lines[i]) && !/^\s*(>|```)/.test(lines[i]) && !(isRow(lines[i]) && DIVIDER.test(lines[i + 1] || '-x')); i += 1) body.push(lines[i].trim());
      blocks.push({ t: 'p', inline: inline(body.join('\n')) });
    }
  }
  return blocks;
}

/** The same answer as plain text, for the copy button. */
export const plainText = (source) => String(source || '').replace(/\*\*(.+?)\*\*/g, '$1').replace(/^#{1,6}\s+/gm, '');
