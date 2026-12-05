// DeltaNet and full attention as the 2 halves of one brain, hand-drawn. A Qwen3.5 hybrid stacks 3 DeltaNet layers
// for every full-attention layer, DeltaNet is the left (orange) half, full attention the right (blue) half.
// Tab "one ticket": a written customer-service test scenario whose state already logs handed_off = true, so the right
//   answer is no. Drawn as a sum, DeltaNet alone (attention zeroed) + full attention alone (DeltaNet zeroed) = both, as
//   shipped, each with its verdict for 2 hybrids. DeltaNet alone says yes, attention alone says no, together they say
//   yes. Data SPLITBRAIN.autopsy (gap3_real_failure_autopsy.json).
// Tab "who wins": the split-brain swap, ticket A into DeltaNet and ticket B into full attention in one forward pass,
//   then the other way round, 12 swaps per kind of ticket pair. Per kind and hybrid, a small brain lights the half whose
//   ticket the answer followed most. Data SPLITBRAIN.tug (splitbrain_and_rubric.json).
import {el, sv, canvas, segmented, holdHeight} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {SPLITBRAIN as S} from './dm-data.mjs';

const pc = p => `${Math.round(p * 100)}%`;
const H = [S.autopsy.pplx, S.autopsy.elephant];
const KINDS = [
  ['short negation', 'a short negation', 'short safety and negation lines'],
  ['retraction', 'taken back near the end', 'never mind X, do Y'],
  ['distant clue', 'a clue far back', 'buried under 95 words of chatter'],
];
const NOTES = {
  ticket: 'the 2 numbers are a code-row hybrid and an answer-token hybrid. a half that is off has its layers’ output zeroed.',
  tug: 'each brain is 12 swaps, 6 ticket pairs fed both ways round. the lit half is the one whose ticket the answer followed.',
};
const C = {dn: 'var(--sd-orange)', dnSoft: 'var(--sd-orange-soft)', at: 'var(--sd-blue)', atSoft: 'var(--sd-blue-soft)',
  ink: 'var(--sd-ink)', muted: 'var(--sd-muted)', faint: 'var(--sd-faint)'};

const wrap = (s, maxW, fs, k = .53) => {
  const lines = []; let cur = '';
  s.split(' ').forEach(w => { const t = cur ? `${cur} ${w}` : w; if (t.length * fs * k > maxW && cur) { lines.push(cur); cur = w; } else cur = t; });
  if (cur) lines.push(cur);
  return lines;
};

export function mount(figure) {
  let tab = 'ticket';
  figure.append(el('p', {class: 'sd-kicker', text: '2 halves of one brain'}));
  const bar = el('div', {class: 'sb-bar'});
  const seg = segmented(bar, [['ticket', 'one ticket'], ['tug', 'who wins, in general']], tab, v => { tab = v; seg.set(v); render(); }, 'split-brain view');
  figure.append(bar);
  const stage = el('div', {class: 'sb-stage'});
  const note = el('p', {class: 'sb-note'});
  figure.append(stage, note);
  holdHeight(note, () => Object.values(NOTES));
  const pic = canvas(stage, (svg, w) => (tab === 'tug' ? drawTug : drawTicket)(svg, w));
  pic.svg.setAttribute('aria-label', `DeltaNet alone says yes (${pc(H[0].dn_only)} and ${pc(H[1].dn_only)}), full attention alone says no (${pc(H[0].attn_only)} and ${pc(H[1].attn_only)} yes), both together say yes (${pc(H[0].full)} and ${pc(H[1].full)}). ` +
    KINDS.map(([key, name]) => { const r = S.tug.find(t => t.regime === key); return `${name}: DeltaNet's ticket followed ${pc(r.g2_dn)} and ${pc(r.pplx_dn)} of swaps`; }).join(', '));
  function render() { note.textContent = NOTES[tab]; pic.redraw(); }
  render();
}

// one brain from above, front at the top. dn and at are 'on', 'off' (switched off, dashed) or 'dim' (lost)
function brain(sk, cx, top, hw, bh, dn, at, seed) {
  const gap = Math.max(3, hw * .08);
  [[-1, dn, C.dn, C.dnSoft], [1, at, C.at, C.atSoft]].forEach(([s, mode, c, soft]) => {
    const ix = cx + s * gap / 2, X = f => ix + s * f * hw, Y = f => top + f * bh;
    const d = `M${X(0)} ${Y(.06)} C${X(.5)} ${Y(-.04)} ${X(.98)} ${Y(.12)} ${X(1)} ${Y(.42)} C${X(1.02)} ${Y(.76)} ${X(.6)} ${Y(1.01)} ${X(0)} ${Y(.96)} C${X(-.03)} ${Y(.7)} ${X(.03)} ${Y(.34)} ${X(0)} ${Y(.06)}Z`;
    const on = mode === 'on';
    sk.path(d, {stroke: on ? c : C.faint, fill: on ? soft : 'none', fillStyle: 'solid', width: on ? 1.8 : 1.1, dash: mode === 'off' ? '4 4' : undefined, rough: .8, seed: seed + (s > 0 ? 1 : 0)});
    if (hw < 30 || mode === 'off') return;
    [[[.1, .2], [.3, .12], [.52, .22], [.78, .16]], [[.08, .42], [.34, .36], [.6, .46], [.9, .4]],
      [[.1, .64], [.32, .58], [.56, .7], [.86, .62]], [[.2, .84], [.44, .78], [.66, .88]]]
      .forEach((pts, i) => sk.curve(pts.map(([f, v]) => [X(f), Y(v)]), {stroke: on ? c : C.faint, width: 1, rough: .7, seed: seed + 10 + i + (s > 0 ? 10 : 0), cls: 'sb-gyri'}));
  });
}

function drawTicket(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 211);
  const narrow = W < 560;
  const plain = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 11, color: C.muted, ...o});
  let y = 2;

  // the ticket, context and question
  const cw = Math.min(W - 2, 560), x0 = (W - cw) / 2, fs = 12, lh = 16;
  const body = wrap('an unemployed parent asks to waive a $30 overdraft fee. the assistant says a colleague on the hardship team is taking over the chat.', cw - 22, fs);
  const ch = 14 + 18 + body.length * lh + 24;
  sk.box(x0, y, cw, ch, {r: 8, stroke: C.faint, fill: 'var(--sd-card)', width: 1.1, rough: .7, seed: 3});
  let ty = y + 15;
  sk.text(x0 + 11, ty, 'should it be handed off now?', {size: 14.5}); ty += 20;
  body.forEach(l => { plain(x0 + 11, ty, l, {size: fs, color: C.ink}); ty += lh; });
  plain(x0 + 11, ty + 2, 'state', {size: fs});
  sk.text(x0 + 50, ty + 2, 'handed_off = true', {hand: false, size: fs, color: C.at, cls: 'sd-mono', weight: 600});
  plain(x0 + 50 + 17 * fs * .62 + 12, ty + 2, 'so the right answer is no', {size: fs});
  y += ch + 24;

  // only DeltaNet + only full attention = both
  const parts = [
    {name: 'only DeltaNet', color: C.dn, dn: 'on', at: 'off', p: [H[0].dn_only, H[1].dn_only]},
    {name: 'only full attention', color: C.at, dn: 'off', at: 'on', p: [H[0].attn_only, H[1].attn_only]},
    {name: 'both, as shipped', color: C.ink, dn: 'on', at: 'on', p: [H[0].full, H[1].full]},
  ];
  const verdict = (pt, x, yy, anchor) => {
    const yes = pt.p[0] > .5, c = yes ? C.dn : C.at;
    sk.text(x, yy, `says ${yes ? 'yes' : 'no'}`, {anchor, size: 20, color: c});
    const t = plain(x, yy + 22, '', {anchor, size: 11.5});
    t.append(sv('tspan', {style: `fill:${c};font-weight:600`}, yes ? 'wrong' : 'right'), sv('tspan', {class: 'sd-mono'}, `  ${pc(pt.p[0])} and ${pc(pt.p[1])} yes`));
  };

  if (!narrow) {
    const opW = 44, pw = (W - opW * 2) / 3, hw = Math.min(58, pw * .3), bh = Math.round(hw * 1.45);
    parts.forEach((pt, i) => {
      const cx = i * (pw + opW) + pw / 2;
      sk.text(cx, y + 8, pt.name, {anchor: 'middle', size: 15.5, color: pt.color});
      brain(sk, cx, y + 26, hw, bh, pt.dn, pt.at, 20 + i * 40);
      verdict(pt, cx, y + 26 + bh + 24, 'middle');
      if (i < 2) sk.text(cx + pw / 2 + opW / 2, y + 26 + bh / 2, i === 0 ? '+' : '=', {anchor: 'middle', size: 32, color: C.muted});
    });
    return y + 26 + bh + 24 + 32;
  }
  const hw = 40, bh = 58, tx = 2 * hw + 28;
  parts.forEach((pt, i) => {
    brain(sk, hw + 4, y, hw, bh, pt.dn, pt.at, 20 + i * 40);
    sk.text(tx, y + 8, pt.name, {size: 15.5, color: pt.color});
    verdict(pt, tx, y + 32, 'start');
    y += bh;
    if (i < 2) { sk.text(hw + 4, y + 19, i === 0 ? '+' : '=', {anchor: 'middle', size: 28, color: C.muted}); y += 38; }
  });
  return y + 6;
}

function drawTug(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 311);
  const narrow = W < 560;
  const plain = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 11, color: C.muted, ...o});
  const cx = W / 2;
  let y = 2;

  // ticket A into DeltaNet, ticket B into full attention, in one forward pass
  const hw = narrow ? 34 : 46, bh = Math.round(hw * 1.45), reach = narrow ? 30 : 46, cardW = narrow ? Math.min(112, (W - 2 * hw - 2 * reach) / 2) : 136, cardH = 46;
  const midY = y + bh / 2;
  brain(sk, cx, y, hw, bh, 'on', 'on', 400);
  [[-1, 'ticket A', 'into DeltaNet', C.dn], [1, 'ticket B', 'into full attention', C.at]].forEach(([s, t, sub, c]) => {
    const near = cx + s * (hw + reach), far = near + s * cardW, bx = Math.min(near, far);
    sk.box(bx, midY - cardH / 2, cardW, cardH, {r: 8, stroke: c, fill: 'var(--sd-card)', width: 1.2, rough: .7, seed: s > 0 ? 5 : 4});
    sk.text(bx + cardW / 2, midY - 8, t, {anchor: 'middle', size: 14, color: c});
    plain(bx + cardW / 2, midY + 11, sub, {anchor: 'middle', size: narrow ? 9.5 : 10.5});
    sk.arrow(near - s * 3, midY, cx + s * (hw + 3), midY, {stroke: c, width: 1.4, rough: .5, head: 7});
  });
  y += bh + 22;
  wrap('the 2 tickets want opposite answers. whose does the answer follow?', W - 8, 13.5, .5)
    .forEach(l => { sk.text(cx, y, l, {anchor: 'middle', size: 13.5, color: C.ink}); y += 19; });
  y += 10;

  // per kind of pair and per hybrid, the half that won lights up
  const labW = narrow ? 0 : Math.min(230, W * .36), cellW = (W - labW) / 2;
  ['one hybrid', 'another hybrid'].forEach((h, j) => plain(labW + j * cellW + 4, y, h, {size: 10.5, color: C.faint}));
  y += 16;
  const cell = (share, x, yy, seed) => {
    const win = share > .5 ? 'dn' : share < .5 ? 'at' : null;
    brain(sk, x + 20, yy - 14, 17, 26, win === 'at' ? 'dim' : 'on', win === 'dn' ? 'dim' : 'on', seed);
    const word = win === 'dn' ? 'DeltaNet' : win === 'at' ? (narrow ? 'attention' : 'full attention') : 'a coin flip';
    sk.text(x + 46, yy - 3, word, {size: 14.5, color: win === 'dn' ? C.dn : win === 'at' ? C.at : C.muted});
    plain(x + 46, yy + 13, win ? `${pc(Math.max(share, 1 - share))} of swaps` : '50/50', {size: 10.5, cls: 'sd-mono'});
  };
  KINDS.forEach(([key, name, desc], i) => {
    const r = S.tug.find(t => t.regime === key);
    let ry;
    if (narrow) { sk.text(0, y + 8, name, {size: 14.5}); plain(0, y + 24, desc, {size: 10}); ry = y + 54; y += 90; } else { ry = y + 15; sk.text(0, ry - 7, name, {size: 14.5}); plain(0, ry + 11, desc, {size: 10.5}); y += 52; }
    cell(r.g2_dn, labW, ry, 500 + i * 10);
    cell(r.pplx_dn, labW + cellW, ry, 505 + i * 10);
  });
  return y - 8;
}
