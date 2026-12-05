// What goes into a decision model and what comes out, hand-drawn. One prompt card in 3 parts, the context (the only
// evidence it gets), the question and the options, an arrow for the single forward pass, and one % per option. Tabs
// switch between 3 real decisions of a causal pointer-head model (a review, a support ticket, an email), so the same
// shape does 3 different jobs. The card fits the example on show, so the opening view has no empty room.
// Data EXAMPLES.
import {el, canvas, segmented} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {EXAMPLES} from './dm-data.mjs';

const wrap = (s, maxW, fs, k = .53) => {
  const lines = []; let cur = '';
  s.split(' ').forEach(w => { const t = cur ? `${cur} ${w}` : w; if (t.length * fs * k > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
  if (cur) lines.push(cur);
  return lines;
};
const pct = p => p < .01 ? '<1%' : `${Math.round(p * 100)}%`;

export function mount(figure) {
  let pick = 0;
  figure.append(el('p', {class: 'sd-kicker', text: 'what goes in, what comes out'}));
  const bar = el('div', {class: 'in-bar'});
  const seg = segmented(bar, EXAMPLES.map((e, i) => [String(i), e.kind]), '0', v => { pick = +v; seg.set(v); pic.redraw(); }, 'example decision');
  figure.append(bar);
  const stage = el('div', {class: 'in-stage'});
  figure.append(stage);
  const pic = canvas(stage, (svg, w) => draw(svg, w, pick));
  pic.svg.setAttribute('aria-label', EXAMPLES.map(e => `${e.kind}. context: ${e.text} question: ${e.question} options: ${e.options.map((o, i) => `${o} ${pct(e.full.p[i])}`).join(', ')}`).join('. '));
  figure.append(el('div', {class: 'sd-foot'}, el('span', {class: 'sd-note', text: 'real outputs of a causal pointer-head model. every design takes the same 3 parts.'})));
}

function draw(svg, W, pick) {
  svg.replaceChildren();
  const sk = sketch(svg, 77);
  const narrow = W < 600;
  const ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', blue = 'var(--sd-blue)';
  const plain = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 11, color: muted, ...o});
  const fs = narrow ? 12.5 : 13, lh = fs + 5, pad = 14, chipH = 28, chipGap = 8;
  const ex = EXAMPLES[pick];

  const cardW = narrow ? W - 2 : Math.round(W * .6), inner = cardW - pad * 2;
  const chipW = o => o.length * fs * .56 + 20;
  const chipRows = opts => { let rows = 1, x = 0; opts.forEach(o => { const w = chipW(o); if (x && x + w > inner) { rows++; x = 0; } x += w + chipGap; }); return rows; };
  const maxText = wrap(ex.text, inner, fs).length, maxQ = wrap(ex.question, inner, fs).length, maxChips = chipRows(ex.options);
  const tagH = 24;
  const cardH = pad + tagH + maxText * lh + 14 + tagH + maxQ * lh + 14 + tagH + maxChips * (chipH + chipGap) - chipGap + pad;

  sk.box(1, 2, cardW - 2, cardH, {r: 10, stroke: faint, fill: 'var(--sd-card)', width: 1.2, rough: .7, seed: 1});
  let y = 2 + pad;
  const part = (name, note) => {
    const t = sk.text(pad, y + 8, name, {size: 14.5, color: ink});
    plain(pad + name.length * 14.5 * .52 + 10, y + 9, note, {size: 11});
    y += tagH;
    return t;
  };
  const divider = () => { sk.line(pad, y + 6, cardW - pad, y + 6, {stroke: 'var(--sd-line)', width: 1, dash: '4 4', rough: .3, seed: Math.round(y)}); y += 14; };

  part('the context', 'the only evidence it gets');
  wrap(ex.text, inner, fs).forEach((l, i) => plain(pad, y + 7 + i * lh, l, {size: fs, color: ink}));
  y += maxText * lh; divider();
  part('the question', 'what to decide');
  wrap(ex.question, inner, fs).forEach((l, i) => plain(pad, y + 7 + i * lh, l, {size: fs, color: ink}));
  y += maxQ * lh; divider();
  part('the options', 'the allowed answers');
  let cx = pad, cy = y;
  ex.options.forEach((o, i) => {
    const w = chipW(o);
    if (cx > pad && cx + w > cardW - pad) { cx = pad; cy += chipH + chipGap; }
    sk.box(cx, cy, w, chipH, {r: 8, stroke: muted, fill: 'var(--sd-panel)', width: 1.1, rough: .6, seed: 10 + i});
    plain(cx + w / 2, cy + chipH / 2 + 1, o, {anchor: 'middle', size: fs, color: ink});
    cx += w + chipGap;
  });

  // one forward pass, then one % per option
  const rows = ex.options.map((o, i) => [o, ex.full.p[i]]), best = Math.max(...ex.full.p);
  const rowH = 40, colH = 26 + rows.length * rowH;
  let x0, rw, ry;
  if (narrow) {
    const ay = 2 + cardH + 8;
    sk.arrow(W / 2, ay, W / 2, ay + 40, {stroke: muted, width: 1.4, rough: .6, head: 8});
    sk.text(W / 2 + 14, ay + 14, '1 forward pass', {size: 13, color: muted});
    sk.text(W / 2 + 14, ay + 30, '0 tokens out', {size: 13, color: muted});
    x0 = 0; rw = W; ry = ay + 52;
  } else {
    x0 = cardW + 104; rw = W - x0; ry = 2 + (cardH - colH) / 2;
    const ay = 2 + cardH / 2;
    sk.arrow(cardW + 12, ay, x0 - 14, ay, {stroke: muted, width: 1.4, rough: .6, head: 8});
    sk.text((cardW + x0) / 2, ay - 14, '1 forward pass', {anchor: 'middle', size: 13, color: muted});
    sk.text((cardW + x0) / 2, ay + 15, '0 tokens out', {anchor: 'middle', size: 13, color: muted});
  }
  sk.text(x0, ry + 9, 'one % per option', {size: 14.5, color: ink});
  rows.forEach(([o, p], i) => {
    const top = ry + 26 + i * rowH, win = p === best;
    plain(x0, top + 8, o, {size: 12, color: win ? ink : muted, weight: win ? 600 : undefined});
    sk.text(x0 + rw - 2, top + 8, pct(p), {anchor: 'end', hand: false, size: 12, color: win ? blue : muted, cls: 'sd-mono', weight: 600});
    sk.box(x0, top + 17, rw - 2, 12, {r: 4, stroke: 'var(--sd-line)', width: 1, rough: .4, seed: 30 + i});
    if (p >= .01) sk.box(x0, top + 17, Math.max(5, (rw - 2) * p), 12, {r: 4, stroke: win ? blue : faint, fill: win ? blue : faint, fillStyle: win ? 'solid' : 'hachure', gap: 3, width: 1.1, rough: .5, seed: 40 + i});
  });
  return Math.max(2 + cardH, ry + colH) + 4;
}
