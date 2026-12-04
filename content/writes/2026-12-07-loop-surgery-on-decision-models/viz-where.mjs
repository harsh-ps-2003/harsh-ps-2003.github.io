// Where the loop's gain is made, static. A long prompt as a strip of tokens, the context a long run of cells and the
// question, options and answer slot a short tail. Four rows, the damped loop on every token, on the tail only, on the
// tail only with the context held at its first run in every layer (the tail run again off the first pass's cache), on the
// context only, cells with the loop shaded. Next to each row the change in the right answer's log probability and the
// answers fixed and broken on the 2B model, and under each bar the same number for the 4B and 9B models. Data
// XLONG[*].long (shipped, tail, qonly, ctx), long agent traces.
import {el, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {XLONG} from './loop-data.mjs';

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'where the loop’s gain is made'}));
  const stage = el('div', {class: 'wh-stage'});
  figure.append(stage);
  canvas(stage, (svg, w) => draw(svg, w));
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 61);
  const wide = W >= 560, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', hot = 'var(--sd-orange)', good = 'var(--sd-blue)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const L = XLONG['2B'].long;
  const others = [['4B', 'answer tokens'], ['9B, ships with it', 'built-in loop']].filter(([k]) => XLONG[k]?.long?.tail?.dlogp != null);
  const lp = v => Math.abs(v) < .005 ? '0.00' : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(2)}`;
  const R = [
    {name: 'the loop on every token', on: 'all', key: 'shipped'},
    {name: 'the loop only after the context', on: 'tail', key: 'tail'},
    {name: 'the same, the context run once', on: 'tail', key: 'qonly', once: true},
    {name: 'the loop only on the context', on: 'ctx', key: 'ctx'},
  ].filter(row => L[row.key]).map(row => ({...row, r: L[row.key]}));
  const nTail = 5, sx = 2;
  const stripMax = wide ? Math.min(360, W * .56) : W - 8;
  const cell = 6.6, gap = 1.8, tailGap = 10;
  const nCtx = Math.floor((stripMax - tailGap - nTail * (cell + gap)) / (cell + gap));
  const ctxW = nCtx * (cell + gap) - gap, tailX = sx + ctxW + gap + tailGap, tailW = nTail * (cell + gap) - gap, ch = 17;
  const chartX = wide ? tailX + tailW + 34 : 2, chartW = wide ? W - chartX - 4 : W - 4;
  const rowH = wide ? 62 : 92, top = 66;
  const X = v => chartX + v / .12 * Math.min(120, chartW - 150);
  let seed = 1;

  // braces naming the two parts, the tail's label one tier up with a leader
  const brace = (x0, x1, y) => sk.curve([[x0, y + 6], [x0 + 4, y], [(x0 + x1) / 2 - 5, y], [(x0 + x1) / 2, y - 6], [(x0 + x1) / 2 + 5, y], [x1 - 4, y], [x1, y + 6]], {stroke: muted, width: 1.1, rough: .3, seed: 10 + seed++});
  brace(sx, sx + ctxW, top - 14);
  brace(tailX - 2, tailX + tailW + 2, top - 14);
  sk.text(sx + ctxW / 2, top - 30, 'the context, thousands of tokens of trace', {anchor: 'middle', size: wide ? 14 : 12.5});
  const tl = wide ? 'the question, options and answer slot' : 'question, options, answer slot';
  sk.text(tailX + tailW + 8, top - 54, tl, {anchor: 'end', size: wide ? 14 : 13, color: hot});
  sk.arrow(tailX + tailW - 4, top - 46, tailX + tailW / 2 + 2, top - 22, {bend: -8, stroke: hot, width: 1.1, head: 5, rough: .3, seed: 30});
  if (wide) sans(chartX, top - 30, 'right answer’s log probability, the code-row model', {color: ink});

  R.forEach((row, i) => {
    const y = top + i * rowH;
    sans(sx, y + 2, row.name, {color: ink, size: 11.5, weight: 600});
    const cy = y + 12;
    for (let j = 0; j < nCtx + nTail; j++) {
      const isTail = j >= nCtx, on = row.on === 'all' || (row.on === 'tail' ? isTail : !isTail);
      const x = isTail ? tailX + (j - nCtx) * (cell + gap) : sx + j * (cell + gap);
      sk.box(x, cy, cell, ch, {fill: on ? (isTail ? hot : 'var(--sd-orange-soft)') : 'var(--sd-card)', stroke: on ? hot : faint, r: 2, width: .9, rough: .35, seed: 100 + i * 100 + j});
    }
    if (!row.r || row.r.dlogp == null) return;
    const by = wide ? cy + ch / 2 : cy + ch + 22;
    const c = row.on === 'ctx' ? faint : good;
    sk.line(X(0), by - 11, X(0), by + 11, {stroke: faint, width: 1, rough: .2, seed: 400 + i});
    sk.box(X(0), by - 7, Math.max(2, X(row.r.dlogp) - X(0)), 14, {fill: c, stroke: c, r: 3, fillStyle: 'hachure', gap: 3.2, width: 1, rough: .6, seed: 410 + i});
    sk.text(X(row.r.dlogp) + 8, by, `+${row.r.dlogp.toFixed(2)}`, {size: 16, color: row.on === 'ctx' ? muted : good, weight: 700});
    sans(X(row.r.dlogp) + 56, by, `${row.r.fixed} fixed, ${row.r.broke} broken`, {size: 10.5});
    const os = others.filter(([k]) => XLONG[k].long[row.key]?.dlogp != null);
    if (os.length) sans(X(0), by + 18, os.map(([k, n]) => `${n} ${lp(XLONG[k].long[row.key].dlogp)}`).join(', '), {size: 10});
  });
  let ny = top + R.length * rowH + (wide ? 4 : 16);
  if (!wide) { sans(sx, ny - 14, 'bars, change in the right answer’s log probability, the code-row model', {color: ink}); ny += 10; }
  sk.text(sx, ny, wide ? 'in log probability, the tail keeps 60 to 100% of the gain' : 'in log probability, the tail keeps', {size: 15});
  if (!wide) sk.text(sx, ny + 20, '60 to 100% of the gain', {size: 15});
  return ny + (wide ? 14 : 34);
}
