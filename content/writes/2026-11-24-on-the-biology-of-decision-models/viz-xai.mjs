// Explaining a decision in one forward pass. Top, two real multi-sentence inputs from GLiDE-2B with a toggle between
// last-layer answer-slot attention (misses the causal sentence) and mid-layer question+option attention (nails it).
// Bottom, Top-1 agreement with leave-one-sentence-out causal deletion across 4 architectures (145 grounded decisions).
// Data XAI (exp_xai_audit.py).
import {el, sv, canvas, segmented} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {XAI} from './dm-data.mjs';

export function mount(figure) {
  let exIdx = 0;
  let lens = 'last_ro'; // 'last_ro' | 'mid_qo'

  figure.append(el('p', {class: 'sd-kicker', text: 'explaining a decision in one forward pass'}));

  const bar = el('div', {class: 'dx-bar'});
  const lensSeg = segmented(bar, [['last_ro', 'last layer, answer slot'], ['mid_qo', 'mid layers, question + options']], lens, v => { lens = v; lensSeg.set(v); renderExample(); }, 'Attention lens');
  const exSeg = segmented(bar, XAI.examples.map((e, i) => [String(i), e.tab]), '0', v => { exIdx = Number(v); exSeg.set(v); renderExample(); }, 'Example');
  figure.append(bar);

  const qLine = el('p', {class: 'dx-q'});
  const sentBox = el('div', {class: 'dx-sents'});
  const note = el('p', {class: 'dx-note'});
  figure.append(qLine, sentBox, note);

  function renderExample() {
    const ex = XAI.examples[exIdx];
    const vals = ex[lens];
    const maxV = Math.max(...vals, 1);
    const picked = vals.indexOf(Math.max(...vals));
    const hit = picked === ex.causal;
    const isMid = lens === 'mid_qo';

    qLine.textContent = `Question (${ex.tab}, GLiDE-2B) — ${ex.question}`.replace(' — ', ', ');
    sentBox.replaceChildren();

    ex.sents.forEach((txt, i) => {
      const isCausal = i === ex.causal;
      const isPicked = i === picked;
      const cls = ['dx-s'];
      if (isCausal) cls.push('is-causal');
      if (isPicked) cls.push(hit ? 'is-hit' : 'is-miss');

      const textEl = el('div', {class: 'dx-text'}, txt);
      if (isCausal) {
        textEl.append(el('span', {class: 'dx-tag dx-tag-causal', text: `true cause (${ex.drops[i].toFixed(1)} nats)`}));
      }
      if (isPicked) {
        textEl.append(el('span', {class: `dx-tag ${hit ? 'dx-tag-hit' : 'dx-tag-miss'}`, text: hit ? 'top attn, match' : 'top attn, miss'}));
      }

      const fill = el('span', {class: 'dx-fill'});
      fill.style.width = `${Math.max(2, (vals[i] / maxV) * 100)}%`;
      fill.style.background = isMid ? 'var(--sd-blue)' : 'var(--sd-orange)';

      const meter = el('div', {class: 'dx-meter'},
        el('div', {class: 'dx-track'}, fill),
        el('span', {class: 'dx-pct', text: `${vals[i].toFixed(1)}%`}),
      );
      sentBox.append(el('div', {class: cls.join(' ')}, textEl, meter));
    });

    const cVal = vals[ex.causal];
    const pVal = vals[picked];
    if (!isMid) {
      note.textContent = `At the last layer the answer slot puts only ${cVal.toFixed(1)}% on the causal sentence, below ${pVal.toFixed(1)}% on boilerplate, so it highlights the wrong line.`;
    } else {
      note.textContent = `Halfway up the network, the question and options put ${cVal.toFixed(1)}% directly on the causal sentence and rank it first by a wide margin.`;
    }
  }
  renderExample();

  figure.append(el('hr', {class: 'dx-sep'}));
  figure.append(el('p', {class: 'dx-subkicker', text: `across four architectures, top-1 match with causal sentence deletion (${XAI.total_n} grounded decisions)`}));

  const leg = el('div', {class: 'dx-legend'},
    el('span', {class: 'dx-key'}, el('i', {class: 'dx-sw dx-sw-beta'}), el('span', {text: 'DeltaNet write gate β (free)'})),
    el('span', {class: 'dx-key'}, el('i', {class: 'dx-sw dx-sw-last'}), el('span', {text: 'last layer, answer slot (free)'})),
    el('span', {class: 'dx-key'}, el('i', {class: 'dx-sw dx-sw-grad'}), el('span', {text: '1-bwd input grad (3× slower)'})),
    el('span', {class: 'dx-key'}, el('i', {class: 'dx-sw dx-sw-mid'}), el('span', {text: 'mid layers, question + options (free)'})),
  );
  figure.append(leg);

  const stage = el('div', {class: 'dx-stage'});
  figure.append(stage);
  canvas(stage, (svg, w) => drawSummary(svg, w));
}

function drawSummary(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 53);
  const wide = W >= 560, ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', faint = 'var(--sd-faint)';
  const hot = 'var(--sd-orange)', good = 'var(--sd-blue)';
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: muted, ...o});
  const mono = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: 10.5, color: ink, cls: 'sd-mono', ...o});

  const left = wide ? 154 : 112;
  const right = wide ? 96 : 64;
  const tw = Math.max(120, W - left - right);
  const X = p => left + p * tw;
  const rowH = 40, top = 8;

  // light grid
  for (const v of [0, .25, .5, .75, 1]) {
    sk.line(X(v), top, X(v), top + XAI.models.length * rowH - 6, {stroke: 'var(--sd-line)', width: 1, rough: .2, seed: 10 + v * 20});
  }

  XAI.models.forEach((m, i) => {
    const y = top + i * rowH + 18;
    sans(0, y - 5, m.label, {color: ink, size: wide ? 12 : 11, weight: 700});
    sans(0, y + 10, wide ? `${m.sub} (n=${m.n})` : `n=${m.n}`, {size: 9.5});

    // connecting span from last_ro to mid_qo
    sk.line(X(m.last_ro), y, X(m.mid_qo), y, {stroke: good, width: 3.2, rough: .3, seed: 40 + i});
    // hollow dot for DeltaNet write gate beta
    if (m.dn_beta != null) {
      sk.ellipse(X(m.dn_beta), y, 8.5, 8.5, {fill: 'var(--sd-card)', stroke: faint, fillStyle: 'solid', width: 1.6, rough: .3, seed: 55 + i});
    }
    // orange dot for last_ro
    sk.ellipse(X(m.last_ro), y, 10, 10, {fill: hot, stroke: hot, fillStyle: 'solid', width: 1, rough: .3, seed: 80 + i});
    // diamond for 1-backward-pass input gradient (grad_l2_max)
    if (m.grad_max != null) {
      const gx = X(m.grad_max), d = 5.5;
      svg.append(sv('polygon', {
        points: `${gx},${y - d} ${gx + d},${y} ${gx},${y + d} ${gx - d},${y}`,
        style: `fill:${ink};stroke:var(--sd-card);stroke-width:1.4`,
      }));
    }
    // blue dot for mid_qo
    sk.ellipse(X(m.mid_qo), y, 11, 11, {fill: good, stroke: good, fillStyle: 'solid', width: 1, rough: .3, seed: 100 + i});

    const pct = v => `${Math.round(v * 100)}%`;
    mono(W - right + 10, y - 4, `${pct(m.last_ro)} → ${pct(m.mid_qo)}`, {color: good, weight: 700, size: wide ? 11 : 10});
    if (wide) sans(W - right + 10, y + 10, `grad ${pct(m.grad_max)} (${m.bwd_x}×)`, {size: 9.5});
  });

  const ay = top + XAI.models.length * rowH + 4;
  for (const v of [0, .25, .5, .75, 1]) {
    sans(X(v), ay, `${Math.round(v * 100)}%`, {anchor: 'middle', size: 9.5, color: faint});
  }
  return ay + 14;
}
