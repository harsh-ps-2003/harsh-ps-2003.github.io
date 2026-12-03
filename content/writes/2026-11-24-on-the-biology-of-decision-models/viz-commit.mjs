// Where the verdict sits, drawn once for a generic decision model instead of one small plot per model.
// Columns are the parts of the prompt (the text, the question, each option with its closing token, the answer slot),
// height is how far up the network. The verdict is gathered from the text onto the options, settles on each option's
// closing token around 60% up, then either stays there for a pointer head or is copied into the answer slot.
// Depths come from the per-model swap and early-readout curves (GEN.models in dm-data.mjs, gen_applied.py):
// pointer heads commit by about 0.6, answer-slot heads hand over by about 0.63 to 0.66, and the head read early
// at 0.8 already gives the final pick in 8 of 10 models. Static.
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
  const hot = 'var(--sd-orange)', hotSoft = 'var(--sd-orange-soft)', cool = 'var(--sd-blue)', coolSoft = 'var(--sd-blue-soft)';
  const narrow = W < 560;
  const hand = (x, y, t, o = {}) => sk.text(x, y, t, {size: narrow ? 12.5 : 14, ...o});
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const names = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 9.5, color: faint, cls: 'sd-mono', ...o});
  const note = (x, y, t, chars, o = {}) => {   // a wrapped handwritten note, returns its height
    const ls = wrap(t, chars), lh = narrow ? 15 : 17;
    ls.forEach((l, i) => hand(x, y + i * lh, l, o));
    return ls.length * lh;
  };
  let seed = 1;
  const S = () => 100 + seed++;

  // ---------- frame ----------
  const L = narrow ? 42 : 52, px0 = L, px1 = W - 2, pw = px1 - px0;
  const pyTop = 66, PH = narrow ? 500 : 400, pyBot = pyTop + PH;
  const X = f => px0 + f * pw, Y = f => pyBot - f * PH;
  const lanes = narrow
    ? {text: [0, .27], q: [.29, .43], a: [.45, .63], b: [.65, .83], ans: [.85, 1]}
    : {text: [0, .33], q: [.35, .47], a: [.49, .66], b: [.68, .85], ans: [.87, 1]};
  const end = k => [lanes[k][1] - (lanes[k][1] - lanes[k][0]) * .28, lanes[k][1]];   // an option's closing token
  const rect = (fx0, fx1, fy0, fy1, o) => sk.box(X(fx0), Y(fy1), X(fx1) - X(fx0), Y(fy0) - Y(fy1), {r: 6, rough: .6, width: 1.2, seed: S(), ...o});

  // the prompt's columns, running up through the layers. the text and the question are drawn only while they are
  // being read, which leaves room for the notes above them
  const READ = .45;
  Object.entries(lanes).forEach(([k, [a, b]]) => rect(a, b, 0, k === 'text' || k === 'q' ? READ : 1, {fill: 'var(--sd-card)', stroke: line, width: 1}));
  // depth ticks
  [[0, 'bottom'], [.5, 'half'], [.8, '80%'], [1, 'top']].forEach(([f, t]) => {
    sans(px0 - 6, Y(f), t, {anchor: 'end', size: narrow ? 9 : 10});
    if (f === .5 || f === .8) sk.line(X(0), Y(f), X(1), Y(f), {stroke: f === .8 ? muted : line, width: 1, dash: '3 5', rough: 0, seed: S()});
  });

  // the prompt itself, along the bottom
  const tokY = pyBot + 10, tokH = 24;
  const toks = narrow
    ? [['text', 'the text …'], ['q', 'question'], ['a', 'A) … ⟩'], ['b', 'B) … ⟩'], ['ans', 'answer']]
    : [['text', 'the text …'], ['q', 'question'], ['a', 'A)  …  ⟩'], ['b', 'B)  …  ⟩'], ['ans', 'answer']];
  toks.forEach(([k, t]) => {
    const [a, b] = lanes[k];
    sk.box(X(a), tokY, X(b) - X(a), tokH, {fill: 'var(--sd-card)', stroke: ink, r: 6, rough: .7, width: 1.2, seed: S()});
    sans((X(a) + X(b)) / 2, tokY + tokH / 2 + 1, t, {anchor: 'middle', color: ink, size: narrow ? 9 : 10.5});
  });

  // ---------- the verdict, bottom to top ----------
  // 1. reading, the evidence still sits in the text and the question
  rect(lanes.text[0] + .01, lanes.text[1] - .01, .04, .4, {fill: line, stroke: 'none', rough: 1.2});
  rect(lanes.q[0] + .01, lanes.q[1] - .01, .1, .42, {fill: line, stroke: 'none', rough: 1.2});
  hand((X(lanes.text[0]) + X(lanes.text[1])) / 2, Y(.2), 'reading', {anchor: 'middle', color: muted});
  // 3. it sits on the options, spread over each line, strongest on the closing token
  for (const k of ['a', 'b']) {
    rect(lanes[k][0] + .006, lanes[k][1] - .006, .44, .62, {fill: hotSoft, stroke: 'none', rough: .8});
    rect(end(k)[0], end(k)[1] - .006, .5, .62, {fill: hot, stroke: hot, rough: .5, width: 1});
  }
  // 2. the evidence moved onto the options, drawn over the fills
  sk.arrow(X(lanes.text[1] - .06), Y(.34), X(lanes.a[0] + .04), Y(.47), {stroke: muted, width: 1.3, head: 7, bend: -14, rough: .5, seed: S()});
  sk.arrow(X(lanes.q[0] + .06), Y(.4), X(lanes.b[0] + .04), Y(.5), {stroke: muted, width: 1.3, head: 7, bend: -16, rough: .5, seed: S()});
  // 4a. a pointer head reads it right there, on each closing token
  for (const k of ['a', 'b']) rect(end(k)[0], end(k)[1] - .006, .62, .985, {fill: hotSoft, stroke: hot, rough: .5, width: 1.2, dash: '5 4'});
  // 4b. an answer-slot head gets it copied over, and reads it at the slot
  const yCopy = .64;
  sk.arrow(X(end('b')[1] - .01), Y(yCopy - .015), X(lanes.ans[0] + .015), Y(yCopy + .03), {stroke: cool, width: 1.6, head: 7, bend: -8, rough: .4, seed: S()});
  rect(lanes.ans[0] + .008, lanes.ans[1] - .008, yCopy, .985, {fill: coolSoft, stroke: cool, rough: .5, width: 1.3});

  // the two heads, reading out of the top
  const yHead = 12, yHead2 = 36;
  const pc = (X(end('a')[0]) + X(end('b')[1])) / 2;
  hand(X(1), yHead, 'answer-slot head', {anchor: 'end', color: cool, size: narrow ? 12 : 13.5});
  sk.arrow(X((lanes.ans[0] + lanes.ans[1]) / 2), Y(.99), X((lanes.ans[0] + lanes.ans[1]) / 2), yHead + 11, {stroke: cool, width: 1.3, head: 6, rough: .3, seed: S()});
  hand(pc, yHead2, 'pointer head', {anchor: 'middle', color: hot, size: narrow ? 12 : 13.5});
  for (const k of ['a', 'b']) {
    const cx = (X(end(k)[0]) + X(end(k)[1])) / 2;
    sk.line(cx, Y(.99), pc + (k === 'a' ? -12 : 12), yHead2 + 10, {stroke: hot, width: 1.2, rough: .3, seed: S()});
  }

  // ---------- notes, in the empty space above the text once it has been read ----------
  const nx = X(lanes.text[0]) + 4, nw = X(lanes.a[0]) - nx - 10;
  const chars = Math.max(16, Math.floor(nw / (narrow ? 6.3 : 7.1)));
  const gap = narrow ? 10 : 14;
  let ny = Y(.965);
  ny += note(nx, ny, 'past 80% up the pick is already made in most models, the top layers only sharpen confidence', chars, {color: ink}) + gap;
  ny = Math.max(ny, Y(.78));
  ny += note(nx, ny, 'around 60% up the two heads part ways', chars, {color: ink}) + 3;
  ny += note(nx, ny, 'pointer heads read each ⟩ right there', chars, {color: hot}) + 3;
  ny += note(nx, ny, 'answer-slot heads get it copied into the slot', chars, {color: cool}) + gap;
  const optY = Math.max(ny, Y(.58));
  note(nx, optY, 'below that it sits on the options, mostly on each ⟩', chars, {color: muted});

  // ---------- how the depth was found ----------
  let y = tokY + tokH + 26;
  const tx = 16, hx = tx + 100, hchars = Math.floor((W - 2 - hx - 12) / (narrow ? 5.9 : 6.1));
  const how = wrap('how i found it, swap the pick\'s ⟩ with the runner-up\'s at one layer and let the rest run. if the answer swaps too, the verdict was sitting there', hchars);
  const fine = wrap('the same check at every depth, across open models with each kind of head', Math.floor(hchars * 1.12));
  const bh = 18 + how.length * 15 + fine.length * 13 + 8;
  sk.box(0, y, W - 2, bh, {fill: 'var(--sd-card)', stroke: line, r: 12, rough: .6, width: 1.2, dash: '5 4', seed: S()});
  // two closing tokens trading places
  const ty = y + 16;
  sk.box(tx, ty, 30, 22, {fill: hot, stroke: hot, r: 5, rough: .5, width: 1, seed: S()});
  sk.box(tx + 54, ty, 30, 22, {fill: hotSoft, stroke: hot, r: 5, rough: .5, width: 1, seed: S()});
  sans(tx + 15, ty + 12, 'pick', {anchor: 'middle', size: 9, color: 'var(--sd-card)'});
  sans(tx + 69, ty + 12, '2nd', {anchor: 'middle', size: 9, color: ink});
  sk.arrow(tx + 30, ty + 4, tx + 54, ty + 4, {stroke: ink, width: 1.1, head: 5, bend: -6, rough: .3, seed: S()});
  sk.arrow(tx + 54, ty + 18, tx + 30, ty + 18, {stroke: ink, width: 1.1, head: 5, bend: -6, rough: .3, seed: S()});
  how.forEach((l, i) => sans(hx, y + 18 + i * 15, l, {color: ink, size: 11}));
  fine.forEach((l, i) => names(hx, y + 18 + how.length * 15 + 2 + i * 13, l));
  return y + bh + 4;
}
