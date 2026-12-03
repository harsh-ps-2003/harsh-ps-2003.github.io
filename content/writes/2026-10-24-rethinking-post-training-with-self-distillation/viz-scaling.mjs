// Self-distillation against its baseline as the model grows, redrawn from the papers' scaling figures with the numbers
// read off each figure's own coordinates. data-set picks the figure:
//   sdpo  SDPO vs GRPO vs the base model, Qwen3 0.6B to 8B, log scale, shaded bands as the SDPO paper draws them
//   sdft  SDFT vs SFT on science questions, Qwen2.5 3B, 7B and 14B
// A guide line (scrub.mjs) reads every run at one size, it rests on the biggest model, where the lead is widest.
import {el, sv, attrs, canvas} from './viz-core.mjs';
import {scrubber} from './scrub.mjs';

const SETS = {
  sdpo: {
    family: 'Qwen3', sizes: [0.6, 1.7, 4, 8], log: true, lo: 5, hi: 52, ticks: [10, 20, 30, 40, 50],
    runs: [
      {name: 'SDPO', color: 'var(--sd-teacher)', v: [21.6, 33.1, 44.7, 48.8], band: [[20.6, 22.6], [32.9, 33.3], [44.2, 45.2], [48.4, 49.2]]},
      {name: 'GRPO', color: 'var(--sd-student)', v: [20.7, 29.3, 40.0, 41.2], band: [[20.1, 21.4], [28.1, 30.6], [39.7, 40.2], [40.7, 41.7]]},
      {name: 'base model', short: 'base', color: 'var(--sd-faint)', v: [9.2, 14.7, 23.1, 27.9]},
    ],
    label: 'Accuracy of the base model, GRPO and SDPO for Qwen3 at 0.6B, 1.7B, 4B and 8B. SDPO’s lead over GRPO grows with size.',
    note: 'numbers read off the SDPO paper’s model scaling figure, Qwen3, shaded as in the paper',
  },
  sdft: {
    family: 'Qwen2.5', sizes: [3, 7, 14], log: false, lo: 60, hi: 79.5, ticks: [62, 66, 70, 74, 78],
    runs: [
      {name: 'SDFT', color: 'var(--sd-teacher)', v: [62.1, 70.2, 77.3]},
      {name: 'SFT', color: 'var(--sd-student)', v: [65.4, 66.2, 70.4]},
    ],
    label: 'Accuracy of SDFT and SFT on science questions for Qwen2.5 at 3B, 7B and 14B. SDFT is behind at 3B and ahead at 7B and 14B.',
    note: 'numbers read off the SDFT paper’s scaling figure, Qwen2.5 on science questions',
  },
};
const pct = v => `${v.toFixed(1)}%`;
const gap = (S, i) => S.runs[0].v[i] - S.runs[1].v[i];
const lead = (S, i) => `${gap(S, i) >= 0 ? '+' : '−'}${Math.abs(gap(S, i)).toFixed(1)} pts`;

export function mount(figure, opts = {}) {
  const S = SETS[opts.set] || SETS.sdpo;
  const chart = el('div', {class: 'sc-chart'});
  figure.append(chart);
  let paint = () => {};
  const sc = scrubber(figure, {
    count: S.sizes.length, park: S.sizes.length - 1, from: 0, ms: 1500,
    onMove: i => paint(i),
    describe: i => `${S.family}-${S.sizes[i]}B: ` + S.runs.map(r => `${r.name} ${pct(r.v[i])}`).join(', ')
      + `, ${S.runs[0].name} ${gap(S, i) >= 0 ? 'ahead by' : 'behind by'} ${Math.abs(gap(S, i)).toFixed(1)} points`,
  });
  const view = canvas(chart, (svg, w) => draw(svg, w, S, sc, fn => { paint = fn; }));
  view.svg.setAttribute('aria-label', `${S.label} Use the left and right arrow keys to read each size.`);
  figure.append(el('div', {class: 'sd-foot'}, el('span', {class: 'sd-note', text: S.note})));
}

function draw(svg, W, S, sc, setPaint) {
  const SIZES = S.sizes, RUNS = S.runs, LO = S.lo, HI = S.hi, last = SIZES.length - 1;
  svg.replaceChildren();
  const narrow = W < 520;
  const left = 38, right = narrow ? 66 : 84, top = 26, PH = narrow ? 230 : 270;
  const px0 = left, px1 = W - right, py0 = top, py1 = top + PH;
  const f = S.log ? Math.log10 : v => v, span = f(SIZES[last]) - f(SIZES[0]);
  const lx0 = f(SIZES[0]) - span * .07, lx1 = f(SIZES[last]) + span * .04;
  const X = s => px0 + (f(s) - lx0) / (lx1 - lx0) * (px1 - px0);
  const Y = v => py1 - (v - LO) / (HI - LO) * PH;
  const text = (x, y, t, cls, o = {}) => { const e = sv('text', {x, y, class: cls, 'dominant-baseline': 'middle', ...o}); e.textContent = t; svg.append(e); return e; };

  // grid and axes
  text(px0, 10, 'accuracy', 'sc-axis');
  S.ticks.forEach(t => {
    svg.append(sv('line', {class: 'sc-grid', x1: px0, x2: px1, y1: Y(t), y2: Y(t)}));
    text(px0 - 8, Y(t), `${t}%`, 'sc-tick', {'text-anchor': 'end'});
  });
  SIZES.forEach(s => text(X(s), py1 + 16, `${s}B`, 'sc-tick', {'text-anchor': 'middle'}));
  text(px1, py1 + 34, S.log ? 'model size, log scale' : 'model size', 'sc-axis', {'text-anchor': 'end'});

  // bands, then lines with their dots, then a name at the end of each line
  RUNS.forEach(r => {
    const g = sv('g', {style: `--c:${r.color}`});
    if (r.band) {
      const upper = r.band.map((b, i) => `${X(SIZES[i])},${Y(b[1])}`), lower = r.band.map((b, i) => `${X(SIZES[i])},${Y(b[0])}`).reverse();
      g.append(sv('polygon', {class: 'sc-band', points: [...upper, ...lower].join(' ')}));
    }
    g.append(sv('polyline', {class: 'sc-line', points: r.v.map((v, i) => `${X(SIZES[i])},${Y(v)}`).join(' ')}));
    r.v.forEach((v, i) => g.append(sv('circle', {class: 'sc-dot', cx: X(SIZES[i]), cy: Y(v), r: 3.5})));
    svg.append(g);
    text(px1 + 12, Y(r.v[last]), narrow && r.short ? r.short : r.name, 'sc-name', {style: `fill:${r.color}`});
  });

  // the readout card. Inside the plot's empty top left on wide screens, under the plot on phones.
  const cardW = narrow ? W - 2 : 176, cardX = narrow ? 1 : px0 + 12, cardY = narrow ? py1 + 50 : py0 + 4;
  const rows = RUNS.length + 1, rowH = 19, cardH = narrow ? 30 + Math.ceil(rows / 2) * rowH + 8 : 34 + rows * rowH;
  const card = sv('g', {class: 'sd-guide'});
  card.append(sv('rect', {class: 'sc-card', x: cardX, y: cardY, width: cardW, height: cardH, rx: 10}));
  const head = sv('text', {class: 'sc-card-head', x: cardX + 12, y: cardY + 18, 'dominant-baseline': 'middle'});
  card.append(head);
  const L = RUNS.length;
  const cells = [...RUNS.map(r => [r.name, r.color]), [`${RUNS[0].name} lead`, 'var(--sd-ink)']].map(([name, color], k) => {
    const col = narrow ? k % 2 : 0, row = narrow ? Math.floor(k / 2) : k;
    const cx = cardX + 12 + col * (cardW / 2), cw = narrow ? cardW / 2 - 24 : cardW - 24, cy = cardY + (narrow ? 40 : 42) + row * rowH;
    card.append(sv('rect', {x: cx, y: cy - 4, width: 8, height: 8, rx: 2, style: `fill:${color}`, class: k === L ? 'sc-none' : ''}));
    const label = sv('text', {class: 'sc-card-label', x: k === L ? cx : cx + 14, y: cy, 'dominant-baseline': 'middle'});
    label.textContent = name;
    const val = sv('text', {class: k === L ? 'sc-card-lead' : 'sc-card-val', x: cx + cw, y: cy, 'text-anchor': 'end', 'dominant-baseline': 'middle'});
    card.append(label, val);
    return val;
  });

  // the guide, a halo per line, and the current size label in bold
  const layer = sv('g', {class: 'sd-guide'});
  const guide = sv('g', {class: 'sc-move'}, sv('line', {class: 'sc-guide', x1: 0, x2: 0, y1: py0 - 4, y2: py1 + 6}));
  const halos = RUNS.map(r => sv('g', {class: 'sc-move'}, sv('circle', {class: 'sc-halo', r: 8.5}), sv('circle', {r: 4.5, style: `fill:${r.color}`})));
  const curText = sv('text', {class: 'sc-cur', y: 0, 'text-anchor': 'middle', 'dominant-baseline': 'middle'});
  const curBar = sv('line', {class: 'sc-cur-bar', y1: 9, y2: 9});
  const cur = sv('g', {class: 'sc-move'}, curText, curBar);
  layer.append(guide, ...halos, cur);
  svg.append(layer, card);

  const at = (x, y) => `transform: translate(${x}px, ${y}px)`;
  setPaint(i => {
    const x = X(SIZES[i]);
    attrs(guide, {style: at(x, 0)});
    halos.forEach((h, k) => attrs(h, {style: at(x, Y(RUNS[k].v[i]))}));
    attrs(head, {text: `${S.family}-${SIZES[i]}B`});
    RUNS.forEach((r, k) => attrs(cells[k], {text: pct(r.v[i])}));
    attrs(cells[L], {text: lead(S, i), class: gap(S, i) >= 0 ? 'sc-card-lead' : 'sc-card-lead is-behind'});
    attrs(curText, {text: `${SIZES[i]}B`});
    const half = curText.getComputedTextLength() / 2 + 2;
    attrs(curBar, {x1: -half, x2: half});
    attrs(cur, {style: at(x, py1 + 16)});
  });
  sc.attach(svg, {x0: X(SIZES[0]) - 24, x1: X(SIZES[last]) + 24, y0: py0 - 10, y1: py1 + 28, xOf: i => X(SIZES[i])});
  return narrow ? cardY + cardH + 4 : py1 + 42;
}
