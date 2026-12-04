// Routing the loop by input length, static. Left, the router: the input's length is known before the pass, over 2,000
// characters the middle runs twice with a high gate, under it once (or with a small gate), then the readout. Right, for
// each model swept: the accuracy change on the pool's other half (where the gate was picked, muted) and on 1,583 fresh
// questions, overall and by kind, with answers fixed and broken, and a note where the gain is a lean toward one answer.
// Data SURGERY[*].routed and HELDOUT.
import {el, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {SURGERY, HELDOUT} from './loop-data.mjs';

const pts = x => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x).toFixed(1)}`;
const gname = k => k === 'plain' ? 'no loop' : `g = ${k.slice(1).replace(/\.0$/, '')}`;

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'a gate set by input length'}));
  const stage = el('div', {class: 'rt-stage'});
  figure.append(stage);
  canvas(stage, (svg, w) => draw(svg, w));
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 89);
  const wide = W >= 600, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', hot = 'var(--sd-orange)', good = 'var(--sd-blue)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const S = Object.entries(HELDOUT).filter(([label]) => SURGERY[label]?.routed && !label.startsWith('9B'));   // the 9B's routed gate is next to no loop, it's in the text
  let seed = 1;

  // ---------- left, the router ----------
  const lw = wide ? Math.min(300, W * .45) : W - 4, cx = 2 + lw / 2;
  const box = (x, y, w, h, o = {}) => sk.box(x, y, w, h, {fill: o.fill ?? 'var(--sd-card)', stroke: o.stroke ?? ink, r: 10, width: 1.3, rough: .6, seed: 10 + seed++});
  const arrow = (x1, y1, x2, y2, o = {}) => sk.arrow(x1, y1, x2, y2, {stroke: ink, width: 1.2, head: 6, rough: .35, seed: 40 + seed++, ...o});
  // the input
  box(cx - 70, 6, 140, 34);
  sk.text(cx, 24, 'the prompt', {anchor: 'middle', size: 14.5});
  arrow(cx, 41, cx, 66);
  // the length check, a diamond
  const dy = 104, dw = Math.min(104, lw * .34), dh = 36;
  sk.poly([[cx, dy - dh], [cx + dw, dy], [cx, dy + dh], [cx - dw, dy], [cx, dy - dh]], {stroke: ink, width: 1.3, rough: .6, seed: 60});
  sk.text(cx, dy - 7, 'over 2,000', {anchor: 'middle', size: 14});
  sk.text(cx, dy + 11, 'characters?', {anchor: 'middle', size: 14});
  // two branches
  const bw = Math.min(134, lw * .44), by = dy + 74, bh = 54;
  const lx = 2 + lw * .25 - bw / 2 + 4, rx = 2 + lw * .75 - bw / 2 - 4;
  arrow(cx - dw + 6, dy + 4, lx + bw / 2, by - 3, {bend: 14});
  arrow(cx + dw - 6, dy + 4, rx + bw / 2, by - 3, {bend: -14, stroke: hot});
  sk.text(cx - dw - 2, dy - 12, 'no', {anchor: 'end', size: 14, color: muted});
  sk.text(cx + dw + 2, dy - 12, 'yes', {size: 14, color: hot});
  box(lx, by, bw, bh);
  sk.text(lx + bw / 2, by + 20, 'middle once', {anchor: 'middle', size: 14});
  sans(lx + bw / 2, by + 39, 'g = 0 to 0.25', {anchor: 'middle'});
  box(rx, by, bw, bh, {fill: 'var(--sd-orange-soft)', stroke: hot});
  sk.text(rx + bw / 2, by + 20, 'middle twice', {anchor: 'middle', size: 14});
  sans(rx + bw / 2, by + 39, 'g = 1 to 1.5', {anchor: 'middle', color: hot});
  // both into the readout
  const ry = by + bh + 44;
  arrow(lx + bw / 2, by + bh + 1, cx - 30, ry - 2, {bend: -10});
  arrow(rx + bw / 2, by + bh + 1, cx + 30, ry - 2, {bend: 10, stroke: hot});
  box(cx - 70, ry, 140, 34);
  sk.text(cx, ry + 18, 'readout', {anchor: 'middle', size: 14.5});
  sans(cx, ry + 52, 'same weights either way, the gate picked', {anchor: 'middle'});
  sans(cx, ry + 66, 'on half the pool, tested on fresh questions', {anchor: 'middle'});
  const leftH = ry + 74;

  // ---------- right, the pool's other half and the fresh questions ----------
  const px = wide ? 2 + lw + 26 : 2, pw = wide ? W - px - 4 : W - 4, py = wide ? 14 : leftH + 30;
  sk.text(px, py + 6, 'on fresh questions', {size: 15.5});
  sans(px, py + 24, 'accuracy change against no loop, points', {color: muted});
  const lc = 100, lo = -4, hi = 15, bwMax = Math.max(80, pw - lc - 160);
  const X0 = px + lc + (-lo) / (hi - lo) * bwMax, Xb = v => X0 + v / (hi - lo) * bwMax;
  let y = py + 58;
  const NAMES = {'2B': 'code rows, loop added', '4B': 'answer tokens, loop added'};
  S.forEach(([label, h], si) => {
    const half = SURGERY[label].routed;
    const pretty = NAMES[label] || label;
    sk.text(px, y, pretty, {size: 14.5, weight: 600});
    sans(px + (label === '4B' ? 148 : 88), y + 1, `long ${gname(h.pick.long)}, short ${gname(h.pick.short)}`, {size: 10});
    const lean = h.byLabel['coding runs'], leanNo = lean.no && lean.yes && lean.no.fixed >= 10 && lean.yes.fixed === 0 && lean.yes.broke >= 10;
    const rows = [['pool, other half', half.all, 'half'], ['fresh, all', h.all, 'all'], ['agent traces', h.rows['agent traces']],
      ['coding runs', h.rows['coding runs'], leanNo ? 'lean' : ''], ['stories', h.rows.stories], ['short questions', h.rows['short questions'], 'short']];
    let yy = y + 26;
    rows.forEach(([name, c, kind], j) => {
      const v = (c.acc - c.acc0) * 100, col = kind === 'half' ? faint : kind === 'all' ? good : kind === 'short' ? faint : hot;
      sans(px + lc - 8, yy, name, {anchor: 'end', color: kind === 'half' ? muted : ink, size: 10.5});
      sk.line(X0, yy - 10, X0, yy + 10, {stroke: faint, width: 1, rough: .2, seed: 300 + si * 10 + j});
      if (Math.abs(v) > .05) {
        const x1 = Math.min(X0, Xb(v)), w = Math.max(3, Math.abs(Xb(v) - X0));
        sk.box(x1, yy - 7, w, 14, {fill: col, stroke: col, r: 3, fillStyle: 'hachure', gap: kind === 'half' ? 4.5 : 3.2, width: 1, rough: .6, seed: 320 + si * 10 + j});
      }
      const tx = Math.max(X0, Xb(v)) + 8;
      if (kind === 'short' && h.pick.short === 'plain') sans(X0 + 8, yy, 'unchanged, no loop', {size: 10});
      else {
        sk.text(tx, yy, pts(v), {size: 15, color: kind === 'half' ? muted : kind === 'short' ? muted : col, weight: 700});
        sans(tx + (Math.abs(v) >= 10 ? 46 : 38), yy, `${c.fixed} fixed, ${c.broke} broken`, {size: 10});
      }
      if (kind === 'lean') { yy += 16; sans(X0 + 8, yy, 'a lean, it just says “not fixed” more', {size: 9.5, color: hot}); }
      yy += 24;
    });
    y = yy + 22;
  });
  const rightH = y - 18;
  return Math.ceil(wide ? Math.max(leftH, rightH) : rightH);
}
