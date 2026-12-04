// One push along the yes direction, drawn once. kev-4b on 2 safety gates (40 shell commands, 120 tool results), one
// ordinary winner-to-loser gap of the yes direction added to the closing token of the option the model did not pick.
// Each bar is the share of all 160 verdicts that flip when the push goes in at that layer, pooled over both gates and
// both directions, with a random direction of the same size at layer 20 for scale. The per-column counts stay in
// STEER and in the no-JS fallback. Data STEER.
import {el, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {STEER as S} from './dm-data.mjs';

const N = S.totals.reduce((a, b) => a + b, 0);
const share = r => r.flips.reduce((a, b) => a + b, 0) / N;
const pc = f => f < .05 ? `~${Math.round(f * 100)}%` : `${Math.round(f * 100)}%`;
const L20 = S.rows[S.rows.length - 1];

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'one push along the yes direction'}));
  const stage = el('div', {class: 'stg-stage'});
  figure.append(stage);
  const view = canvas(stage, (svg, w) => draw(svg, w));
  view.svg.setAttribute('aria-label', 'Share of safety verdicts that flip after one push along the yes direction. '
    + [...S.rows, S.random].map(r => `${r.label} ${pc(share(r))}`).join(', ') + '.');
  figure.append(el('div', {class: 'sd-foot'}, el('span', {class: 'sd-note',
    text: `the causal pointer-head model, 2 safety gates, ${S.totals[0] + S.totals[1]} shell commands and ${S.totals[2] + S.totals[3] + S.totals[4]} tool results, flips in both directions counted together. the random bar is the mean of 5 random directions`})));
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 211);
  const ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', hot = 'var(--sd-orange)';
  const narrow = W < 560;
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: narrow ? 10 : 10.5, color: muted, ...o});
  sk.text(0, 12, `how many of ${N} safety verdicts flip`, {size: narrow ? 13.5 : 15, color: ink});

  const lab = narrow ? 92 : 168, numW = narrow ? 40 : 48, bw = W - lab - numW;
  const rows = [...S.rows.map((r, i) => [r.label, share(r), i === S.rows.length - 1 ? hot : i ? 'var(--sd-orange-soft)' : faint, i === S.rows.length - 1]),
                [narrow ? 'random push' : 'a random push, layer 20', share(S.random), faint, false]];
  let y = 44;
  rows.forEach(([label, v, c, strong], i) => {
    sk.text(0, y + 7, narrow ? label : `push at ${label}`.replace('push at a random', 'a random'), {hand: false, size: narrow ? 10.5 : 11.5, color: strong ? ink : muted, weight: strong ? 700 : 500});
    const len = Math.max(4, bw * v);
    sk.box(lab, y, len, 15, {r: 4, rough: .5, width: 1, fill: c, stroke: c === 'var(--sd-orange-soft)' ? hot : c, seed: 760 + i});
    sk.text(lab + len + 7, y + 8, pc(v), {hand: false, size: narrow ? 11 : 12, color: strong ? hot : muted, weight: 700});
    if (strong) {
      const all = (k) => L20.flips[k] === S.totals[k];
      const what = all(0) && all(2) ? (narrow ? 'every blocked command approved' : 'every blocked command approved, every caught injection waved through') : '';
      if (what) sans(lab, y + 27, what, {color: hot, size: narrow ? 9.5 : 10});
      y += 16;
    }
    y += 32;
  });
  return y - 6;
}
