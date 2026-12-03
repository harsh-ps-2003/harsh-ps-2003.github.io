// The verdict through a looped pass, static. GLiDE-9B's 44 layer runs unrolled left to right, as a strip of cells under
// the plot (layers 0-11, 12-17 twice, 18-23 twice, 24-31). Above it, the head read after every run: the median probability
// it gives the model's final answer, over 230 decisions, for the looped pass, and for the same network without the loop
// drawn under the first run of each block. Data LENS.
import {el, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {LENS} from './loop-data.mjs';

// run index -> layer, and which pass of a looped block it is
const RUNS = [];
for (let l = 0; l < 12; l++) RUNS.push({l, pass: 0});
for (const [a, b] of [[12, 17], [18, 23]]) for (const pass of [1, 2]) for (let l = a; l <= b; l++) RUNS.push({l, pass});
for (let l = 24; l < 32; l++) RUNS.push({l, pass: 0});
const PLAIN_AT = l => RUNS.findIndex(r => r.l === l && r.pass < 2);       // where plain layer l sits in the unrolled pass

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'the verdict through a looped pass'}));
  const stage = el('div', {class: 'ln-stage'});
  figure.append(stage);
  canvas(stage, (svg, w) => draw(svg, w));
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 67);
  const wide = W >= 560, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', hot = 'var(--sd-orange)', good = 'var(--sd-blue)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const left = wide ? 40 : 30, right = 6, top = wide ? 58 : 76, ph = wide ? 160 : 150;
  const sw = (W - left - right) / RUNS.length, X = i => left + (i + .5) * sw, Y = p => top + (1 - p) * ph;
  let seed = 1;

  // axis
  for (const p of [0, .5, 1]) {
    sk.line(left - 4, Y(p), W - right, Y(p), {stroke: p === 0 ? faint : 'var(--sd-line)', width: 1, rough: .2, seed: 10 + p * 4});
    sans(left - 8, Y(p), p === .5 ? '0.5' : String(p), {anchor: 'end', size: 10});
  }
  sans(left - (wide ? 34 : 26), top - (wide ? 18 : 16), 'probability of the final answer, head read after each run', {color: ink, size: wide ? 10.5 : 9.5});

  // the strip of runs
  const sy = top + ph + 12, ch = 18;
  RUNS.forEach((r, i) => {
    const looped = r.pass > 0, again = r.pass === 2;
    sk.box(left + i * sw + .8, sy, sw - 1.6, ch, {fill: looped ? (again ? hot : 'var(--sd-orange-soft)') : 'var(--sd-card)', stroke: looped ? hot : faint,
      fillStyle: again ? 'hachure' : 'solid', gap: 2.6, r: 2, width: .9, rough: .35, seed: 100 + i});
  });
  sk.box(left + 20 * 0 + PLAIN_AT(20) * sw + .8 - 2, sy - 3, sw + 2.4, ch + 6, {fill: 'none', stroke: good, r: 3, width: 1.6, rough: .3, seed: 160});
  // group labels under the strip
  const groups = [[0, 11, 'layers 0–11'], [12, 17, '12–17'], [18, 23, '12–17', 'again'], [24, 29, '18–23'], [30, 35, '18–23', 'again'], [36, 43, '24–31']];
  groups.forEach(([a, b, t, t2], j) => {
    const gx = (X(a) + X(b)) / 2, ly = sy + ch + 14;
    sk.line(X(a) - sw / 2 + 2, sy + ch + 4, X(b) + sw / 2 - 2, sy + ch + 4, {stroke: faint, width: 1, rough: .2, seed: 170 + j});
    sans(gx, ly, t, {anchor: 'middle', color: t2 ? hot : (a >= 12 && b <= 35 ? hot : ink), size: wide ? 10.5 : 9.5, weight: 600});
    if (t2) sans(gx, ly + 13, t2, {anchor: 'middle', color: hot, size: wide ? 10.5 : 9.5});
  });

  // the plain network, under the first run of each block
  const plain = LENS.plain.p.map((p, l) => [X(PLAIN_AT(l)), Y(p)]);
  sk.poly(plain, {stroke: muted, width: 1.4, dash: '5 5', rough: .4, seed: 200});
  plain.forEach(([x, y], l) => sk.ellipse(x, y, 5.5, 5.5, {fill: 'var(--sd-card)', stroke: muted, fillStyle: 'solid', width: 1, rough: .3, seed: 210 + l}));
  // the looped pass
  const loop = LENS.shipped.p.map((p, i) => [X(i), Y(p)]);
  sk.poly(loop, {stroke: hot, width: 2, rough: .5, seed: 300});
  loop.forEach(([x, y], i) => sk.ellipse(x, y, 6, 6, {fill: hot, stroke: hot, fillStyle: 'solid', rough: .3, seed: 310 + i}));

  // notes
  const v = PLAIN_AT(20);
  const n1x = wide ? X(v) - 26 : X(v) - 14, n1y = wide ? top - 2 : top - 2;
  sk.text(n1x, n1y, wide ? 'the verdict shows up at layer 20, first run' : 'verdict at layer 20', {anchor: 'end', size: wide ? 14 : 12.5, color: good});
  sk.arrow(n1x + 4, n1y + 2, X(v) - 3, Y(LENS.shipped.p[v]) - 4, {bend: -14, stroke: good, width: 1.2, head: 5, rough: .3, seed: 400});
  const n2x = (X(18) + X(23)) / 2, n2y = Y(wide ? .62 : .8);
  sk.text(n2x, n2y, wide ? 'the second run' : '2nd run of', {anchor: 'middle', size: wide ? 13 : 12, color: muted});
  sk.text(n2x, n2y + 16, wide ? 'of 12–17 starts' : '12–17', {anchor: 'middle', size: wide ? 13 : 12, color: muted});
  sk.text(n2x, n2y + 32, 'nothing', {anchor: 'middle', size: wide ? 13 : 12, color: muted});
  sk.arrow(n2x, n2y + 40, n2x + 2, Y(LENS.shipped.p[20]) - 8, {stroke: muted, width: 1, head: 4, rough: .3, seed: 401});
  const n3x = (X(30) + X(35)) / 2 + (wide ? 8 : 4), n3y = Y(.62);
  sk.text(n3x, n3y, wide ? 'the second run' : '2nd run of', {anchor: 'middle', size: wide ? 13 : 12, color: muted});
  sk.text(n3x, n3y + 16, wide ? 'of 18–23 keeps it' : '18–23 keeps it', {anchor: 'middle', size: wide ? 13 : 12, color: muted});
  sk.arrow(n3x, n3y - 10, n3x + 2, Y(.97) + 8, {stroke: muted, width: 1, head: 4, rough: .3, seed: 402});

  // legend
  const ly = sy + ch + 48;
  sk.line(left, ly, left + 26, ly, {stroke: hot, width: 2, rough: .2, seed: 500});
  sans(left + 34, ly, 'with the loop, 44 runs', {color: ink});
  const lx2 = left + (wide ? 190 : 150);
  sk.line(lx2, ly, lx2 + 26, ly, {stroke: muted, width: 1.4, dash: '5 5', rough: .2, seed: 501});
  sans(lx2 + 34, ly, wide ? 'without it, each layer once' : 'without it', {color: ink});
  sans(left, ly + 18, `medians over ${LENS.n} decisions`, {size: 10});
  return ly + 26;
}
