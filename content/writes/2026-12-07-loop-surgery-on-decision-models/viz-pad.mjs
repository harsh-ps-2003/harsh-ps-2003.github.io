// Length against content, static. One row per kind of input, drawn as a strip of paper as long as the input (log scale),
// with the filler hatched, the question as a small box and, where there is one, the spot the answer comes from. Next to it
// the answers the damped loop fixes (right, blue) and breaks (left, orange), summed over the models that have run it.
// Data XLONG (padding, reviews, stories) and BYLEN.long (agent traces over 2,000 characters).
import {el, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {XLONG, BYLEN} from './loop-data.mjs';

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'what makes the loop pay'}));
  const stage = el('div', {class: 'pd-stage'});
  figure.append(stage);
  canvas(stage, (svg, w) => draw(svg, w));
}

const sum = (rows) => rows.filter(Boolean).reduce((a, r) => ({fixed: a.fixed + r.fixed, broke: a.broke + r.broke, n: a.n + r.n, m: a.m + 1}), {fixed: 0, broke: 0, n: 0, m: 0});

function rows() {
  const X = Object.values(XLONG), L = Object.keys(XLONG);
  const pad = v => sum(X.map(x => x.pad && x.pad[v]));
  const logs = sum(X.flatMap(x => x.pad ? ['logs_before_1k', 'logs_before_3k', 'logs_before_8k', 'logs_after_3k'].map(v => x.pad[v]) : []));
  return [
    {name: 'a short question as it is', sub: 'sentiment, topic, yes/no, entailment, emotion', chars: 300, kind: 'short', ...pad('orig')},
    {name: 'the same, with log lines added', sub: '1k, 3k or 8k characters before it, or 3k after', chars: 3300, kind: 'logs', ...logs},
    {name: 'the same, with prose added', sub: '3k characters of unrelated encyclopedia text', chars: 3300, kind: 'prose', ...pad('prose_before_3k')},
    {name: 'a long movie review', sub: 'one sentiment all the way through', chars: 4000, kind: 'review', ...sum(X.map(x => x.imdb))},
    {name: 'a long agent trace', sub: 'who broke the run, is the agent done, ...', chars: 10000, kind: 'trace', ...sum(L.map(l => BYLEN.long[l]))},
    {name: 'a question about a long story', sub: 'the answer is somewhere in 28k characters', chars: 28000, kind: 'story', ...sum(X.map(x => x.quality))},
  ];
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 47);
  const wide = W >= 640, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)';
  const good = 'var(--sd-blue)', bad = 'var(--sd-orange)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const R = rows();
  const textW = wide ? 236 : W, stripMax = wide ? 168 : Math.min(170, W * .5);
  const barX = wide ? textW + stripMax + 34 : W * .5 + 24, barW = W - barX - (wide ? 34 : 4);
  const rowH = wide ? 58 : 88, top = 26;
  const maxN = Math.max(...R.map(r => Math.max(r.fixed, r.broke)), 10);
  const unit = Math.min(4.5, (barW / 2 - 24) / maxN);
  const mid = barX + barW / 2;
  let seed = 1;

  sans(mid - 8, 10, '← broken', {anchor: 'end', color: bad, weight: 600});
  sans(mid + 8, 10, 'fixed →', {color: good, weight: 600});

  R.forEach((r, i) => {
    const y = top + i * rowH + (wide ? 22 : 18);
    // label
    const lx = 2, ly = wide ? y - 8 : y - 12;
    sk.text(lx, ly, r.name, {size: wide ? 15 : 14});
    sans(lx, ly + 17, r.sub, {size: wide ? 10.5 : 10});
    // the input as a strip of paper, log-scaled length
    const sx = wide ? textW + 10 : 2, sy = wide ? y - 11 : y + 20, sh = 22;
    const len = 26 + (Math.log10(r.chars) - Math.log10(300)) / (Math.log10(28000) - Math.log10(300)) * (stripMax - 26);
    sk.box(sx, sy, len, sh, {fill: 'var(--sd-card)', stroke: ink, r: 5, width: 1.2, rough: .7, seed: 100 + seed++});
    const q = 16, qx = sx + len - q - 4;
    if (r.kind === 'logs' || r.kind === 'prose') {
      sk.box(sx + 4, sy + 4, len - q - 14, sh - 8, {fill: faint, stroke: 'none', r: 3, fillStyle: r.kind === 'logs' ? 'hachure' : 'cross-hatch', gap: r.kind === 'logs' ? 3 : 5, angle: r.kind === 'logs' ? 0 : -41, width: .8, rough: .6, seed: 120 + seed++});
    } else if (r.kind === 'review' || r.kind === 'trace' || r.kind === 'story') {
      for (let j = 0; j < 3; j++) sk.line(sx + 6, sy + 6 + j * 5, sx + len - q - 12 - (j === 2 ? 20 : 0), sy + 6 + j * 5, {stroke: faint, width: 1, rough: .5, seed: 140 + seed++});
      if (r.kind !== 'review') {
        const ax = sx + (r.kind === 'story' ? .42 : .62) * (len - q - 10);
        sk.ellipse(ax, sy + sh / 2, 12, 12, {fill: good, stroke: good, fillStyle: 'solid', rough: .4, seed: 160 + seed++});
      }
    } else {
      for (let j = 0; j < 2; j++) sk.line(sx + 5, sy + 8 + j * 6, sx + len - q - 9, sy + 8 + j * 6, {stroke: faint, width: 1, rough: .4, seed: 140 + seed++});
    }
    sk.box(qx, sy + 3, q, sh - 6, {fill: 'var(--sd-orange-soft)', stroke: ink, r: 3, width: 1, rough: .4, seed: 170 + seed++});
    sk.text(qx + q / 2, sy + sh / 2 + 1, '?', {anchor: 'middle', size: 12, weight: 700});

    // fixed and broken
    const by = wide ? y : y + 31;
    if (!r.m) { sans(mid, by, 'still running', {anchor: 'middle', color: faint}); return; }
    sk.line(mid, by - 12, mid, by + 12, {stroke: faint, width: 1, rough: .2, seed: 200 + seed++});
    if (r.broke) sk.box(mid - r.broke * unit - 1, by - 7, r.broke * unit, 14, {fill: bad, stroke: bad, r: 3, fillStyle: 'hachure', gap: 3.2, width: 1, rough: .6, seed: 210 + seed++});
    if (r.fixed) sk.box(mid + 1, by - 7, r.fixed * unit, 14, {fill: good, stroke: good, r: 3, fillStyle: 'hachure', gap: 3.2, width: 1, rough: .6, seed: 220 + seed++});
    sans(mid - r.broke * unit - 7, by, String(r.broke), {anchor: 'end', color: bad, size: 11.5, weight: 600});
    sans(mid + r.fixed * unit + 7, by, String(r.fixed), {color: good, size: 11.5, weight: 600});
    sans(mid, by + 19, `of ${r.n.toLocaleString('en-US')}`, {anchor: 'middle', color: faint, size: 9.5});
  });

  // a brace and a handwritten verdict for the two groups
  const bx = wide ? W - 30 : W - 4, y0 = top + 4, y3 = top + 4 * rowH - 6, y4 = top + 4 * rowH + 4, y6 = top + 6 * rowH - 6;
  if (wide) {
    const brace = (ya, yb, seedN) => sk.curve([[bx - 6, ya], [bx + 2, ya + 6], [bx + 2, (ya + yb) / 2 - 6], [bx + 9, (ya + yb) / 2], [bx + 2, (ya + yb) / 2 + 6], [bx + 2, yb - 6], [bx - 6, yb]], {stroke: muted, width: 1.2, rough: .4, seed: seedN});
    brace(y0, y3, 301); brace(y4, y6, 302);
  }
  const ny = top + 6 * rowH + 8;
  sk.text(2, ny, wide ? 'padding costs a little, reviews get nothing, traces gain, stories a little' : 'padding costs a little, reviews nothing,', {size: 15});
  if (!wide) sk.text(2, ny + 20, 'traces gain, stories a little', {size: 15});
  const legendY = ny + (wide ? 26 : 46);
  sk.ellipse(8, legendY, 10, 10, {fill: good, stroke: good, fillStyle: 'solid', rough: .4, seed: 401});
  sans(18, legendY, 'where the answer comes from', {color: ink});
  sk.box(wide ? 210 : 190, legendY - 7, 14, 14, {fill: 'var(--sd-orange-soft)', stroke: ink, r: 3, width: 1, rough: .4, seed: 402});
  sans((wide ? 210 : 190) + 20, legendY, 'the question', {color: ink});
  return legendY + 12;
}
