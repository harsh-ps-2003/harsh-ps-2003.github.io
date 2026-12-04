// The 3 designs side by side, hand-drawn like the rest of the post. One column per design, one row per finding, each cell
// the range over that design's open models, filled blue (holds up), orange (breaks) or plain (in between). On a phone
// the row label sits above its 3 cells. Static. Data DESIGNS (steer, none_report, contra_report, contra_split).
import {el, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {DESIGNS as D} from './dm-data.mjs';

const wrap = (s, maxW, fs) => {
  const lines = []; let cur = '';
  s.split(' ').forEach(w => { const t = cur ? cur + ' ' + w : w; if (t.length * fs * .53 > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
  if (cur) lines.push(cur);
  return lines;
};

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: '3 ways to build a decision model'}));
  const stage = el('div', {class: 'dz-stage'});
  figure.append(stage);
  const view = canvas(stage, (svg, w) => draw(svg, w));
  view.svg.setAttribute('aria-label', '3 ways to build a decision model. ' + D.rows.map(r => `${r.label}: ` + r.cells.map(([v], i) => `${D.cols[i].name} ${v}`).join(', ')).join('. ') + '.');
  figure.append(el('div', {class: 'sd-foot'}, el('span', {class: 'sd-note', text: D.foot})));
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 61);
  const narrow = W < 600, fs = narrow ? 10.5 : 11.5;
  const ink = 'var(--sd-ink)', muted = 'var(--sd-muted)';
  const TONE = {good: ['var(--sd-blue)', 'var(--sd-blue-soft)'], bad: ['var(--sd-orange)', 'var(--sd-orange-soft)'], mid: ['var(--sd-faint)', 'var(--sd-card)']};
  const labW = narrow ? 0 : Math.min(190, W * .26), gap = narrow ? 6 : 10;
  const cw = (W - labW - (narrow ? 0 : 14) - gap * 2) / 3, x0 = narrow ? 0 : labW + 14;
  const colX = i => x0 + i * (cw + gap);
  let seed = 10, y = 6;

  // column heads, hand-written
  const heads = D.cols.map(c => ({name: wrap(c.name, cw - 6, (fs + 3) * 1.05), sub: wrap(c.sub, cw - 6, fs - 1)}));
  const headH = Math.max(...heads.map(h => h.name.length * (fs + 7) + h.sub.length * (fs + 2) + 6));
  heads.forEach((h, i) => {
    h.name.forEach((l, k) => sk.text(colX(i) + 4, y + 10 + k * (fs + 7), l, {size: fs + 4, color: ink}));
    h.sub.forEach((l, k) => sk.text(colX(i) + 4, y + 12 + h.name.length * (fs + 7) + k * (fs + 2), l, {hand: false, size: fs - 1, color: muted}));
  });
  y += headH + 8;

  D.rows.forEach(r => {
    const lab = wrap(r.label, narrow ? W - 4 : labW - 4, fs + .5);
    if (narrow) { lab.forEach((l, k) => sk.text(0, y + 8 + k * (fs + 4), l, {hand: false, size: fs + .5, color: ink, weight: 600})); y += lab.length * (fs + 4) + 8; }
    const notes = r.cells.map(([, , note]) => (note ? wrap(note, cw - 18, fs - 1) : []));
    const cellH = 40 + Math.max(0, ...notes.map(n => n.length)) * (fs + 2);
    const h = narrow ? cellH : Math.max(cellH, lab.length * (fs + 4) + 12);
    if (!narrow) lab.forEach((l, k) => sk.text(0, y + h / 2 - (lab.length - 1) * (fs + 4) / 2 + k * (fs + 4), l, {hand: false, size: fs + .5, color: ink}));
    r.cells.forEach(([v, tone], i) => {
      const [stroke, fill] = TONE[tone];
      sk.box(colX(i), y, cw, h, {r: 8, stroke, fill, fillStyle: 'solid', width: tone === 'mid' ? 1.1 : 1.6, rough: .9, seed: seed++});
      sk.text(colX(i) + 10, y + 19, v, {size: Math.min(narrow ? 14.5 : 17, (cw - 18) / (v.length * .56)), color: ink});
      notes[i].forEach((l, k) => sk.text(colX(i) + 10, y + 37 + k * (fs + 2), l, {hand: false, size: fs - 1, color: muted}));
    });
    y += h + gap;
  });
  return y;
}
