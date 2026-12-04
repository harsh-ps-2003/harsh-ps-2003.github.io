// What each option's closing token would say next, read with the base model's LM head. kev-4b on the review from the
// top of the post. Each option's ⟩ is taken after one layer, put through Qwen3.5-4B-Base's final norm and LM head (a
// pointer-head model never calls one), and its three likeliest next words are shown with their share of the guess,
// spellings like " yes" and "Yes" added together, only the closing token's own <|box_end|> marker skipped, so <think>
// shows where it takes over near the top. The little bars in the middle are 12 real dimensions of that normalised
// hidden vector. One pipe per option, read left to right, one shared LM head. A layer track under the rows (scrub.mjs) rests on layer 27 and sweeps up to it once on first view, only the
// track itself follows the pointer. Data YESLENS (yesprobs.py), real model output.
import {el, sv, attrs, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {scrubber} from './scrub.mjs';
import {YESLENS as Y} from './dm-data.mjs';

const L = Y.layers, K = Y.options.length, PICK = Y.p.indexOf(Math.max(...Y.p)), PARK = 26;
const GLOSS = {'是的': 'yes', '否': 'no', '绝无': 'none at all', '无关': 'unrelated', '没有': 'none', '无明显': 'nothing clear',
  '没有任何': 'none at all', '没有丝毫': 'not a bit', '而且是': 'and it is', '証拠': 'evidence', '的': 'of', 'keine': 'none', 'nessuna': 'none'};
const YES = /^(yes|yeah|yep|是的|是啊|true)$/, NO = /^([._]?no|nope|none|neither|否|绝无|无关|没有|无明显|没有任何|keine|nessuna|nowhere)$/;
const kind = w => YES.test(w) ? 'yes' : NO.test(w) ? 'no' : 'junk';
const pct = p => p < .005 ? '<1%' : `${Math.round(p * 100)}%`;
const word = (l, k, i) => Y.top[l][k][i] ?? ['', 0];
// how sure the pick is of "yes" at each layer, for the track
const YESP = Array.from({length: L}, (_, l) => (Y.top[l][PICK].find(([w]) => w === 'yes') ?? [0, 0])[1]);
const YMAX = Math.max(...YESP);

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'ask each option’s closing token for its next word'}));
  const stage = el('div', {class: 'ys-stage'});
  figure.append(stage);
  let paint = () => {};
  const sc = scrubber(figure, {
    count: L, park: PARK, from: 0, ms: 2600,
    onMove: l => paint(l),
    describe: l => `layer ${l + 1}: ` + Y.options.map((o, k) => `${o} says “${word(l, k, 0)[0]}” ${pct(word(l, k, 0)[1])}`).join(', '),
  });
  const view = canvas(stage, (svg, w) => draw(svg, w, sc, fn => { paint = fn; }));
  view.svg.setAttribute('aria-label', 'Each option’s closing token, taken after one layer, goes through the base model’s LM head, '
    + 'which gives its likeliest next words. At layer 27 the pick, positive, says yes about 64%, negative and mixed say nope. '
    + 'Low layers give junk words. Use the left and right arrow keys to change the layer.');
  figure.append(el('div', {class: 'sd-foot'}, el('span', {class: 'sd-note',
    text: `the causal pointer-head model on the review at the top of the post, read with ${Y.base}’s final norm and LM head. Spellings like “ yes” and “Yes” are added together`})));
}

function draw(svg, W, sc, setPaint) {
  svg.replaceChildren();
  const sk = sketch(svg, 43);
  const ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', hot = 'var(--sd-orange)', cool = 'var(--sd-blue)';
  const narrow = W < 560;
  const hand = (x, y, t, o = {}) => sk.text(x, y, t, {size: narrow ? 12 : 14, ...o});
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: narrow ? 9.5 : 10.5, color: muted, ...o});
  let seed = 1;
  const box = (x, y, w, h, o = {}) => sk.box(x, y, w, h, {r: o.r ?? 8, rough: .6, width: o.width ?? 1.2, fill: o.fill ?? 'var(--sd-card)', stroke: o.stroke ?? ink, seed: 100 + seed++});
  const arrow = (x1, y, x2) => sk.arrow(x1, y, x2, y, {stroke: muted, width: 1.2, head: 5.5, rough: .4, seed: 300 + seed++});
  const text = (x, y, cls, o = {}) => { const t = sv('text', {x, y, class: cls, 'dominant-baseline': 'middle', ...o}); svg.append(t); return t; };

  // ---------- columns: option ⟩, its hidden vector, the LM head, the next words ----------
  const gap = narrow ? 12 : 22, chipW = narrow ? 86 : 124;
  const nb = narrow ? 8 : 12, bw = narrow ? 3.4 : 5.5, bg = narrow ? 1.2 : 1.6;
  const vx = chipW + gap, vw = nb * bw + (nb - 1) * bg + 12;
  const hx = vx + vw + gap, hw = narrow ? 58 : 104;
  const dx = hx + hw + gap, wordW = narrow ? 54 : 100, pctW = narrow ? 30 : 36;
  const bx = dx + wordW, bmax = W - pctW - bx;
  const rowGap = narrow ? 64 : 70, ry = k => 52 + k * rowGap;

  // column heads
  sans(0, 10, narrow ? 'options' : 'options, each ending in its ⟩');
  const vhead = sans(vx, 10, '');
  sans(dx, 10, narrow ? 'top 3 next words' : 'top 3 next words, of ~250k');

  // the shared LM head, one box across all three rows
  const hy0 = ry(0) - 28, hy1 = ry(K - 1) + 28;
  box(hx, hy0, hw, hy1 - hy0, {stroke: cool, width: 1.6, fill: 'var(--sd-blue-soft)', r: 10});
  const hm = (hy0 + hy1) / 2;
  hand(hx + hw / 2, hm - 8, 'LM head', {anchor: 'middle', color: cool, size: narrow ? 13 : 18});
  if (narrow) { sans(hx + hw / 2, hm + 10, 'Qwen3.5', {anchor: 'middle', size: 8.5}); sans(hx + hw / 2, hm + 21, '4B-Base', {anchor: 'middle', size: 8.5}); }
  else sans(hx + hw / 2, hm + 14, 'of Qwen3.5-4B-Base', {anchor: 'middle', size: 10});

  const rows = Y.options.map((o, k) => {
    const y = ry(k), pick = k === PICK;
    // the option and its closing token
    box(0, y - 15, chipW, 30, {stroke: pick ? hot : muted, r: 7});
    hand(9, y + 1, o, {color: pick ? hot : ink, size: narrow ? 11.5 : 13.5});
    sk.box(chipW - 24, y - 10, 18, 20, {r: 4, rough: .4, width: 1, fill: pick ? hot : ink, stroke: pick ? hot : ink, seed: 200 + k});
    text(chipW - 15, y + 1, 'ys-tok', {'text-anchor': 'middle', text: '⟩'}).textContent = '⟩';
    if (pick) sans(1, y + 27, 'the model’s pick', {color: hot, size: narrow ? 9 : 10});
    arrow(chipW + 3, y, vx - 3);
    // its hidden vector after the chosen layer, 12 real dimensions
    box(vx, y - 17, vw, 34, {stroke: 'var(--sd-line)', r: 6, width: 1});
    svg.append(sv('line', {x1: vx + 5, x2: vx + vw - 5, y1: y, y2: y, class: 'ys-mid'}));
    const bars = Array.from({length: nb}, (_, i) => {
      const r = sv('rect', {x: vx + 6 + i * (bw + bg), y: y - 12, width: bw, height: 12, rx: 1, class: 'ys-vbar'});
      svg.append(r);
      return r;
    });
    arrow(vx + vw + 3, y, hx - 3);
    arrow(hx + hw + 3, y, dx - 6);
    // the three likeliest next words, with their share of the guess
    const lines = [0, 1, 2].map(i => {
      const ly = y + (i - 1) * (narrow ? 15 : 16), th = i ? 5 : 8;
      svg.append(sv('rect', {x: bx, y: ly - th / 2, width: bmax, height: th, rx: th / 2, class: 'ys-track'}));
      const bar = sv('rect', {x: bx, y: ly - th / 2, width: bmax, height: th, rx: th / 2});
      svg.append(bar);
      return {bar, w: text(dx, ly + .5, ''), g: text(dx, ly + .5, 'ys-gloss'), p: text(W, ly + .5, 'ys-pct', {'text-anchor': 'end'})};
    });
    return {bars, lines};
  });

  // ---------- the layer track ----------
  const ty = hy1 + 36, tx0 = narrow ? 0 : 54, tx1 = W - 2, cw = (tx1 - tx0) / L, th = 14;
  if (!narrow) sans(0, ty + th / 2, 'layer', {color: ink});
  for (let l = 0; l < L; l++) {
    svg.append(sv('rect', {x: tx0 + l * cw + 1, y: ty, width: cw - 2, height: th, rx: 2, class: 'ys-cellbox'}));
    if (YESP[l] > .005) svg.append(sv('rect', {x: tx0 + l * cw + 1, y: ty, width: cw - 2, height: th, rx: 2, class: 'ys-cell',
      style: `opacity:${(.15 + .85 * YESP[l] / YMAX).toFixed(3)}`}));
  }
  [1, 8, 16, 24, 32].forEach(n => sans(tx0 + (n - .5) * cw, ty + th + 11, String(n), {anchor: 'middle', size: 9, color: faint}));
  const handle = sv('g', {class: 'ys-handle'});
  handle.append(sv('rect', {x: tx0 - 1, y: ty - 3, width: cw + 2, height: th + 6, rx: 3, class: 'ys-handbox'}));
  const hl = sv('text', {x: tx0 + cw / 2, y: ty - 10, 'text-anchor': 'middle', class: 'ys-handlbl'});
  handle.append(hl);
  svg.append(handle);
  const fy = ty + th + 28;
  sans(tx0, fy, narrow ? 'drag along the layers' : 'drag along the layers, or use ← →', {color: faint, size: narrow ? 9 : 10});
  svg.append(sv('rect', {x: W - (narrow ? 118 : 158), y: fy - 5, width: 10, height: 10, rx: 2, class: 'ys-cell'}));
  sans(W - (narrow ? 104 : 144), fy, narrow ? 'how sure the pick is' : 'how sure the pick is of “yes”', {size: narrow ? 9 : 10});

  setPaint(l => {
    vhead.textContent = narrow ? `after layer ${l + 1}` : `its hidden vector after layer ${l + 1}`;
    attrs(handle, {style: `transform: translateX(${(l * cw).toFixed(2)}px)`});
    hl.textContent = narrow ? String(l + 1) : `layer ${l + 1}`;
    rows.forEach(({bars, lines}, k) => {
      bars.forEach((r, i) => r.style.transform = `scaleY(${Y.vec[l][k][i]})`);
      lines.forEach((ln, i) => {
        let [w, p] = word(l, k, i); const kd = kind(w), g = GLOSS[w], max = narrow ? 6 : 9;
        if (w.length > max) w = w.slice(0, max - 1) + '…';
        attrs(ln.w, {class: `ys-w is-${kd}${i ? '' : ' is-top'}`});
        ln.w.textContent = w;
        const room = wordW - 6 - ln.w.getComputedTextLength();
        ln.g.textContent = g ? `(${g})` : '';
        if (g) { attrs(ln.g, {x: dx + ln.w.getComputedTextLength() + 4}); if (ln.g.getComputedTextLength() + 4 > room) ln.g.textContent = ''; }
        attrs(ln.bar, {class: `ys-bar is-${kd}`});
        ln.bar.style.transform = `scaleX(${p.toFixed(4)})`;
        ln.p.textContent = pct(p);
      });
    });
  });
  sc.attach(svg, {x0: tx0, x1: tx1, y0: ty - 18, y1: ty + th + 16, xOf: l => tx0 + (l + .5) * cw});
  return fy + 10;
}
