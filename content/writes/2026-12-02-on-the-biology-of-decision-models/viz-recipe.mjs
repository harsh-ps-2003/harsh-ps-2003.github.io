// The recipe most open decision models share, one forward pass drawn stage by stage, left to right on a laptop and top to
// bottom on a phone. The opening review as a prompt, its 50 tokens, the Qwen3.5 backbone (32 layers, gated attention every
// fourth, Gated DeltaNet in between), the last layer's states with each option's last token and the answer slot marked,
// the four readouts, and one score per option before and after the softmax. Static. Token layout RECIPE, scores EXAMPLES[0].
import {el, sv, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {EXAMPLES, RECIPE as R} from './dm-data.mjs';

const EX = EXAMPLES[0];
const READOUTS = [
  ['pointer head', 'one vector, read', 'at each option’s end', 'hot'],
  ['code rows', 'a learned row per option,', 'at the answer slot', 'cool'],
  ['answer tokens', 'LM-head logits for A, B, C,', 'at the answer slot', 'cool'],
  ['decision head', 'a small head of its own', 'on the last states', 'muted'],
];

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'one decision, one forward pass'}));
  const stage = el('div', {class: 'dr-stage'});
  figure.append(stage);
  canvas(stage, (svg, w) => draw(svg, w));
}

const wrap = (s, max) => {
  const out = []; let line = '';
  for (const w of s.split(' ')) {
    if (line && (line + ' ' + w).length > max) { out.push(line); line = w; } else line = line ? `${line} ${w}` : w;
  }
  if (line) out.push(line);
  return out;
};
const kind = i => i === R.slot ? 'slot' : R.ends.includes(i) ? 'end' : i >= R.options ? 'opt' : i >= R.question ? 'q' : 'state';
const pct = p => p < .01 ? '<1%' : `${Math.round(p * 100)}%`;
const raw = v => (v > 0 ? '+' : '−') + Math.abs(v).toFixed(1);

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 41);
  const ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', line = 'var(--sd-line)';
  const hot = 'var(--sd-orange)', cool = 'var(--sd-blue)';
  const tone = {hot, cool, muted};
  const fill = {state: line, q: faint, opt: 'var(--sd-orange-soft)', end: hot, slot: cool};
  const hand = (x, y, t, o = {}) => sk.text(x, y, t, {size: 14, ...o});
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10, color: muted, ...o});
  const mono = (x, y, t, o = {}) => {
    const e = sk.text(x, y, t, {hand: false, size: 10.5, color: ink, ...o});
    e.style.fontFamily = 'var(--sd-mono)';
    return e;
  };
  const rect = (x, y, w, h, f, o = {}) => svg.append(sv('rect', {x, y, width: Math.max(0, w), height: Math.max(0, h), rx: o.rx ?? 1,
    style: `fill:${f}${o.stroke ? `;stroke:${o.stroke};stroke-width:${o.sw ?? .8}` : ''}`}));
  let seed = 1;
  const arrow = (x1, y1, x2, y2, o = {}) => sk.arrow(x1, y1, x2, y2, {stroke: o.stroke ?? ink, width: 1.3, head: 6, rough: .4, bend: o.bend, seed: 300 + seed++});
  const box = (x, y, w, h, o = {}) => sk.box(x, y, w, h, {fill: o.fill ?? 'var(--sd-card)', stroke: o.stroke ?? ink, r: o.r ?? 10, rough: o.rough ?? .6, width: o.width ?? 1.2, seed: 100 + seed++});
  const cell = (i, x, y, w, h) => rect(x, y, w, h, fill[kind(i)], kind(i) === 'opt' ? {stroke: hot, sw: .5} : {});

  // the prompt as the model sees it, option ends and the answer slot marked
  const card = (x, y, w) => {
    const lab = w >= 480 ? 82 : 76, tx = x + lab, max = Math.max(18, Math.floor((w - lab - 18) / 6.3));
    const rows = [];
    wrap(EX.text, max).forEach((t, i) => rows.push({label: i ? '' : 'state', t}));
    wrap(EX.question, max).forEach((t, i) => rows.push({label: i ? '' : 'question', t}));
    EX.options.forEach((o, i) => rows.push({label: i ? '' : 'options', t: `${o}: ${R.desc[i]}`, chip: hot}));
    rows.push({label: 'answer', t: '', chip: cool, note: 'the slot, the last token'});
    let yy = y + 20;
    const at = rows.map((r, i) => { if (i && r.label) yy += 6; const p = yy; yy += 17; return p; });
    const h = yy - y + 1;
    box(x, y, w, h, {stroke: line, r: 12, rough: .5});
    rows.forEach((r, i) => {
      if (r.label) hand(x + 12, at[i], r.label, {size: 13, color: muted});
      if (r.t) mono(tx, at[i], r.t);
      if (r.chip) {
        const cx = tx + (r.t ? r.t.length * 6.3 + 6 : 0);
        rect(cx, at[i] - 5, 9, 10, r.chip, {rx: 2});
        if (r.note) sans(cx + 16, at[i], r.note);
      }
    });
    return h;
  };
  // the backbone's 32 layers, gated attention every fourth
  const layers = (x, y, w, h, across) => {
    const n = R.layers, g = 2, s = (across ? w : h) / n;
    for (let i = 0; i < n; i++) {
      const f = (i + 1) % R.attnEvery === 0 ? muted : line;
      if (across) rect(x + i * s, y, s - g, h, f);
      else rect(x, y + h - (i + 1) * s + g, w, s - g, f);   // layer 1 at the bottom
    }
  };
  const readout = (x, y, w, h, [name, a, b, c]) => {
    box(x, y, w, h);
    hand(x + 10, y + 15, name, {size: 14});
    sans(x + 10, y + 32, a, {size: 9.8, color: ink});
    sans(x + 10, y + 45, b, {size: 9.8, color: tone[c], weight: c === 'muted' ? undefined : 600});
  };
  const scores = (x, y, w) => {
    const rc = x + w - 52, pc = x + w - 6;
    sans(rc, y, 'raw', {anchor: 'end', size: 9.5});
    sans(pc, y, 'softmax', {anchor: 'end', size: 9.5});
    EX.options.forEach((o, i) => {
      const yy = y + 26 + i * 30;
      if (i === 0) box(x, yy - 12, w, 24, {r: 8, rough: .5});
      mono(x + 10, yy, o, {size: 11});
      mono(rc, yy, raw(EX.full.raw[i]), {anchor: 'end'});
      mono(pc, yy, pct(EX.full.p[i]), {anchor: 'end', weight: i === 0 ? 700 : undefined});
    });
    return 26 + 2 * 30 + 12;
  };
  const yes = 'every option gets its own “yes?”';
  const run = 'one real run, a pointer-head model on Qwen3.5-4B';
  // legend by swatch, the two greys swap places between light and dark
  const legend = (x, y) => {
    [[line, 'Gated DeltaNet layer'], [muted, 'gated attention layer']].forEach(([f, t]) => {
      rect(x, y - 3.5, 14, 7, f); sans(x + 19, y, t, {size: 9.5}); x += 19 + t.length * 4.7 + 12;
    });
    return x;
  };
  const base = 'Qwen3.5 backbone';

  if (W >= 640) {
    // ---------- left to right ----------
    hand(0, 10, 'the prompt');
    const yc = 24, ch = card(0, yc, W);
    const rh = 5, H = R.n * rh, yh = yc + ch + 52, yb = yh + 44;
    const tx = 50, tw = 16, ar = 30, bx = tx + tw + ar, bw = 84, hx = bx + bw + ar, hw = 64;
    const rest = W - (hx + hw + 2 * ar), sw = Math.round(Math.min(180, Math.max(150, rest * .49))), rw = rest - sw;
    const head = (x, a, b) => { hand(x, b ? yh - 8 : yh, a, {anchor: 'middle'}); if (b) hand(x, yh + 9, b, {anchor: 'middle'}); };
    const rx = hx + hw + ar, sx = rx + rw + ar, mid = yb + H / 2;
    arrow(tx + tw / 2, yc + ch + 6, tx + tw / 2, yh - 22);
    // tokens
    head(tx + tw / 2, String(R.n), 'tokens');
    for (let i = 0; i < R.n; i++) cell(i, tx, yb + i * rh, tw, rh - 1);
    [['state', 0, R.question - 1], ['question', R.question, R.options - 1], ['options', R.options, R.slot - 1], ['slot', R.slot, R.slot]].forEach(([t, a, b], k) => {
      if (b > a) sk.line(tx - 4, yb + a * rh + 1, tx - 4, yb + (b + 1) * rh - 2, {stroke: faint, width: 1, rough: 0, seed: 50 + k});
      sans(tx - 8, yb + (a + b + 1) / 2 * rh, t, {anchor: 'end', size: 9.5});
    });
    arrow(tx + tw + 8, mid, bx - 8, mid);
    // backbone
    head(bx + bw / 2, 'Qwen3.5', 'backbone');
    box(bx, yb, bw, H, {r: 12});
    layers(bx + 12, yb + 12, bw - 24, H - 46, false);
    hand(bx + bw / 2, yb + H - 16, `${R.layers} layers`, {anchor: 'middle', size: 12.5});
    sans(bx + bw / 2, yb + H + 16, 'most decision models', {anchor: 'middle', size: 10});
    sans(bx + bw / 2, yb + H + 29, 'start from it', {anchor: 'middle', size: 10});
    arrow(bx + bw + 8, mid, hx - 8, mid);
    // the last layer's states
    head(hx + hw / 2, 'hidden', 'states');
    sk.line(hx, yb - 9, hx + hw, yb - 9, {stroke: muted, width: 1, rough: .2, seed: 61});
    [hx, hx + hw].forEach((x, k) => sk.line(x, yb - 13, x, yb - 5, {stroke: muted, width: 1, rough: 0, seed: 62 + k}));
    sans(hx + hw / 2, yb - 19, String(R.width), {anchor: 'middle', size: 9.5, color: ink});
    rect(hx, yb, hw, H, 'var(--sd-card)', {stroke: line, sw: 1, rx: 3});
    for (let x = hx + 6; x < hx + hw - 2; x += 6) rect(x, yb + 1, 1, H - 2, line, {rx: 0});
    for (let i = 0; i < R.n; i++) if (kind(i) === 'end' || kind(i) === 'slot') rect(hx + 1, yb + i * rh, hw - 2, rh - 1, fill[kind(i)]);
    arrow(hx + hw + 8, mid, rx - 8, mid);
    // readouts
    head(rx + rw / 2, 'readout');
    const gap = 8, bh = (H - 3 * gap) / 4;
    READOUTS.forEach((r, i) => readout(rx, yb + i * (bh + gap), rw, bh, r));
    arrow(rx + rw + 8, mid, sx - 8, mid);
    // scores
    head(sx + sw / 2, 'one score', 'per option');
    scores(sx, mid - 52, sw);
    // where the question gets asked
    const ay = yb + H + 22;
    hand(hx + 22, ay, yes, {size: 13.5, color: hot});
    hand(hx + 22, ay + 17, 'on its last token', {size: 13.5, color: hot});
    arrow(hx + 16, ay - 2, hx + hw * .45, yb + H + 3, {stroke: hot, bend: -8});
    const fy = ay + 46;
    sans(legend(0, fy), fy, `· ${run}`, {size: 9.5});
    return fy + 8;
  }

  // ---------- top to bottom ----------
  const step = 26;
  let y = 10;
  hand(0, y, 'the prompt');
  y += 14;
  y += card(0, y, W);
  const down = () => { arrow(W / 2, y + 6, W / 2, y + step - 2); y += step + 12; };
  down();
  // tokens across
  hand(0, y, `${R.n} tokens`);
  y += 16;
  const cw = W / R.n;
  for (let i = 0; i < R.n; i++) cell(i, i * cw, y, cw - 1, 18);
  y += 18;
  [['state', 0, R.question - 1], ['question', R.question, R.options - 1], ['options', R.options, R.slot - 1]].forEach(([t, a, b], k) => {
    sk.line(a * cw + 1, y + 5, (b + 1) * cw - 2, y + 5, {stroke: faint, width: 1, rough: 0, seed: 50 + k});
    sans((a + b + 1) / 2 * cw, y + 16, t, {anchor: 'middle', size: 9.5});
  });
  sans(W, y + 16, 'slot', {anchor: 'end', size: 9.5});
  y += 22;
  down();
  // backbone across
  hand(0, y, base);
  sans(W, y, `${R.layers} layers`, {anchor: 'end', color: ink});
  y += 14;
  box(0, y, W, 50, {r: 12});
  layers(12, y + 10, W - 24, 30, true);
  y += 50;
  sans(W / 2, y + 14, 'most decision models start from it', {anchor: 'middle'});
  y += 18;
  down();
  // states, one column per token
  hand(0, y, 'hidden states');
  sans(W, y, `${R.width} numbers per token`, {anchor: 'end', color: ink});
  y += 14;
  const hh = 56;
  rect(0, y, W, hh, 'var(--sd-card)', {stroke: line, sw: 1, rx: 3});
  for (let yy = y + 6; yy < y + hh - 2; yy += 6) rect(1, yy, W - 2, 1, line, {rx: 0});
  for (let i = 0; i < R.n; i++) if (kind(i) === 'end' || kind(i) === 'slot') rect(i * cw, y + 1, cw - 1, hh - 2, fill[kind(i)]);
  y += hh;
  const ax = R.ends[1] * cw + cw / 2;
  hand(0, y + 22, yes, {size: 13.5, color: hot});
  hand(0, y + 39, 'on its last token', {size: 13.5, color: hot});
  arrow(Math.min(ax - 30, 214), y + 20, ax, y + 4, {stroke: hot, bend: 10});
  y += 46;
  down();
  // readouts, two by two
  hand(0, y, 'readout');
  y += 14;
  const gx = 10, bw2 = (W - gx) / 2, bh2 = 58;
  READOUTS.forEach((r, i) => readout((i % 2) * (bw2 + gx), y + Math.floor(i / 2) * (bh2 + gx), bw2, bh2, r));
  y += 2 * bh2 + gx;
  down();
  hand(0, y, 'one score per option');
  y += 4;
  y += scores(0, y + 8, Math.min(W, 260)) + 10;
  legend(0, y + 12);
  sans(0, y + 28, run, {size: 9.5});
  return y + 34;
}
