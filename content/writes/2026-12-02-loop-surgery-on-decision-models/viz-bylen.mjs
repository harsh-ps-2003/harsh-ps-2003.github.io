// The damped loop by input length, static. Four length bands; per band a hatched bar for the accuracy change over every
// model's questions together, one small dot per model, and the answers fixed and broken under it. Data BYLEN.
import {el, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {BYLEN} from './loop-data.mjs';

const pts = x => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x * 100).toFixed(1)}`;
const k = n => n.toLocaleString('en-US');

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'the added loop, by input length'}));
  const stage = el('div', {class: 'bl-stage'});
  figure.append(stage);
  canvas(stage, (svg, w) => draw(svg, w));
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 31);
  const wide = W >= 600, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)';
  const good = 'var(--sd-blue)', bad = 'var(--sd-orange)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const B = BYLEN.bands, M = BYLEN.models;
  const lo = -2, hi = 14;
  const left = wide ? 54 : 34, right = wide ? 150 : 6, top = 34, ph = wide ? 230 : 210;
  const Y = v => top + (hi - v) / (hi - lo) * ph;
  const cw = (W - left - right) / B.length;

  // axis, zero line and a few gridlines
  for (const v of [-2, 0, 4, 8, 12]) {
    const y = Y(v);
    sk.line(left - 4, y, W - right, y, {stroke: v === 0 ? faint : 'var(--sd-line)', width: v === 0 ? 1.3 : 1, rough: .25, seed: 10 + v});
    sans(left - 8, y, v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0', {anchor: 'end', size: 10});
  }
  sans(left - (wide ? 44 : 30), 12, 'accuracy change, points', {color: ink});

  B.forEach((b, i) => {
    const cx = left + cw * (i + .5), bw = Math.min(64, cw * .46), v = b.d * 100, y0 = Y(0), y1 = Y(v);
    const c = v >= 0 ? good : bad;
    sk.box(cx - bw / 2, Math.min(y0, y1), bw, Math.max(3, Math.abs(y1 - y0)), {r: 3, fill: c, stroke: c, fillStyle: 'hachure', gap: 3.6, width: 1.1, rough: .7, seed: 40 + i});
    sk.text(cx, (v >= 0 ? y1 - 14 : y1 + 15), pts(b.d), {anchor: 'middle', size: 16, color: c, weight: 700});
    // one dot per model, spread so they don't sit on each other
    const ds = M.map(m => m.d[i] * 100).sort((a, b) => a - b);
    ds.forEach((d, j) => {
      const jx = cx + bw / 2 + 14 + (j % 2) * 9;
      sk.ellipse(jx, Y(d), 6.5, 6.5, {fill: 'var(--sd-card)', stroke: ink, fillStyle: 'solid', width: 1.1, rough: .4, seed: 60 + i * 10 + j});
    });
    // band name and the counts under the plot
    const name = b.hi ? `${b.lo ? (b.lo >= 1000 ? b.lo / 1000 + 'k' : b.lo) + '–' : 'under '}${b.hi >= 1000 ? b.hi / 1000 + 'k' : b.hi}` : `over ${b.lo / 1000}k`;
    const yb = top + ph + 20;
    sk.text(cx, yb, name, {anchor: 'middle', size: wide ? 15 : 13.5});
    sans(cx, yb + 19, `${b.fixed} fixed`, {anchor: 'middle', color: good, size: wide ? 10.5 : 9.5});
    sans(cx, yb + 33, `${b.broke} broken`, {anchor: 'middle', color: bad, size: wide ? 10.5 : 9.5});
    sans(cx, yb + 47, `${k(b.n)} runs`, {anchor: 'middle', color: faint, size: wide ? 10 : 9});
  });
  sans(left + (W - left - right) / 2, top + ph + 88, 'characters of input', {anchor: 'middle', color: ink});

  // the annotation, a curvy arrow onto the 2k-5k band's dots
  const ci = 2, cx2 = left + cw * (ci + .5) + Math.min(64, cw * .46) / 2 + 16, minD = Math.min(...M.map(m => m.d[ci] * 100));
  if (wide) {
    const ax = W - right + 8, ay = Y(12);
    ['every model', 'gains at', '2k to 5k chars'].forEach((t, i) => sk.text(ax, ay - 18 + i * 18, t, {size: 14.5}));
    sk.arrow(ax + 4, ay + 30, cx2 + 8, Y(minD) - 6, {bend: -30, stroke: ink, width: 1.3, head: 7, rough: .5, seed: 90});
    const sx = W - right + 14, sy = Y(-1.2);
    sk.text(sx, sy, 'one dot per model', {size: 13, color: muted});
    sk.arrow(sx - 4, sy, left + cw * 3.5 + Math.min(64, cw * .46) / 2 + 24, Y(M.map(m => m.d[3] * 100).sort((a, b) => a - b)[0]) + 2, {bend: 12, stroke: muted, width: 1.1, head: 6, rough: .4, seed: 91});
  } else {
    sk.text(left + cw * 2.5 - 40, Y(13.2), 'every model gains here', {size: 13, anchor: 'end'});
    sk.arrow(left + cw * 2.5 - 36, Y(13.2), cx2 - 2, Y(8), {bend: -16, stroke: ink, width: 1.2, head: 6, rough: .5, seed: 92});
  }
  return top + ph + 98;
}
