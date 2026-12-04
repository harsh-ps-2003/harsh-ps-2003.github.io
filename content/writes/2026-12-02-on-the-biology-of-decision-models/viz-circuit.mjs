// kev's decision circuit, drawn the way the attribution-graph papers draw theirs. Tokens at the bottom, the score at the
// top, supernodes in between (routers, the hub, the neurons that say yes on the pick and no on the losers). Every arrow is
// measured. Between groups it is the summed edge (the share of the margin that leaves the target when the source is switched
// off on the two closing tokens), into the score it is the group's direct write. Width is that share. Static, data GRAPH.
import {el, sv, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {GRAPH as G} from './dm-data.mjs';

const ROUTE = [['L17N5096', 'neuron'], ['L18D3', 'ΔNet head'], ['L19N4254', 'neuron']];
const HUB = 'L22D26';
const YES = [['L23N2527', 'writes “true”'], ['L24N179', 'writes “yes”'], ['L26N6482', 'suppresses “not”'],
  ['L27N4665', 'suppresses “no”'], ['L31N1581', 'suppresses “invalid”'], ['L31A12', 'attention, reads itself']];
const NO = [['L22N2914', 'suppresses “yes”'], ['L25N143', 'writes “incorrect”'], ['L31N763', 'writes “exclude”'], ['L31N356', 'writes “failure”']];

const pretty = n => n.replace(/^(L\d+)([NAD])/, '$1 $2');
const pct = x => `${(x * 100).toFixed(1)}%`;
const ids = list => list.map(([n]) => n);
const direct = list => ids(list).reduce((t, n) => t + Math.max(0, G.direct[n] ?? 0), 0);
const edge = (A, B) => G.edges.filter(([a, b]) => A.includes(a) && B.includes(b)).reduce((t, [, , e]) => t + e, 0);

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'the decision circuit · 120 decisions, 4 tasks'}));
  const stage = el('div', {class: 'dc-stage'});
  figure.append(stage);
  canvas(stage, (svg, w) => draw(svg, w));
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 41);
  const ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', line = 'var(--sd-line)';
  const hot = 'var(--sd-orange)', cool = 'var(--sd-blue)';
  const narrow = W < 560, fs = narrow ? 10 : 11;
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: fs, color: muted, ...o});
  const mono = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: fs, color: ink, cls: 'sd-mono', ...o});
  const wpx = e => 1 + Math.max(0, e) * 60;
  let seed = 100;
  // an arrow along a smooth path, the head turned along its last segment
  const flow = (pts, c, e, o = {}) => {
    const w = wpx(e), op = o.opacity ?? '.65';
    const [xe, ye] = pts[pts.length - 1], [xp, yp] = pts[pts.length - 2];
    const len = Math.hypot(xe - xp, ye - yp) || 1, ux = (xe - xp) / len, uy = (ye - yp) / len;
    const s = 5 + w * .9, b = s * .55 + 1;
    const shaft = [...pts.slice(0, -1), [xe - ux * (s - 1), ye - uy * (s - 1)]];
    sk.curve(shaft, {stroke: c, width: w, rough: 0, seed: seed++}).setAttribute('opacity', op);
    const bx = xe - ux * s, by = ye - uy * s;
    svg.append(sv('path', {d: `M${xe} ${ye}L${bx - uy * b} ${by + ux * b}L${bx + uy * b} ${by - ux * b}Z`, style: `fill:${c};stroke:none`, opacity: op}));
  };
  // a supernode, drawn as a small stack of cards
  const stack = (x, y, w, h, c, soft) => {
    [6, 3].forEach((d, i) => sk.box(x + d, y - d, w, h, {fill: 'var(--sd-card)', stroke: c, r: 9, rough: 0, width: 1, seed: seed++}).setAttribute('opacity', i ? '.75' : '.4'));
    sk.box(x, y, w, h, {fill: soft, stroke: c, r: 9, rough: 0, width: 1.4, seed: seed++});
  };
  const head = (x, y, w, name, sub, c) => {
    sk.text(x + 11, y + 15, name, {hand: false, size: fs + 1, color: c, weight: 700});
    sans(x + w - 11, y + 15, sub, {anchor: 'end', size: fs - .5});
  };
  const rows = (x, y, w, list, c, two) => list.forEach(([n, label], i) => {
    const ry = y + 34 + i * (two ? 29 : 20);
    mono(x + 11, ry, pretty(n), {color: c, weight: 700});
    sans(x + w - 11, ry, pct(G.direct[n] ?? 0), {anchor: 'end', size: fs - .5});
    sans(two ? x + 11 : x + 11 + fs * 6.3, two ? ry + 13 : ry, label, {color: ink, size: two ? fs - .5 : fs});
  });

  // columns, the yes side left and the no side right of a centre lane
  const gap = narrow ? 24 : 64, colW = Math.min(268, Math.floor((W - gap - 10) / 2));
  const cx = Math.round(W / 2), xL = cx - gap / 2 - colW, xR = cx + gap / 2;
  const two = colW < 230, rowH = two ? 29 : 20;
  const hY = 34 + YES.length * rowH + (two ? 4 : 0), hN = 34 + NO.length * rowH + (two ? 4 : 0);

  // the score at the top
  const oy = 8, oh = 46, ox0 = Math.max(2, xL + colW / 2 - 46), ox1 = Math.min(W - 2, xR + colW / 2 + 46);
  sk.box(ox0, oy, ox1 - ox0, oh, {fill: 'var(--sd-card)', stroke: ink, r: 10, rough: 0, width: 1.4, seed: 1});
  sk.text(cx, oy + 18, 'score of this option = u · h', {anchor: 'middle', hand: false, size: fs + 2, color: ink, weight: 600});
  sans(cx, oy + 34, 'u read through the vocabulary is “ yes”', {anchor: 'middle', size: fs - .5});

  const top = oy + oh + 58;
  const yYes = top, yNo = top;
  // the hub and the routers in the centre lane
  const hubW = narrow ? Math.min(210, W - 120) : 236, hubH = 52, hubY = top + Math.max(hY, hN) + 54;
  const rH = 34 + ROUTE.length * 19, rY = hubY + hubH + 50;
  const hx = cx - hubW / 2;

  // the measured arrows, under the boxes
  const R = ids(ROUTE), Yn = ids(YES), Nn = ids(NO), H = [HUB];
  const yb = yYes + hY, nb = yNo + hN;
  // writes into the score
  [[xL + colW / 2, yYes, direct(YES), cool, narrow ? pct(direct(YES)) : `${pct(direct(YES))}, raises the pick`],
   [xR + colW / 2, yNo, direct(NO), hot, narrow ? pct(direct(NO)) : `${pct(direct(NO))}, lowers the losers`]].forEach(([x, y, e, c, t]) => {
    flow([[x, y - 8], [x, (y - 8 + oy + oh) / 2], [x, oy + oh + 1]], c, e);
    sans(x + wpx(e) / 2 + 6, (y + oy + oh) / 2 - 2, t, {size: fs - .5});
  });
  flow([[cx, hubY], [cx, (hubY + oy + oh) / 2], [cx, oy + oh + 1]], ink, G.direct[HUB], {opacity: '.5'});
  if (!narrow) sans(cx + wpx(G.direct[HUB]) / 2 + 6, (Math.max(yb, nb) + hubY) / 2, pct(G.direct[HUB]), {size: fs - .5});
  // routers into the hub, the hub into each side, the routers into each side around the hub
  flow([[cx, rY - 6], [cx, (rY + hubY + hubH) / 2], [cx, hubY + hubH + 2]], muted, edge(R, H));
  const sCurve = (x1, y1, x2, y2) => [[x1, y1], [x1, y1 - (y1 - y2) * .45], [x2, y2 + (y1 - y2) * .45], [x2, y2]];
  const up = (x, y1, y2) => [[x, y1], [x, (y1 + y2) / 2], [x, y2]];
  const hl = hx + 30, hr = hx + hubW - 30;
  flow(hl > xL + 20 && hl < xL + colW - 20 ? up(hl, hubY, yb + 2) : sCurve(hl, hubY, xL + colW * .66, yb + 2), ink, edge(H, Yn));
  flow(hr > xR + 20 && hr < xR + colW - 20 ? up(hr, hubY, nb + 2) : sCurve(hr, hubY, xR + colW * .34, nb + 2), ink, edge(H, Nn));
  const px = Math.min(xL + colW * .26, hx - 22), qx = Math.max(xR + colW * .74, hx + hubW + 22);
  flow([[hx, rY + 16], [px, rY + 16], [px, yb + 26], [px, yb + 2]], muted, edge(R, Yn));
  flow([[hx + hubW, rY + 16], [qx, rY + 16], [qx, nb + 26], [qx, nb + 2]], muted, edge(R, Nn));

  // the supernodes
  stack(xL, yYes, colW, hY, cool, 'var(--sd-blue-soft)');
  head(xL, yYes, colW, 'say yes', 'on the pick', cool);
  rows(xL, yYes, colW, YES, cool, two);
  stack(xR, yNo, colW, hN, hot, 'var(--sd-orange-soft)');
  head(xR, yNo, colW, 'say no', 'on the losers', hot);
  rows(xR, yNo, colW, NO, hot, two);

  sk.box(hx, hubY, hubW, hubH, {fill: 'var(--sd-card)', stroke: ink, r: 10, rough: 0, width: 2.2, seed: 2});
  mono(hx + 12, hubY + 17, pretty(HUB), {weight: 700, size: fs + 1});
  sans(hx + hubW - 12, hubY + 17, 'hub, ΔNet head', {anchor: 'end', color: ink});
  sans(hx + 12, hubY + 36, `${pct(G.direct[HUB])} direct, ${pct(G.total[HUB])} with its edges`, {size: fs - .5});

  stack(hx, rY, hubW, rH, muted, 'var(--sd-panel)');
  head(hx, rY, hubW, 'routers', 'layers 17 to 19', muted);
  ROUTE.forEach(([n, kind], i) => {
    const ry = rY + 34 + i * 19;
    mono(hx + 11, ry, pretty(n), {weight: 700, color: muted});
    sans(hx + 11 + fs * 6.3, ry, kind, {color: ink});
    sans(hx + hubW - 11, ry, pct(G.direct[n]), {anchor: 'end', size: fs - .5});
  });

  // the prompt at the bottom, everything arrives at the option's closing token
  const toks = narrow ? ['text', 'question', 'option', '<|box_end|>'] : ['…text…', 'question', '<|box_start|>', 'option words', '<|box_end|>'];
  const tw = toks.map(t => Math.round(t.length * (fs - .5) * .62 + 16)), tg = 6;
  const left = tw.slice(0, -1).reduce((a, b) => a + b + tg, 0) + tw[tw.length - 1] / 2;
  const total = tw.reduce((a, b) => a + b, 0) + tg * (toks.length - 1);
  let tx = Math.max(2, Math.min(cx - left, W - 2 - total));
  const ty = rY + rH + 44, th = 24, xs = [];
  toks.forEach((t, i) => {
    const last = i === toks.length - 1;
    sk.box(tx, ty, tw[i], th, {fill: last ? 'var(--sd-card)' : 'var(--sd-panel)', stroke: last ? ink : line, r: 6, rough: 0, width: last ? 1.6 : 1, seed: 800 + i});
    mono(tx + tw[i] / 2, ty + th / 2 + .5, t, {anchor: 'middle', size: fs - .5, color: last ? ink : muted, weight: last ? 700 : undefined});
    xs.push(tx + tw[i] / 2); tx += tw[i] + tg;
  });
  const xc = xs[xs.length - 1];
  flow(xc > hx + 20 && xc < hx + hubW - 20 ? up(xc, ty - 3, rY + rH + 2) : sCurve(xc, ty - 3, cx, rY + rH + 2), muted, .004);
  // the DeltaNet state carries the earlier tokens into the closing token
  const ab = ty + th;
  xs.slice(0, -1).forEach((x, i) => {
    const d = 8 + (xc - x) * .09;
    sk.curve([[x, ab + 2], [x, ab + d], [xc, ab + d], [xc, ab + 4]], {stroke: faint, width: 1, rough: 0, seed: 860 + i});
  });
  sk.arrow(xc, ab + 12, xc, ab + 3, {stroke: faint, width: 1.1, head: 4.5, rough: 0, seed: 880});
  const capY = ab + 14 + (xc - xs[0]) * .09 + 8;
  sans(cx, capY, narrow ? 'layers 0 to 16 carry the rest into the closing token' : 'layers 0 to 16 carry the text, the question and the option words into each option’s closing token', {anchor: 'middle', size: fs - .5});

  // legend, wrapping to the width
  let lx = 2, ly = capY + 30;
  [[cool, 'fires on the pick'], [hot, 'fires on the losers'], [muted, 'routers'], [ink, 'hub']].forEach(([c, t], i) => {
    const w = 18 + t.length * fs * .55 + 16;
    if (lx + w > W) { lx = 2; ly += 18; }
    sk.box(lx, ly - 6, 12, 12, {fill: c, stroke: c, r: 3, rough: 0, fillStyle: 'solid', seed: 900 + i});
    sans(lx + 18, ly, t, {color: ink}); lx += w;
  });
  const note = 'arrow width is the share of the margin it carries, % is a component’s direct write';
  if (narrow) {
    sans(2, ly + 19, 'arrow width is the share of the margin it carries,', {size: fs - .5});
    sans(2, ly + 34, '% is a component’s direct write', {size: fs - .5});
    return ly + 42;
  }
  sans(2, ly + 20, note, {size: fs - .5});
  return ly + 28;
}
