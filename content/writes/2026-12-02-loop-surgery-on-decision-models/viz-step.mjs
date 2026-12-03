// Why each run of a looped block takes half a step, static. What the two runs of GLiDE-9B's layers 18-23 do at the answer
// slot, to scale (medians over 230 decisions), in three rows: one full step (the network as trained), two full steps (no
// damping, about 1.6 times as far) and the shipped two half steps (the second proposal about 63% as long and nearly the
// same way, landing about 81% of the way). Data LOOP.
import {el, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {LOOP} from './loop-data.mjs';

const pct = x => `${Math.round(x * 100)}%`;

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'what the second run of a block does'}));
  const stage = el('div', {class: 'ds-stage'});
  figure.append(stage);
  canvas(stage, (svg, w) => draw(svg, w));
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 43);
  const wide = W >= 560, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', hot = 'var(--sd-orange)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const s = LOOP.steps[1];
  const th = Math.acos(s.cos), thf = Math.acos(s.cosfull);
  const twoFull = [s.u0 + s.u1full * Math.cos(thf), s.u1full * Math.sin(thf)];
  const ox = wide ? 190 : 14, k = (W - ox - (wide ? 72 : 82)) / twoFull[0];
  const rowH = wide ? 70 : 88, top = wide ? 6 : 4;
  const rows = [
    {name: 'one run, full step', sub: 'the network as trained', pts: [[0, 0], [s.u0, 0]], end: '100%', c: muted},
    {name: 'two runs, full steps', sub: 'no damping', pts: [[0, 0], [s.u0, 0], twoFull], end: pct(s.full2), c: muted, dash: '6 5'},
    {name: 'two runs, half steps', sub: 'as shipped', pts: [[0, 0], [s.u0 / 2, 0], [s.u0 / 2 + s.u1 / 2 * Math.cos(th), s.u1 / 2 * Math.sin(th)]], end: pct(s.ship), c: hot,
      ghost: [[s.u0 / 2, 0], [s.u0 / 2 + s.u1 * Math.cos(th), s.u1 * Math.sin(th)]]},
  ];
  rows.forEach((r, i) => {
    const y = top + i * rowH + (wide ? 40 : 66);
    sk.text(4, wide ? y - 8 : y - 44, r.name, {size: 15});
    sans(4, wide ? y + 10 : y - 26, r.sub);
    const Pt = ([u, v]) => [ox + u * k, y - v * k];
    sk.line(...Pt([s.u0, 16]), ...Pt([s.u0, -8]), {stroke: faint, width: 1, dash: '3 4', rough: .2, seed: 400 + i});
    if (r.ghost) sk.arrow(...Pt(r.ghost[0]), ...Pt(r.ghost[1]), {stroke: hot, width: 1.2, dash: '4 5', head: 6, rough: .3, seed: 410});
    for (let j = 1; j < r.pts.length; j++) sk.arrow(...Pt(r.pts[j - 1]), ...Pt(r.pts[j]), {stroke: r.c, width: 2, dash: r.dash, head: 7, rough: .3, seed: 420 + i * 5 + j});
    sk.ellipse(...Pt([0, 0]), 8, 8, {fill: ink, stroke: ink, fillStyle: 'solid', rough: .3, seed: 440 + i});
    sans(Pt([0, 0])[0], Pt([0, 0])[1] + 16, 'x', {anchor: 'middle', color: ink});
    const e = Pt(r.pts[r.pts.length - 1]);
    sk.ellipse(...e, 9, 9, {fill: r.c, stroke: r.c, fillStyle: 'solid', rough: .3, seed: 450 + i});
    sk.text(e[0] + 10, r.ghost ? e[1] + 14 : e[1] - 10, r.end, {size: 15, weight: 700, color: r.c});
    if (r.ghost && wide) {
      const g = Pt(r.ghost[1]);
      sans(g[0] + 6, g[1] - 8, `proposed again, ${pct(s.u1 / s.u0)} as long, cos ${s.cos.toFixed(2)}`, {color: hot, size: wide ? 10.5 : 9.5, anchor: 'end'});
    }
  });
  const ly = top + 3 * rowH + (wide ? 10 : 14);
  sans(ox + s.u0 * k, top + (wide ? 40 : 66) + 24, 'where one full step goes', {anchor: 'middle', size: 9.5});
  sans(4, ly + 6, `layers 18–23 at the answer slot, drawn to scale, medians over ${LOOP.n} decisions`, {size: 10});
  return ly + 14;
}
