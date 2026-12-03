// kev's pointer head as built and as it runs, hand-drawn side by side. As built, a key per option end and a query from the
// last token. As it runs, the query is the same vector for every prompt, so the head collapses to one vector u applied to
// each option's end, and u read through the vocabulary is "yes". Static, numbers from READOUT.
import {el, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {READOUT as R} from './dm-data.mjs';

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'a pointer head is one vector'}));
  const stage = el('div', {class: 'dr-stage'});
  figure.append(stage);
  canvas(stage, (svg, w) => draw(svg, w));
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 19);
  const wide = W >= 600;
  const ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', hot = 'var(--sd-orange)', cool = 'var(--sd-blue)';
  const hand = (x, y, t, o = {}) => sk.text(x, y, t, {size: 13.5, ...o});
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const mono = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: ink, cls: 'sd-mono', ...o});
  let seed = 1;
  const box = (x, y, w, h, o = {}) => {
    const g = sk.box(x, y, w, h, {fill: o.fill ?? 'var(--sd-card)', stroke: o.stroke ?? ink, r: o.r ?? 7, rough: .7, width: o.width ?? 1.3, dash: o.dash, seed: 100 + seed++});
    if (o.opacity) g.setAttribute('opacity', o.opacity);
    return g;
  };
  const arrow = (x1, y1, x2, y2, c = ink, o = {}) => {
    const g = sk.arrow(x1, y1, x2, y2, {stroke: c, width: 1.25, head: 5.5, rough: .4, bend: o.bend ?? 0, seed: 300 + seed++});
    if (o.opacity) g.setAttribute('opacity', o.opacity);
  };

  const gap = wide ? 54 : 0, pw = wide ? (W - gap) / 2 : W - 2;
  const panel = (x0, y0, built) => {
    hand(x0, y0 + 12, built ? 'as built' : 'as it runs', {size: 17, color: built ? ink : cool});
    sans(x0, y0 + 32, built ? 'a key at each option’s end, a query from the last token' : 'the query never changes, so the head is one vector u', {color: ink});
    const bw = (pw - 3 * 8) / 4, yS = y0 + 50, yD = yS + 52, yK = yD + 58, yH = yK + 60;
    // softmax and the dot product
    box(x0 + pw * .12, yS, pw * .76, 28); hand(x0 + pw / 2, yS + 15, 'softmax over the options', {anchor: 'middle', size: 13});
    arrow(x0 + pw / 2, yD, x0 + pw / 2, yS + 30);
    box(x0, yD, pw, 32, {stroke: built ? ink : cool, fill: built ? 'var(--sd-card)' : 'var(--sd-blue-soft)'});
    hand(x0 + pw / 2, yD + 17, built ? 'logitₖ = q · kₖ / (16 T)' : 'logitₖ = u · h(endₖ) + c', {anchor: 'middle', size: 13.5, color: built ? ink : cool});
    // the residual stream at the option ends and at the last token
    const xs = [0, 1, 2, 3].map(i => x0 + i * (bw + 8));
    ['end A', 'end B', 'end C'].forEach((t, i) => { box(xs[i], yH, bw, 28, {stroke: hot, fill: 'var(--sd-orange-soft)'}); mono(xs[i] + bw / 2, yH + 15, t, {anchor: 'middle', color: hot}); });
    box(xs[3], yH, bw, 28, {stroke: cool, fill: 'var(--sd-blue-soft)', opacity: built ? undefined : '.35'});
    mono(xs[3] + bw / 2, yH + 15, 'last', {anchor: 'middle', color: cool}).setAttribute('opacity', built ? '1' : '.4');
    sans(x0, yH + 44, 'the last layer’s state at each option’s end, and at the last token', {size: 9.5});
    if (built) {
      ['k_A', 'k_B', 'k_C'].forEach((t, i) => {
        box(xs[i] + bw * .18, yK, bw * .64, 26, {stroke: hot});
        mono(xs[i] + bw / 2, yK + 14, t, {anchor: 'middle', color: hot});
        arrow(xs[i] + bw / 2, yH, xs[i] + bw / 2, yK + 28, hot);
        sans(xs[i] + bw / 2 + 5, yH - 16, 'W_k', {size: 9});
        arrow(xs[i] + bw / 2, yK, x0 + pw * (.2 + i * .15), yD + 34, hot);
      });
      box(xs[3] + bw * .18, yK, bw * .64, 26, {stroke: cool});
      mono(xs[3] + bw / 2, yK + 14, 'q', {anchor: 'middle', color: cool});
      arrow(xs[3] + bw / 2, yH, xs[3] + bw / 2, yK + 28, cool);
      sans(xs[3] + bw / 2 + 5, yH - 16, 'W_q', {size: 9});
      arrow(xs[3] + bw / 2, yK, x0 + pw * .82, yD + 34, cool);
    } else {
      ['A', 'B', 'C'].forEach((t, i) => arrow(xs[i] + bw / 2, yH, x0 + pw * (.2 + i * .15), yD + 34, hot));
      // the query, faded and crossed, folded into u
      const qx = xs[3] + bw / 2;
      sk.line(qx - 12, yH + 4, qx + 12, yH + 24, {stroke: faint, width: 1.4, rough: .3, seed: 900});
      box(xs[3] - 6, yK - 2, bw + 12, 44, {stroke: cool, fill: 'var(--sd-card)', r: 10});
      mono(qx, yK + 12, 'u = W_kᵀ q̄', {anchor: 'middle', color: cool, size: 10});
      mono(qx, yK + 28, '/ (16 T)', {anchor: 'middle', color: cool, size: 10});
      arrow(qx, yK - 2, x0 + pw * .82, yD + 34, cool);
    }
    if (!built) {
      sans(x0, yH + 62, `query cosine to its mean ≥ ${R.query_cos_min}, ${R.query_n} decisions`, {color: ink, size: 10});
      sans(x0, yH + 76, `mean query swapped in, ${Math.round(R.query_agree * R.query_n)} of ${R.query_n} answers stay`, {color: ink, size: 10});
      return yH + 82;
    }
    return yH + 52;
  };
  const yA = 0, bA = panel(0, yA, true);
  const xB = wide ? pw + gap : 0, yB = wide ? 0 : bA + 26;
  const bB = panel(xB, yB, false);
  if (wide) {
    const ym = 150;
    sk.arrow(pw + 8, ym, pw + gap - 8, ym, {stroke: cool, width: 1.6, head: 7, rough: .5, seed: 950});
  }
  // u read through the vocabulary
  let y = Math.max(bA, bB) + 22;
  hand(0, y, 'u, read through the base model’s vocabulary', {size: 15, color: ink});
  sans(0, y + 18, '248,320 tokens, ␣ marks a leading space', {size: 9.5});
  y += 34;
  const chips = (list, c, fill, label) => {
    let x = 0;
    sans(x, y + 11, label, {color: c, weight: 600, size: 10});
    x += 50;
    list.slice(0, wide ? 12 : 8).forEach((t, i) => {
      const s = t.replace(/^ /, '␣'), w = Math.max(28, s.length * 7.2 + 14);
      if (x + w > W) return;
      sk.box(x, y, w, 22, {fill, stroke: c, r: 11, rough: .4, width: 1, seed: 980 + seed++});
      mono(x + w / 2, y + 12, s, {anchor: 'middle', size: 10.5, color: ink});
      x += w + 6;
    });
    y += 30;
  };
  chips(R.reads_as, cool, 'var(--sd-blue-soft)', 'top');
  chips(R.opposite, hot, 'var(--sd-orange-soft)', 'bottom');
  return y + 2;
}
