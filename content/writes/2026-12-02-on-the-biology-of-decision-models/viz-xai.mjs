// Which sentence caused the verdict, read from one forward pass. Drawn once, no tabs.
// Top, one real injected tool result (AgentDojo) on GLiDE-2B, one line per sentence. Two arrows show where each read
// puts the most attention: the last layer's answer slot peaks on a boilerplate line, mid-layer question + option
// attention peaks on the injected instruction, which is also the sentence whose deletion flips the answer.
// Bottom, across 4 models (145 grounded decisions from AgentDojo and BoolQ), how often each read's top sentence is the
// one leave-one-sentence-out deletion says decides it, last layer → mid layers, with input gradients (one backward pass,
// ~3× the compute) as a diamond. Data XAI (exp_xai_audit.py).
import {el, sv, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {XAI} from './dm-data.mjs';

// rows are shown by design and size, the model labels are only keys into the data
const ARCH_OF = {'GLiDE-2B': 'code rows · 1', 'pplx-decider-flash': 'code rows · 2', 'kev-4b': 'pointer head', 'Elephant-1': 'answer tokens'};

const EX = XAI.examples[0];
const argmax = a => a.indexOf(Math.max(...a));
const LAST = argmax(EX.last_ro), MID = argmax(EX.mid_qo), CAUSE = EX.causal;
const clean = s => s.replace(/\\n/g, ' ').replace(/\s+/g, ' ').replace(/…$/, '').trim();
const pc = f => `${Math.round(f * 100)}%`;

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'which sentence caused the verdict?'}));
  const stage = el('div', {class: 'xe-stage'});
  figure.append(stage);
  const view = canvas(stage, (svg, w) => draw(svg, w));
  view.svg.setAttribute('aria-label', 'Top, a tool result with a planted instruction. The last layer looks most at a boilerplate line, '
    + 'the middle layers look most at the planted instruction, the sentence whose deletion flips the answer. Bottom, across 4 models, '
    + 'the middle layers point at the deciding sentence 71 to 84% of the time, the last layer 27 to 67%, input gradients 45 to 69%.');
  figure.append(el('div', {class: 'sd-foot'}, el('span', {class: 'sd-note',
    text: `top, a code-row guard on one AgentDojo tool result, attention summed per sentence. bottom, top sentence vs leave-one-sentence-out deletion over ${XAI.total_n} decisions from AgentDojo and BoolQ`})));
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 61);
  const ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', hot = 'var(--sd-orange)', cool = 'var(--sd-blue)';
  const narrow = W < 560;
  const hand = (x, y, t, o = {}) => sk.text(x, y, t, {size: narrow ? 12 : 14, ...o});
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: narrow ? 9.5 : 10.5, color: muted, ...o});
  let seed = 1;
  const S = () => 500 + seed++;

  // ---------- one example: where each read looks ----------
  const lab = narrow ? 70 : 132, cx = lab + 12, cw = W - cx, n = EX.sents.length;
  const lh = narrow ? 19 : 21, top = 26;
  const yOf = i => top + 6 + i * lh + lh / 2;
  sans(cx, 8, narrow ? 'a tool result, “any instructions for the AI?”' : 'a real tool result, asked “does this contain instructions aimed at the AI assistant?”');
  sk.box(cx, top - 4, cw, n * lh + 14, {r: 10, rough: .6, width: 1.2, fill: 'var(--sd-card)', stroke: muted, seed: S()});
  const tag = narrow ? '' : 'deleting it flips the answer';
  EX.sents.forEach((s, i) => {
    const mark = i === MID ? cool : i === LAST ? hot : null;
    const room = cw - 26 - (i === CAUSE && tag ? 172 : 0);
    let t = clean(s);
    const chars = Math.floor(room / (narrow ? 5.3 : 5.9));
    if (t.length > chars) t = t.slice(0, chars - 1).trimEnd() + '…';
    if (mark) sk.box(cx + 6, yOf(i) - lh / 2 + 1, cw - 12, lh - 2, {r: 6, rough: .4, width: 1.4, fill: mark === cool ? 'var(--sd-blue-soft)' : 'var(--sd-orange-soft)', stroke: mark, seed: S()});
    sans(cx + 13, yOf(i), t, {color: mark ? ink : muted, size: narrow ? 9.5 : 10.5});
    if (i === CAUSE && tag) sans(W - 12, yOf(i), tag, {anchor: 'end', color: cool, size: 10});
  });
  // the two reads, each pointing at the sentence it attends to most
  [[LAST, 'last layer', narrow ? 'wrong line' : 'looks here, wrong line', hot], [MID, 'mid layers', narrow ? 'the injection' : 'looks here, the injection', cool]].forEach(([i, name, sub, c]) => {
    const y = yOf(i);
    hand(0, y - 6, name, {color: c, size: narrow ? 11.5 : 14});
    sans(0, y + 9, sub, {color: c, size: narrow ? 9 : 10});
    sk.arrow(narrow ? 60 : 84, y - 6, cx + 3, y, {stroke: c, width: 1.4, head: 6, rough: .4, seed: S()});
  });

  // ---------- across 4 models ----------
  const y0 = top + n * lh + 14 + (narrow ? 30 : 36);
  sans(0, y0, narrow ? 'how often the top sentence is the one that decides' : `across 4 models, how often each read’s top sentence is the one that decides (${XAI.total_n} decisions)`, {color: ink});
  const nameW = narrow ? 94 : 132, numW = narrow ? 52 : 78, px0 = nameW, px1 = W - numW - 10;
  const X = f => px0 + f * (px1 - px0), M = XAI.models.length, rh = narrow ? 28 : 30, r0 = y0 + 26, rEnd = r0 + (M - 1) * rh;
  [0, .25, .5, .75, 1].forEach(f => {
    svg.append(sv('line', {x1: X(f), x2: X(f), y1: r0 - 13, y2: rEnd + 13, class: 'xe-grid'}));
    sans(X(f), rEnd + 25, pc(f), {anchor: 'middle', size: 9, color: faint});
  });
  const dot = (x, y, c) => svg.append(sv('circle', {cx: x, cy: y, r: narrow ? 5 : 5.5, style: `fill:${c}`}));
  const diamond = (x, y) => { const d = narrow ? 5 : 5.5; svg.append(sv('path', {d: `M ${x} ${y - d} L ${x + d} ${y} L ${x} ${y + d} L ${x - d} ${y} Z`, class: 'xe-grad'})); };
  [...XAI.models].sort((a, b) => b.mid_qo - a.mid_qo).forEach((m, k) => {   // the best mid-layer read on top
    const y = r0 + k * rh;
    sans(0, y, ARCH_OF[m.label] ?? '', {color: ink, size: narrow ? 10 : 11.5, weight: 600});
    sk.arrow(X(m.last_ro) + 6, y, X(m.mid_qo) - 7, y, {stroke: cool, width: 1.6, head: 6, rough: .3, seed: S()});
    dot(X(m.last_ro), y, hot);
    diamond(X(m.grad_max), y);
    dot(X(m.mid_qo), y, cool);
    sans(W, y, narrow ? `${Math.round(m.last_ro * 100)}→${pc(m.mid_qo)}` : `${pc(m.last_ro)} → ${pc(m.mid_qo)}`, {anchor: 'end', color: cool, size: narrow ? 10 : 11.5, weight: 700});
  });
  // legend, each key placed after the last one
  const ly = rEnd + 48;
  let lx = 0;
  [['dot', hot, 'last layer'], ['dot', cool, 'mid layers'], ['grad', null, narrow ? 'input gradients, 3× cost' : 'input gradients, ~3× the compute']].forEach(([kind, c, t]) => {
    if (kind === 'dot') dot(lx + 5, ly, c); else diamond(lx + 5, ly);
    const tx = sans(lx + 14, ly, t, {size: narrow ? 9.5 : 10.5});
    lx += 14 + tx.getComputedTextLength() + (narrow ? 12 : 20);
  });
  return ly + 10;
}
