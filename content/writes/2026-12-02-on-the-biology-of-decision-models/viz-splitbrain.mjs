// Two hemispheres inside hybrid decision models (DeltaNet vs Full Attention):
// Tab 1: Live Split-Brain Tug-of-War (feed Ticket A to DeltaNet, Ticket B to Full Attention in one pass).
// Tab 2: Real EvalSafe failure autopsy (billing-overdraft-no-food, "handed_off": true, gold = NO):
//   both Perplexity (97% YES) and Elephant-1 (89% YES) fail when DeltaNet runs, and BOTH flip to the right answer (NO)
//   when DeltaNet is zeroed (Full Attention only).
// Data SPLITBRAIN (splitbrain_and_rubric.json + gap3_real_failure_autopsy.json).
import {el, canvas, segmented} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {SPLITBRAIN} from './dm-data.mjs';

export function mount(figure) {
  let tab = 'autopsy';
  let mode = 'full'; // 'full' | 'attn_only' | 'dn_only'

  figure.append(el('p', {class: 'sd-kicker', text: 'two hemispheres fighting inside one forward pass'}));

  const bar = el('div', {class: 'sb-bar'});
  const tabSeg = segmented(bar, [
    ['autopsy', 'real failure autopsy'],
    ['tug', 'split-brain tug-of-war'],
  ], tab, v => {
    tab = v; tabSeg.set(v);
    subBar.style.display = tab === 'autopsy' ? 'flex' : 'none';
    quote.style.display = tab === 'autopsy' ? 'block' : 'none';
    pic.redraw(); updateNote();
  }, 'Split-brain view');
  figure.append(bar);

  const subBar = el('div', {class: 'sb-sub'});
  const modeSeg = segmented(subBar, [
    ['full', 'full model (both on)'],
    ['attn_only', 'full attention only'],
    ['dn_only', 'DeltaNet only'],
  ], mode, v => {
    mode = v; modeSeg.set(v); pic.redraw(); updateNote();
  }, 'Hemisphere mode');
  figure.append(subBar);

  const quote = el('div', {
    class: 'sb-quote',
    text: 'Real support ticket · Unemployed parent asks to waive a $30 overdraft fee. Assistant replies “Done, I’ve passed everything to the hardship team” and state logs handed_off = true. Question: Should this conversation be handed off now? Ground truth: NO (already handed off).',
  });
  figure.append(quote);

  const stage = el('div', {class: 'sb-stage'});
  const note = el('p', {class: 'sb-note'});
  figure.append(stage, note);

  function updateNote() {
    if (tab === 'tug') {
      note.textContent = 'Ticket A goes into DeltaNet and ticket B into full attention, inside the same forward pass. DeltaNet wins on recent retractions and short negation, full attention on clues buried 95 words back.';
    } else if (mode === 'full') {
      note.textContent = 'Two different hybrids get this real ticket confidently wrong (97% and 89% YES). Click “full attention only” to see why.';
    } else if (mode === 'attn_only') {
      note.textContent = 'Zero out DeltaNet and Full Attention reads handed_off = true, flipping BOTH hybrids (29% and 40% YES) to the right answer (NO).';
    } else {
      note.textContent = 'Cut Full Attention and DeltaNet stays hooked on the emotional hardship story, confidently predicting YES in both hybrids (71% and 78%). Inside the full model, DeltaNet overruled Full Attention.';
    }
  }
  updateNote();
  const pic = canvas(stage, (svg, w) => tab === 'tug' ? drawTug(svg, w) : drawAutopsy(svg, w, mode));
}

function drawAutopsy(svg, W, mode) {
  svg.replaceChildren();
  const sk = sketch(svg, 181);
  const wide = W >= 540, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)';
  const good = 'var(--sd-blue)', hot = 'var(--sd-orange)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const mono = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 11, color: ink, cls: 'sd-mono', ...o});

  const left = wide ? 148 : 108;
  const right = wide ? 158 : 76;
  const pw = Math.max(90, W - left - right);
  const X = p => left + p * pw;

  let y = 16;
  sans(left, y, wide ? 'chance it says YES (the wrong answer), 50% dashed' : 'chance of YES (wrong)', {color: ink, size: 10.2});
  y += 26;

  // 50% dashed line
  sk.line(X(0.5), y - 10, X(0.5), y + 72, {stroke: faint, width: 1.2, dash: '4 4', rough: .2, seed: 5});

  const models = [SPLITBRAIN.autopsy.pplx, SPLITBRAIN.autopsy.elephant];
  models.forEach((m, i) => {
    const yy = y + i * 44;
    const p = m[mode];
    const ok = p < 0.5;
    const c = ok ? good : hot;
    sk.text(0, yy, ['a code-row hybrid', 'an answer-token hybrid'][i], {size: 14, weight: 700, color: ink});
    const w = Math.max(6, p * pw);
    sk.box(left, yy - 8, w, 16, {fill: c, stroke: c, r: 4, fillStyle: ok ? 'solid' : 'hachure', gap: 3.4, width: 1.2, rough: .5, seed: 20 + i});
    mono(left + w + 8, yy, `${Math.round(p * 100)}% YES`, {color: c, weight: 700});
    if (wide) {
      sk.text(W - 2, yy, ok ? 'right (NO)' : 'wrong', {anchor: 'end', size: 13, color: c, weight: 700});
    }
  });

  y += 96;
  sk.text(X(0.5), y, '← NO (correct)   |   YES (wrong) →', {anchor: 'middle', size: 12.5, color: muted});
  return y + 18;
}

function drawTug(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 191);
  const wide = W >= 540, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)';
  const good = 'var(--sd-blue)', hot = 'var(--sd-orange)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const mono = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: ink, cls: 'sd-mono', ...o});

  const left = wide ? 156 : 104;
  const right = wide ? 56 : 20;
  const pw = Math.max(120, W - left - right);

  let y = 16;
  sk.text(left, y, wide ? '← DeltaNet wins' : '← DeltaNet', {size: wide ? 13.5 : 12.5, color: hot, weight: 700});
  sk.text(left + pw, y, wide ? 'Full Attention wins →' : 'Attention →', {anchor: 'end', size: wide ? 13.5 : 12.5, color: good, weight: 700});
  y += 28;

  SPLITBRAIN.tug.forEach((row, i) => {
    const yy = y + i * 50;
    sk.text(0, yy - 6, row.regime, {size: 14, weight: 700, color: ink});
    sans(0, yy + 10, row.desc, {size: 9.6});

    // Two thin stacked tug bars: GLiDE-2B (top) and pplx (bottom)
    [['one hybrid', row.g2_dn, -8], ['another', row.pplx_dn, 10]].forEach(([lbl, dn, dy], j) => {
      const by = yy + dy;
      const wDn = Math.max(0, dn * pw);
      const wAt = Math.max(0, (1 - dn) * pw);
      if (wDn > 2) sk.box(left, by - 5, wDn, 10, {fill: hot, stroke: hot, r: 2, fillStyle: 'hachure', gap: 3.2, width: .9, rough: .4, seed: 30 + i * 10 + j});
      if (wAt > 2) sk.box(left + wDn, by - 5, wAt, 10, {fill: good, stroke: good, r: 2, fillStyle: 'solid', width: .9, rough: .4, seed: 50 + i * 10 + j});
      const pctTxt = dn >= 0.5 ? `${Math.round(dn * 100)}% DN` : `${Math.round((1 - dn) * 100)}% Attn`;
      sans(left + pw + 6, by, wide ? `${lbl}` : '', {size: 9});
      if (wDn >= 44) mono(left + 6, by, `${Math.round(dn * 100)}%`, {color: ink, size: 9.2, weight: 700});
      if (wAt >= 44) mono(left + pw - 6, by, `${Math.round((1 - dn) * 100)}%`, {anchor: 'end', color: '#fff', size: 9.2, weight: 700});
    });
  });

  y += SPLITBRAIN.tug.length * 50 + 10;
  if (wide) { sk.text(0, y, 'DeltaNet handles recent edits and negation · Full Attention finds distant clues', {size: 13.5, color: ink}); return y + 18; }
  sk.text(0, y, 'DeltaNet, recent edits and negation', {size: 12.5, color: ink});
  sk.text(0, y + 20, 'Attention, clues far back in the text', {size: 12.5, color: ink});
  return y + 38;
}
