// Delete the right answer, static. kev-4b on one real review, with every option and with "positive" deleted: the
// percentage per option (bars) and the raw pointer logit behind it (dots). Numbers from dm-data.mjs EXAMPLES.
import {el, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {EXAMPLES} from './dm-data.mjs';

const pc = x => `${Math.round(x * 100)}%`;

export function mount(figure) {
  const ex = EXAMPLES[0];
  figure.append(el('p', {class: 'sd-kicker', text: 'delete the right answer'}));
  const stage = el('div', {class: 'dn-stage'});
  figure.append(stage);
  canvas(stage, (svg, w) => draw(svg, w, ex));
}

function rows(ex, del) {
  return ex.options.map((o, i) => {
    if (!del) return {name: o, p: ex.full.p[i], raw: ex.full.raw[i]};
    const j = ex.deleted.options.indexOf(o);
    return j < 0 ? {name: o, gone: true, raw: ex.full.raw[i]} : {name: o, p: ex.deleted.p[j], raw: ex.deleted.raw[j]};
  });
}

function draw(svg, W, ex) {
  svg.replaceChildren();
  const sk = sketch(svg, 92);
  const wide = W >= 620, muted = 'var(--sd-muted)', hot = 'var(--sd-orange)', cool = 'var(--sd-blue)';
  const per = Math.floor((W - 4) / (wide ? 7.2 : 6.6)), words = `“${ex.text}”`.split(' '), lines = [''];
  words.forEach(w => { if ((lines[lines.length - 1] + ' ' + w).trim().length > per) lines.push(w); else lines[lines.length - 1] = (lines[lines.length - 1] + ' ' + w).trim(); });
  lines.forEach((l, i) => sk.text(2, 14 + i * 18, l, {size: wide ? 14 : 12.5}));
  const dy = (lines.length - 1) * 18;
  sk.text(2, 34 + dy, ex.question, {hand: false, size: 11, color: muted});
  const pw = wide ? (W - 30) / 2 : W - 4, ph = 150;
  [false, true].forEach((del, pi) => {
    const ox = wide ? 2 + pi * (pw + 26) : 2, oy = (wide ? 56 : 56 + pi * (ph + 16)) + dy;
    sk.box(ox, oy, pw, ph, {fill: 'var(--sd-card)', stroke: 'var(--sd-line)', r: 12, rough: .6, seed: 5 + pi});
    sk.text(ox + 14, oy + 18, del ? `“${ex.right}” deleted` : 'every option', {hand: false, size: 11, color: del ? hot : muted, weight: 600});
    const R = rows(ex, del), top = R.filter(r => !r.gone).reduce((a, b) => (b.p > a.p ? b : a));
    const bx = ox + 86, bw = pw * .36, lx = bx + bw + 46, lw = ox + pw - lx - 14, lo = -6, hi = 3;
    const X = v => lx + (v - lo) / (hi - lo) * lw;
    sk.text(bx, oy + 40, 'percentage', {hand: false, size: 10, color: muted});
    sk.text(lx, oy + 40, 'raw logit', {hand: false, size: 10, color: muted});
    R.forEach((r, i) => {
      const y = oy + 62 + i * 28, isTop = r === top;
      sk.text(ox + 14, y, r.name, {size: 13.5, color: r.gone ? 'var(--sd-faint)' : 'var(--sd-ink)', weight: isTop ? 700 : undefined});
      if (r.gone) { sk.line(ox + 12, y, ox + 14 + r.name.length * 8, y, {stroke: hot, width: 1.8, rough: .8, seed: 60 + i}); }
      else {
        if (r.p > .005) sk.box(bx, y - 8, Math.max(3, r.p * bw), 15, {r: 3, fill: isTop ? hot : cool, stroke: isTop ? hot : cool, fillStyle: 'hachure', gap: 3.5, width: 1, seed: 70 + i + pi * 9});
        sk.text(bx + Math.max(3, r.p * bw) + 6, y, pc(r.p), {hand: false, size: 11.5, color: isTop ? 'var(--sd-ink)' : muted, weight: isTop ? 600 : undefined});
      }
      sk.line(lx, y, lx + lw, y, {stroke: 'var(--sd-line)', width: 1, rough: .3, seed: 80 + i + pi * 9});
      sk.ellipse(X(r.raw), y, 10, 10, {fill: r.gone ? 'var(--sd-card)' : isTop ? hot : 'var(--sd-card)', stroke: r.gone ? 'var(--sd-faint)' : isTop ? hot : 'var(--sd-ink)', fillStyle: 'solid', rough: .5, seed: 90 + i + pi * 9});
      sk.text(X(r.raw), y - 12, r.raw.toFixed(1), {anchor: 'middle', hand: false, size: 10, color: muted});
    });
    const ay = oy + 62 + R.length * 28 - 6;
    sk.line(X(0), oy + 50, X(0), ay, {stroke: 'var(--sd-faint)', width: 1, rough: .2, seed: 99 + pi});
    [lo, 0, hi].forEach(v => sk.text(X(v), ay + 10, v > 0 ? `+${v}` : String(v), {anchor: 'middle', hand: false, size: 9.5, color: muted}));
  });
  return (wide ? 56 + ph + 6 : 56 + 2 * ph + 22) + dy;
}
