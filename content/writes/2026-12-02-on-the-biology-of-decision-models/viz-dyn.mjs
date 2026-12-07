// Turning kev's adapter up, in the layout of the induction-heads phase-change figures. Small multiples share one x-axis, the
// adapter scale from plain Qwen (0) to kev (1), a straight line between the two and not the path training took. Each row is one measurement of the circuit, and the band marks the step where
// they move together. (kev's real checkpoints, DYN.stages, are flat from the first one on, so the text says it in one
// sentence instead of a panel.) A guide line (scrub.mjs) reads every row at one adapter scale, it rests at the end of
// the band. Data DYN (results/dyn_*.json).
import {el, sv, attrs, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {scrubber} from './scrub.mjs';
import {DYN} from './dm-data.mjs';

const ROWS = [
  {key: 'acc', name: 'accuracy', sub: 'against the labels, 160 decisions', lo: 0, hi: 1},
  {key: 'true_on_winner', name: '“true” on the pick', sub: 'L23 N2527 highest on the pick', lo: 0, hi: 1},
  {key: 'yes_on_winner', name: '“yes” on the pick', sub: 'L24 N179 highest on the pick', lo: 0, hi: 1},
  {key: 'exclude_lowest_on_winner', name: '“exclude” off the pick', sub: 'L31 N763 lowest on the pick', lo: 0, hi: 1},
  {key: 'hub_share', name: 'ΔNet head L22 D26', sub: 'median share of the margin', lo: 0, hi: .12},
  {key: 'swap17', name: 'swap at layer 17', sub: 'answer follows it, 80 decisions', lo: 0, hi: 1},
];

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'turning the adapter up · plain base model → as shipped'}));
  const stage = el('div', {class: 'dy-stage'});
  figure.append(stage);
  const {path, band} = DYN;
  let paint = () => {};
  const sc = scrubber(figure, {
    count: path.length, park: band[1], from: 0,
    onMove: i => paint(i),
    describe: i => `${pick(i).label}: ` + ROWS.map(R => `${R.name} ${value(R, pick(i).row[R.key])}`).join(', '),
  });
  const view = canvas(stage, (svg, w) => draw(svg, w, sc, fn => { paint = fn; }));
  view.svg.setAttribute('aria-label', '6 measurements of the circuit as the adapter is scaled up from the plain base model to the shipped one. Use the left and right arrow keys to read them at each scale.');
}

// point i of the guide, along the adapter path
const pick = i => ({row: DYN.path[i], label: `adapter × ${DYN.path[i].lambda}`, k: i});
const value = (R, v) => R.key === 'hub_share' ? `${(v * 100).toFixed(1)}%` : `${Math.round(v * 100)}%`;

function draw(svg, W, sc, setPaint) {
  svg.replaceChildren();
  const sk = sketch(svg, 13);
  const ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', hot = 'var(--sd-orange)', cool = 'var(--sd-blue)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const wide = W >= 600;
  const path = DYN.path;
  const labW = wide ? 196 : 26;
  const px0 = labW + 8, px1 = W - 8;
  const rowH = wide ? 62 : 84, top = 30;
  const X = i => px0 + (i + .5) * (px1 - px0) / path.length;
  // column heads
  sans(px0, 12, wide ? 'the adapter, scaled at load' : 'adapter scale', {color: ink, weight: 600});
  // the band where the circuit forms
  const [b0, b1] = DYN.band;
  const bx0 = X(b0) - (px1 - px0) / path.length / 2, bx1 = X(b1) + (px1 - px0) / path.length / 2;
  sk.box(bx0, top - 6, bx1 - bx0, ROWS.length * rowH + 4, {fill: 'var(--sd-orange-soft)', stroke: 'none', r: 4, rough: 0, seed: 2});
  const rowY = [];
  ROWS.forEach((R, ri) => {
    const y0 = top + ri * rowH, h = rowH - (wide ? 22 : 40), yb = y0 + h + (wide ? 4 : 22);
    const Y = v => yb - (Math.max(R.lo, Math.min(R.hi, v)) - R.lo) / (R.hi - R.lo) * h;
    rowY.push({Y, ny: wide ? y0 + 10 : y0 + 8});
    if (wide) { sk.text(0, y0 + 10, R.name, {hand: false, size: 11.5, color: ink, weight: 600}); sans(0, y0 + 25, R.sub, {size: 10}); }
    else { sk.text(px0, y0 + 8, R.name, {hand: false, size: 11, color: ink, weight: 600}); }
    sk.line(px0, yb, px1, yb, {stroke: 'var(--sd-line)', width: 1, rough: 0, seed: 10 + ri * 2});
    sk.line(px0, Y(R.hi), px1, Y(R.hi), {stroke: 'var(--sd-line)', width: .6, rough: 0, dash: '2 4', seed: 30 + ri * 2});
    sans(px0 - 4, Y(R.hi), R.key === 'hub_share' ? `${Math.round(R.hi * 100)}%` : '100%', {anchor: 'end', size: 9});
    sans(px0 - 4, yb, '0', {anchor: 'end', size: 9});
    // the path, a line through the points
    const pts = path.map((p, i) => [X(i), Y(p[R.key])]);
    sk.poly(pts, {stroke: ink, width: 1.8, rough: .2, seed: 50 + ri});
    pts.forEach(([x, y], i) => sk.ellipse(x, y, 6, 6, {fill: i >= b0 && i <= b1 ? hot : ink, stroke: 'none', fillStyle: 'solid', rough: 0, seed: 70 + ri * 20 + i}));
  });
  // x labels
  const yl = top + ROWS.length * rowH + 2;
  const xl = path.map((p, i) => sans(X(i), yl, p.lambda === 0 ? '0' : String(p.lambda), {anchor: 'middle', size: 9.5}));
  sans(px0, yl + 18, wide ? '× 0 is the plain base with the trained head, × 1 is as shipped' : '× 0 plain base, × 1 as shipped', {size: 10});

  // the guide, drawn last so it sits on top. Each part is a group moved with a transform, so it glides between points.
  const layer = sv('g', {class: 'sd-guide'});
  const guide = sv('g', {class: 'dy-move'}, sv('line', {class: 'dy-guide', x1: 0, x2: 0, y1: top - 8, y2: yl - 11}));
  const marks = ROWS.map(() => {
    const dot = sv('circle', {class: 'dy-dot', r: 4.5});
    return {g: sv('g', {class: 'dy-move'}, sv('circle', {class: 'dy-halo', r: 9}), dot), dot};
  });
  // each row's value sits in the label column, like a readout card, in the dot's colour
  const vals = rowY.map(r => sv('text', {class: 'dy-val', x: wide ? px0 - 32 : px1, y: r.ny, 'text-anchor': 'end', 'dominant-baseline': 'middle'}));
  // the current x label, redrawn bold over the plain one, with a short bar under it
  const curText = sv('text', {class: 'dy-cur', y: 0, 'text-anchor': 'middle', 'dominant-baseline': 'middle'});
  const curBar = sv('line', {class: 'dy-cur-bar', y1: 9, y2: 9});
  const cur = sv('g', {class: 'dy-move'}, curText, curBar);
  layer.append(guide, ...marks.map(m => m.g), ...vals, cur);
  svg.append(layer);
  const at = (x, y) => `transform: translate(${x}px, ${y}px)`;
  setPaint(i => {
    const p = pick(i), x = X(p.k);
    const color = p.k >= b0 && p.k <= b1 ? hot : ink;
    attrs(guide, {style: at(x, 0)});
    marks.forEach((m, ri) => {
      attrs(m.g, {style: at(x, rowY[ri].Y(p.row[ROWS[ri].key]))});
      attrs(m.dot, {style: `fill:${color}`});
      attrs(vals[ri], {text: value(ROWS[ri], p.row[ROWS[ri].key]), style: `fill:${color}`});
    });
    attrs(curText, {text: p.row.lambda === 0 ? '0' : String(p.row.lambda)});
    xl.forEach((t, j) => t.setAttribute('opacity', j === p.k ? 0 : 1));
    const half = curText.getComputedTextLength() / 2 + 2;
    attrs(curBar, {x1: -half, x2: half, style: `stroke:${color}`});
    attrs(cur, {style: at(x, yl)});
  });
  sc.attach(svg, {x0: px0, x1: px1, y0: top - 10, y1: yl + 10, xOf: X});
  return yl + 26;
}
