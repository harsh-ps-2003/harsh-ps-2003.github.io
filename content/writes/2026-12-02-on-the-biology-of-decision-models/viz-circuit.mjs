// kev's decision circuit on one option's closing token, hand-drawn like the rest of the post and laid out the way the
// transformer-circuits papers draw a residual stream: one vertical stream, a few blocks that read from it and write back
// through a ⊕, one plain note per block (to the right, or under the block on a phone). The neurons that fire on the pick
// are blue and the ones that fire on a losing option are orange, both on the same stream. On top, the experiment: pull
// the hub, the top 20 neurons or 20 random neurons out (zeroed at every token, 160 decisions) and watch what is left of
// the winner's lead and how many answers flip. Pulled parts are crossed out. Data GRAPH (direct), CIRCUITX (knockouts).
import {el, canvas, segmented} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {GRAPH as G, CIRCUITX as X} from './dm-data.mjs';

const ROUTERS = [['L17N5096', 'MLP'], ['L18D3', 'ΔNet'], ['L19N4254', 'MLP']];
const PICK = [['L23N2527', '“true”'], ['L24N179', '“yes”'], ['L27N4665', '− “no”'], ['L26N6482', '− “not”']];
const LOSER = [['L31N763', '“exclude”'], ['L25N143', '“incorrect”'], ['L31N356', '“failure”'], ['L22N2914', '− “yes”']];
const TOP = new Set(X.top20_drawn);
const DRAWN_TOP = [...ROUTERS, ...PICK, ...LOSER].filter(([id]) => TOP.has(id)).length;
const pretty = n => n.replace(/^(L\d+)([NAD])/, '$1 $2');
const pc0 = x => `${Math.round(x * 100)}%`;
const MODES = {
  none: {k: 1, flips: 0, note: 'every part in place'},
  hub: {k: X.ablate.hub.kept, flips: X.ablate.hub.flips, note: 'one DeltaNet head at layer 22 (out of 768) that drives the writer neurons above it. turning it off removes ~22% of the lead, vs 1% for a random head'},
  top20: {k: X.ablate.top20.kept, flips: X.ablate.top20.flips, note: `the 20 highest-scoring MLP neurons across layers 17 to 31 (6 in the last layer), out of ~300,000. ${DRAWN_TOP} are drawn here, the other ${20 - DRAWN_TOP} sit outside the drawing`},
  rand20: {k: X.ablate.rand20.kept, flips: X.ablate.rand20.flips, note: 'sanity-check control, 20 random neurons from the same late layers (0.007% of the model). as expected nothing changes, showing how concentrated the top 20 are'},
};
let off = 'none';

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'the decision circuit on one option’s closing token'}));
  figure.append(el('p', {class: 'dc-prompt', text: 'pull a part out and see how much of the winner’s lead survives'}));
  const bar = el('div', {class: 'dc-offbar'});
  figure.append(bar);
  const fill = el('div', {class: 'dc-fill'});
  const left = el('span', {class: 'dc-left'}), flips = el('span', {class: 'dc-flips'}), note = el('span', {class: 'dc-barnote'});
  figure.append(el('div', {class: 'dc-meter'}, el('span', {class: 'dc-ml', text: 'winner’s lead'}),
    el('div', {class: 'dc-track'}, fill, el('span', {class: 'dc-full', 'aria-hidden': 'true'})), left), el('p', {class: 'dc-sub'}, flips, note));
  const stage = el('div', {class: 'dc-stage'});
  figure.append(stage);
  const view = canvas(stage, (svg, w) => draw(svg, w));
  view.svg.setAttribute('aria-label', 'The pointer-head model’s decision circuit on one option’s closing token, drawn as a residual stream. Layers 0 to 16 carry the text into the token, units at layers 17 to 19 feed DeltaNet head L22 D26, then neurons write “true” and “yes” on the pick and “exclude”, “incorrect” and “failure” on a losing option, and a readout vector that reads as “yes” turns the token into a score.');
  const seg = segmented(bar, [['none', 'nothing pulled'], ['hub', 'pull L22 D26'], ['top20', 'pull the top 20 neurons'], ['rand20', 'pull 20 random']],
    off, v => { off = v; seg.set(v); view.redraw(); meter(); }, 'Pull parts out');
  function meter() {
    const m = MODES[off];
    fill.style.width = `${Math.max(0, Math.min(1.1, m.k)) / 1.1 * 100}%`;
    fill.classList.toggle('dc-hot', m.k < .995);
    left.textContent = pc0(m.k);
    flips.textContent = `${m.flips} of 160 answers flip · `;
    flips.classList.toggle('dc-hotflip', m.flips > 0);
    note.textContent = m.note;
  }
  meter();
}

const wrap = (s, maxW, fs) => {
  const lines = []; let cur = '';
  s.split(' ').forEach(w => { const t = cur ? cur + ' ' + w : w; if (t.length * fs * .54 > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
  if (cur) lines.push(cur);
  return lines;
};

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 77);
  const narrow = W < 560, fs = narrow ? 11 : 12.5;
  const ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', cool = 'var(--sd-blue)', hot = 'var(--sd-orange)';
  let seed = 300;
  const tone = c => c === 'pick' ? [cool, 'var(--sd-blue-soft)'] : c === 'lose' ? [hot, 'var(--sd-orange-soft)'] : c === 'io' ? [muted, 'var(--sd-panel)'] : [ink, 'var(--sd-card)'];
  const heavy = c => c === 'pick' || c === 'lose';
  const wire = (x1, y1, x2, y2, c) => sk.line(x1, y1, x2, y2, {stroke: tone(c)[0], width: heavy(c) ? 1.8 : 1.3, rough: .35, seed: seed++});
  const up = (x, y1, y2, c) => sk.arrow(x, y1, x, y2, {stroke: tone(c)[0], width: heavy(c) ? 1.8 : 1.3, head: 5, rough: .35, seed: seed++});
  const plus = (x, y, c) => {
    sk.ellipse(x, y, 15, 15, {stroke: tone(c)[0], fill: 'var(--sd-card)', fillStyle: 'solid', width: 1.3, rough: .4, seed: seed++});
    sk.line(x - 3.6, y, x + 3.6, y, {stroke: ink, width: 1.3, rough: 0, seed: seed++}); sk.line(x, y - 3.6, x, y + 3.6, {stroke: ink, width: 1.3, rough: 0, seed: seed++});
  };
  const box = (x, y, w, h, label, sub, c, pulled) => {
    const [stroke, fill] = tone(c);
    const g = sk.box(x, y, w, h, {r: 6, stroke: pulled ? faint : stroke, fill: pulled ? 'none' : fill, fillStyle: 'solid', width: pulled ? 1.2 : 1.6, rough: .7, seed: seed++});
    if (pulled) g.setAttribute('stroke-dasharray', '4 4');
    const code = label.startsWith('<|');
    sk.text(x + w / 2, y + (sub ? h / 2 - 6 : h / 2), label, {anchor: 'middle', hand: !code, cls: code ? 'sd-mono' : undefined, size: Math.min(fs + (code ? 0 : 2.5), (w - 8) / (label.length * .5)), color: pulled ? faint : ink});
    if (sub) sk.text(x + w / 2, y + h / 2 + 9, sub, {anchor: 'middle', hand: false, size: fs - 2.8, color: pulled ? faint : muted, cls: 'sd-mono'});
    if (pulled) {
      sk.line(x + 5, y + 5, x + w - 5, y + h - 5, {stroke: hot, width: 2.2, rough: .9, seed: seed++});
      sk.line(x + w - 5, y + 5, x + 5, y + h - 5, {stroke: hot, width: 2.2, rough: .9, seed: seed++});
    }
  };

  // the stream sits at sx, blocks hang to its left, notes sit to its right (or under each block on a phone)
  const sx = narrow ? W - 56 : Math.min(300, Math.round(W * .47)), bx1 = sx - 28;
  const nx = narrow ? 0 : sx + 82, nw = narrow ? sx - 18 : W - nx - 4;
  const notes = [];
  let y = 8;
  const noteH = n => 30 + wrap(n.body, nw, fs - 1).length * (fs + 4) + (n.math ? fs + 14 : 0);
  const place = (h, note) => {
    const t0 = y;
    if (narrow) { y += h; notes.push({...note, y: y + 8}); y += 8 + noteH(note); }
    else { const hh = Math.max(h, noteH(note)); notes.push({...note, y: t0, h: hh}); y += hh; }
    y += narrow ? 10 : 16;
    return t0;
  };
  // a row of blocks reading the stream at the bottom and writing back through a ⊕ at the top
  const row = (t0, items, c) => {
    const n = items.length, gap = 7, w = Math.min(n === 1 ? 160 : 88, (bx1 - gap * (n - 1)) / n), x0 = bx1 - n * w - (n - 1) * gap;
    const yw = t0 + 8, yb = t0 + 22, yr = t0 + 72;
    wire(x0 + w / 2, yw, sx, yw, c); plus(sx, yw, c);
    wire(sx, yr, x0 + w / 2, yr, c);
    items.forEach(([label, sub, pulled], i) => {
      const x = x0 + i * (w + gap);
      wire(x + w / 2, yb, x + w / 2, yw, c);
      up(x + w / 2, yr, yb + 37, c);
      box(x, yb, w, 36, label, sub, c, pulled);
    });
  };
  const gone = id => (off === 'top20' && TOP.has(id)) || (off === 'hub' && id === 'L22D26');

  // the score and the readout
  const top = place(92, {head: 'the readout', body: 'one fixed vector u. read through the base model’s vocabulary it means “yes”, so the score is just how loudly this token says yes.', math: 'score = u · x'});
  box(sx - 46, top, 92, 28, 'score', null, 'io');
  box(sx - 62, top + 52, 124, 32, 'readout  u · x', null, 'plain');
  up(sx, top + 52, top + 30, 'plain');

  // the writers: orange on a losing option, blue on the pick, both on the same stream
  const tl = place(80, {head: 'on a losing option', color: hot, body: 'these fire instead. they write “exclude”, “incorrect” and “failure”, and push “yes” down.'});
  row(tl, LOSER.map(([id, wd]) => [wd, pretty(id), gone(id)]), 'lose');
  const tp = place(80, {head: 'on the pick', color: cool, body: 'these fire. they write “true” and “yes” and push “no” and “not” down. the “true” and “yes” ones were already in the base model.'});
  row(tp, PICK.map(([id, wd]) => [wd, pretty(id), gone(id)]), 'pick');

  // DeltaNet head L22 D26
  const th = place(80, {head: 'DeltaNet head L22 D26', body: `one DeltaNet head at layer 22 (out of 768). the layers 17 to 19 units feed into it, and it drives the writer neurons above it. it never reads the text, only this token.`});
  row(th, [[gone('L22D26') ? 'pulled' : 'ΔNet head 26', 'layer 22 · L22 D26', gone('L22D26')]], 'plain');

  // layers 17 to 19
  const tr = place(80, {head: 'layers 17 to 19', body: 'early units right after the commit that feed into L22 D26. pulling one costs 3 to 5 times what it writes itself.'});
  row(tr, ROUTERS.map(([id, lab]) => [lab, pretty(id), gone(id)]), 'plain');

  // the token at the bottom
  const tt = place(76, {head: 'one option’s closing token', body: 'layers 0 to 16 carry the text, the question and the option’s words in here. every option runs this same circuit on its own token.'});
  box(sx - 62, tt + 44, 124, 28, '<|box_end|>', null, 'io');
  sk.line(sx, tt + 44, sx, tt + 6, {stroke: muted, width: 2, rough: .3, seed: seed++}).setAttribute('stroke-dasharray', '2 6');
  sk.text(sx + 12, tt + 24, 'x₁₆', {size: fs + 1, color: muted});

  // the residual stream itself, under everything
  svg.prepend(sk.line(sx, tt + 6, sx, top + 84, {stroke: muted, width: 2.6, rough: .3, seed: 9}));
  sk.text(sx + 12, top + 98, 'x₃₁', {size: fs + 1, color: muted});

  // one note per block, with a hand-drawn rule beside it on wide screens
  notes.forEach(n => {
    const ny = narrow ? n.y : n.y + 8;
    if (!narrow) sk.line(nx - 16, n.y + 4, nx - 16, n.y + n.h - 4, {stroke: 'var(--sd-line)', width: 1.4, rough: .6, seed: seed++});
    sk.text(nx, ny + 6, n.head, {size: fs + 3, color: n.color ?? ink});
    const lines = wrap(n.body, nw, fs - 1);
    lines.forEach((l, i) => sk.text(nx, ny + 27 + i * (fs + 4), l, {hand: false, size: fs - 1, color: muted}));
    if (n.math) sk.text(nx, ny + 27 + lines.length * (fs + 4) + 8, n.math, {size: fs + 3, color: ink});
  });
  return y;
}
