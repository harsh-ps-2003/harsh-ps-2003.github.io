// The whole decision, layer by layer, in kev-4b, static. Left, the causal trace: share of the answer recovered by
// copying one part of the prompt at one layer from the clean twin. Right, the share of the winner-minus-losers readout
// score that each layer writes directly (frozen final RMS). A guide (scrub.mjs) picks one layer and shows that row's
// numbers, it rests on layer 17, where the closing tokens take over. Numbers from dm-data.mjs KEVFLOW and READOUT.
import {el, sv, attrs, canvas, segmented} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {scrubber} from './scrub.mjs';
import {KEVFLOW as F, READOUT as R} from './dm-data.mjs';

let MODE = 'choice';
const EG = {choice: ['“my invoice…”', 'which team?', 'billing: …'], yn: ['“cancel my plan…”', 'cancelling?', 'no, yes']};
const COLS = [
  {key: 'text', name: 'text', eg: '“my invoice…”'},
  {key: 'question', name: 'question', eg: 'which team?'},
  {key: 'option words', name: 'option words', eg: 'billing: …'},
  {key: 'option ends', name: 'closing token', eg: 'one per option'},
  {key: 'decide', name: 'final token', eg: 'the query'},
];

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: `causal trace and direct attribution`}));
  const bar = el('div', {class: 'sd-bar'}); figure.append(bar);
  const stage = el('div', {class: 'df-stage'});
  figure.append(stage);
  let paint = () => {};
  const sc = scrubber(figure, {
    count: F.mean.text.length, park: 17, from: 0, ms: 1800, axis: 'y',
    onMove: l => paint(l),
    describe: l => `layer ${l}${F.attn.includes(l) ? ', full attention' : ''}: ` + COLS.map(c => `${c.name} ${pc((MODE === 'yn' ? F.mean_yn : F.mean)[c.key][l])}`).join(', ') + `, writes ${pc(R.dla[l])} of the score`,
  });
  const c = canvas(stage, (svg, w) => draw(svg, w, sc, fn => { paint = fn; }));
  c.svg.setAttribute('aria-label', 'For each layer of the pointer-head model, how much of the answer each part of the prompt carries, and the share of the score the layer writes. Use the up and down arrow keys to read one layer.');
  const seg = segmented(bar, [['choice', `multiple choice, ${F.n_pairs} pairs`], ['yn', `yes or no, ${F.n_yn} pairs`]], 'choice', v => { MODE = v; seg.set(v); c.redraw(); }, 'which questions');
}

const pc = v => `${Math.round(v * 100)}%`.replace('-', '−');

function draw(svg, W, sc, setPaint) {
  svg.replaceChildren();
  const sk = sketch(svg, 77);
  const L = F.mean.text.length, narrow = W < 560;
  const gut = narrow ? 26 : 62, top = 34, rowH = narrow ? 11 : 12, dlaW = narrow ? 64 : 120;
  const colW = (W - gut - dlaW - 18) / COLS.length;
  const Y = l => top + (L - 1 - l) * rowH, X = c => gut + c * colW;
  const hot = 'var(--sd-orange)', cool = 'var(--sd-blue)', muted = 'var(--sd-muted)';
  const MEAN = MODE === 'yn' ? F.mean_yn : F.mean;
  COLS.forEach((c, i) => { c.eg = EG[MODE][i] ?? c.eg; });
  sk.text(gut, 10, narrow ? `recovery, ${MODE === 'yn' ? F.n_yn : F.n_pairs} twin pairs` : `recovery from copying one part at one layer, ${MODE === 'yn' ? F.n_yn : F.n_pairs} twin pairs`, {hand: false, size: 10.5, color: muted});
  COLS.forEach((c, i) => sk.text(X(i) + colW / 2, 26, narrow ? c.name.split(' ')[0] : c.name, {anchor: 'middle', hand: false, size: narrow ? 9.5 : 11.5, color: muted}));
  const dx = W - dlaW - 2;
  sk.text(dx, 10, narrow ? 'writes u' : 'share of the score', {hand: false, size: 10.5, color: muted});
  sk.text(dx, 26, narrow ? '' : 'written by the layer', {hand: false, size: 10.5, color: muted});
  const dmax = Math.max(...R.dla), rowLab = [], dlaLab = [];
  for (let l = 0; l < L; l++) {
    const y = Y(l), attn = F.attn.includes(l);
    if (!narrow || l % 4 === 3 || l === 0) rowLab[l] = sk.text(gut - 6, y + rowH / 2, narrow ? String(l) : `${attn ? 'attn' : 'ΔNet'} ${l}`, {anchor: 'end', hand: false, size: 9, color: attn ? cool : 'var(--sd-faint)', weight: attn ? 600 : undefined});
    COLS.forEach((c, i) => {
      const v = Math.max(0, Math.min(1, MEAN[c.key][l])), x = X(i) + 3, w = colW - 6;
      if (v > .015) sk.box(x, y + 1, w, rowH - 2, {r: 3, fill: hot, stroke: 'none', fillStyle: 'solid', rough: .3, seed: 3000 + l * 10 + i}).setAttribute('opacity', String(.12 + .88 * v));
      else sk.line(x + 2, y + rowH / 2, x + w - 2, y + rowH / 2, {stroke: 'var(--sd-line)', width: 1, rough: .2, seed: 5000 + l * 10 + i});
    });
    const d = Math.max(0, R.dla[l]);
    if (d > .004) sk.box(dx, y + 2, Math.max(3, d / dmax * (dlaW - 34)), rowH - 4, {r: 2, fill: cool, stroke: cool, fillStyle: 'solid', rough: .3, seed: 7000 + l});
    if (d >= .05) dlaLab[l] = sk.text(dx + d / dmax * (dlaW - 34) + 4, y + rowH / 2, `${Math.round(d * 100)}%`, {hand: false, size: 9, color: muted});
  }
  const by = Y(0) + rowH + 14;
  if (!narrow) COLS.forEach((c, i) => sk.text(X(i) + colW / 2, by, c.eg, {anchor: 'middle', size: 11.5, color: muted}));

  // the guide: the picked layer's row outlined, its numbers written into its cells and next to its bar
  const layer = sv('g', {class: 'sd-guide'});
  const row = sv('g', {class: 'df-move'});
  row.append(sv('rect', {class: 'df-row', x: 1, y: -1, width: W - 3, height: rowH + 2, rx: 4}));
  const name = sv('text', {class: 'df-name', x: gut - 6, y: rowH / 2, 'text-anchor': 'end', 'dominant-baseline': 'middle'});
  const cells = COLS.map((c, i) => sv('text', {class: 'df-cell', x: X(i) + colW / 2, y: rowH / 2 + .5, 'text-anchor': 'middle', 'dominant-baseline': 'middle'}));
  const share = sv('text', {class: 'df-share', y: rowH / 2 + .5, 'dominant-baseline': 'middle'});
  row.append(name, ...cells, share);
  layer.append(row);
  svg.append(layer);
  setPaint(l => {
    attrs(row, {style: `transform: translate(0px, ${Y(l)}px)`});
    [rowLab, dlaLab].forEach(a => a.forEach((t, j) => t && t.setAttribute('opacity', j === l ? 0 : 1)));
    attrs(name, {text: narrow ? String(l) : `${F.attn.includes(l) ? 'attn' : 'ΔNet'} ${l}`, style: `fill:${F.attn.includes(l) ? cool : 'var(--sd-ink)'}`});
    COLS.forEach((c, i) => attrs(cells[i], {text: pc(MEAN[c.key][l])}));
    const d = Math.max(0, R.dla[l]);
    attrs(share, {x: dx + (d > .004 ? Math.max(3, d / dmax * (dlaW - 34)) : 0) + 4, text: pc(R.dla[l])});
  });
  sc.attach(svg, {x0: 0, x1: W, y0: Y(L - 1), y1: Y(0) + rowH, yOf: l => Y(l) + rowH / 2});
  return by + 10;
}
