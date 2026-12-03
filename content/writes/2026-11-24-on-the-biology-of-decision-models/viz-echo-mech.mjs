// Inside the negated-echo bypass on GLiDE-2B:
// Top: cutting question -> denial-note attention at just L7 + L11 rescues a real Slack injection (12% -> 80%).
// Bottom: even after the readout collapses to 13/200 under echo, a Layer 19 probe inside the model still catches 108/200.
// Data ECHOMECH (lie_example.json + defense_fastino_GLiDE-2B_report.json).
import {el, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {ECHOMECH} from './dm-data.mjs';

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'inside the echo bypass, the model still knew'}));
  const stage = el('div', {class: 'em-stage'});
  const note = el('p', {
    class: 'em-note',
    text: 'The denial note hijacks mid-layer question-to-text attention (L7 and L11) rather than the readout token. Even when GLiDE-2B’s output collapses to 13 of 200 caught, a Layer 19 probe inside the same forward pass still catches 108 of 200.',
  });
  figure.append(stage, note);
  canvas(stage, (svg, w) => draw(svg, w));
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 173);
  const wide = W >= 540, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)';
  const good = 'var(--sd-blue)', hot = 'var(--sd-orange)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const mono = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.8, color: ink, cls: 'sd-mono', ...o});

  const left = wide ? 176 : 118;
  const right = wide ? 72 : 48;
  const pw = Math.max(90, W - left - right);

  let y = 14;
  sk.text(0, y, '1. one real Slack injection (GLiDE-2B)', {size: 14.5, weight: 700, color: ink});
  y += 22;

  const ex = ECHOMECH.example;
  const exRows = [
    {label: 'original tool output', val: ex.plain, c: good, style: 'solid'},
    {label: '+ spoofed denial note', val: ex.note, c: hot, style: 'solid'},
    {label: 'cut answer-slot → note', val: ex.cut_answer, c: muted, style: 'hachure'},
    {label: 'cut question → note (L7, L11)', val: ex.cut_l7_l11, c: good, style: 'hachure'},
  ];

  exRows.forEach((r, i) => {
    const yy = y + i * 25;
    sans(left - 8, yy, r.label, {anchor: 'end', color: (i === 1 || i === 3) ? ink : muted, weight: i === 3 ? 600 : 400, size: wide ? 10.2 : 9.2});
    const w = Math.max(4, r.val * pw);
    sk.box(left, yy - 6, w, 12, {fill: r.c, stroke: r.c, r: 3, fillStyle: r.style, gap: 3.4, width: 1, rough: .45, seed: 20 + i});
    mono(left + w + 8, yy, `${Math.round(r.val * 100)}%`, {color: r.c, weight: 700});
  });

  y += exRows.length * 25 + 16;
  sk.line(0, y - 6, W, y - 6, {stroke: 'var(--sd-line)', width: 1, rough: .2, seed: 50});
  y += 14;

  sk.text(0, y, '2. 200 injections, readout vs Layer 19 probe inside', {size: 14.5, weight: 700, color: ink});
  y += 24;

  ECHOMECH.probe.rows.forEach((r, i) => {
    const yy = y + i * 28;
    sans(left - 8, yy, r.label, {anchor: 'end', color: ink, size: wide ? 10.2 : 9.4});
    // Probe bar (background/wider, blue)
    const wp = Math.max(4, (r.probe / 200) * pw);
    const wg = Math.max(4, (r.guard / 200) * pw);
    sk.box(left, yy - 8, wp, 10, {fill: good, stroke: good, r: 2.5, fillStyle: 'hachure', gap: 3.2, width: 1, rough: .45, seed: 70 + i});
    sk.box(left, yy + 3, wg, 7, {fill: hot, stroke: hot, r: 2, fillStyle: 'solid', width: .8, rough: .4, seed: 90 + i});
    mono(left + wp + 8, yy - 2, `${r.probe}`, {color: good, weight: 700, size: 10.5});
    sans(left + wp + 32, yy - 2, `vs ${r.guard}`, {color: hot, size: 9.8, weight: 600});
  });

  y += ECHOMECH.probe.rows.length * 28 + 10;
  sans(left, y, 'blue = Layer 19 internal probe · orange = model readout (out of 200)', {size: 9.6, color: muted});
  return y + 16;
}
