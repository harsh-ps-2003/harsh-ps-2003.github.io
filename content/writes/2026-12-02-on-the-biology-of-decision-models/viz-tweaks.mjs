// How decision models differ, hand-drawn, one panel per design, each read bottom to top like a paper's model figure:
// the prompt as coloured tokens (state green, question purple, options orange and blue, the answer slot yellow), the
// backbone as a dashed box, then each step with a plain label on the left, ending in the option probabilities. The 3
// common builds come first. Model names only in faint print. Facts from each model's card, config, blog or serving
// code as ippon's adapters reimplement it (links in the prose). 2 columns, 1 on a phone. Static.
import {el, canvas, sv} from './viz-core.mjs';
import {sketch} from './sketch.mjs';

const PANELS = [
  {title: 'causal + pointer head', who: 'kev', common: true, draw: pointer, need: 324},
  {title: 'bidirectional + answer slot', who: 'pplx-decider · h2o · glide · elephant-1', common: true, draw: bidir, need: 300},
  {title: 'no DeltaNet', who: 'd1-2B', common: true, draw: noDeltaNet, need: 262},
  {title: 'options fetch, questions talk', who: 'clef', draw: clef, need: 296},
  {title: 'an encoder with eyes and ears', who: 'd1-omni-600M', draw: omni, need: 292},
  {title: 'many questions, one pass', who: 'd1-3B', draw: tree, need: 262},
  {title: 'questions first, saved', who: 'decider', draw: schemaFirst},
  {title: 'a different base', who: 'drex · glide-9b', draw: bases, full: true},
];

const KIND = {
  state: ['var(--tw-green)', 'var(--tw-green-soft)'],
  q: ['var(--tw-purple)', 'var(--tw-purple-soft)'],
  a: ['var(--sd-orange)', 'var(--sd-orange-soft)'],
  b: ['var(--sd-blue)', 'var(--sd-blue-soft)'],
  slot: ['var(--tw-yellow)', 'var(--tw-yellow-soft)'],
  grey: ['var(--sd-faint)', 'var(--sd-panel)'],
  plain: ['var(--sd-ink)', 'var(--sd-card)'],
};

const wrap = (s, maxW, fs) => {
  const lines = []; let cur = '';
  s.split(' ').forEach(w => { const t = cur ? cur + ' ' + w : w; if (t.length * fs * .56 > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
  if (cur) lines.push(cur);
  return lines;
};

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'how decision models differ'}));
  const stage = el('div', {class: 'tw-stage'});
  figure.append(stage);
  const view = canvas(stage, (svg, w) => draw(svg, w));
  view.svg.setAttribute('aria-label', 'How decision models differ, 8 designs drawn as the prompt going up through the model to one probability per option: ' + PANELS.map(p => p.title).join(', ') + '.');
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 83);
  const wide = W >= 600, gap = 16, cols = wide ? 2 : 1;
  const pw = (W - gap * (cols - 1)) / cols, ph = 392;
  let seed = 1;
  const c = {
    sk, ink: 'var(--sd-ink)', muted: 'var(--sd-muted)', faint: 'var(--sd-faint)', hot: 'var(--sd-orange)', cool: 'var(--sd-blue)',
    box(x, y, w, h, o = {}) { return sk.box(x, y, w, h, {fill: o.fill ?? 'var(--sd-card)', stroke: o.stroke ?? 'var(--sd-ink)', r: o.r ?? 6, rough: .6, width: o.width ?? 1.15, dash: o.dash, seed: 500 + seed++}); },
    arrow(x1, y1, x2, y2, o = {}) { return sk.arrow(x1, y1, x2, y2, {stroke: o.color ?? 'var(--sd-ink)', width: o.width ?? 1.1, head: 5, rough: .4, bend: o.bend ?? 0, dash: o.dash, seed: 900 + seed++}); },
    hand(x, y, t, o = {}) { return sk.text(x, y, t, {size: 12, ...o}); },
    sans(x, y, t, o = {}) { return sk.text(x, y, t, {hand: false, size: 9.5, color: 'var(--sd-muted)', ...o}); },
    rect(x, y, w, h, fill, o = {}) { svg.append(sv('rect', {x, y, width: Math.max(0, w), height: Math.max(0, h), rx: o.rx ?? 1.5, style: `fill:${fill}`, opacity: o.opacity ?? 1})); },
  };
  // the step's name, handwritten, right-aligned in the label column, centred on y
  c.label = (y, t) => {
    const lines = wrap(t, c.LW - 4, 11.5);
    lines.forEach((l, k) => c.hand(c.x0 + c.LW - 2, y + (k - (lines.length - 1) / 2) * 13.5, l, {anchor: 'end', size: 11.5, color: c.muted}));
  };
  // a row of coloured tokens, items [text, kind, units]. returns each chip's x, width and centre
  c.tokens = (x, y, w, items, h = 22) => {
    const g = 3, units = items.reduce((a, it) => a + (it[2] ?? 1), 0), unit = (w - g * (items.length - 1)) / units;
    let px = x;
    return items.map(([t, kind, u = 1]) => {
      const cw = unit * u, [stroke, fill] = KIND[kind];
      c.box(px, y, cw, h, {stroke, fill, r: 4});
      if (t) c.sans(px + cw / 2, y + h / 2 + .5, t, {anchor: 'middle', size: 9.5, color: 'var(--sd-ink)'});
      const r = {x: px, w: cw, cx: px + cw / 2};
      px += cw + g;
      return r;
    });
  };
  // the backbone, a dashed box with a name and a small line under it
  c.backbone = (x, y, w, h, name, sub) => {
    c.box(x, y, w, h, {dash: '5 4', stroke: 'var(--sd-muted)', fill: 'none', r: 8});
    c.hand(x + w / 2, y + (sub ? h / 2 - 6 : h / 2 + 1), name, {anchor: 'middle', size: 13});
    if (sub) c.sans(x + w / 2, y + h / 2 + 10, sub, {anchor: 'middle', size: 9.5});
  };
  // one probability per option, the red-boxed result at the top of every panel
  c.probs = (x, y, w, h, vals, names) => {
    c.box(x, y, w, h, {stroke: 'var(--tw-red)', fill: 'var(--sd-card)', width: 1.5, r: 4});
    const bw = Math.min(22, (w - 16) / vals.length - 6), base = y + h - (names ? 14 : 6), top = y + 8;
    vals.forEach((v, k) => {
      const bx = x + w / 2 - (vals.length * (bw + 6)) / 2 + k * (bw + 6) + 3;
      c.rect(bx, base - (base - top) * v, bw, (base - top) * v, 'var(--sd-ink)', {opacity: .75, rx: 1});
      if (names) c.sans(bx + bw / 2, base + 8, names[k], {anchor: 'middle', size: 8.5});
    });
  };
  c.up = (xs, y1, y2, color) => xs.forEach(xx => c.arrow(xx, y1, xx, y2, {color, width: .9}));

  PANELS.forEach((p, i) => {
    const x = (i % cols) * (pw + gap), y = Math.floor(i / cols) * (ph + gap);
    sk.box(x, y, pw, ph, {fill: 'var(--sd-card)', stroke: p.common ? 'var(--sd-blue)' : 'var(--sd-line)', r: 12, rough: .6, width: p.common ? 1.5 : 1.1, seed: 40 + i});
    c.hand(x + 14, y + 22, p.title, {size: 16});
    if (p.common) c.sans(x + pw - 12, y + 21, 'common', {anchor: 'end', size: 10, color: 'var(--sd-blue)', weight: 600});
    c.sans(x + 14, y + 39, p.who, {size: 9.5, color: 'var(--sd-faint)'});
    c.x0 = x + 12; c.LW = p.full ? 0 : Math.min(100, (pw - 24) * .31);
    const px = c.x0 + c.LW + (p.full ? 0 : 8), pwid = x + pw - 12 - px;
    const H = ph - 56 - 12, need = Math.min(H, p.need ?? H);
    p.draw(c, px, y + 56, pwid, need + (H - need) / 2);   // bottom-anchored panels sit in the middle
  });
  const rows = Math.ceil(PANELS.length / cols);
  return rows * ph + (rows - 1) * gap + 2;
}

// ---------- the 3 common builds ----------

// kev. reads left to right, a key from each option's last token, a query from the very last one, each key scored by
// how well it matches the query
function pointer(c, x, y, w, h) {
  const yIn = y + h - 24;
  const t = c.tokens(x, yIn, w, [['state', 'state', 1.1], ['question', 'q', 1.3], ['A …', 'a'], ['⟩', 'a', .45], ['B …', 'b'], ['⟩', 'b', .45], ['▸', 'slot', .5]]);
  c.label(yIn + 11, 'the prompt');
  const yBB = yIn - 62;
  c.backbone(x, yBB, w, 44, 'LLM backbone', 'reads left to right only');
  c.up(t.map(k => k.cx), yIn - 2, yBB + 46);
  // the last token of each option becomes a key, the very last token the query
  const yKQ = yBB - 64, kw = Math.min(54, w * .24);
  const kq = [[t[3], x + w * .42, 'key A', 'a'], [t[5], x + w * .66, 'key B', 'b'], [t[6], x + w - kw / 2, 'query', 'slot']];
  kq.forEach(([tok, cx, name, kind]) => {
    const [s, f] = KIND[kind];
    c.box(cx - kw / 2, yKQ, kw, 24, {stroke: s, fill: f, r: 5});
    c.sans(cx, yKQ + 12.5, name, {anchor: 'middle', size: 9.5, color: 'var(--sd-ink)'});
    c.arrow(tok.cx, yBB - 2, cx, yKQ + 26, {width: .9, color: s});
  });
  c.label(yKQ + 12, 'each option’s last token makes a key, the final token the query');
  // match scores
  const mx = x + w * .42 - kw / 2, mw = x + w - mx, yM = yKQ - 72;
  c.box(mx, yM, mw, 30, {fill: 'var(--sd-panel)', r: 6});
  c.sans(mx + mw / 2, yM + 11, 'how well does each key', {anchor: 'middle', size: 9.5, color: 'var(--sd-ink)'});
  c.sans(mx + mw / 2, yM + 22, 'match the query?', {anchor: 'middle', size: 9.5, color: 'var(--sd-ink)'});
  c.up(kq.map(([, cx]) => cx), yKQ - 2, yM + 32);
  c.label(yM + 15, 'one score per option');
  // probabilities
  const yP = yM - 66, pw2 = Math.min(mw, 110);
  c.probs(mx + mw / 2 - pw2 / 2, yP, pw2, 54, [.81, .19], ['A', 'B']);
  c.arrow(mx + mw / 2, yM - 2, mx + mw / 2, yP + 56);
  c.label(yP + 27, 'softmax, the option probabilities');
}

// the full-attention layers opened both ways, the verdict read at one slot after the options, through the vocabulary
function bidir(c, x, y, w, h) {
  const yIn = y + h - 24;
  const t = c.tokens(x, yIn, w, [['state', 'state', 1.1], ['question', 'q', 1.3], ['A …', 'a'], ['B …', 'b'], ['answer', 'slot', .9]]);
  c.label(yIn + 11, 'the prompt');
  // backbone with its layer pattern drawn inside
  const yBB = yIn - 86, bh = 68;
  c.box(x, yBB, w, bh, {dash: '5 4', stroke: 'var(--sd-muted)', fill: 'none', r: 8});
  c.hand(x + w / 2, yBB + 14, 'LLM backbone', {anchor: 'middle', size: 13});
  const lw = (w - 24 - 9) / 4;
  ['↔', '→', '→', '→'].forEach((s, k) => {
    const lx = x + 12 + k * (lw + 3);
    c.box(lx, yBB + 26, lw, 20, {stroke: k ? 'var(--sd-faint)' : c.hot, fill: k ? 'var(--sd-panel)' : 'var(--sd-orange-soft)', r: 4});
    c.sans(lx + lw / 2, yBB + 36.5, k ? `DeltaNet ${s}` : `attn ${s}`, {anchor: 'middle', size: 8.5, color: k ? c.muted : c.ink});
  });
  c.sans(x + w / 2, yBB + 57, '1 layer in 4 now looks both ways', {anchor: 'middle', size: 9, color: c.hot});
  c.up(t.map(k => k.cx), yIn - 2, yBB + bh + 2);
  c.label(yBB + bh / 2, 'every token can now see every option');
  // only the slot is read
  const ySlot = yBB - 44;
  c.tokens(t[4].cx - 26, ySlot, 52, [['answer', 'slot']]);
  c.arrow(t[4].cx, yBB - 2, t[4].cx, ySlot + 24, {width: .9});
  c.label(ySlot + 11, 'read only the answer slot');
  // the vocabulary lookup
  const yV = ySlot - 74, vw = Math.min(w, 190), vx = x + w - vw;
  c.box(vx, yV, vw, 58, {r: 8});
  c.hand(vx + vw / 2, yV + 12, 'vocabulary', {anchor: 'middle', size: 12});
  const words = [['the', 0], ['A', 'a'], ['be', 0], ['cool', 0], ['B', 'b'], ['can', 0]], ww = (vw - 16 - 10) / 3;
  words.forEach(([wd, kind], k) => {
    const wx = vx + 8 + (k % 3) * (ww + 5), wy = yV + 24 + Math.floor(k / 3) * 16;
    const [s, f] = kind ? KIND[kind] : ['var(--sd-line)', 'var(--sd-card)'];
    c.box(wx, wy, ww, 13, {stroke: s, fill: f, r: 3, width: kind ? 1.3 : .8});
    c.sans(wx + ww / 2, wy + 7, wd, {anchor: 'middle', size: 8.5, color: kind ? c.ink : c.faint});
  });
  c.arrow(t[4].cx, ySlot - 2, Math.min(t[4].cx, vx + vw - 12), yV + 60, {width: .9});
  c.label(yV + 29, 'keep only the scores of the option letters');
  // probabilities
  const yP = yV - 66;
  c.probs(vx + vw / 2 - 45, yP, 90, 50, [.74, .26], ['A', 'B']);
  c.arrow(vx + vw / 2, yV - 2, vx + vw / 2, yP + 52);
  c.label(yP + 25, 'softmax, the option probabilities');
}

// LFM3: short convolutions and local attention instead of DeltaNet, several questions in one prompt, each sees the
// state and itself but never the other one, each read at its own slot
function noDeltaNet(c, x, y, w, h) {
  const yIn = y + h - 74;
  const t = c.tokens(x, yIn, w, [['state', 'state', 1.3], ['question 1', 'q', 1.4], ['▸', 'slot', .45], ['question 2', 'b', 1.4], ['▸', 'slot', .45]]);
  c.label(yIn + 11, 'one prompt, many questions');
  // what question 2 can see, drawn under the prompt
  const yA = yIn + 24;
  c.sk.curve([[t[3].cx, yA], [(t[3].cx + t[0].cx) / 2, yA + 34], [t[0].cx, yA + 2]], {stroke: 'var(--tw-green)', width: 1.3, rough: .5, seed: 61});
  c.arrow(t[0].cx + 6, yA + 8, t[0].cx, yA + 2, {color: 'var(--tw-green)'});
  c.sk.curve([[t[3].cx - 6, yA], [(t[3].cx + t[1].cx) / 2, yA + 16], [t[1].cx, yA + 2]], {stroke: 'var(--sd-faint)', width: 1.1, rough: .5, dash: '3 3', seed: 62});
  c.hand((t[3].cx + t[1].cx) / 2, yA + 16, '✗', {anchor: 'middle', size: 13, color: 'var(--tw-red)'});
  c.sans(x + w / 2, yA + 46, 'question 2 sees the state, never question 1', {anchor: 'middle', size: 9, color: 'var(--sd-ink)'});
  // backbone
  const yBB = yIn - 74;
  c.box(x, yBB, w, 56, {dash: '5 4', stroke: 'var(--sd-muted)', fill: 'none', r: 8});
  c.hand(x + w / 2, yBB + 14, 'a different backbone', {anchor: 'middle', size: 13});
  const kinds = [['short conv', 0], ['local attn', 0], ['full attn', 1]], kw = (w - 24 - 6) / 3;
  kinds.forEach(([k, hot], i) => {
    const lx = x + 12 + i * (kw + 3);
    c.box(lx, yBB + 26, kw, 20, {stroke: hot ? c.hot : 'var(--sd-faint)', fill: hot ? 'var(--sd-orange-soft)' : 'var(--sd-panel)', r: 4});
    c.sans(lx + kw / 2, yBB + 36.5, k, {anchor: 'middle', size: 8.5, color: hot ? c.ink : c.muted});
  });
  c.up(t.map(k => k.cx), yIn - 2, yBB + 58);
  c.label(yBB + 28, 'no DeltaNet, so no running memory');
  // read each slot
  const ySlot = yBB - 42;
  [t[2], t[4]].forEach(k => { c.tokens(k.cx - 13, ySlot, 26, [['▸', 'slot']]); c.arrow(k.cx, yBB - 2, k.cx, ySlot + 24, {width: .9}); });
  c.label(ySlot + 11, 'read each question’s own slot');
  // 2 answers
  const yP = ySlot - 66, bw = Math.min(76, w * .4), l1 = x + w * .5 - bw - 6, l2 = x + w - bw;
  c.probs(l1, yP, bw, 48, [.7, .3], ['yes', 'no']);
  c.probs(l2, yP, bw, 48, [.2, .55, .25], ['A', 'B', 'C']);
  c.arrow(t[2].cx, ySlot - 2, l1 + bw / 2, yP + 50);
  c.arrow(t[4].cx, ySlot - 2, l2 + bw / 2, yP + 50);
  c.label(yP + 24, 'an answer per question, one pass');
}

// ---------- the rarer bends ----------

// clef. every question in one prompt, a frozen backbone, then a small head: options pull evidence out of the text,
// the questions compare notes, each option gets a score
function clef(c, x, y, w, h) {
  const yIn = y + h - 24;
  const t = c.tokens(x, yIn, w, [['state', 'state', 1.3], ['Q1 + options', 'q', 1.5], ['Q2 + options', 'b', 1.5]]);
  c.label(yIn + 11, 'every question in one prompt');
  const yBB = yIn - 60;
  c.backbone(x, yBB, w, 42, 'LLM backbone, frozen', 'plus a small LoRA');
  c.up(t.map(k => k.cx), yIn - 2, yBB + 44);
  // every token's final state, then options reaching back into the state part
  const yS = yBB - 34, n = 12, sw = (w - (n - 1) * 3) / n;
  for (let k = 0; k < n; k++) c.rect(x + k * (sw + 3), yS, sw, 14, k < 4 ? 'var(--tw-green-soft)' : k < 8 ? 'var(--tw-purple-soft)' : 'var(--sd-blue-soft)', {rx: 2});
  c.arrow(x + w / 2, yBB - 2, x + w / 2, yS + 16, {width: .9});
  const yO = yS - 58, opts = [['A', 'a', x + w * .4], ['B', 'a', x + w * .55], ['C', 'b', x + w * .74], ['D', 'b', x + w * .89]];
  opts.forEach(([o, kind, ox], k) => {
    c.tokens(ox - 12, yO, 24, [[o, kind]]);
    c.arrow(ox - 4, yO + 24, x + 8 + k * (sw + 3) * .9, yS - 2, {color: KIND[kind][0], bend: 10, width: .9});
  });
  c.label(yO + 26, 'each option pulls the evidence it needs from the text');
  // the questions talk
  const yQ = yO - 52, qw = w * .3;
  const q1 = x + w * .47 - qw / 2, q2 = x + w * .82 - qw / 2;
  c.box(q1, yQ, qw, 24, {stroke: 'var(--tw-purple)', fill: 'var(--tw-purple-soft)'}); c.sans(q1 + qw / 2, yQ + 12.5, 'question 1', {anchor: 'middle', size: 9.5, color: c.ink});
  c.box(q2, yQ, qw, 24, {stroke: c.cool, fill: 'var(--sd-blue-soft)'}); c.sans(q2 + qw / 2, yQ + 12.5, 'question 2', {anchor: 'middle', size: 9.5, color: c.ink});
  c.arrow(q1 + qw + 2, yQ + 7, q2 - 2, yQ + 7, {width: .9}); c.arrow(q2 - 2, yQ + 17, q1 + qw + 2, yQ + 17, {width: .9});
  c.arrow(x + w * .47, yO - 2, x + w * .47, yQ + 26, {width: .9}); c.arrow(x + w * .82, yO - 2, x + w * .82, yQ + 26, {width: .9});
  c.label(yQ + 12, 'then the questions compare notes');
  // answers
  const yP = yQ - 64, bw = Math.min(70, qw + 10);
  c.probs(x + w * .47 - bw / 2, yP, bw, 46, [.8, .2], ['A', 'B']);
  c.probs(x + w * .82 - bw / 2, yP, bw, 46, [.35, .65], ['C', 'D']);
  c.arrow(x + w * .47, yQ - 2, x + w * .47, yP + 48); c.arrow(x + w * .82, yQ - 2, x + w * .82, yP + 48);
  c.label(yP + 23, 'a score per option, softmax');
}

// d1-omni. an image or a voice clip through its own encoder, a small encoder backbone that reads both ways, a marker
// per option read by a 2-layer head
function omni(c, x, y, w, h) {
  // an image or a clip, each through its own encoder, side by side at the bottom
  const yEnc = y + h - 34, half = (w - 12) / 2, ew = half - 34;
  c.box(x, yEnc + 3, 28, 24, {});
  c.sk.path(`M${x + 3} ${yEnc + 24} L${x + 11} ${yEnc + 13} L${x + 18} ${yEnc + 20} L${x + 22} ${yEnc + 16} L${x + 26} ${yEnc + 24}`, {stroke: c.muted, width: 1, rough: .5});
  const ax = x + half + 12, wv = [];
  for (let k = 0; k <= 8; k++) wv.push([ax + k * 3, yEnc + 15 + (k % 2 ? -1 : 1) * [3, 8, 5, 10, 4][k % 5]]);
  c.sk.poly(wv, {stroke: c.muted, width: 1, rough: .4});
  [[x + 34, 'vision'], [ax + 32, 'audio']].forEach(([bx, nm]) => {
    c.box(bx, yEnc, ew, 30, {fill: 'var(--sd-panel)'});
    c.sans(bx + ew / 2, yEnc + 10.5, nm, {anchor: 'middle', size: 9, color: c.ink});
    c.sans(bx + ew / 2, yEnc + 21.5, 'encoder', {anchor: 'middle', size: 9, color: c.ink});
  });
  c.arrow(x + 29, yEnc + 15, x + 33, yEnc + 15, {width: .9}); c.arrow(ax + 26, yEnc + 15, ax + 31, yEnc + 15, {width: .9});
  c.label(yEnc + 15, 'image or audio, through its own encoder');
  const yIn = yEnc - 46;
  const t = c.tokens(x, yIn, w, [['image / audio', 'grey', 1.5], ['state', 'state', 1], ['question', 'q', 1.2], ['A', 'a', .72], ['B', 'b', .72]]);
  c.arrow(x + 34 + ew / 2, yEnc - 2, t[0].cx - 6, yIn + 24, {width: .9}); c.arrow(ax + 32 + ew / 2, yEnc - 2, t[0].cx + 6, yIn + 24, {width: .9, dash: '3 3'});
  c.label(yIn + 11, 'joined to the text');
  const yBB = yIn - 60;
  c.backbone(x, yBB, w, 42, 'a small encoder', 'reads everything both ways');
  c.up(t.map(k => k.cx), yIn - 2, yBB + 44);
  const yM = yBB - 42;
  [t[3], t[4]].forEach((k, i) => { c.tokens(k.cx - Math.min(15, k.w / 2), yM, Math.min(30, k.w), [['mask', i ? 'b' : 'a']]); c.arrow(k.cx, yBB - 2, k.cx, yM + 24, {width: .9}); });
  c.label(yM + 11, 'a marker for each option');
  const yH = yM - 44;
  c.box(t[3].x - 10, yH, t[4].x + t[4].w - t[3].x + 20, 26, {fill: 'var(--sd-panel)'});
  c.sans((t[3].cx + t[4].cx) / 2, yH + 13.5, '2-layer head', {anchor: 'middle', size: 9.5, color: c.ink});
  c.up([t[3].cx, t[4].cx], yM - 2, yH + 28);
  c.label(yH + 13, 'scores the markers');
  const yP = yH - 62;
  c.probs((t[3].cx + t[4].cx) / 2 - 40, yP, 80, 46, [.62, .38], ['A', 'B']);
  c.arrow((t[3].cx + t[4].cx) / 2, yH - 2, (t[3].cx + t[4].cx) / 2, yP + 48);
  c.label(yP + 23, 'the option probabilities');
}

// d1-3B. the state read once as a trunk, then each question on its own branch that sees the trunk and itself
function tree(c, x, y, w, h) {
  const yIn = y + h - 24;
  const st = c.tokens(x, yIn, w * .5, [['the state', 'state']]);
  c.label(yIn + 11, 'the state');
  const yBB = yIn - 60;
  c.backbone(x, yBB, w * .5, 42, 'read once', 'the shared trunk');
  c.arrow(st[0].cx, yIn - 2, st[0].cx, yBB + 44, {width: .9});
  c.label(yBB + 21, 'done once for every question');
  // 3 branches
  const bx = [x + w * .2, x + w * .52, x + w * .84], kinds = ['q', 'b', 'a'], yQ = yBB - 66, yA = yQ - 70;
  bx.forEach((cx, k) => {
    const bw = Math.min(64, w * .28);
    c.sk.curve([[x + w * .25, yBB - 1], [(x + w * .25 + cx) / 2, yBB - 34], [cx, yQ + 26]], {stroke: 'var(--sd-muted)', width: 1.1, rough: .4, seed: 70 + k});
    c.tokens(cx - bw / 2, yQ, bw, [[`question ${k + 1}`, kinds[k]]]);
    c.probs(cx - bw / 2, yA, bw, 44, k === 1 ? [.3, .7] : [.85, .15]);
    c.arrow(cx, yQ - 2, cx, yA + 46, {width: .9});
  });
  c.label(yQ + 12, 'each question on its own branch');
  c.sans(x + w * .56, yBB + 14, 'a branch sees the trunk', {size: 9, color: c.ink});
  c.sans(x + w * .56, yBB + 27, 'and itself, never another', {size: 9, color: c.ink});
  c.label(yA + 22, 'an answer each');
  c.hand(x, yA - 22, '3 questions ≈ 1.3× the time of 1', {size: 12.5, color: c.hot});
}

// decider. the usual prompt puts the state first, the flipped one puts the questions first, so they are worked out
// once, saved, and reused by every new input
function schemaFirst(c, x, y, w, h) {
  const yU = y + 6;
  c.tokens(x, yU, w, [['state', 'state', 1.2], ['question', 'q', 1.1], ['options', 'a', 1], ['answer', 'slot', .9]]);
  c.label(yU + 11, 'the usual order');
  const yF = yU + 50;
  const f = c.tokens(x, yF, w, [['question', 'q', 1.1], ['options', 'a', 1], ['state', 'state', 1.2], ['answer', 'slot', .9]]);
  c.label(yF + 11, 'flipped');
  c.sk.box(f[0].x - 4, yF - 5, f[1].x + f[1].w - f[0].x + 8, 32, {stroke: c.hot, fill: 'none', dash: '4 3', r: 8, rough: .5, width: 1.3, seed: 77});
  c.sans(f[0].x, yF + 38, 'this part no longer depends on the input', {size: 9, color: c.hot});
  // saved once, reused
  const yS = yF + 74, sw = w * .4, rows = 3, rh = 24, rg = Math.min(26, (h - (yS - y) - rows * rh) / (rows - 1) - 2);
  const ySaved = yS + (rows * rh + (rows - 1) * rg) / 2 - 22;
  c.box(x, ySaved - 6, sw, 56, {stroke: c.hot, fill: 'var(--sd-orange-soft)'});
  c.sans(x + sw / 2, ySaved + 8, 'questions', {anchor: 'middle', size: 9.5, color: c.ink});
  c.sans(x + sw / 2, ySaved + 20, '+ options', {anchor: 'middle', size: 9.5, color: c.ink});
  c.sans(x + sw / 2, ySaved + 36, 'saved once', {anchor: 'middle', size: 9, color: c.hot});
  const ix = x + sw + 22, iw = w - sw - 22;
  for (let k = 0; k < rows; k++) {
    const iy = yS + k * (rh + rg);
    c.tokens(ix, iy, iw, [[`input ${k + 1}`, 'state', 1.3], ['answer', 'slot', 1]], rh);
    c.arrow(x + sw + 2, ySaved + 22 + (k - 1) * 8, ix - 3, iy + rh / 2, {color: c.hot, bend: (1 - k) * 4});
  }
  c.label(ySaved + 22, 'each new input runs only its own part');
}

// a diffusion LM, a mixture of experts, middle layers run twice
function bases(c, x, y, w, h) {
  const cw = (w - 16) / 3, yy = y + 20, bh = Math.min(250, h - 66);
  const cap = (cx, t1, t2) => { c.sans(cx, yy + bh + 14, t1, {anchor: 'middle', size: 9.5, color: c.ink}); c.sans(cx, yy + bh + 27, t2, {anchor: 'middle', size: 9.5}); };
  // diffusion: masked tokens filled in together
  const x0 = x;
  c.box(x0, yy, cw, bh, {fill: 'var(--sd-panel)', stroke: 'var(--sd-faint)'});
  c.hand(x0 + cw / 2, yy + 14, 'diffusion', {anchor: 'middle', size: 11.5});
  ['the', '?', 'is', '?', '?'].forEach((t, k) => {
    const m = t === '?';
    c.box(x0 + 8, yy + 30 + k * 30, cw - 16, 22, {fill: m ? 'var(--sd-orange-soft)' : 'var(--sd-card)', stroke: m ? c.hot : 'var(--sd-faint)', r: 4});
    c.sans(x0 + cw / 2, yy + 41 + k * 30, m ? 'blank' : t, {anchor: 'middle', size: 9.5, color: m ? c.hot : c.ink});
  });
  cap(x0 + cw / 2, 'fills blanks', 'all at once');
  // mixture of experts
  const x1 = x + cw + 8;
  c.box(x1, yy, cw, bh, {fill: 'var(--sd-panel)', stroke: 'var(--sd-faint)'});
  c.hand(x1 + cw / 2, yy + 14, 'experts', {anchor: 'middle', size: 11.5});
  c.box(x1 + 8, yy + 30, cw - 16, 22, {r: 4}); c.sans(x1 + cw / 2, yy + 41, 'router', {anchor: 'middle', size: 9.5, color: c.ink});
  const ew = (cw - 16 - 9) / 4;
  [1, 0, 1, 0].forEach((on, k) => {
    const ex = x1 + 8 + k * (ew + 3);
    c.box(ex, yy + 96, ew, 70, {fill: on ? 'var(--sd-orange-soft)' : 'var(--sd-card)', stroke: on ? c.hot : 'var(--sd-faint)', r: 4});
    if (on) c.arrow(x1 + cw / 2, yy + 54, ex + ew / 2, yy + 94, {color: c.hot});
  });
  cap(x1 + cw / 2, 'a few experts', 'per token');
  // loop
  const x2 = x + 2 * (cw + 8);
  c.box(x2, yy, cw, bh, {fill: 'var(--sd-panel)', stroke: 'var(--sd-faint)'});
  c.hand(x2 + cw / 2, yy + 14, 'loops', {anchor: 'middle', size: 11.5});
  const lh = 22, lys = [0, 1, 2, 3, 4].map(k => yy + 30 + k * (lh + 8));
  lys.forEach((ly, k) => c.box(x2 + 22, ly, cw - 30, lh, {fill: k === 1 || k === 2 ? 'var(--sd-orange-soft)' : 'var(--sd-card)', stroke: k === 1 || k === 2 ? c.hot : 'var(--sd-faint)', r: 4}));
  c.sk.curve([[x2 + 20, lys[2] + lh - 3], [x2 + 6, (lys[1] + lys[2] + lh) / 2], [x2 + 20, lys[1] + 3]], {stroke: c.hot, width: 1.4, rough: .4, seed: 88});
  c.arrow(x2 + 14, lys[1] + 7, x2 + 21, lys[1] + 3, {color: c.hot});
  cap(x2 + cw / 2, 'middle layers', 'run twice');
}
