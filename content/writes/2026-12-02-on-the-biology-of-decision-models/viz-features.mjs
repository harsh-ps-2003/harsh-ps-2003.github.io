// One ticket, four of kev's neurons, on one page of text. Each neuron has a colour. Tokens are shaded in the colour of the
// neuron that fires hardest on them (activation over the neuron's maximum on ~290 decisions, shown from 0.25). At every
// option's closing token four bars show each neuron's exact write along u there, up when it pushes that option toward
// being picked. Below, the same neurons in ordinary text. Static. Data ONEFIG (kev_onefig.py), FEATURES for the text.
import {el} from './viz-core.mjs';
import {ONEFIG as F, FEATURES} from './dm-data.mjs';

const NEURONS = [
  {id: 'L23N2527', word: 'true', c: 'var(--dfe-true)', writes: 'writes true, True, 真'},
  {id: 'L24N179', word: 'yes', c: 'var(--dfe-yes)', writes: 'writes yes, 是的, YES'},
  {id: 'L31N763', word: 'exclude', c: 'var(--dfe-excl)', writes: 'writes 排除 exclude, 舍弃 discard'},
  {id: 'L22N2914', word: 'not', c: 'var(--dfe-not)', writes: 'suppresses yes, 是的'},
];
const SKIP = new Set(['<|fim_prefix|>', '<|fim_suffix|>']);
const shade = (span, i) => {
  let best = null;
  NEURONS.forEach(n => { const a = F.acts[n.id][i]; if (a >= .25 && (!best || a > best.a)) best = {a, c: n.c}; });
  if (best) { span.style.setProperty('--c', best.c); span.style.setProperty('--a', String(Math.min(1, best.a))); span.classList.add('dfe-lit'); }
};

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'one ticket, four neurons'}));
  const leg = el('div', {class: 'dfe-legend'});
  NEURONS.forEach(n => {
    const c = el('div', {class: 'dfe-key'}); c.style.setProperty('--c', n.c);
    c.append(el('span', {class: 'dfe-dot'}), el('b', {text: `“${n.word}”`}), el('span', {class: 'dfe-id', text: n.id.replace(/^(L\d+)N/, '$1 N')}), el('span', {class: 'dfe-wr', text: n.writes}));
    leg.append(c);
  });
  figure.append(leg);
  // the prompt: the ticket, the question, then one line per option with its closing token and the four pushes
  const box = el('div', {class: 'dfe-prompt'});
  const ticket = el('p', {class: 'dfe-line'}), question = el('p', {class: 'dfe-line'});
  box.append(el('span', {class: 'dfe-tag', text: 'ticket'}), ticket, el('span', {class: 'dfe-tag', text: 'question'}), question,
    el('span', {class: 'dfe-tag', text: 'options · ■ closing token · each neuron’s push on the option’s score'}));
  const maxPush = Math.max(...NEURONS.flatMap(n => F.contrib[n.id].map(Math.abs)));
  let part = 'ticket', line = null, k = -1;
  F.toks.forEach((t, i) => {
    if (SKIP.has(t)) return;
    if (t === '<|fim_middle|>') { part = 'question'; return; }
    if (t === '<|box_start|>') {
      part = 'option'; k += 1;
      line = el('div', {class: 'dfe-opt' + (k === F.winner ? ' dfe-pick' : '')});
      line.append(el('span', {class: 'dfe-otext'}));
      box.append(line); return;
    }
    if (t === '<|box_end|>') {
      const bars = el('span', {class: 'dfe-bars'});
      NEURONS.forEach(n => {
        const v = F.contrib[n.id][k], b = el('span', {class: 'dfe-b ' + (v >= 0 ? 'dfe-up' : 'dfe-down')});
        b.style.setProperty('--c', n.c); b.style.setProperty('--h', `${Math.abs(v) / maxPush * 100}%`);
        bars.append(b);
      });
      const pct = F.p[k] >= .01 ? `${Math.round(F.p[k] * 100)}%` : '<1%';
      line.append(el('span', {class: 'dfe-end', text: '■'}), bars, el('span', {class: 'dfe-p', text: k === F.winner ? `the pick, ${pct}` : pct}));
      return;
    }
    const s = el('span', {class: 'dfe-t', text: t});
    shade(s, i);
    (part === 'ticket' ? ticket : part === 'question' ? question : line.firstChild).append(s);
  });
  figure.append(box);
  figure.append(el('p', {class: 'dfe-read', text: 'All four push technical up and the other three down. Shading is where each neuron fires, the exclude neuron all over the losing options’ text.'}));
  // the same neurons in ordinary text, one line
  const plain = el('div', {class: 'dfe-plain'});
  plain.append(el('span', {class: 'dfe-tag', text: 'the same neurons in ordinary text'}));
  const p = el('p', {class: 'dfe-line'});
  const snip = (id, row, target, c) => {
    const f = FEATURES.find(x => x.neuron === id), toks = f.text_rows[row].filter(([t]) => !t.startsWith('<|'));
    let peak = 0; toks.forEach(([, a], i) => { if (a > toks[peak][1]) peak = i; });
    const tgt = target ? toks.findIndex(([t], i) => i > peak && t.trim() === target) : -1, from = Math.max(0, peak - 5);
    toks.slice(from, Math.max(peak + 3, tgt + 2)).forEach(([t, a], j) => {
      const s = el('span', {class: 'dfe-t' + (from + j === tgt ? ' dfe-next' : ''), text: t});
      if (a >= .25) { s.style.setProperty('--c', c); s.style.setProperty('--a', String(Math.min(1, a))); s.classList.add('dfe-lit'); }
      p.append(s);
    });
    p.append(el('span', {class: 'dfe-sep', text: '   ·   '}));
  };
  snip('L23N2527', 1, 'true', 'var(--dfe-true)');
  snip('L24N179', 0, 'Yes', 'var(--dfe-yes)');
  snip('L22N2914', 1, null, 'var(--dfe-not)');
  p.lastChild.remove();
  plain.append(p);
  figure.append(plain);
}
