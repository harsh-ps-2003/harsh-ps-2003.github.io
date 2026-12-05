// DeltaNet and full attention as the 2 halves of one brain, hand-drawn. A Qwen3.5 hybrid stacks 3 DeltaNet layers
// for every full-attention layer, DeltaNet is the left half, full attention the right.
// Tab "one ticket": a support ticket whose state already logs handed_off = true, so the right answer is no. With both
//   halves on, 2 hybrids say yes. Tap a half to switch it off (its layers' output zeroed): full attention alone gets
//   both right, DeltaNet alone still says yes. Data SPLITBRAIN.autopsy (gap3_real_failure_autopsy.json).
// Tab "who wins": the split-brain swap, ticket A into DeltaNet and ticket B into full attention in one forward pass,
//   then the other way round, 12 swaps per kind of ticket pair. One rope per kind, one knot per hybrid, sitting at the
//   share of swaps whose answer followed DeltaNet's ticket. Data SPLITBRAIN.tug (splitbrain_and_rubric.json).
// The knots slide when the state changes, the rest redraws with fixed seeds so nothing jitters.
import {el, sv, canvas, segmented, holdHeight, reduced} from './viz-core.mjs';
import {sketch, into} from './sketch.mjs';
import {SPLITBRAIN as S} from './dm-data.mjs';

const pc = p => `${Math.round(p * 100)}%`;
const HYB = [['code-row hybrid', S.autopsy.pplx], ['answer-token hybrid', S.autopsy.elephant]];
const KINDS = {
  retraction: ['taken back near the end', 'never mind X, do Y'],
  'short negation': ['a short negation', 'short safety and negation lines'],
  'distant clue': ['a clue far back', 'buried under 95 words of chatter'],
};
const NOTES = {
  none: `both hybrids say yes, ${pc(HYB[0][1].full)} and ${pc(HYB[1][1].full)} sure, and both are wrong.`,
  dn: `DeltaNet off, full attention alone gets both right, yes falls to ${pc(HYB[0][1].attn_only)} and ${pc(HYB[1][1].attn_only)}.`,
  attn: `full attention off, DeltaNet alone still says yes, ${pc(HYB[0][1].dn_only)} and ${pc(HYB[1][1].dn_only)}.`,
  tug: 'each knot sits at the share of 12 swaps whose answer followed DeltaNet’s ticket, 6 ticket pairs fed both ways round.',
};

const wrap = (s, maxW, fs, k = .53) => {
  const lines = []; let cur = '';
  s.split(' ').forEach(w => { const t = cur ? `${cur} ${w}` : w; if (t.length * fs * k > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
  if (cur) lines.push(cur);
  return lines;
};

export function mount(figure) {
  let tab = 'ticket', off = null, refocus = null;
  figure.append(el('p', {class: 'sd-kicker', text: '2 halves of one brain'}));
  const bar = el('div', {class: 'sb-bar'});
  const seg = segmented(bar, [['ticket', 'one ticket'], ['tug', 'who wins, in general']], tab, v => { tab = v; seg.set(v); render(); }, 'split-brain view');
  figure.append(bar);
  const stage = el('div', {class: 'sb-stage'});
  const note = el('p', {class: 'sb-note', 'aria-live': 'polite'});
  figure.append(stage, note);
  holdHeight(note, () => Object.values(NOTES));

  const prev = {w: 0, x: new Map()};
  const toggle = s => { off = off === s ? null : s; refocus = s; render(); };
  const pic = canvas(stage, (svg, w) => draw(svg, w, tab, off, prev, toggle));
  pic.svg.setAttribute('role', 'group');
  pic.svg.setAttribute('aria-label', 'DeltaNet and full attention drawn as the 2 halves of one brain');
  function render() {
    note.textContent = tab === 'tug' ? NOTES.tug : NOTES[off ?? 'none'];
    pic.redraw();
    if (refocus) { pic.svg.querySelector(`[data-half="${refocus}"]`)?.focus(); refocus = null; }
  }
  render();
}

function draw(svg, W, tab, off, prev, toggle) {
  svg.replaceChildren();
  const sk = sketch(svg, 211);
  const narrow = W < 560;
  const ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)';
  const SIDE = {
    dn: {s: -1, name: 'DeltaNet', c: 'var(--sd-orange)', soft: 'var(--sd-orange-soft)'},
    attn: {s: 1, name: 'full attention', c: 'var(--sd-blue)', soft: 'var(--sd-blue-soft)'},
  };
  const halo = (t, c = 'var(--sd-panel)') => { Object.assign(t.style, {stroke: c, strokeWidth: '5px', paintOrder: 'stroke', strokeLinejoin: 'round'}); return t; };
  const plain = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 11, color: muted, ...o});

  const hw = narrow ? Math.min(96, W * .27) : 92, gap = 8, BH = Math.round(hw * 1.5), cx = W / 2;
  let y = 4;

  // what goes in, and an arrow into each half
  let into0;
  if (tab === 'ticket') {
    const cw = Math.min(W, 520), x0 = cx - cw / 2, fs = 11.5, lh = 15;
    const body = wrap('an unemployed parent asks to waive a $30 overdraft fee. the assistant says a colleague on the hardship team is taking over the chat.', cw - 22, fs);
    const ask = wrap('should it be handed off now? no, it already was.', cw - 22, fs);
    const ch = 12 + 18 + body.length * lh + 18 + ask.length * lh + 6;
    sk.box(x0, y, cw, ch, {r: 8, stroke: faint, fill: 'var(--sd-card)', width: 1.1, rough: .7, seed: 3});
    let ty = y + 15;
    sk.text(x0 + 11, ty, 'one support ticket', {size: 14}); ty += 19;
    body.forEach(l => { plain(x0 + 11, ty, l, {size: fs, color: ink}); ty += lh; });
    plain(x0 + 11, ty + 1, 'state', {size: fs}); sk.text(x0 + 52, ty + 1, 'handed_off = true', {hand: false, size: fs, color: SIDE.attn.c, cls: 'sd-mono', weight: 600}); ty += 18;
    ask.forEach(l => { plain(x0 + 11, ty, l, {size: fs, color: ink}); ty += lh; });
    into0 = y + ch + 2; y += ch + 30;
    for (const [k, {s}] of Object.entries(SIDE)) {
      const dead = off === k;
      sk.arrow(cx + s * 34, into0, cx + s * (gap / 2 + hw * .42), y - 3, {bend: s * -12, stroke: dead ? faint : muted, width: 1.3, dash: dead ? '4 4' : undefined, rough: .6, head: 7});
    }
  } else {
    const cw = narrow ? (W - 12) / 2 : 168;
    for (const [k, {s, c}] of Object.entries(SIDE)) {
      const mx = narrow ? cx + s * (cw / 2 + 6) : cx + s * (hw * .55 + 46), x0 = mx - cw / 2;
      sk.box(x0, y, cw, 44, {r: 8, stroke: c, fill: 'var(--sd-card)', width: 1.2, rough: .7, seed: s > 0 ? 5 : 4});
      sk.text(mx, y + 15, k === 'dn' ? 'ticket A' : 'ticket B', {anchor: 'middle', size: 14, color: c});
      plain(mx, y + 32, k === 'dn' ? 'points one way' : 'points the other way', {anchor: 'middle', size: 10.5});
    }
    into0 = y + 46; y += 44 + 30;
    for (const {s, c} of Object.values(SIDE)) {
      const mx = narrow ? cx + s * (cw / 2 + 6) : cx + s * (hw * .55 + 46);
      sk.arrow(mx, into0, cx + s * (gap / 2 + hw * .5), y - 3, {bend: s * 10, stroke: c, width: 1.4, rough: .6, head: 7});
    }
  }

  // the brain, seen from above, front at the top
  const top = y;
  for (const [k, {s, name, c, soft}] of Object.entries(SIDE)) {
    const dead = tab === 'ticket' && off === k;
    const ix = cx + s * gap / 2, X = f => ix + s * f * hw, Y = f => top + f * BH;
    const d = `M${X(0)} ${Y(.06)} C${X(.5)} ${Y(-.04)} ${X(.98)} ${Y(.12)} ${X(1)} ${Y(.42)} C${X(1.02)} ${Y(.76)} ${X(.6)} ${Y(1.01)} ${X(0)} ${Y(.96)} C${X(-.03)} ${Y(.7)} ${X(.03)} ${Y(.34)} ${X(0)} ${Y(.06)}Z`;
    const g = sv('g', {class: 'sb-half', 'data-half': k});
    svg.append(g);
    const gk = into(sk, g);
    gk.path(d, {stroke: dead ? faint : c, fill: dead ? 'none' : soft, fillStyle: 'solid', width: dead ? 1.2 : 1.8, dash: dead ? '5 4' : undefined, rough: .8, seed: s > 0 ? 21 : 20});
    [[[.08, .17], [.24, .1], [.42, .17], [.6, .1], [.8, .18]], [[.1, .31], [.3, .26], [.48, .33], [.68, .27], [.9, .34]],
      [[.05, .47], [.14, .43]], [[.86, .45], [.96, .51]], [[.08, .63], [.28, .57], [.5, .65], [.7, .59], [.92, .67]],
      [[.14, .8], [.34, .74], [.52, .82], [.72, .77]], [[.3, .92], [.5, .89]]]
      .forEach((pts, i) => gk.curve(pts.map(([f, v]) => [X(f), Y(v)]), {stroke: dead ? faint : c, width: 1, rough: .7, seed: 30 + i + (s > 0 ? 10 : 0), cls: 'sb-gyri'}));
    const lines = k === 'dn' ? ['DeltaNet'] : ['full', 'attention'];
    lines.forEach((l, i) => halo(gk.text(X(.5), Y(.5) + (i - (lines.length - 1) / 2) * 18, l, {anchor: 'middle', size: narrow ? 14.5 : 16, color: dead ? faint : ink}), dead ? 'var(--sd-panel)' : soft));
    if (dead) {
      gk.line(X(.2), Y(.22), X(.8), Y(.8), {stroke: muted, width: 2.2, rough: .9, seed: 40});
      gk.line(X(.8), Y(.22), X(.2), Y(.8), {stroke: muted, width: 2.2, rough: .9, seed: 41});
    }
    g.append(sv('path', {d, class: 'sb-hit'}));
    if (tab === 'ticket') {
      g.setAttribute('tabindex', '0'); g.setAttribute('role', 'button');
      g.setAttribute('aria-pressed', String(dead));
      g.setAttribute('aria-label', `${dead ? 'switch back on' : 'switch off'} ${name}`);
      g.addEventListener('click', () => toggle(k));
      g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(k); } });
    }
  }

  // what each half is, and what it holds on to
  const said = k => {
    if (tab === 'tug') return [k === 'dn' ? 'gets ticket A' : 'gets ticket B'];
    if (off === k) return ['switched off'];
    return k === 'dn' ? ['holds on to the', 'hardship story'] : ['reads the line', 'handed_off = true'];
  };
  const facts = {dn: ['3 of every 4 layers', 'a running memory, the newest line lands on top'], attn: ['1 in 4 layers', 'looks at every word at once']};
  let below = top + BH;
  for (const [k, {s, c}] of Object.entries(SIDE)) {
    const colW = narrow ? W / 2 - 8 : cx - gap / 2 - hw - 22;
    const x = narrow ? (s < 0 ? 0 : W / 2 + 8) : cx + s * (gap / 2 + hw + 18), anchor = narrow || s > 0 ? 'start' : 'end';
    let ty = narrow ? top + BH + 20 : top + 22;
    facts[k].flatMap(f => wrap(f, colW, 11)).forEach(l => { plain(x, ty, l, {anchor}); ty += 15; });
    ty += 9;
    said(k).forEach(l => {
      const code = l.includes('=');
      sk.text(x, ty, l, code ? {anchor, hand: false, size: 12, color: c, cls: 'sd-mono', weight: 600} : {anchor, size: 14.5, color: tab === 'ticket' && off === k ? muted : c});
      ty += 19;
    });
    below = Math.max(below, ty - 8);
  }
  if (tab === 'ticket') {
    below += 18;
    sk.text(cx, below, off ? 'tap it again to switch it back on' : 'tap a half to switch it off', {anchor: 'middle', size: 13, color: muted});
  }

  // the rope: each half pulls the answer toward its own side
  const labW = narrow ? 0 : 176, L = narrow ? 8 : labW + 14, R = W - 10, mid = (L + R) / 2;
  y = below + 30;
  const heads = tab === 'ticket'
    ? (narrow ? ['← yes (wrong)', 'no (right) →'] : ['← yes, hand it off (wrong)', 'no, it already was (right) →'])
    : (narrow ? ['← DeltaNet’s ticket', 'attention’s →'] : ['← follows DeltaNet’s ticket', 'follows full attention’s →']);
  sk.text(L, y, heads[0], {size: 13.5, color: SIDE.dn.c});
  sk.text(R, y, heads[1], {anchor: 'end', size: 13.5, color: SIDE.attn.c});
  if (!narrow) plain(mid, y, '50/50', {anchor: 'middle', size: 10, color: faint});
  const ropeTop = y + 12;
  y += 14;

  const keep = prev.w === W, seen = new Map();
  const rope = ry => {
    if (narrow) sk.line(mid, ry - 9, mid, ry + 9, {stroke: faint, width: 1, dash: '3 3', rough: .2, seed: 71});
    sk.curve([[L, ry], [mid, ry + 2.5], [R, ry]], {stroke: muted, width: 1.8, rough: .6, seed: Math.round(ry)});
    sk.line(L, ry - 7, L, ry + 7, {stroke: SIDE.dn.c, width: 2.4, rough: .3, seed: 2});
    sk.line(R, ry - 7, R, ry + 7, {stroke: SIDE.attn.c, width: 2.4, rough: .3, seed: 3});
  };
  const knot = (key, share, ry, label, ring) => {
    const x = L + (1 - share) * (R - L), c = share > .5 ? SIDE.dn.c : share < .5 ? SIDE.attn.c : muted;
    const g = sv('g', {class: 'sb-knot'}); svg.append(g);
    const gk = into(sk, g);
    gk.ellipse(x, ry, 15, 15, ring ? {stroke: c, fill: 'var(--sd-panel)', fillStyle: 'solid', width: 2.2, rough: .5, seed: 50} : {stroke: c, fill: c, fillStyle: 'solid', width: 1.6, rough: .5, seed: 51});
    halo(gk.text(Math.min(R - 16, Math.max(L + 16, x)), ry + 17, label, {anchor: 'middle', hand: false, size: 11, color: c, cls: 'sd-mono', weight: 600}));
    const was = prev.x.get(key);
    if (keep && was != null && Math.abs(was - x) > .5 && !reduced.matches) {
      g.animate([{transform: `translate(${was - x}px, 0)`}, {transform: 'none'}], {duration: 560, easing: 'cubic-bezier(.2,.7,.2,1)'});
    }
    seen.set(key, x);
  };

  if (tab === 'ticket') {
    HYB.forEach(([name, h], i) => {
      const p = off === 'dn' ? h.attn_only : off === 'attn' ? h.dn_only : h.full;
      let ry;
      if (narrow) { sk.text(L, y + 8, name, {size: 13.5}); ry = y + 28; y += 56; } else { ry = y + 12; sk.text(0, ry, name, {size: 14}); y += 44; }
      rope(ry);
      knot(`t${i}`, p, ry, `${pc(p)} yes`);
    });
  } else {
    S.tug.forEach(row => {
      const [name, desc] = KINDS[row.regime];
      let ry;
      if (narrow) { sk.text(L, y + 8, name, {size: 13.5}); plain(L, y + 25, desc, {size: 10}); ry = y + 44; y += 72; } else { ry = y + 14; sk.text(0, ry - 7, name, {size: 14}); plain(0, ry + 10, desc, {size: 10}); y += 50; }
      rope(ry);
      [[row.g2_dn, false], [row.pplx_dn, true]].forEach(([dn, ring], j) =>
        knot(`${row.regime}${j}`, dn, ry, dn === .5 ? '50/50' : pc(Math.max(dn, 1 - dn)), ring));
    });
    y += 2;
    sk.ellipse(L + 6, y + 6, 11, 11, {stroke: muted, fill: muted, fillStyle: 'solid', width: 1.4, rough: .4, seed: 60});
    plain(L + 17, y + 6, 'one hybrid', {size: 11});
    sk.ellipse(L + 100, y + 6, 11, 11, {stroke: muted, fill: 'var(--sd-panel)', fillStyle: 'solid', width: 1.8, rough: .4, seed: 61});
    plain(L + 111, y + 6, 'another hybrid', {size: 11});
    y += 14;
  }
  if (!narrow) {
    sk.line(mid, ropeTop, mid, y - (tab === 'tug' ? 16 : 22), {stroke: faint, width: 1, dash: '3 4', rough: .2, seed: 70});
    svg.prepend(svg.lastChild); // behind the ropes and knots
  }
  prev.w = W; prev.x = seen;
  return y + 4;
}
