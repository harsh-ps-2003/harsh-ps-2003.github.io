// Complete 2x2 surgical comparison on 438 fresh long traces (269 AgentDojo injections + 169 SWE coding runs):
// (damped half-steps vs undamped surgery gate) x (full prompt vs tail-only with context pinned to pass 1).
// Interactive slice selector. Data TAILGATE (xsurgery_tail_and_damp.py on GLiDE-2B, H2O-Lightning-4B, GLiDE-9B).
import {el, canvas, segmented} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {TAILGATE, NAME} from './loop-data.mjs';

const SLICES = [
  ['all_438', 'all 438 fresh traces'],
  ['agentdojo_long', '269 agent injections'],
  ['swe_fresh', '169 coding runs'],
];

const NOTES = {
  all_438: 'Tail-only damped looping keeps 77% of the log-prob gain on the answer-token model and the built-in loop while reading the context once, and 131% on the code-row model. On the code-row model, tail-only gating beats looping the whole prompt (+5.0 vs +2.7 pts).',
  agentdojo_long: 'On long injection traces, damped half-steps break zero answers on the built-in loop, full (16/0) and tail-only (12/0, +4.5 pts), and 35/0 full (23/3 tail-only) on the answer-token model. On the code-row model, tail-only gating jumps from +1.5 to +5.2 pts.',
  swe_fresh: 'On fresh coding runs, the code-row model’s full undamped gate breaks 13 fixed runs through a "no" lean. Pinning the context to pass 1 cuts those broken runs to 5 while keeping +4.7 pts, and tail-only damped lifts coding from 0.0 to +1.8 pts.',
};

const pts = x => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(1)}`;

export function mount(figure) {
  let slice = 'all_438';
  figure.append(el('p', {class: 'sd-kicker', text: '2×2 comparison on 438 fresh long traces, full vs tail-only × damped vs gate'}));

  const bar = el('div', {class: 'tg-bar'});
  const seg = segmented(bar, SLICES, slice, v => { slice = v; seg.set(v); pic.redraw(); note.textContent = NOTES[slice]; }, 'Fresh long-trace slice');
  figure.append(bar);

  const leg = el('div', {class: 'tg-legend'},
    el('span', {class: 'tg-key'}, el('i', {class: 'tg-sw tg-sw-damp'}), el('span', {text: 'damped, full'})),
    el('span', {class: 'tg-key'}, el('i', {class: 'tg-sw tg-sw-dtail'}), el('span', {text: 'damped, tail-only'})),
    el('span', {class: 'tg-key'}, el('i', {class: 'tg-sw tg-sw-full'}), el('span', {text: 'gate, full'})),
    el('span', {class: 'tg-key'}, el('i', {class: 'tg-sw tg-sw-tail'}), el('span', {text: 'gate, tail-only'})),
  );
  figure.append(leg);

  const stage = el('div', {class: 'tg-stage'});
  const note = el('p', {class: 'tg-note', text: NOTES[slice]});
  figure.append(stage, note);
  const pic = canvas(stage, (svg, w) => draw(svg, w, slice));
}

function draw(svg, W, slice) {
  svg.replaceChildren();
  const sk = sketch(svg, 113);
  const wide = W >= 560, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)';
  const good = 'var(--sd-blue)', hot = 'var(--sd-orange)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const mono = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: ink, cls: 'sd-mono', ...o});

  const left = wide ? 142 : 112;
  const right = wide ? 182 : 92;
  const pw = Math.max(90, W - left - right);
  const lo = -2, hi = slice === 'agentdojo_long' ? 16 : (slice === 'all_438' ? 12 : 8);
  const X = v => left + (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * pw;
  const X0 = X(0);

  let y = 14;
  let seed = 1;
  sans(left, y, 'accuracy change vs no loop, points', {color: ink, size: 10.5});
  y += 22;

  const fmtLp = v => `${v >= 0 ? '+' : '−'}${Math.abs(v) < 0.01 ? Math.abs(v).toFixed(3) : Math.abs(v).toFixed(2)}`;

  TAILGATE.models.forEach((m) => {
    sk.text(0, y, NAME[m.label] ?? m.label, {size: 14.5, weight: 700, color: ink});
    sans(wide ? 168 : 0, wide ? y + 1 : y + 16, `baseline ${(m.damped[slice].acc0 * 100).toFixed(1)}%, routed ${m.gate}`, {size: 10});
    y += wide ? 22 : 32;

    const rows = [
      {name: 'damped (full)', r: m.damped[slice], c: good, style: 'solid'},
      {name: 'damped (tail-only)', r: m.qonly_damped[slice], c: good, style: 'hachure'},
      {name: `gate full (${m.gate})`, r: m.full_gate[slice], c: muted, style: 'solid'},
      {name: `gate tail (${m.gate})`, r: m.qonly_gate[slice], c: hot, style: 'hachure'},
    ];

    rows.forEach((row, ri) => {
      const yy = y + ri * 24;
      const v = (row.r.acc - row.r.acc0) * 100;
      sans(left - 8, yy, row.name, {anchor: 'end', color: ink, size: wide ? 10.2 : 9.4});
      sk.line(X0, yy - 8.5, X0, yy + 8.5, {stroke: faint, width: 1, rough: .2, seed: 10 + seed++});
      if (Math.abs(v) > 0.05) {
        const x1 = Math.min(X0, X(v));
        const bw = Math.max(3, Math.abs(X(v) - X0));
        sk.box(x1, yy - 6, bw, 12, {
          fill: row.c, stroke: row.c, r: 3,
          fillStyle: row.style, gap: 3.4, width: row.style === 'solid' ? 0.9 : 1.1,
          rough: .45, seed: 30 + seed++,
        });
      }
      const tx = Math.max(X0, X(v)) + 8;
      mono(tx, yy, pts(v), {color: row.c, weight: 700, size: 10.8});
      const detail = wide
        ? `${row.r.fixed}/${row.r.broke} fix/brk, dlogp ${fmtLp(row.r.dlogp)}`
        : `${row.r.fixed}/${row.r.broke}`;
      sans(tx + (Math.abs(v) >= 10 ? 40 : 34), yy, detail, {size: 9.7});
    });
    y += rows.length * 24 + 18;
  });

  const ticks = hi === 16 ? [0, 5, 10, 15] : (hi === 12 ? [0, 4, 8, 12] : [-2, 0, 2, 4, 6, 8]);
  sk.line(left, y - 8, left + pw, y - 8, {stroke: 'var(--sd-line)', width: 1, rough: .2, seed: 200});
  ticks.forEach(t => sans(X(t), y + 4, t > 0 ? `+${t}` : String(t), {anchor: 'middle', size: 9.5, color: faint}));
  return y + 16;
}
