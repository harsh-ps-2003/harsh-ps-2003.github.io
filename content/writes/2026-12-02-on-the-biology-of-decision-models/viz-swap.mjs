// Swap the whole state of the winner's and the runner-up's closing tokens at one layer, on 160 real decisions, and count how
// often kev now picks the runner-up. Static. Data GRAPH.tswap (kev_tswap.json).
import {el, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {GRAPH as G} from './dm-data.mjs';

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'swap 2 closing tokens and the answer swaps · 160 decisions'}));
  const stage = el('div', {class: 'dw-stage'});
  figure.append(stage);
  canvas(stage, (svg, w) => draw(svg, w));
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 71);
  const muted = 'var(--sd-muted)', hot = 'var(--sd-orange)', cool = 'var(--sd-blue)', ink = 'var(--sd-ink)';
  const layers = Object.keys(G.tswap).map(Number).sort((a, b) => a - b), n = G.n_tswap;
  const left = 40, right = W - 8, top = 52, h = 160, base = top + h;
  const bw = (right - left) / layers.length;
  [0, .5, 1].forEach(f => {
    const y = base - f * h;
    sk.line(left, y, right, y, {stroke: 'var(--sd-line)', width: 1, rough: .2, seed: 5 + f * 10});
    sk.text(left - 6, y, `${Math.round(f * 100)}%`, {anchor: 'end', hand: false, size: 10, color: muted});
  });
  layers.forEach((l, i) => {
    const v = G.tswap[l] / n, x = left + i * bw + 6, w = bw - 12, after = l >= 17;
    sk.box(x, base - v * h, w, Math.max(2, v * h), {fill: after ? hot : cool, stroke: after ? hot : cool, fillStyle: 'hachure', gap: 4, width: 1, r: 3, rough: .5, seed: 20 + i});
    sk.text(x + w / 2, base - v * h - 9, `${G.tswap[l]}`, {anchor: 'middle', hand: false, size: 10.5, color: ink, weight: after ? 600 : undefined});
    sk.text(x + w / 2, base + 14, `L${l}`, {anchor: 'middle', hand: false, size: 10.5, color: muted});
  });
  const i17 = layers.indexOf(17), xk = left + i17 * bw;
  sk.line(xk, 4, xk, base + 4, {stroke: ink, width: 1.3, dash: '4 4', rough: .2, seed: 90});
  const narrow = W < 560;
  sk.text(xk - 8, 12, narrow ? 'before 17, from' : 'before layer 17 the answer', {anchor: 'end', size: 12.5, color: cool});
  sk.text(xk - 8, 28, narrow ? 'the prompt' : 'still comes from the prompt', {anchor: 'end', size: 12.5, color: cool});
  sk.text(xk + 8, 12, narrow ? 'from 17, one token' : 'from layer 17 it is the state of one', {anchor: 'start', size: 12.5, color: hot});
  sk.text(xk + 8, 28, narrow ? 'per option' : 'closing token per option', {anchor: 'start', size: 12.5, color: hot});
  const s = G.swap, k = [10, 20, 50].map(x => `${x} → ${s[`top-${x} neurons`].to_runner_up}`).join(', ');
  if (narrow) {
    sk.text(left - 34, base + 38, `swap only the circuit’s top neurons (${k} of 160),`, {hand: false, size: 10, color: muted});
    sk.text(left - 34, base + 53, 'random neurons of the same count, 0', {hand: false, size: 10, color: muted});
    return base + 60;
  }
  sk.text(left, base + 38, `swap only the circuit’s top neurons at their own layers (${k} of 160),`, {hand: false, size: 10.5, color: muted});
  sk.text(left, base + 54, 'random neurons of the same count, 0', {hand: false, size: 10.5, color: muted});
  return base + 62;
}
