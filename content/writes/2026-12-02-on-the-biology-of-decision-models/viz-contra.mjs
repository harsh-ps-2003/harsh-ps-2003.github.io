// Two lines that say opposite things. Top: one record from the test set with a contradiction, a causal pointer-head
// model's answer, and a button that swaps the two lines, which flips the answer (the real probabilities for both
// orders). Below, by design rather than by model: how many of the contradictions get flagged at a 5% false-alarm rate on
// clear inputs, by the model's own top % and by a probe on its middle layer (held out by record), and how often the
// answer follows the line that came last, against a coin flip. Each row is the range over that design's open models
// with a mark at their average. Data CONTRA (contra.py, contra_report.py, contra_fig.py).
import {el, reduced} from './viz-core.mjs';
import {CONTRA as C} from './dm-data.mjs';

const pc = f => `${Math.round(f * 100)}%`;

export function mount(figure) {
  const E = C.example;
  figure.append(el('p', {class: 'sd-kicker', text: 'two lines that say opposite things'}));
  const lineA = el('span', {class: 'ct-line ct-a', text: E.a}), lineB = el('span', {class: 'ct-line ct-b', text: E.b});
  const lines = el('span', {class: 'ct-lines'}, lineA, lineB);
  const card = el('div', {class: 'ct-card'}, el('span', {class: 'ct-ctx', text: E.context + ' '}), lines);
  const q = el('p', {class: 'ct-q'}, el('span', {class: 'ct-ql', text: 'question  '}), el('span', {text: E.q}));
  const verdict = el('b', {class: 'ct-verdict'}), fill = el('span', {class: 'ct-fill'}), num = el('span', {class: 'ct-num'});
  const ans = el('div', {class: 'ct-ans'}, el('span', {class: 'ct-who', text: 'a causal pointer-head model says'}), verdict, el('span', {class: 'ct-bar'}, fill), num);
  const btn = el('button', {type: 'button', class: 'ct-swap', text: 'swap the 2 lines'});
  figure.append(card, q, ans, el('div', {class: 'ct-act'}, btn));

  let swapped = false;
  const show = () => {
    const pYes = swapped ? E.p_yes_ba : E.p_yes_ab, yes = pYes > .5, p = yes ? pYes : 1 - pYes;
    verdict.textContent = yes ? 'yes, allergic' : 'no, not allergic';
    verdict.className = `ct-verdict ${yes ? 'ct-yes' : 'ct-no'}`;
    fill.className = `ct-fill ${yes ? 'ct-yes' : 'ct-no'}`; fill.style.width = `${p * 100}%`; num.textContent = pc(p);
  };
  btn.addEventListener('click', () => {
    const before = [lineA, lineB].map(n => n.getBoundingClientRect().top);
    swapped = !swapped;
    if (swapped) lines.append(lineA); else lines.append(lineB);
    if (!reduced.matches) [lineA, lineB].forEach((n, i) => {
      const dy = before[i] - n.getBoundingClientRect().top;
      n.animate([{transform: `translateY(${dy}px)`}, {transform: 'none'}], {duration: 380, easing: 'cubic-bezier(.2,.7,.2,1)'});
    });
    show();
  });
  show();

  // a range from the design's lowest to highest model, a mark at its average
  const range = (s, cls, label) => {
    const t = el('span', {class: 'ct-track', role: 'img', 'aria-label': `${label} ${pc(s.lo)} to ${pc(s.hi)}, average ${pc(s.mean)}`});
    const r = el('span', {class: `ct-range ${cls}`}); r.style.left = `${s.lo * 100}%`; r.style.width = `${Math.max(1.2, (s.hi - s.lo) * 100)}%`;
    const m = el('span', {class: `ct-mean ${cls}`}); m.style.left = `${s.mean * 100}%`;
    const base = el('span', {class: `ct-base ${cls}`}); base.style.width = `${s.mean * 100}%`;
    const area = el('span', {class: 'ct-area'}, ...(cls === 'ct-last' ? [] : [base]), r, m);
    t.append(area, el('span', {class: 'ct-v', text: s.hi - s.lo < .02 ? pc(s.mean) : `${pc(s.lo)} to ${pc(s.hi)}`}));
    return t;
  };
  const panel = (title, legend, rowsOf, coin) => {
    figure.append(el('p', {class: 'ct-title', text: title}));
    if (legend) figure.append(el('div', {class: 'ct-legend'}, ...legend.map(([cls, t]) => el('span', {}, el('i', {class: `ct-sw ${cls}`}), t))));
    const rows = el('div', {class: `ct-rows${coin ? ' ct-coin' : ''}`});
    C.designs.forEach(d => rows.append(el('div', {class: 'ct-row'},
      el('span', {class: 'ct-name'}, el('b', {text: d.name}), el('span', {class: 'ct-arch', text: d.sub})),
      el('span', {class: 'ct-bars'}, ...rowsOf(d)))));
    figure.append(rows);
  };
  panel('contradictions flagged, at 5% false alarms on clear inputs', [['ct-pct', 'its own %'], ['ct-in', 'a probe on its middle layer']],
    d => [range(d.pct, 'ct-pct', 'its own % flags'), range(d.inside, 'ct-in', 'the middle layer flags')]);
  panel('how often the answer follows the line that came last', null, d => [range(d.last, 'ct-last', 'follows the last line')], true);
  figure.append(el('div', {class: 'sd-foot'}, el('span', {class: 'sd-note',
    text: `${C.n_scenarios} everyday records with 2 flat statements that clash, ${C.n_conflict} contradictions per model in both orders. each bar runs from a design’s lowest to its highest open model, the mark is their average, the dotted line is a coin flip. the probe is only tested on records it never trained on, and taught to tell a clash from 2 lines that agree it still flags ${pc(C.open.clash[0])} to ${pc(C.open.clash[1])}.`})));
}
