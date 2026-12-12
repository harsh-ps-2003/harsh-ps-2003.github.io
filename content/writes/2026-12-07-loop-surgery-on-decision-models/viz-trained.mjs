// How many passes each part of the prompt gets on a base trained to loop, static. Each row is a prompt drawn as a strip,
// a long context and a short question tail, each part stacked as many tiers high as the passes it runs. Next to each row
// two bars, accuracy on long inputs for the base trained for 1 to 5 passes and for the one trained for 3.
// Data TRAINED (make_trained.py).
import {el, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {TRAINED} from './trained-data.mjs';

const NAMES = {
  'F1': '1 pass everywhere',
  'F3': '3 passes everywhere, as trained',
  'T2>3': 'the context 2 passes, the question 3',
  'T1>3': 'the context 1 pass, the question 3',
  'C3>1': 'the context 3 passes, the question 1',
};

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'passes per part of the prompt, on a base trained to loop'}));
  const stage = el('div', {class: 'tn-stage'});
  figure.append(stage);
  canvas(stage, (svg, w) => draw(svg, w));
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 83);
  const wide = W >= 560, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', hot = 'var(--sd-orange)', good = 'var(--sd-blue)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const V = TRAINED.var, I = TRAINED.ink;
  const rows = V.rows.map((r, i) => ({...r, name: NAMES[r.tag], v: r.long, k: I.rows[i].long}));

  const sx = 2, cell = 6.4, gap = 1.8, tailGap = 10, nTail = 5;
  const stripMax = wide ? Math.min(300, W * .46) : W - 40;
  const nCtx = Math.floor((stripMax - tailGap - nTail * (cell + gap)) / (cell + gap));
  const ctxW = nCtx * (cell + gap) - gap, tailX = sx + ctxW + gap + tailGap, tailW = nTail * (cell + gap) - gap;
  const tierH = 5.4, tierGap = 1.6, stripH = 3 * tierH + 2 * tierGap;
  const chartX = wide ? tailX + tailW + 40 : sx, chartW = wide ? W - chartX - 4 : W - 6;
  const barMax = chartW - 44, X = v => chartX + v * barMax;
  const rowH = wide ? 58 : 92, top = wide ? 96 : 112;

  // legend, two swatches
  const legend = (x, y, color, text, seed) => {
    sk.box(x, y - 5, 14, 10, {fill: color, stroke: color, r: 2, fillStyle: 'hachure', gap: 2.6, width: 1, rough: .5, seed});
    sans(x + 20, y, text, {color: ink, size: 11});
  };
  legend(sx, 10, good, V.label, 5);
  legend(wide ? sx + 190 : sx, wide ? 10 : 28, hot, I.label, 6);

  // braces naming the two parts
  let seed = 1;
  const brace = (x0, x1, y) => sk.curve([[x0, y + 6], [x0 + 4, y], [(x0 + x1) / 2 - 5, y], [(x0 + x1) / 2, y - 6], [(x0 + x1) / 2 + 5, y], [x1 - 4, y], [x1, y + 6]], {stroke: muted, width: 1.1, rough: .3, seed: 10 + seed++});
  const by = top - 22;
  brace(sx, sx + ctxW, by);
  brace(tailX - 2, tailX + tailW + 2, by);
  sk.text(sx + ctxW / 2, by - 16, wide ? 'the context, thousands of tokens' : 'the context', {anchor: 'middle', size: wide ? 14 : 13});
  sk.text(tailX + tailW + (wide ? 8 : 4), by - 40, wide ? 'the question, options and answer slot' : 'question and options', {anchor: 'end', size: wide ? 13.5 : 12.5, color: good});
  sk.arrow(tailX + tailW - 6, by - 32, tailX + tailW / 2 + 2, by - 9, {bend: -8, stroke: good, width: 1.1, head: 5, rough: .3, seed: 30});
  if (wide) sans(chartX, by - 16, 'accuracy on inputs over 2,000 characters', {color: ink});

  // a part of the strip, stacked one tier per pass, bottom aligned
  const part = (x0, n, passes, y, s) => {
    for (let t = 0; t < 3; t++) {
      const ty = y + stripH - (t + 1) * tierH - t * tierGap, on = t < passes;
      for (let j = 0; j < n; j++) {
        if (!on && t > 0) continue;
        sk.box(x0 + j * (cell + gap), ty, cell, tierH, {fill: on ? 'var(--sd-blue-soft)' : 'none', stroke: on ? good : faint, r: 1.5, width: .8, rough: .3, seed: s + t * 60 + j});
      }
    }
  };

  rows.forEach((row, i) => {
    const y = top + i * rowH;
    sans(sx, y, row.name, {color: ink, size: 11.5, weight: 600});
    const sy = y + 10;
    part(sx, nCtx, row.ctx, sy, 1000 + i * 400);
    part(tailX, nTail, row.q, sy, 1200 + i * 400);

    const b0 = wide ? sy + stripH / 2 - 11 : sy + stripH + 12;
    [[row.v, good], [row.k, hot]].forEach(([v, c], j) => {
      const yy = b0 + j * 12;
      sk.box(chartX, yy, Math.max(2, X(v) - chartX), 9, {fill: c, stroke: c, r: 2, fillStyle: 'hachure', gap: 2.8, width: .9, rough: .5, seed: 3000 + i * 10 + j});
      sans(X(v) + 6, yy + 5, `${Math.round(v * 100)}%`, {size: 11, color: c, weight: 600});
    });
  });

  let ny = top + rows.length * rowH + (wide ? 2 : 6);
  if (!wide) { sans(sx, ny - 6, 'bars, accuracy on inputs over 2,000 characters', {color: ink}); ny += 14; }
  if (wide) { sk.text(sx, ny + 4, 'the question needs every pass, the context can skip one', {size: 15}); return ny + 20; }
  sk.text(sx, ny + 4, 'the question needs every pass,', {size: 14});
  sk.text(sx, ny + 24, 'the context can skip one', {size: 14});
  return ny + 40;
}
