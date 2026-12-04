// Surgical dissection inside the tail-only loop (xqonly_dissect.py, n = 254 long traces).
// Splits the repeated middle blocks into Full Attention layers alone vs Gated DeltaNet layers alone
// (holding frozen layers at their exact pass-1 residual delta, so 0 live layers = plain exactly).
// Shows both total log-probability gain and gain per repeated layer (Attention punches ~2x harder per layer).
import {el, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {DISSECT, NAME} from './loop-data.mjs';

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'inside the tail loop, attention vs deltanet'}));
  const stage = el('div', {class: 'dsd-stage'});
  figure.append(stage);
  canvas(stage, (svg, w) => draw(svg, w));
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 97);
  const wide = W >= 580, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)';
  const good = 'var(--sd-blue)', hot = 'var(--sd-orange)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const mono = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: ink, cls: 'sd-mono', ...o});

  const left = wide ? 172 : 126;
  const right = wide ? 204 : 78;
  const bwMax = Math.max(80, W - left - right);
  const maxVal = 0.115;
  const X = v => left + Math.max(0, v) / maxVal * bwMax;

  let y = 16;
  let seed = 1;
  sans(left, y, 'right answer’s log probability (254 long traces)', {color: ink, size: 10.5});
  if (wide) sans(W - right + 18, y, 'gain per repeated layer', {color: ink, size: 10.5});
  y += 22;

  DISSECT.models.forEach((m, mi) => {
    sk.text(0, y, NAME[m.label] ?? m.label, {size: 15, weight: 700, color: ink});
    sans(wide ? 172 : 0, wide ? y + 1 : y + 16, `${m.n_attn} full-attention layers (L${m.attn_layers.join(', L')}) and ${m.n_dn} DeltaNet layers`, {size: 10});
    y += wide ? 24 : 34;

    const perAttn = m.attn.dlogp / m.n_attn;
    const perDn = m.dn.dlogp / m.n_dn;
    const ratio = (perAttn / perDn).toFixed(1);

    const rows = [
      {name: `attention only (${m.n_attn} layers)`, r: m.attn, c: good, per: perAttn, tag: `${ratio}× per layer`},
      {name: `DeltaNet only (${m.n_dn} layers)`, r: m.dn, c: hot, per: perDn, tag: ''},
      {name: `both together (tail loop)`, r: m.qonly, c: muted, per: m.qonly.dlogp / (m.n_attn + m.n_dn), tag: ''},
    ];

    rows.forEach((row, ri) => {
      const yy = y + ri * 30;
      sans(left - 10, yy, row.name, {anchor: 'end', color: ri === 2 ? muted : ink, size: wide ? 10.5 : 9.8, weight: ri === 0 ? 600 : 400});
      sk.line(left, yy - 10, left, yy + 10, {stroke: faint, width: 1, rough: .2, seed: 10 + seed++});
      const w = Math.max(4, X(row.r.dlogp) - left);
      sk.box(left, yy - 7, w, 14, {fill: row.c, stroke: row.c, r: 3, fillStyle: 'hachure', gap: 3.2, width: 1.1, rough: .55, seed: 30 + seed++});
      mono(left + w + 8, yy, `+${row.r.dlogp.toFixed(3)}`, {color: ri === 2 ? muted : row.c, weight: 700, size: 11});
      if (wide) {
        const extra = ri < 2 ? `+${row.per.toFixed(4)} / layer` : `${row.r.fixed} fixed, ${row.r.broke} broken`;
        sans(W - right + 18, yy, extra, {color: ri === 0 ? good : muted, size: 10, weight: ri === 0 ? 600 : 400});
        if (row.tag) sk.text(W - 4, yy, row.tag, {anchor: 'end', size: 12.5, color: good, weight: 700});
      }
    });
    y += rows.length * 30 + 22;
  });

  sk.text(0, y - 4, wide ? 'both layer types help on their own, and attention punches about twice as hard per layer' : 'both help, attention hits ~2× per layer', {size: wide ? 14.5 : 13, color: ink});
  return y + 14;
}
