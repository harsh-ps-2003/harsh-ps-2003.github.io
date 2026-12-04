// A decision model as an architecture diagram, hand-drawn. One token's path up the Qwen3.5 hybrid most open decision models
// start from, the repeated blocks drawn open inside the container, the readout on top with the parts it can read, and dotted
// callouts for how each family varies it, with the models' names in small print. Facts from each model's serving code and
// configs as ippon's adapters reimplement them, Drex from its report. Static.
import {el, canvas, segmented} from './viz-core.mjs';
import {sketch} from './sketch.mjs';

const READOUTS = [
  ['code rows', 'a learned row per option code, at the answer slot'],
  ['answer tokens', 'the LM head’s logits for A, B, C, at the answer slot'],
  ['pointer head', 'a key at each option’s end, one query at the end'],
  ['decision head', 'slots on the last state, or one joint schema head'],
];
const MASKS = [
  ['causal, as pretrained'],
  ['both ways, the rest stays causal'],
  ['both ways within blocks, the state shared'],
  ['set attention'],
];
const LAYOUTS = [
  ['one prompt per question'],
  ['the state once, then each question'],
  ['every question in one prompt'],
];
const BASES = [
  ['the Qwen3.5 hybrid drawn here'],
  ['LFM3, short convolutions and attention'],
  ['Gemma 4'],
  ['a diffusion LM, or a mixture of experts'],
];

// the 3 designs as variations on the one blueprint
const DESIGNS = [
  ['all', 'the blueprint', 'the shape most open decision models share. pick a design to see what changes'],
  ['causal', 'causal + pointer head', 'attention stays left to right, and each option is scored at its own closing token'],
  ['bidir', 'bidirectional + answer slot', 'attention opens up both ways, and one slot after all the options reads the verdict'],
  ['nodn', 'no DeltaNet', 'short convolutions and local attention instead of DeltaNet, read at an answer slot'],
];
let design = 'all', showParts = false;

export function mount(figure) {
  const bar = el('div', {class: 'sd-bar da-bar'});
  const note = el('p', {class: 'da-note'});
  figure.append(bar, note);
  const stage = el('div', {class: 'da-stage'});
  figure.append(stage);
  const view = canvas(stage, (svg, w) => draw(svg, w));
  const more = el('button', {type: 'button', class: 'da-more', text: 'show the parts'});
  figure.append(more);
  const say = () => { note.textContent = DESIGNS.find(d => d[0] === design)[2]; };
  const seg = segmented(bar, DESIGNS.map(([k, t]) => [k, t]), design, v => { design = v; seg.set(v); say(); view.redraw(); }, 'Design');
  more.addEventListener('click', () => { showParts = !showParts; more.textContent = showParts ? 'hide the parts' : 'show the parts'; view.redraw(); });
  say();
}

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 29);
  const wide = W >= 640;
  const ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)', hot = 'var(--sd-orange)', cool = 'var(--sd-blue)';
  const hand = (x, y, t, o = {}) => sk.text(x, y, t, {size: 13.5, ...o});
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const mono = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: ink, cls: 'sd-mono', ...o});
  const names = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 9.5, color: faint, cls: 'sd-mono', ...o});
  const dot = (x, y) => sk.ellipse(x, y, 7, 7, {fill: hot, stroke: hot, fillStyle: 'solid', rough: .3, seed: Math.round(x * 3 + y * 7)});
  let seed = 1;
  const box = (x, y, w, h, label, o = {}) => {
    sk.box(x, y, w, h, {fill: o.fill ?? 'var(--sd-card)', stroke: o.stroke ?? ink, r: o.r ?? 8, rough: .7, width: o.width ?? 1.3, dash: o.dash, seed: 100 + seed++});
    if (label) hand(x + w / 2, y + h / 2 + 1, label, {anchor: 'middle', size: o.size ?? 13.5, color: o.color ?? ink});
    if (o.lora) dot(x + w - 9, y + 9);
  };
  const up = (x, y1, y2, o = {}) => sk.arrow(x, y1, x, y2, {stroke: o.stroke ?? ink, width: 1.3, head: 6, rough: .4, seed: 300 + seed++});
  const plus = (x, y) => {
    sk.ellipse(x, y, 16, 16, {fill: 'var(--sd-card)', stroke: ink, fillStyle: 'solid', rough: .4, seed: 500 + seed++});
    sk.line(x - 5, y, x + 5, y, {stroke: ink, width: 1.3, rough: .2, seed: 520 + seed++});
    sk.line(x, y - 5, x, y + 5, {stroke: ink, width: 1.3, rough: .2, seed: 540 + seed++});
  };
  const skip = (x, yFrom, yTo, xr) => {          // residual line, from below a block up into its plus
    sk.poly([[x, yFrom], [xr, yFrom], [xr, yTo], [x + 10, yTo]], {stroke: ink, width: 1.1, rough: .4, seed: 600 + seed++});
    sk.arrow(x + 14, yTo, x + 9, yTo, {stroke: ink, width: 1.1, head: 5, rough: .2, seed: 620 + seed++});
  };
  const lead = (x1, y1, x2, y2) => sk.line(x1, y1, x2, y2, {stroke: faint, width: 1.1, dash: '2 4', rough: .3, seed: 700 + seed++});

  // ---------- geometry ----------
  // three columns when there is room (callouts on both sides, each beside what it explains), two on a laptop, one on a phone
  const mode = W >= 860 ? 3 : W >= 640 ? 2 : 1;
  const cw = mode === 3 ? 250 : mode === 2 ? 230 : Math.min(240, W - 60);
  const cx = mode === 3 ? W / 2 : mode === 2 ? 66 + cw / 2 : W / 2;
  const bx = cx - cw / 2;
  const cbx = bx - 12, cbw = cw + 24;                   // the repeated-blocks container
  hand(mode === 3 ? cx : 2, 24, 'a decision model', {size: 24, color: cool, anchor: mode === 3 ? 'middle' : 'start'});
  sans(mode === 3 ? cx : 2, 46, mode === 1 ? 'a pretrained base model, one pass, one logit per option' : 'a pretrained base model, one forward pass, one logit per option, nothing generated', {color: ink, size: 11, anchor: mode === 3 ? 'middle' : 'start'});
  let y = 84;
  // ---- head, top down ----
  hand(cx, y, 'p(option 1), …, p(option K)', {anchor: 'middle', size: 13.5}); const yOut = y;
  y += 18; box(bx + 14, y, cw - 28, 28, 'softmax, at a temperature', {size: 12.5}); const ySoft = y;
  up(cx, ySoft, yOut + 8);
  y += 46; box(bx, y, cw, 30, 'readout', {stroke: hot, fill: 'var(--sd-orange-soft)', color: hot}); const yLogit = y;
  up(cx, yLogit, ySoft + 28);
  y += 50; const kw = cw / 2 - 5;
  const fade = (draw, op) => { const n0 = svg.childNodes.length; draw(); if (op < 1) [...svg.childNodes].slice(n0).forEach(n => n.setAttribute('opacity', String(op))); };
  const endOp = design === 'all' || design === 'causal' ? 1 : .22, slotOp = design === 'all' || design !== 'causal' ? 1 : .22;
  fade(() => {
  box(bx, y, kw, 40, '', {stroke: hot, fill: 'var(--sd-card)', width: design === 'causal' ? 2.4 : 1.3}); hand(bx + kw / 2, y + 14, 'each option’s end', {anchor: 'middle', color: hot, size: 11});
  sans(bx + kw / 2, y + 31, 'pointer heads', {anchor: 'middle', size: 9.5});
  }, endOp);
  fade(() => {
  box(bx + kw + 10, y, kw, 40, '', {stroke: cool, fill: 'var(--sd-card)', width: design !== 'all' && design !== 'causal' ? 2.4 : 1.3}); hand(bx + kw + 10 + kw / 2, y + 14, 'the answer slot', {anchor: 'middle', color: cool, size: 11});
  sans(bx + kw + 10 + kw / 2, y + 31, 'everything else', {anchor: 'middle', size: 9.5});
  }, slotOp);
  const yKQ = y;
  fade(() => sk.arrow(bx + kw / 2, yKQ, cx - 20, yLogit + 30, {stroke: hot, width: 1.3, head: 6, rough: .4, seed: 801}), endOp);
  fade(() => sk.arrow(bx + kw + 10 + kw / 2, yKQ, cx + 20, yLogit + 30, {stroke: cool, width: 1.3, head: 6, rough: .4, seed: 802}), slotOp);
  y += 62; box(bx + 20, y, cw - 40, 26, 'final RMSNorm'); const yFinal = y;
  sk.arrow(cx - 10, yFinal, bx + kw / 2, yKQ + 40, {stroke: ink, width: 1.2, head: 6, rough: .4, seed: 803});
  sk.arrow(cx + 10, yFinal, bx + kw + 10 + kw / 2, yKQ + 40, {stroke: ink, width: 1.2, head: 6, rough: .4, seed: 804});
  // ---- the container with the two blocks drawn open ----
  const cTop = yFinal + 46, blockH = 226, gap = 18, cH = 2 * blockH + gap + 26;
  up(cx, cTop, yFinal + 26);
  sk.box(cbx, cTop, cbw, cH, {fill: 'var(--sd-blue-soft)', stroke: cool, r: 16, rough: .8, width: 1.6, seed: 900});
  const block = (top, title, mixer) => {
    const xr = bx + cw - 4;
    hand(bx + cw - 10, top + 14, title, {size: 11.5, color: cool, anchor: 'end'});   // right of the centre line, clear of the arrows
    const yPlus2 = top + 34, yFfn = top + 52, yNorm2 = top + 96, yPlus1 = top + 128, yMix = top + 146, yNorm1 = top + 194;
    plus(cx, yPlus2); box(bx + 14, yFfn, cw - 28 - 20, 28, 'feed forward (SwiGLU)', {lora: true, size: 12.5});
    box(bx + 30, yNorm2, cw - 60 - 20, 22, 'RMSNorm', {size: 12}); plus(cx, yPlus1);
    box(bx + 14, yMix, cw - 28 - 20, 32, mixer, {lora: true, size: 12.5}); box(bx + 30, yNorm1, cw - 60 - 20, 22, 'RMSNorm', {size: 12});
    const mx = cx - 10;
    up(mx, yNorm1, yMix + 32); up(mx, yMix, yPlus1 + 8); up(mx, yPlus1 - 8, yNorm2 + 22); up(mx, yNorm2, yFfn + 28); up(mx, yFfn, yPlus2 + 8);
    skip(cx, yNorm1 + 30, yPlus1, xr); skip(cx, yPlus1 + 10, yPlus2, xr - 6);
    return {mix: yMix + 16, ffn: yFfn + 14, bottom: yNorm1 + 30, top: yPlus2 - 8, mid: top + blockH / 2};
  };
  const attTitle = design === 'causal' ? 'gated attention, causal' : design === 'all' ? 'gated attention ×1' : 'gated attention, both ways';
  const att = block(cTop + 10, attTitle, 'gated attention');
  const dn = design === 'nodn' ? block(cTop + 10 + blockH + gap, 'short convolutions', 'short convolution') : block(cTop + 10 + blockH + gap, 'Gated DeltaNet ×3', 'Gated DeltaNet');
  up(cx - 10, dn.top, att.bottom);
  hand(cbx - 8, cTop + cH - 30, 'N ×', {anchor: 'end', size: 24, color: cool});
  // GLiDE-9B's recurrent depth, two middle blocks run twice
  const lx0 = cbx - 6, ly0 = cTop + cH * .22, ly1 = cTop + cH * .62;
  if (design === 'all' || design === 'bidir') {
  sk.curve([[lx0, ly1], [lx0 - 24, (ly0 + ly1) / 2 + 40], [lx0 - 24, (ly0 + ly1) / 2 - 40], [lx0, ly0]], {stroke: hot, width: 1.6, rough: .5, seed: 905});
  sk.arrow(lx0 - 6, ly0 + 4, lx0, ly0, {stroke: hot, width: 1.6, head: 6, rough: .3, seed: 906});
  if (mode > 1) { names(cbx - 8, ly0 - 30, 'some run', {anchor: 'end', color: hot}); names(cbx - 8, ly0 - 17, 'these twice', {anchor: 'end', color: hot}); }
  }
  // ---- embedding and input ----
  y = cTop + cH + 22; box(bx + 10, y, cw - 20, 28, 'token embedding'); const yEmb = y;
  up(cx - 10, yEmb, cTop + cH);
  y += 50; box(bx + 30, y, cw - 60, 26, 'tokenized prompt'); up(cx, y, yEmb + 28);
  y += 44; up(cx, y, y - 18);
  mono(cx, y + 8, 'state · question · A) … B) … · answer', {anchor: 'middle', size: 9.5, color: muted});
  const bottom = y + 8 + 14, yPrompt = y + 8;

  // ---------- callouts: built as items, then laid out in columns beside what they explain ----------
  const list = (title, rows, color) => {
    const named = rows.some(r => r[2]), rh = rows.some(r => r[1]) ? (named ? 44 : 32) : (named ? 30 : 19), h = 34 + rows.length * rh;
    return {h, draw: (x, yy, w) => {
      sk.box(x, yy, w, h, {fill: 'var(--sd-card)', stroke: color, r: 12, rough: .6, width: 1.3, dash: '5 4', seed: 950 + seed++});
      hand(x + 12, yy + 18, title, {size: 14, color});
      rows.forEach(([t, d, who], i) => {
        const ly = yy + 40 + i * rh;
        sans(x + 14, ly, t, {color: ink, weight: d ? 600 : undefined});
        if (d) sans(x + 14, ly + 13, d, {size: 9.5});
        if (who) names(x + 14, ly + (d ? 26 : 13), who);
      });
    }};
  };
  // a block in plain words, one step per row, the real weight names in faint print underneath, ● where LoRA attaches
  const parts = (title, rows) => {
    const h = 34 + rows.reduce((a, r) => a + (r[1] ? 30 : 18), 0);
    return {h, draw: (x, yy, w) => {
      sk.box(x, yy, w, h, {fill: 'var(--sd-card)', stroke: cool, r: 12, rough: .6, width: 1.3, dash: '5 4', seed: 950 + seed++});
      hand(x + 12, yy + 18, title, {size: 14, color: cool});
      let ly = yy + 40;
      rows.forEach(([t, who, lora]) => {
        if (lora) dot(x + 16, ly - 3);
        sans(x + 26, ly, t, {color: ink});
        if (who) names(x + 26, ly + 13, who);
        ly += who ? 30 : 18;
      });
    }};
  };
  const lora = {h: 66, draw: (x, yy, w) => {
    sk.box(x, yy, w, 66, {fill: 'var(--sd-card)', stroke: hot, r: 12, rough: .6, width: 1.3, dash: '5 4', seed: 990});
    dot(x + 16, yy + 18); hand(x + 26, yy + 18, 'LoRA', {size: 14, color: hot});
    sans(x + 70, yy + 18, 'on every ● projection,', {color: ink});
    sans(x + 26, yy + 35, 'or the whole model fine-tuned', {color: ink});
    names(x + 26, yy + 51, 'rank 16 in the pointer-head model i traced');
  }};
  const I = {
    readout: {...list('readout, one logit per option', READOUTS, hot), at: yLogit + 15},
    lora: {...lora, at: yFinal + 13},
    attn: {...parts(design === 'nodn' ? 'gated attention, between them' : 'gated attention, 1 layer in 4', [
      ['each token makes a query, a key and a value', 'q_proj · k_proj · v_proj', true],
      ['it pulls in the tokens whose keys match its query', 'fewer key heads than query heads (GQA)'],
      ['a gate decides how much of that to keep', 'sigmoid gate from q_proj, then o_proj', true],
    ]), at: att.mix},
    mask: {...list('how the attention is masked', MASKS.map(([t]) => [t, '', '']), cool), at: att.mix + 150, free: true},
    ffn: {...parts('feed forward, in every layer', [
      ['each token on its own, spread into a much wider layer', 'gate_proj · up_proj (SwiGLU)', true],
      ['a gate picks which parts get through', 'SiLU(gate) ⊗ up'],
      ['then squeezed back down', 'down_proj', true],
      ['home of the "yes", "true" and doubt neurons'],
    ]), at: dn.ffn},
    dn: design === 'nodn' ? {...parts('short convolutions, most layers', [
      ['each token mixes in the few tokens right before it', 'a gated causal depthwise convolution'],
      ['no running memory, nothing carries across the whole input'],
      ['the reach comes from attention layers in between', 'local sliding windows, and full attention both ways'],
    ]), at: dn.mix} : {...parts('Gated DeltaNet, 3 layers in 4', [
      ['reads the tokens one by one, left to right', 'in_proj_qkv, then a short conv', true],
      ['keeps one small memory per head, and never looks back'],
      ['each token fades the old memory a little', 'in_proj_a, decay α', true],
      ['then writes itself in, harder when it looks important', 'in_proj_b, write strength β', true],
      ['a gate on the way out', 'in_proj_z, then out_proj', true],
    ]), at: dn.mix},
    bases: {...list('base models', (mode === 1 ? [...BASES, ['the orange loop, 2 middle blocks run twice']] : BASES).map(([t]) => [t, '', '']), cool), at: cTop + cH * .8, free: true},
    layout: {...list('prompt layout', LAYOUTS.map(([t]) => [t, '', '']), cool), at: yPrompt},
  };
  // lay a column out: each item centred on what it explains when it can be, pushed down past the one above it
  const column = (items, x, w, side) => {
    let last = 54, end = 0;
    items.forEach(it => {
      const yy = Math.max(last + 12, it.at - it.h / 2);
      it.draw(x, yy, w);
      if (!it.free && mode > 1) {
        const ex = side === 'right' ? x : x + w, tx = side === 'right' ? bx + cw - 6 : bx + 6;
        lead(tx, it.at, ex, Math.min(yy + it.h - 10, Math.max(yy + 10, it.at)));
      }
      last = yy + it.h; end = last;
    });
    return end;
  };
  let colEnd;
  if (mode === 3) {
    const sw = (W - cbw - 2 * 40) / 2;
    colEnd = Math.max(column([I.readout, I.bases, I.layout], 0, sw, 'left'),
                      column([I.lora, I.attn, I.mask, I.ffn, I.dn], W - sw, sw, 'right'));
  } else if (mode === 2) {
    const rx = cbx + cbw + 26;
    const rEnd = column([I.readout, I.lora, I.attn, I.mask, I.ffn, I.dn, {...I.bases, at: 0}], rx, W - rx - 2, 'right');
    // the prompt layout note sits under the diagram, base models closes the right column, so neither side runs long
    const ly = bottom + 24;
    I.layout.draw(0, ly, cbx + cbw);
    colEnd = Math.max(rEnd, ly + I.layout.h);
  } else {
    let yy = bottom + 26;
    (showParts ? [I.readout, I.lora, I.attn, I.mask, I.dn, I.ffn, I.layout, I.bases] : []).forEach(it => { it.draw(2, yy, W - 4); yy += it.h + 12; });
    colEnd = showParts ? yy : bottom;
  }
  return Math.max(bottom, colEnd) + 6;
}
