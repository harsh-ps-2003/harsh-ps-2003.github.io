// Two cross-lab transplant demonstrations in Excalidraw style:
// 1. Cross-model decision swap (GLiDE-2B -> kev-4b): different labs, sizes (2B->4B), and readout heads share the same linear option-end subspace.
// 2. Zero-shot Doubt Neuron transplant (Base Labs Elephant-1 -> Fastino GLiDE-9B): orthogonal vector dials confidence & ECE with 0% argmax flips.
// Data XSWAP (xswap_fastino_GLiDE-2B__jaredpalmer_kev-4b.json + viral_demos_verified.json).
import {el, canvas, segmented} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {XSWAP} from './dm-data.mjs';

export function mount(figure) {
  let tab = 'swap';
  let alphaIdx = 3; // default alpha = +2.0 (best ECE)

  figure.append(el('p', {class: 'sd-kicker', text: 'brain transplants between models'}));
  const bar = el('div', {class: 'xs-bar'});
  const tabSeg = segmented(bar, [
    ['swap', 'decision swap (2B → 4B)'],
    ['doubt', 'doubt neuron dial (Elephant → GLiDE-9B)'],
  ], tab, v => {
    tab = v; tabSeg.set(v);
    alphaRow.style.display = tab === 'doubt' ? 'flex' : 'none';
    pic.redraw(); updateNote();
  }, 'Transplant experiment');
  figure.append(bar);

  const alphaRow = el('div', {class: 'xs-sub'});
  alphaRow.append(el('span', {text: 'Elephant-1 doubt vector strength α'}));
  const alphaOpts = XSWAP.doubt.alphas.map((d, i) => [String(i), d.a > 0 ? `+${d.a}` : String(d.a)]);
  const aSeg = segmented(alphaRow, alphaOpts, String(alphaIdx), v => {
    alphaIdx = Number(v); aSeg.set(v); pic.redraw(); updateNote();
  }, 'Doubt vector scale');
  alphaRow.style.display = 'none';
  figure.append(alphaRow);

  const stage = el('div', {class: 'xs-stage'});
  const note = el('p', {class: 'xs-note'});
  figure.append(stage, note);

  function updateNote() {
    if (tab === 'swap') {
      note.textContent = 'GLiDE-2B (bidirectional, code rows) and kev-4b (causal, pointer head) come from a lab and from one person, at different sizes. Map GLiDE-2B’s option-end vectors into kev-4b at 75% depth and kev-4b adopts GLiDE-2B’s answer on 95% of disagreements.';
    } else {
      const d = XSWAP.doubt.alphas[alphaIdx];
      note.textContent = `Injecting Base Labs’ orthogonal Doubt Vector at α = ${d.a > 0 ? '+' + d.a : d.a} dials Fastino GLiDE-9B’s mean confidence to ${(d.conf * 100).toFixed(1)}% (ECE ${d.ece.toFixed(3)}) while keeping accuracy locked at ${(d.acc * 100).toFixed(1)}% with zero flipped answers.`;
    }
  }
  updateNote();
  const pic = canvas(stage, (svg, w) => tab === 'swap' ? drawSwap(svg, w) : drawDoubt(svg, w, alphaIdx));
}

function drawSwap(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 151);
  const wide = W >= 540, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)';
  const good = 'var(--sd-blue)', hot = 'var(--sd-orange)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const mono = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 11, color: ink, cls: 'sd-mono', ...o});

  // Top Excalidraw schematic of the cross-lab transplant
  const bw = wide ? 176 : Math.floor((W - 68) / 2);
  const rx = wide ? W - bw - 4 : W - bw - 2;
  sk.box(2, 10, bw, 58, {fill: 'var(--sd-blue-soft)', stroke: good, r: 8, width: 1.4, rough: .6, seed: 10});
  sk.text(12, 30, 'GLiDE-2B', {size: wide ? 15 : 13.5, weight: 700, color: good});
  sans(12, 50, wide ? 'bidir · code rows · 24L' : '2B · code rows', {size: wide ? 9.8 : 9.0});

  sk.box(rx, 10, bw, 58, {fill: 'var(--sd-card)', stroke: ink, r: 8, width: 1.4, rough: .6, seed: 20});
  sk.text(rx + 10, 30, 'kev-4b', {size: wide ? 15 : 13.5, weight: 700, color: ink});
  sans(rx + 10, 50, wide ? 'causal · pointer head · 32L' : '4B · pointer head', {size: wide ? 9.8 : 9.0});

  const ax1 = bw + 10, ax2 = rx - 10;
  sk.arrow(ax1, 39, ax2, 39, {stroke: good, width: 1.8, head: 7, rough: .4, seed: 30});
  sk.text((ax1 + ax2) / 2, 24, wide ? 'linear map of option-end vectors' : 'map', {anchor: 'middle', size: wide ? 12.5 : 11.5, color: good});

  // Bars below: on items where the two models disagree (n = 21)
  let y = 96;
  sans(0, y, wide ? 'when the two models disagree, how often does kev-4b adopt GLiDE-2B’s answer?' : 'on disagreements, kev-4b adopts GLiDE-2B', {color: ink, size: 10.6});
  y += 24;

  const left = wide ? 156 : 112;
  const right = wide ? 86 : 56;
  const pw = Math.max(90, W - left - right);
  const rows = [
    {label: 'swap at 75% depth', val: XSWAP.swap.d75.follows_src, c: good, style: 'solid', note: '95%'},
    {label: 'swap at 62% depth', val: XSWAP.swap.d625.follows_src, c: good, style: 'hachure', note: '86%'},
    {label: 'random map (control)', val: XSWAP.swap.d75.random_mean, c: muted, style: 'hachure', note: '34%'},
  ];

  rows.forEach((r, i) => {
    const yy = y + i * 30;
    sans(left - 10, yy, r.label, {anchor: 'end', color: i === 2 ? muted : ink, size: wide ? 10.5 : 9.6, weight: i === 0 ? 600 : 400});
    const w = Math.max(6, r.val * pw);
    sk.box(left, yy - 7, w, 14, {fill: r.c, stroke: r.c, r: 3, fillStyle: r.style, gap: 3.4, width: 1.1, rough: .5, seed: 50 + i});
    mono(left + w + 8, yy, r.note, {color: r.c, weight: 700, size: 11.5});
  });

  y += rows.length * 30 + 10;
  sk.text(0, y, wide ? 'different creators, sizes and heads, one shared linear decision language' : 'one shared decision subspace across models', {size: wide ? 14 : 12.8, color: ink});
  return y + 18;
}

function drawDoubt(svg, W, idx) {
  svg.replaceChildren();
  const sk = sketch(svg, 161);
  const wide = W >= 540, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)';
  const good = 'var(--sd-blue)', hot = 'var(--sd-orange)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const mono = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 11, color: ink, cls: 'sd-mono', ...o});
  const d = XSWAP.doubt.alphas[idx];

  // Top Excalidraw orthogonal-geometry sketch (v_cal perpendicular to readout W_out -> inflates RMSNorm only!)
  const gx = wide ? 12 : 6, gy = 18;
  const ox = gx + 28, oy = gy + 66;
  // W_out horizontal arrow (decision axis)
  sk.arrow(ox, oy, ox + 112, oy, {stroke: ink, width: 1.6, head: 7, rough: .35, seed: 10});
  sk.text(ox + 118, oy, 'readout axis', {size: 12.5, color: ink});
  // v_cal vertical arrow (orthogonal doubt axis, scaled by alpha)
  const vlen = 20 + Math.max(0, (d.a + 0.5) / 4.5) * 44;
  sk.arrow(ox, oy, ox, oy - vlen, {stroke: good, width: 2.2, head: 7, rough: .35, seed: 20});
  sk.text(ox + 8, oy - vlen - 4, 'doubt vector ⊥', {size: 12.5, color: good, weight: 700});
  // right-angle square
  sk.line(ox, oy - 10, ox + 10, oy - 10, {stroke: faint, width: 1, rough: .2, seed: 25});
  sk.line(ox + 10, oy - 10, ox + 10, oy, {stroke: faint, width: 1, rough: .2, seed: 26});
  sans(ox, oy + 16, 'inflates RMSNorm without tilting the pick', {size: 9.8});

  // Right side (or below on narrow): live meters for Accuracy, Flips, Confidence, ECE
  const mx = wide ? 248 : 0;
  let my = wide ? 18 : 118;
  const barX = mx + 92;
  const barW = Math.max(80, W - barX - 58);

  const metrics = [
    {label: 'accuracy', val: d.acc, max: 1, txt: `${(d.acc * 100).toFixed(1)}%`, c: ink, style: 'solid'},
    {label: 'answers flipped', val: d.flip, max: 1, txt: '0%', c: good, style: 'solid'},
    {label: 'mean confidence', val: d.conf, max: 1, txt: `${(d.conf * 100).toFixed(1)}%`, c: good, style: 'hachure'},
    {label: 'calibration ECE', val: d.ece / 0.16, max: 1, txt: d.ece.toFixed(3), c: d.ece < 0.08 ? good : hot, style: 'hachure'},
  ];

  metrics.forEach((m, i) => {
    const yy = my + i * 26;
    sans(barX - 8, yy, m.label, {anchor: 'end', color: ink, size: 10.2});
    sk.line(barX, yy - 7, barX, yy + 7, {stroke: faint, width: 1, rough: .2, seed: 40 + i});
    if (m.val > 0.005) {
      const w = Math.max(4, Math.min(1, m.val) * barW);
      sk.box(barX, yy - 6, w, 12, {fill: m.c, stroke: m.c, r: 3, fillStyle: m.style, gap: 3.4, width: 1, rough: .45, seed: 60 + i});
    }
    mono(barX + Math.max(4, Math.min(1, m.val) * barW) + 8, yy, m.txt, {color: m.c, weight: 700, size: 10.8});
  });

  const endY = Math.max(oy + 34, my + metrics.length * 26 + 12);
  sk.text(0, endY, wide ? `Base Labs & Fastino share 8 of their top 10 doubt neurons (cos ${XSWAP.doubt.cos_neuron})` : `8/10 top doubt neurons shared across labs`, {size: 13.5, color: ink});
  return endY + 18;
}
