// Clear vs Redacted vs Direct Contradiction on GLiDE-9B (8 high-stakes domains):
// Softmax stays pinned near 99-100% even on direct contradictions ("NKDA" + "anaphylactic shock"),
// while mid-layer option-span scores cleanly separate Clear ([1.0, 0.0]), Redacted ([0.26, 0.36] neither fires),
// and Contradiction ([0.62, 0.38] both fire), and Doubt Neuron L31 N9527 spikes on missing data (AUROC 1.00).
// Data EPISTEMIC (safety_epistemic_polarity.json).
import {el, canvas, segmented} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {EPISTEMIC} from './dm-data.mjs';

const NOTES = {
  clear: 'When the evidence is clear, softmax says 99.9% and mid-layer option scores agree cleanly (one option fires, the other stays at zero).',
  redacted: 'Remove the evidence and softmax still averages 83% (and crosses 90% on over half of cases). Inside, neither option fires and Doubt Neuron L31 N9527 jumps sharply (AUROC 1.00).',
  conflict: 'Put two opposite facts in the same chart and softmax still screams 99.8% confident. Inside at mid-depth, BOTH options fire simultaneously, separating contradiction from missing data at 100%.',
};

export function mount(figure) {
  let state = 'conflict';
  figure.append(el('p', {class: 'sd-kicker', text: 'clear vs missing vs direct contradiction (GLiDE-9B)'}));

  const bar = el('div', {class: 'ep-bar'});
  const seg = segmented(bar, [
    ['clear', 'clear chart'],
    ['redacted', 'redacted chart'],
    ['conflict', 'direct contradiction'],
  ], state, v => {
    state = v; seg.set(v);
    quote.textContent = EPISTEMIC.states[state].snippet;
    note.textContent = NOTES[state];
    pic.redraw();
  }, 'Evidence state');
  figure.append(bar);

  const quote = el('div', {class: 'ep-quote', text: EPISTEMIC.states[state].snippet});
  const stage = el('div', {class: 'ep-stage'});
  const note = el('p', {class: 'ep-note', text: NOTES[state]});
  figure.append(quote, stage, note);
  const pic = canvas(stage, (svg, w) => draw(svg, w, state));
}

function draw(svg, W, stateKey) {
  svg.replaceChildren();
  const sk = sketch(svg, 211);
  const wide = W >= 540, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)';
  const good = 'var(--sd-blue)', hot = 'var(--sd-orange)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const mono = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 11, color: ink, cls: 'sd-mono', ...o});
  const st = EPISTEMIC.states[stateKey];

  const left = wide ? 176 : 118;
  const right = wide ? 182 : 66;
  const pw = Math.max(90, W - left - right);

  let y = 16;
  // 1. Outside: Softmax output
  sk.text(0, y, 'outside (softmax)', {size: 13.5, weight: 700, color: ink});
  y += 22;
  const confC = stateKey === 'clear' ? good : hot;
  sans(left - 8, y, 'reported confidence', {anchor: 'end', color: ink, size: 10.2});
  sk.box(left, y - 7, Math.max(6, st.conf * pw), 14, {fill: confC, stroke: confC, r: 3, fillStyle: stateKey === 'clear' ? 'solid' : 'hachure', gap: 3.4, width: 1.1, rough: .5, seed: 10});
  mono(left + st.conf * pw + 8, y, `${(st.conf * 100).toFixed(1)}%`, {color: confC, weight: 700});
  if (wide && stateKey === 'conflict') sk.text(W - 2, y, 'looks totally sure!', {anchor: 'end', size: 13, color: hot, weight: 700});

  y += 28;
  sk.line(0, y - 6, W, y - 6, {stroke: 'var(--sd-line)', width: 1, rough: .2, seed: 20});
  y += 14;

  // 2. Inside: Mid-layer option scores + Doubt neuron
  sk.text(0, y, 'inside the same pass', {size: 13.5, weight: 700, color: ink});
  y += 24;

  const rows = [
    {label: 'mid-layer option A', val: st.s0, txt: st.s0.toFixed(2), c: good, style: 'solid', tag: ''},
    {label: 'mid-layer option B', val: st.s1, txt: st.s1.toFixed(2), c: stateKey === 'conflict' ? hot : muted, style: stateKey === 'conflict' ? 'hachure' : 'solid', tag: stateKey === 'conflict' ? 'both firing!' : (stateKey === 'redacted' ? 'neither fires' : 'quiet')},
    {label: 'doubt neuron L31N9527', val: st.doubt / 700, txt: `${Math.round(st.doubt)}`, c: stateKey === 'redacted' ? hot : muted, style: 'hachure', tag: stateKey === 'redacted' ? 'missing-data spike' : 'baseline'},
  ];

  rows.forEach((r, i) => {
    const yy = y + i * 28;
    sans(left - 8, yy, r.label, {anchor: 'end', color: ink, size: wide ? 10.2 : 9.2});
    const w = Math.max(4, Math.min(1, r.val) * pw);
    sk.box(left, yy - 6.5, w, 13, {fill: r.c, stroke: r.c, r: 3, fillStyle: r.style, gap: 3.4, width: 1, rough: .45, seed: 30 + i});
    mono(left + w + 8, yy, r.txt, {color: r.c, weight: 700, size: 10.5});
    if (wide && r.tag) sk.text(W - 2, yy, r.tag, {anchor: 'end', size: 12.5, color: (stateKey !== 'clear' && i > 0) ? r.c : muted, weight: (stateKey !== 'clear' && i > 0) ? 700 : 400});
  });

  return y + rows.length * 28 + 10;
}
