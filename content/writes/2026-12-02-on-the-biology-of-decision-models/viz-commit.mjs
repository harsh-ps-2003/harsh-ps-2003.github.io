// Where the verdict sits, drawn once for a generic decision model instead of one small plot per model.
// Columns are the parts of the prompt (the text, the question, each option with its closing token, the answer slot),
// height is how far up the network. The text and question are read in the lower half and the evidence moves onto the
// options. The verdict settles on each option's closing token, then around 60% up either stays there for a pointer head
// or is copied into the answer slot. Kept light on purpose: outlines for the prompt, colour only on the verdict, two
// one-line notes on their own depth lines. Depths come from the per-model swap and early-readout curves (GEN.models in
// dm-data.mjs, gen_applied.py): pointer heads commit by about 0.6, answer-slot heads hand over by about 0.63 to 0.66,
// and the head read early at 0.8 already gives the final pick in 8 of 10 models. Static.
import {el, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'where the verdict sits'}));
  const stage = el('div', {class: 'dk-stage'});
  figure.append(stage);
  canvas(stage, (svg, w) => draw(svg, w));
}

// split a sentence into lines that fit about `chars` characters
const wrap = (t, chars) => t.split(' ').reduce((ls, w) => {
  const last = ls[ls.length - 1];
  if (last && (last + ' ' + w).length <= chars) ls[ls.length - 1] = last + ' ' + w; else ls.push(w);
  return ls;
}, []);

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 23);
  const ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', line = 'var(--sd-line)';
  const hot = 'var(--sd-orange)', cool = 'var(--sd-blue)', coolSoft = 'var(--sd-blue-soft)';
  const narrow = W < 560;
  const hand = (x, y, t, o = {}) => sk.text(x, y, t, {size: narrow ? 12.5 : 14, ...o});
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  let seed = 1;
  const S = () => 100 + seed++;

  // ---------- frame ----------
  const L = narrow ? 38 : 48, px0 = L, px1 = W - 2, pw = px1 - px0;
  const pyTop = 60, PH = narrow ? 400 : 330, pyBot = pyTop + PH;
  const X = f => px0 + f * pw, Y = f => pyBot - f * PH;
  const lanes = narrow
    ? {text: [0, .27], q: [.29, .43], a: [.45, .63], b: [.65, .83], ans: [.85, 1]}
    : {text: [0, .33], q: [.35, .47], a: [.49, .66], b: [.68, .85], ans: [.87, 1]};
  const end = k => [lanes[k][1] - (lanes[k][1] - lanes[k][0]) * .28, lanes[k][1]];   // an option's closing token
  const mid = k => (X(lanes[k][0]) + X(lanes[k][1])) / 2;
  const rect = (fx0, fx1, fy0, fy1, o) => sk.box(X(fx0), Y(fy1), X(fx1) - X(fx0), Y(fy0) - Y(fy1), {r: 6, rough: .6, width: 1.2, seed: S(), ...o});

  // the prompt's columns as faint outlines. The text and the question only go up to where they have been read.
  const READ = .45;
  Object.entries(lanes).forEach(([k, [a, b]]) => rect(a, b, 0, k === 'text' || k === 'q' ? READ : 1, {fill: 'none', stroke: line, width: 1}));
  sans(px0 - 6, Y(0), 'bottom', {anchor: 'end', size: narrow ? 9 : 10});
  sans(px0 - 6, Y(1), 'top', {anchor: 'end', size: narrow ? 9 : 10});

  // the prompt itself, along the bottom
  const tokY = pyBot + 10, tokH = 24;
  const toks = [['text', 'the text …'], ['q', 'question'], ['a', 'A) … ⟩'], ['b', 'B) … ⟩'], ['ans', 'answer']];
  toks.forEach(([k, t]) => {
    const [a, b] = lanes[k];
    sk.box(X(a), tokY, X(b) - X(a), tokH, {fill: 'none', stroke: muted, r: 6, rough: .7, width: 1, seed: S()});
    sans((X(a) + X(b)) / 2, tokY + tokH / 2 + 1, t, {anchor: 'middle', color: ink, size: narrow ? 9 : 10.5});
  });

  // ---------- the verdict, bottom to top ----------
  // reading, then the evidence moves onto the options
  hand(mid('text'), Y(.2), 'reading', {anchor: 'middle', color: faint});
  sk.arrow(X(lanes.text[1] - .08), Y(.3), X(end('a')[0]) - 4, Y(.52), {stroke: muted, width: 1.2, head: 7, bend: -14, rough: .5, seed: S()});
  sk.arrow(X(lanes.q[0] + .05), Y(.36), X(end('b')[0]) - 4, Y(.5), {stroke: muted, width: 1.2, head: 7, bend: -18, rough: .5, seed: S()});
  // it settles on each closing token
  for (const k of ['a', 'b']) rect(end(k)[0], end(k)[1] - .006, .47, .6, {fill: hot, stroke: hot, rough: .5, width: 1});
  // pointer heads read it right there, so the closing tokens carry it to the top
  for (const k of ['a', 'b']) rect(end(k)[0], end(k)[1] - .006, .6, .985, {fill: 'none', stroke: hot, rough: .5, width: 1.2, dash: '5 4'});
  // answer-slot heads get it copied into the slot and read it there
  const yCopy = .63, sw = (lanes.ans[1] - lanes.ans[0]) * .5, sx = (lanes.ans[0] + lanes.ans[1]) / 2 - sw / 2;
  sk.arrow(X(end('b')[1]), Y(.6), X(sx), Y(yCopy + .03), {stroke: cool, width: 1.5, head: 7, bend: -8, rough: .4, seed: S()});
  rect(sx, sx + sw, yCopy, .985, {fill: coolSoft, stroke: cool, rough: .5, width: 1.2});

  // the two heads, reading out of the top
  const yHead = 12, yHead2 = 34;
  const pc = (X(end('a')[0]) + X(end('b')[1])) / 2;
  hand(X(1), yHead, 'answer-slot head', {anchor: 'end', color: cool, size: narrow ? 12 : 13.5});
  sk.arrow(mid('ans'), Y(.99), mid('ans'), yHead + 11, {stroke: cool, width: 1.2, head: 6, rough: .3, seed: S()});
  hand(pc, yHead2, 'pointer head', {anchor: 'middle', color: hot, size: narrow ? 12 : 13.5});
  for (const k of ['a', 'b']) {
    const cx = (X(end(k)[0]) + X(end(k)[1])) / 2;
    sk.line(cx, Y(.99), pc + (k === 'a' ? -12 : 12), yHead2 + 10, {stroke: hot, width: 1.1, rough: .3, seed: S()});
  }

  // ---------- two depths worth naming, each on its own line ----------
  const nx = X(lanes.text[0]) + 4, chars = Math.max(16, Math.floor((X(lanes.a[0]) - nx - 10) / (narrow ? 6.6 : 7.4)));
  [[.6, 'around 60% the two heads part ways'], [.8, 'past 80% the pick is already made']].forEach(([f, t]) => {
    sk.line(X(0), Y(f), X(1), Y(f), {stroke: line, width: 1, dash: '3 5', rough: 0, seed: S()});
    sans(px0 - 6, Y(f), `${Math.round(f * 100)}%`, {anchor: 'end', size: narrow ? 9 : 10});
    wrap(t, chars).forEach((l, i) => hand(nx, Y(f) - 10 - (wrap(t, chars).length - 1 - i) * 16, l, {color: ink}));
  });

  // ---------- how the depth was found, one line ----------
  const y = tokY + tokH + 22, tx = 2, hx = tx + 96;
  sk.box(tx, y, 30, 22, {fill: hot, stroke: hot, r: 5, rough: .5, width: 1, seed: S()});
  sk.box(tx + 54, y, 30, 22, {fill: 'none', stroke: hot, r: 5, rough: .5, width: 1, seed: S()});
  sans(tx + 15, y + 12, 'pick', {anchor: 'middle', size: 9, color: 'var(--sd-card)'});
  sans(tx + 69, y + 12, '2nd', {anchor: 'middle', size: 9, color: ink});
  sk.arrow(tx + 30, y + 4, tx + 54, y + 4, {stroke: muted, width: 1, head: 5, bend: -6, rough: .3, seed: S()});
  sk.arrow(tx + 54, y + 18, tx + 30, y + 18, {stroke: muted, width: 1, head: 5, bend: -6, rough: .3, seed: S()});
  const how = wrap('found by swapping the pick’s ⟩ with the runner-up’s at one depth. if the answer swaps too, the verdict was sitting there', Math.floor((W - hx - 4) / (narrow ? 5.6 : 5.9)));
  how.forEach((l, i) => sans(hx, y + 11 - (how.length - 1) * 7 + i * 14, l, {color: muted, size: 11}));
  return y + Math.max(26, how.length * 14 + 4) + 4;
}
