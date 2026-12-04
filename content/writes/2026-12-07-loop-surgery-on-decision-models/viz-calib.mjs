// Calibration vs loop surgery on unseen long traces:
// compares plain default (0.5 cut-off), best loop (0.5 cut-off), and plain + 5-fold out-of-fold cut-off (zero looping),
// alongside exact AUROC before and after looping. Data CALIB (xroute_*.json + xsurgery_td_*.json).
import {el, canvas, segmented} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {CALIB, NAME} from './loop-data.mjs';

const SLICES = [
  ['swe_fresh', '169 coding runs (balanced)'],
  ['agentdojo_all', '538 agent traces (71 clean)'],
  ['agentdojo_long', '269 long agent traces'],
];

const NOTES = {
  swe_fresh: 'On balanced coding runs (69 fixed, 100 not), fitting one scalar cut-off on the plain unlooped model adds +8.9 to +12.4 points (balanced acc +6 to +8). Looping leaves AUROC flat or slightly lower on every model.',
  agentdojo_all: 'Across all 538 AgentDojo traces (467 injected, 71 clean), plain models already rank at 0.92 to 0.98 AUROC. A fitted cut-off jumps accuracy +12.5 to +36.2 points (balanced acc 89 to 93%) with zero extra compute.',
  agentdojo_long: 'On the 269 long traces ("always injected" = 94.8%), plain models already rank at 0.93 to 0.97 AUROC. One real ranking exception stands out, damped looping lifts the answer-token model’s AUROC from 0.934 to 0.968 (balanced acc 82% to 92%).',
};

export function mount(figure) {
  let slice = 'swe_fresh';
  figure.append(el('p', {class: 'sd-kicker', text: 'fitting one cut-off vs adding a loop, accuracy and ranking (AUROC)'}));

  const bar = el('div', {class: 'cb-bar'});
  const seg = segmented(bar, SLICES, slice, v => { slice = v; seg.set(v); pic.redraw(); note.textContent = NOTES[slice]; }, 'Calibration benchmark slice');
  figure.append(bar);

  const leg = el('div', {class: 'cb-legend'},
    el('span', {class: 'cb-key'}, el('i', {class: 'cb-sw cb-sw-plain'}), el('span', {text: 'plain model (0.5 cut-off)'})),
    el('span', {class: 'cb-key'}, el('i', {class: 'cb-sw cb-sw-loop'}), el('span', {text: 'best loop (0.5 cut-off)'})),
    el('span', {class: 'cb-key'}, el('i', {class: 'cb-sw cb-sw-cut'}), el('span', {text: 'plain + fitted cut-off (no loop)'})),
  );
  figure.append(leg);

  const stage = el('div', {class: 'cb-stage'});
  const note = el('p', {class: 'cb-note', text: NOTES[slice]});
  figure.append(stage, note);
  const pic = canvas(stage, (svg, w) => draw(svg, w, slice));
}

function draw(svg, W, slice) {
  svg.replaceChildren();
  const sk = sketch(svg, 131);
  const wide = W >= 560, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)';
  const good = 'var(--sd-blue)', hot = 'var(--sd-orange)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const mono = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: ink, cls: 'sd-mono', ...o});

  const left = wide ? 152 : 112;
  const right = wide ? 168 : 68;
  const pw = Math.max(90, W - left - right);
  const lo = 0.35, hi = 1.0;
  const X = v => left + (Math.max(lo, Math.min(hi, v)) - lo) / (hi - lo) * pw;

  let y = 14;
  let seed = 1;
  sans(left, y, 'accuracy (%)', {color: ink, size: 10.5});
  if (wide) sans(W - right + 14, y, 'ranking (AUROC)', {color: ink, size: 10.5});
  y += 22;

  CALIB.models.forEach((m) => {
    const r = m[slice];
    sk.text(0, y, NAME[m.label] ?? m.label, {size: 14.5, weight: 700, color: ink});
    const baccTxt = `balanced acc ${(r.plain_bacc * 100).toFixed(0)}% → ${(r.oof_bacc * 100).toFixed(0)}% (cut-off ${r.med_t.toFixed(2)})`;
    sans(wide ? 152 : 0, wide ? y + 1 : y + 16, baccTxt, {size: 9.8});
    y += wide ? 22 : 32;

    const loopTag = (m.label === 'GLiDE-2B' && slice === 'agentdojo_all') ? 'full gate g=1'
      : (m.label === 'H2O-Lightning-4B' && slice === 'agentdojo_long') ? 'damped loop'
      : m.loop_name;
    const rows = [
      {name: 'plain (0.5)', val: r.plain_acc, c: muted, style: 'solid', extra: `plain ${r.plain_auc.toFixed(3)}`},
      {name: `loop (${loopTag})`, val: r.loop_acc, c: hot, style: 'hachure', extra: `loop  ${r.loop_auc.toFixed(3)}`},
      {name: 'plain + cut-off', val: r.oof_acc, c: good, style: 'solid', extra: `+${((r.oof_acc - r.plain_acc) * 100).toFixed(1)} pts, free`},
    ];

    rows.forEach((row, ri) => {
      const yy = y + ri * 24;
      sans(left - 8, yy, row.name, {anchor: 'end', color: ri === 2 ? ink : muted, weight: ri === 2 ? 600 : 400, size: wide ? 10 : 9.2});
      const bw = Math.max(4, X(row.val) - left);
      sk.box(left, yy - 6, bw, 12, {
        fill: row.c, stroke: row.c, r: 3,
        fillStyle: row.style, gap: 3.4, width: row.style === 'solid' ? 0.9 : 1.1,
        rough: .45, seed: 20 + seed++,
      });
      mono(left + bw + 7, yy, `${(row.val * 100).toFixed(1)}%`, {color: row.c, weight: 700, size: 10.5});
      if (wide) {
        const aucUp = ri === 1 && (r.loop_auc - r.plain_auc) >= 0.015;
        sans(W - right + 14, yy, row.extra, {
          color: ri === 2 ? good : (aucUp ? hot : muted),
          weight: (ri === 2 || aucUp) ? 600 : 400,
          size: 10,
        });
      }
    });
    y += rows.length * 24 + 18;
  });

  const ticks = [0.4, 0.6, 0.8, 1.0];
  sk.line(left, y - 8, left + pw, y - 8, {stroke: 'var(--sd-line)', width: 1, rough: .2, seed: 200});
  ticks.forEach(t => sans(X(t), y + 4, `${Math.round(t * 100)}%`, {anchor: 'middle', size: 9.5, color: faint}));
  return y + 16;
}
