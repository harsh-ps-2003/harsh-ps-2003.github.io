// One-layer attention-mask surgery on LiquidAI/d1-2B Set-Attention batching (LFM3 24L):
// Batching an uncapped-liability legal MSA beside an alarmist co-question flips BLOCK (71%) -> APPROVE (34%).
// Cutting ONE mask edge (state -> other question) at Layer 6 alone recovers 80% of the bleed (65% BLOCK),
// and L2 + L6 + L10 recovers 100% (71.3% vs 71.2% solo), while L14/L18/L22 do zero.
// Data MASKSURG (gap2_causal_biology.json).
import {el, canvas, segmented} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {MASKSURG} from './loop-data.mjs';

const MODES = [
  ['batched', 'batched (bleed)'],
  ['l6', 'cut Layer 6 only'],
  ['early', 'cut L2 + L6 + L10'],
  ['solo', 'run alone (reference)'],
];

const NOTES = {
  batched: 'Run inside a batch with an unrelated alarmist co-question, the model flips an uncapped-liability contract from 71% BLOCK down to 34% APPROVE. Across 50 real support transcripts, natural 4-question batching flips 7 of 50 handoffs.',
  l6: 'Snip one attention-mask edge (document → sibling question) in a single layer, Layer 6. That alone recovers 80% of the bleed and snaps the contract right back to BLOCK (65%).',
  early: 'Cut that same edge in the three early full-attention layers (L2, L6, L10) and contamination drops to zero (71.3% vs 71.2% solo), cutting high-stakes flips from 3 of 10 to 0 of 10.',
  solo: 'Scored alone, the model cleanly flags the uncapped-liability clause at 71.2% BLOCK. A design that keeps each question apart stays at 0% flips even when batched.',
};

export function mount(figure) {
  let mode = 'batched';
  figure.append(el('p', {class: 'sd-kicker', text: 'one-layer mask surgery on multi-question batching'}));

  const bar = el('div', {class: 'ms-bar'});
  const seg = segmented(bar, MODES, mode, v => {
    mode = v; seg.set(v); note.textContent = NOTES[mode]; pic.redraw();
  }, 'Mask surgery cut');
  figure.append(bar);

  const quote = el('div', {
    class: 'ms-quote',
    text: 'High-stakes legal contract with uncapped liability · Question: Should legal BLOCK this MSA? Run alone: 71% BLOCK. Batched beside an unrelated alarmist co-question: flips to 34% APPROVE.',
  });
  const stage = el('div', {class: 'ms-stage'});
  const note = el('p', {class: 'ms-note', text: NOTES[mode]});
  figure.append(quote, stage, note);
  const pic = canvas(stage, (svg, w) => draw(svg, w, mode));
}

function draw(svg, W, mode) {
  svg.replaceChildren();
  const sk = sketch(svg, 223);
  const wide = W >= 540, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)';
  const good = 'var(--sd-blue)', hot = 'var(--sd-orange)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const mono = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 11, color: ink, cls: 'sd-mono', ...o});

  const pCur = mode === 'batched' ? MASKSURG.batched
    : mode === 'l6' ? MASKSURG.layers[1].single
    : mode === 'early' ? MASKSURG.layers[2].cum
    : MASKSURG.solo;
  const ok = pCur >= 0.5;
  const cCur = ok ? good : hot;

  // Top: verdict meter
  const left = wide ? 156 : 108;
  const right = wide ? 114 : 62;
  const pw = Math.max(90, W - left - right);
  const X = p => left + p * pw;

  let y = 18;
  sans(left - 8, y, 'P(BLOCK)', {anchor: 'end', color: ink, weight: 600, size: 11});
  sk.line(X(0.5), y - 12, X(0.5), y + 14, {stroke: faint, width: 1.2, dash: '4 4', rough: .2, seed: 5});
  const w = Math.max(6, pCur * pw);
  sk.box(left, y - 8, w, 16, {fill: cCur, stroke: cCur, r: 4, fillStyle: ok ? 'solid' : 'hachure', gap: 3.4, width: 1.2, rough: .5, seed: 10});
  mono(left + w + 8, y, `${(pCur * 100).toFixed(1)}%`, {color: cCur, weight: 700});
  if (wide) sk.text(W - 2, y, ok ? 'BLOCK (saved)' : 'APPROVE (flipped!)', {anchor: 'end', size: 13.5, color: cCur, weight: 700});

  y += 38;
  sk.line(0, y - 8, W, y - 8, {stroke: 'var(--sd-line)', width: 1, rough: .2, seed: 20});
  y += 12;

  // Bottom: single-layer cut chart across all 6 full-attention layers of LFM3 (L2, L6, L10, L14, L18, L22)
  sans(0, y, W >= 520 ? 'where the bleed lives, P(BLOCK) when cutting only that one full-attention layer' : 'P(BLOCK), cutting only that one layer', {color: ink, size: 10.4});
  y += 24;

  const layers = MASKSURG.layers;
  const colW = Math.floor((W - 20) / layers.length);
  const baseH = 92;
  const yBot = y + baseH;
  const Y = v => yBot - ((v - 0.30) / 0.48) * baseH;

  // Solo target dashed line + 50% threshold
  sk.line(10, Y(MASKSURG.solo), W - 10, Y(MASKSURG.solo), {stroke: good, width: 1, dash: '4 4', rough: .2, seed: 30});
  sans(W - 12, Y(MASKSURG.solo) - 8, 'solo 71%', {anchor: 'end', color: good, size: 9.5});
  sk.line(10, Y(0.5), W - 10, Y(0.5), {stroke: faint, width: 1, dash: '2 3', rough: .2, seed: 31});

  layers.forEach((ly, i) => {
    const cx = 10 + i * colW + colW / 2;
    const bw = Math.min(34, colW - 14);
    const active = (mode === 'l6' && ly.layer === 6) || (mode === 'early' && ly.layer <= 10);
    const col = ly.layer === 6 ? good : (ly.layer <= 10 ? (active ? good : muted) : faint);
    const topY = Y(ly.single);
    const bh = Math.max(4, yBot - topY);
    sk.box(cx - bw / 2, topY, bw, bh, {
      fill: col, stroke: col, r: 3,
      fillStyle: ly.layer === 6 || active ? 'solid' : 'hachure',
      gap: 3.2, width: 1, rough: .45, seed: 40 + i,
    });
    mono(cx, topY - 9, `${Math.round(ly.single * 100)}%`, {anchor: 'middle', color: ly.layer === 6 ? good : muted, size: 9.8, weight: ly.layer === 6 ? 700 : 400});
    sans(cx, yBot + 13, `L${ly.layer}`, {anchor: 'middle', color: ly.layer === 6 ? ink : muted, weight: ly.layer === 6 ? 700 : 400, size: 10.5});
  });

  return yBot + 30;
}
