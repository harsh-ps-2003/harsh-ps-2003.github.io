// Where kev-4b's fine-tune matters, drawn once. Accuracy averaged over 4 tasks with the LoRA adapter switched off, on
// everywhere (as shipped), on in layers 0 to 15 only, and on in layers 16 to 31 only, with chance as a dashed line.
// The full per-task grid (strengths, attention/MLP/DeltaNet only) stays in TUNE and in the no-JS fallback. Data TUNE.
import {el, sv, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {TUNE as T} from './dm-data.mjs';

const avg = a => a.reduce((x, y) => x + y, 0) / a.length;
const pc = f => `${Math.round(f * 100)}%`;

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'where the fine-tune actually matters'}));
  const stage = el('div', {class: 'tn-stage'});
  figure.append(stage);
  const view = canvas(stage, (svg, w) => draw(svg, w));
  view.svg.setAttribute('aria-label', `Average accuracy over 4 tasks. No fine-tune ${pc(avg(T.rows.none))}, fine-tune everywhere ${pc(avg(T.rows.full))}, `
    + `only in the first half of the layers ${pc(avg(T.rows.early))}, only in the second half ${pc(avg(T.rows.late))}, chance ${pc(avg(T.rows.chance))}.`);
  figure.append(el('div', {class: 'sd-foot'}, el('span', {class: 'sd-note',
    text: 'the pointer-head model, its LoRA adapter switched on in different layers, accuracy averaged over 4 tasks with 60, 60, 60 and 50 decisions. the base model keeps the trained head in every bar'})));
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 233);
  const ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', hot = 'var(--sd-orange)';
  const narrow = W < 560;
  sk.text(0, 12, 'how often it gets the answer right', {size: narrow ? 13.5 : 15, color: ink});

  const rows = [
    [narrow ? 'no fine-tune' : 'no fine-tune, just the base model', avg(T.rows.none), faint, false],
    [narrow ? 'fine-tune everywhere' : 'fine-tune on every layer, as shipped', avg(T.rows.full), ink, false],
    [narrow ? 'first half only' : 'fine-tune on the first half only', avg(T.rows.early), hot, true],
    [narrow ? 'second half only' : 'fine-tune on the second half only', avg(T.rows.late), faint, false],
  ];
  const lab = narrow ? 112 : 228, numW = narrow ? 40 : 48, bw = W - lab - numW, y0 = 42, rh = narrow ? 32 : 34;
  const X = f => lab + bw * f;
  // chance, as a dashed line through every bar
  const ch = avg(T.rows.chance), yEnd = y0 + rows.length * rh - 10;
  svg.append(sv('line', {x1: X(ch), x2: X(ch), y1: y0 - 6, y2: yEnd, class: 'tn-chance'}));
  sk.text(X(ch), yEnd + 12, 'chance', {hand: false, size: 9.5, color: faint, anchor: 'middle'});
  rows.forEach(([label, v, c, strong], i) => {
    const y = y0 + i * rh;
    sk.text(0, y + 8, label, {hand: false, size: narrow ? 10.5 : 11.5, color: strong ? ink : muted, weight: strong ? 700 : 500});
    sk.box(lab, y, bw * v, 16, {r: 4, rough: .5, width: 1, fill: c, stroke: c, seed: 820 + i});
    sk.text(X(v) + 7, y + 9, pc(v), {hand: false, size: narrow ? 11 : 12, color: strong ? hot : muted, weight: 700});
  });
  return yEnd + 20;
}
