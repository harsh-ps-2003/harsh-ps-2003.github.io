// A looped decision model, the one animated figure of the loop section. GLiDE-9B's 32 layers as a row of bars, the two
// middle blocks (12-17 and 18-23) boxed. A dot carries the prompt along the row, runs each boxed block twice with the same
// weights (looping back over the box), and reaches the readout after 44 layer runs, which a counter counts. Plays while in
// view, rests a moment and repeats; reduced motion shows the finished pass.
import {el, sv, attrs, canvas, reduced, ease} from './viz-core.mjs';
import {sketch} from './sketch.mjs';

const RUNS = [];
for (let l = 0; l < 12; l++) RUNS.push({l, pass: 0});
for (const [a, b] of [[12, 17], [18, 23]]) for (const pass of [1, 2]) for (let l = a; l <= b; l++) RUNS.push({l, pass});
for (let l = 24; l < 32; l++) RUNS.push({l, pass: 0});

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'one pass of a looped decision model'}));
  const stage = el('div', {class: 'dl-stage'});
  figure.append(stage);
  const a = {P: null, raf: 0, on: false};
  const c = canvas(stage, (svg, w) => { const h = draw(svg, w, a); frame(a, reduced.matches ? Infinity : 0); return h; });
  new IntersectionObserver(e => { a.on = e[0].isIntersecting; a.on ? start(a) : stop(a); }, {threshold: .3}).observe(stage);
  reduced.addEventListener?.('change', () => { stop(a); c.redraw(); if (a.on) start(a); });
}

// ---------- the timeline: every run gets a slot, going back over a box takes longer ----------
const STEP = 110, BACK = 520, TAIL = 450, REST = 1600;
function timeline() {
  const t = [0];
  RUNS.forEach((r, i) => { if (i) t.push(t[i - 1] + (r.l < RUNS[i - 1].l ? BACK : STEP)); });
  return {t, end: t[t.length - 1] + TAIL, cycle: t[t.length - 1] + TAIL + REST};
}
const TL = timeline();

function start(a) {
  if (reduced.matches || a.raf) return;
  const t0 = performance.now();
  const tick = now => { frame(a, (now - t0) % TL.cycle); a.raf = requestAnimationFrame(tick); };
  a.raf = requestAnimationFrame(tick);
}
function stop(a) { cancelAnimationFrame(a.raf); a.raf = 0; }

// the scene at time ms into the cycle
function frame(a, ms) {
  const P = a.P; if (!P) return;
  const done = ms >= TL.end;
  let i = 0;
  while (i + 1 < RUNS.length && TL.t[i + 1] <= ms) i++;
  const n = done ? RUNS.length : i + 1;
  // dot position
  let x, y = P.cy;
  if (done || ms >= TL.t[RUNS.length - 1]) {
    const u = Math.min(1, (ms - TL.t[RUNS.length - 1]) / TAIL);
    x = P.cx(31) + u * P.exit; P.dot.style.opacity = done ? 0 : 1;
  } else {
    const r0 = RUNS[i], r1 = RUNS[i + 1], dt = TL.t[i + 1] - TL.t[i], u = (ms - TL.t[i]) / dt;
    const back = r1.l < r0.l, e = back ? ease.inOut(u) : u;
    x = P.cx(r0.l) + (P.cx(r1.l) - P.cx(r0.l)) * e;
    if (back) y = P.cy - Math.sin(Math.PI * e) * P.arc;
    P.dot.style.opacity = 1;
  }
  attrs(P.dot, {cx: x, cy: y});
  // bars lit by how many times they've run, the counter, the pass label, the readout once it's reached
  const seen = new Array(32).fill(0);
  for (let k = 0; k < n; k++) seen[RUNS[k].l]++;
  P.lit.forEach((f, l) => { f.style.opacity = seen[l] === 0 ? 0 : seen[l] === 1 ? .28 : .62; });
  attrs(P.count, {text: String(n)});
  const cur = RUNS[n - 1];
  attrs(P.passT, {text: !done && cur.pass ? `pass ${cur.pass}` : ''});
  const f = done ? 1 : Math.max(0, (ms - TL.t[RUNS.length - 1]) / TAIL);
  P.opts.forEach((r, j) => attrs(r, {width: f * [44, 9, 5][j]}));
}

// ---------- drawing, once per width ----------
function draw(svg, W, a) {
  svg.replaceChildren();
  const sk = sketch(svg, 41);
  const wide = W >= 560, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', hot = 'var(--sd-orange)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const P = {};
  const by = wide ? 104 : 112, bh = wide ? 64 : 58;
  const x0 = wide ? 112 : 4, x1 = wide ? W - 112 : W - 4, gap = wide ? 3.2 : 2.2;
  const bw = (x1 - x0 - 31 * gap) / 32, bx = l => x0 + l * (bw + gap);
  P.cx = l => bx(l) + bw / 2; P.cy = by; P.arc = bh / 2 + 26; P.exit = wide ? 70 : 16;

  // the prompt and the readout
  P.opts = [];
  if (wide) {
    sk.box(4, by - 44, 80, 88, {fill: 'var(--sd-card)', stroke: ink, r: 8, width: 1.2, rough: .6, seed: 11});
    ['state', 'question', 'options', 'answer slot'].forEach((t, i) => sans(14, by - 26 + i * 18, t, {size: 9.5, color: i === 3 ? hot : muted}));
    sk.text(44, by + 62, 'the prompt', {anchor: 'middle', size: 13});
    sk.arrow(88, by, x0 - 6, by, {stroke: ink, width: 1.1, head: 5, rough: .3, seed: 12});
    sk.arrow(x1 + 6, by, W - 86, by, {stroke: ink, width: 1.1, head: 5, rough: .3, seed: 13});
    sk.box(W - 82, by - 44, 78, 88, {fill: 'var(--sd-card)', stroke: ink, r: 8, width: 1.2, rough: .6, seed: 14});
    ['A', 'B', 'C'].forEach((t, i) => {
      sk.text(W - 70, by - 22 + i * 22, t, {size: 13});
      const r = sv('rect', {x: W - 56, y: by - 28 + i * 22, height: 11, rx: 3, width: 0, style: `fill:${i ? faint : hot}`});
      svg.append(r); P.opts.push(r);
    });
    sk.text(W - 43, by + 62, 'readout', {anchor: 'middle', size: 13});
  } else {
    sans(x0, by - bh / 2 - 48, 'the prompt →', {color: ink});
    sans(x1, by - bh / 2 - 48, '→ readout', {anchor: 'end', color: ink});
  }
  // the layers, an outline each and a fill that lights up as it runs
  P.lit = [];
  for (let l = 0; l < 32; l++) {
    sk.box(bx(l), by - bh / 2, bw, bh, {fill: 'var(--sd-card)', stroke: faint, r: 2, width: .9, rough: .35, seed: 100 + l});
    const f = sv('rect', {x: bx(l) + 1, y: by - bh / 2 + 1, width: Math.max(1, bw - 2), height: bh - 2, rx: 2, style: `fill:${hot};opacity:0`});
    svg.append(f); P.lit.push(f);
  }
  sans(P.cx(0), by + bh / 2 + 14, 'layer 0', {anchor: 'start', size: 9.5});
  sans(P.cx(31), by + bh / 2 + 14, '31', {anchor: 'end', size: 9.5});
  // the two looped blocks
  for (const [lo, hi] of [[12, 17], [18, 23]]) {
    const xa = bx(lo) - 4, xb = bx(hi) + bw + 4, yt = by - bh / 2 - 8;
    sk.box(xa, yt, xb - xa, bh + 16, {fill: 'none', stroke: hot, r: 7, width: 1.5, rough: .5, seed: 200 + lo});
    sk.curve([[xb - 4, yt], [(xa + xb) / 2 + 8, yt - (wide ? 30 : 24)], [xa + 4, yt]], {stroke: hot, width: 1.4, rough: .4, seed: 210 + lo});
    sk.arrow(xa + 14, yt - 7, xa + 5, yt - 1, {stroke: hot, width: 1.4, head: 5, rough: .2, seed: 220 + lo});
    sans((xa + xb) / 2, by + bh / 2 + (wide ? 22 : 16), `${lo}–${hi}`, {anchor: 'middle', color: hot, size: 9.5, weight: 600});
  }
  sk.text((P.cx(12) + P.cx(23)) / 2, by - bh / 2 - (wide ? 46 : 40), 'same weights, run twice', {anchor: 'middle', size: wide ? 14 : 12.5, color: hot});
  P.passT = sk.text((P.cx(12) + P.cx(23)) / 2, by + bh / 2 + (wide ? 40 : 36), '', {anchor: 'middle', size: 13, color: hot});
  // the counter
  const cy = by + bh / 2 + (wide ? 62 : 70);
  sans(wide ? 4 : 4, cy - 2, '32 layers stored', {color: ink});
  sans(wide ? 4 : 4, cy + 14, 'each run goes half way to what the block outputs');
  sans(W - 4, cy - 14, 'layer runs', {anchor: 'end', color: ink});
  P.count = sk.text(W - 4, cy + 12, '0', {anchor: 'end', size: 30, weight: 700});
  P.dot = sv('circle', {r: 6, cx: P.cx(0), cy: by, style: `fill:${ink};stroke:var(--sd-card);stroke-width:1.5`});
  svg.append(P.dot);
  a.P = P;
  return cy + 34;
}
