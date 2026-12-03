// Turning kev's adapter up, in the layout of the induction-heads phase-change figures. Small multiples share one x-axis, the
// adapter scale from plain Qwen (0) to kev (1), a straight line between the two and not the path training took. Each row is one measurement of the circuit, and the band marks the step where
// they move together. On the right of each row are kev's four real training stages. Static. Data DYN (results/dyn_*.json).
import {el, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {DYN} from './dm-data.mjs';

const ROWS = [
  {key: 'acc', name: 'accuracy', sub: 'against the labels, 160 decisions', lo: 0, hi: 1},
  {key: 'true_on_winner', name: '“true” on the pick', sub: 'L23 N2527 highest on the pick', lo: 0, hi: 1},
  {key: 'yes_on_winner', name: '“yes” on the pick', sub: 'L24 N179 highest on the pick', lo: 0, hi: 1},
  {key: 'exclude_lowest_on_winner', name: '“exclude” off the pick', sub: 'L31 N763 lowest on the pick', lo: 0, hi: 1},
  {key: 'hub_share', name: 'hub L22 D26', sub: 'median share of the margin', lo: 0, hi: .12},
  {key: 'swap17', name: 'swap at layer 17', sub: 'answer follows it, 80 decisions', lo: 0, hi: 1},
];

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'turning the adapter up · plain base model → as shipped'}));
  const stage = el('div', {class: 'dy-stage'});
  figure.append(stage);
  canvas(stage, (svg, w) => draw(svg, w));
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 13);
  const ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', hot = 'var(--sd-orange)', cool = 'var(--sd-blue)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const wide = W >= 600;
  const path = DYN.path, stages = DYN.stages;
  const labW = wide ? 196 : 26, gap = 18, stW = wide ? 150 : Math.min(150, W * .36);
  const px0 = labW + 8, px1 = W - stW - gap - 4, sx0 = W - stW, sx1 = W - 6;
  const rowH = wide ? 62 : 84, top = 30;
  const X = i => px0 + (i + .5) * (px1 - px0) / path.length;
  const SX = i => sx0 + (i + .5) * (sx1 - sx0) / stages.length;
  // column heads
  sans(px0, 12, wide ? 'the adapter, scaled at load' : 'adapter scale', {color: ink, weight: 600});
  sans(sx0, 12, wide ? 'published checkpoints' : 'checkpoints', {color: ink, weight: 600});
  // the band where the circuit forms
  const [b0, b1] = DYN.band;
  const bx0 = X(b0) - (px1 - px0) / path.length / 2, bx1 = X(b1) + (px1 - px0) / path.length / 2;
  sk.box(bx0, top - 6, bx1 - bx0, ROWS.length * rowH + 4, {fill: 'var(--sd-orange-soft)', stroke: 'none', r: 4, rough: 0, seed: 2});
  ROWS.forEach((R, ri) => {
    const y0 = top + ri * rowH, h = rowH - (wide ? 22 : 40), yb = y0 + h + (wide ? 4 : 22);
    const Y = v => yb - (Math.max(R.lo, Math.min(R.hi, v)) - R.lo) / (R.hi - R.lo) * h;
    if (wide) { sk.text(0, y0 + 10, R.name, {hand: false, size: 11.5, color: ink, weight: 600}); sans(0, y0 + 25, R.sub, {size: 10}); }
    else { sk.text(px0, y0 + 8, R.name, {hand: false, size: 11, color: ink, weight: 600}); }
    [px0, sx0].forEach((x0, k) => {
      const x1 = k ? sx1 : px1;
      sk.line(x0, yb, x1, yb, {stroke: 'var(--sd-line)', width: 1, rough: 0, seed: 10 + ri * 2 + k});
      sk.line(x0, Y(R.hi), x1, Y(R.hi), {stroke: 'var(--sd-line)', width: .6, rough: 0, dash: '2 4', seed: 30 + ri * 2 + k});
    });
    sans(px0 - 4, Y(R.hi), R.key === 'hub_share' ? `${Math.round(R.hi * 100)}%` : '100%', {anchor: 'end', size: 9});
    sans(px0 - 4, yb, '0', {anchor: 'end', size: 9});
    // the path, a line through the points
    const pts = path.map((p, i) => [X(i), Y(p[R.key])]);
    sk.poly(pts, {stroke: ink, width: 1.8, rough: .2, seed: 50 + ri});
    pts.forEach(([x, y], i) => sk.ellipse(x, y, 6, 6, {fill: i >= b0 && i <= b1 ? hot : ink, stroke: 'none', fillStyle: 'solid', rough: 0, seed: 70 + ri * 20 + i}));
    // the stages, dots
    stages.forEach((s, i) => {
      sk.ellipse(SX(i), Y(s[R.key]), 8, 8, {fill: cool, stroke: 'none', fillStyle: 'solid', rough: 0, seed: 200 + ri * 10 + i});
      if (i > 0) sk.line(SX(i - 1), Y(stages[i - 1][R.key]), SX(i), Y(s[R.key]), {stroke: cool, width: 1.2, rough: 0, seed: 260 + ri * 10 + i});
    });
  });
  // x labels
  const yl = top + ROWS.length * rowH + 2;
  path.forEach((p, i) => sans(X(i), yl, p.lambda === 0 ? '0' : String(p.lambda), {anchor: 'middle', size: 9.5}));
  stages.forEach((s, i) => sans(SX(i), yl, s.short, {anchor: 'middle', size: 9.5}));
  sans(px0, yl + 18, wide ? '× 0 is the plain base with the trained head, × 1 is as shipped' : '× 0 plain base, × 1 as shipped', {size: 10});
  if (wide) sans(sx0, yl + 18, 'in training order', {size: 10});
  return yl + 26;
}
