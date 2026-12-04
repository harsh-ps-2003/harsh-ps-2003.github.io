// Loop surgery, static. Left, the mechanism: a block of middle layers runs once to give y1 and again from there to give y2,
// and the next layer gets y1 + g (y2 - y1), with g on a slider (0 is the model as it was, 1 is two plain passes). Right,
// the accuracy change against g on long and short inputs for the two models swept. Data SURGERY.
import {el, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {SURGERY} from './loop-data.mjs';

const G = [-.5, 0, .25, .5, 1, 1.5];

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'loop surgery, one gate'}));
  const stage = el('div', {class: 'gt-stage'});
  figure.append(stage);
  canvas(stage, (svg, w) => draw(svg, w));
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 73);
  const wide = W >= 680, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', hot = 'var(--sd-orange)', good = 'var(--sd-blue)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const mono = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 12, color: ink, cls: 'sd-mono', ...o});
  let seed = 1;

  // ---------- top, the mechanism ----------
  const lw = wide ? Math.min(330, W * .44) : W - 4;
  const by = 62, bh = 40, bw = Math.min(118, (lw - 110) / 2);
  const rowW = 26 + bw + 36 + bw + 22, ox = 2 + Math.max(0, (lw - rowW) / 2);
  const x0 = ox + 6, b1 = ox + 26, d1 = b1 + bw + 18, b2 = d1 + 18, d2 = b2 + bw + 18;
  const block = (x, label, sub) => {
    sk.box(x, by - bh / 2, bw, bh, {fill: 'var(--sd-orange-soft)', stroke: hot, r: 9, width: 1.4, rough: .6, seed: 10 + seed++});
    sk.text(x + bw / 2, by - 5, label, {anchor: 'middle', size: 14});
    sans(x + bw / 2, by + 11, sub, {anchor: 'middle', size: 9.5});
  };
  const dot = (x, y, c = ink) => sk.ellipse(x, y, 8, 8, {fill: c, stroke: c, fillStyle: 'solid', rough: .3, seed: 30 + seed++});
  const step = (xa, xb) => sk.arrow(xa, by, xb, by, {stroke: ink, width: 1.2, head: 5, rough: .3, seed: 40 + seed++});
  dot(x0, by); mono(x0, by + 18, 'x', {anchor: 'middle', size: 12});
  step(x0 + 5, b1 - 2); block(b1, 'middle block', 'pass 1');
  step(b1 + bw + 1, d1 - 5); dot(d1, by, hot);
  step(d1 + 5, b2 - 2); block(b2, 'middle block', 'pass 2');
  step(b2 + bw + 1, d2 - 5); dot(d2, by, hot);
  mono(d1, by - 30, 'y₁', {anchor: 'middle', color: hot, size: 13});
  mono(d2, by - 30, 'y₂', {anchor: 'middle', color: hot, size: 13});
  sk.curve([[b1 + bw / 2, by - bh / 2 - 2], [(b1 + b2 + bw) / 2, by - bh / 2 - 24], [b2 + bw / 2, by - bh / 2 - 2]], {stroke: muted, width: 1.1, dash: '4 4', rough: .3, seed: 60});
  sans((b1 + b2 + bw) / 2, by - bh / 2 - 30, 'same weights', {anchor: 'middle'});

  // the mixer, fed by both outputs
  const my = by + 92, mw = 176, mx = Math.min((d1 + d2) / 2 - mw / 2, W - 78 - mw), mh = 36;
  sk.box(mx, my - mh / 2, mw, mh, {fill: 'var(--sd-card)', stroke: ink, r: 10, width: 1.4, rough: .6, seed: 70});
  mono(mx + mw / 2, my + 1, 'y₁ + g · (y₂ − y₁)', {anchor: 'middle', size: 13});
  sk.arrow(d1, by + 6, mx + mw * .3, my - mh / 2 - 3, {bend: 6, stroke: hot, width: 1.2, head: 5, rough: .4, seed: 71});
  sk.arrow(d2, by + 6, mx + mw * .74, my - mh / 2 - 3, {bend: -6, stroke: hot, width: 1.2, head: 5, rough: .4, seed: 72});
  const nx = Math.min(W - 6, mx + mw + 70);
  sk.arrow(mx + mw + 1, my, nx, my, {stroke: ink, width: 1.2, head: 5, rough: .3, seed: 73});
  sans(nx, my - 12, 'next layer', {anchor: 'end', color: ink});

  // the gate as a slider, with what its two marked values mean
  const sy = my + 54, sx0 = mx + 4, sx1 = mx + mw - 4, gx = g => sx0 + (g + .5) / 2 * (sx1 - sx0);
  sk.line(sx0, sy, sx1, sy, {stroke: ink, width: 1.6, rough: .4, seed: 80});
  for (const g of [-.5, 0, .5, 1, 1.5]) {
    sk.line(gx(g), sy - 5, gx(g), sy + 5, {stroke: ink, width: 1.1, rough: .2, seed: 81 + g * 4});
    sans(gx(g), sy + 16, g < 0 ? '−0.5' : String(g), {anchor: 'middle', color: ink, size: 10});
  }
  sk.ellipse(gx(1), sy, 13, 13, {fill: hot, stroke: hot, fillStyle: 'solid', rough: .3, seed: 90});
  mono(sx0 - 10, sy, 'g', {anchor: 'end', size: 13, weight: 700});
  sk.text(gx(0) + 8, sy + 44, 'the model as it was', {anchor: 'end', size: 13, color: muted});
  sk.arrow(gx(0) + 2, sy + 34, gx(0), sy + 24, {stroke: muted, width: 1, head: 4, rough: .3, seed: 91});
  sk.text(gx(1) - 8, sy + 44, 'two plain passes', {size: 13, color: muted});
  sk.arrow(gx(1) - 2, sy + 34, gx(1), sy + 24, {stroke: muted, width: 1, head: 4, rough: .3, seed: 92});
  const leftH = sy + 54;

  // ---------- right, the sweep ----------
  const px = wide ? 2 + lw + 52 : 34, pw = (wide ? W - px - 92 : W - px - 70), py = wide ? 20 : leftH + 64, ph = 210;
  const lo = -4, hi = 8, Y = v => py + (hi - v) / (hi - lo) * ph, X = g => px + (g + .5) / 2 * pw;
  if (!wide) sk.text(2, py - 38, 'what the gate does to accuracy', {size: 15});
  for (const v of [-4, 0, 4, 8]) {
    sk.line(px, Y(v), px + pw, Y(v), {stroke: v === 0 ? faint : 'var(--sd-line)', width: v === 0 ? 1.3 : 1, rough: .2, seed: 100 + v});
    sans(px - 8, Y(v), v > 0 ? `+${v}` : v < 0 ? `−${-v}` : '0', {anchor: 'end', size: 10});
  }
  for (const g of [-.5, 0, .5, 1, 1.5]) sans(X(g), py + ph + 14, g < 0 ? '−0.5' : String(g), {anchor: 'middle', size: 10});
  sans(px + pw / 2, py + ph + 30, 'g', {anchor: 'middle', color: ink, size: 11, weight: 700});
  if (wide) sans(px - 36, py - 8, 'accuracy change, points', {color: ink});
  else sans(px - 30, py - 16, 'accuracy change, points', {color: ink});

  const series = [];
  for (const [label, s] of Object.entries(SURGERY).filter(([l]) => l === '2B' || l === '4B')) for (const grp of ['long', 'short']) {
    const v = G.map(g => { if (g === 0) return 0; const r = s.settings[g === 1 ? 'g1.0' : `g${g}`]?.[grp]; return r ? (r.acc - r.acc0) * 100 : null; });
    series.push({label, grp, v});
  }
  series.forEach((s, i) => {
    const c = s.grp === 'long' ? good : hot, dash = s.label === '2B' ? undefined : '6 5';
    const p = G.map((g, j) => [X(g), Y(s.v[j])]).filter((_, j) => s.v[j] !== null);
    sk.poly(p, {stroke: c, width: 1.8, dash, rough: .5, seed: 200 + i});
    p.forEach(([x, y], j) => sk.ellipse(x, y, 6.5, 6.5, {fill: s.label === '2B' ? c : 'var(--sd-card)', stroke: c, fillStyle: 'solid', width: 1.2, rough: .3, seed: 220 + i * 10 + j}));
    const [ex, ey] = p[p.length - 1];
    if (s.label === '2B') sans(ex + 8, ey + (s.grp === 'long' ? 8 : 6), s.grp, {color: c, size: 10.5, weight: 600});
  });
  const neg = series.find(s => s.label === '2B' && s.grp === 'long');
  if (neg && neg.v[0] !== null) {
    const tx = X(.3), ty = Y(-2.9);
    sk.text(tx, ty, 'turned the other way,', {size: 13, color: muted});
    sk.text(tx, ty + 16, 'long inputs lose', {size: 13, color: muted});
    sk.arrow(tx - 6, ty + 12, X(-.5) + 8, Y(neg.v[0]) + 1, {bend: -10, stroke: muted, width: 1, head: 5, rough: .3, seed: 95});
  }
  // which line is which design
  if (wide) sans(px, py + ph + 48, 'solid, code rows, loop added · dashed, answer tokens, loop added', {color: ink, size: 10.5});
  else { sans(2, py + ph + 48, 'solid, code rows, loop added', {color: ink, size: 10.5}); sans(2, py + ph + 62, 'dashed, answer tokens, loop added', {color: ink, size: 10.5}); }
  const rightH = py + ph + (wide ? 60 : 74);
  return Math.ceil(wide ? Math.max(leftH, rightH) : rightH);
}
