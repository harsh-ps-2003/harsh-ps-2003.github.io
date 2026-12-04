// kev knows when the right answer is missing, the percentage hides it. 162 real decisions (3 kinds of task), each run
// twice, with every option and with the right answer deleted. Left, the percentage kev gives its top pick. Right, the
// pointer score behind it, before the softmax. Percentages overlap, scores split. Static. Numbers from dm-data.mjs STRIP.
import {el, canvas, sv} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {STRIP} from './dm-data.mjs';

const TASKS = Object.keys(STRIP);
const SHORT = {'tickets, commands, reviews, emails': 'tickets, emails, reviews', 'next step for an assistant': 'assistant’s next step', 'support chat intent': 'support chats'};
const pick = (k, key) => (k === 'all' ? TASKS.flatMap(t => STRIP[t][key]) : STRIP[k][key]);
const mean = a => a.reduce((x, y) => x + y, 0) / a.length;
const TEXT = k => {
  const pf = mean(pick(k, 'p_full')), pd = mean(pick(k, 'p_del')), rf = mean(pick(k, 'raw_full')), rd = mean(pick(k, 'raw_del'));
  return `with the right answer deleted, the top percentage goes from ${Math.round(pf * 100)}% to ${Math.round(pd * 100)}% on average, the rows overlap. its score before the softmax goes from ${rf.toFixed(1)} to ${rd.toFixed(1)}, the rows split.`;
};

export function mount(figure) {
  let k = 'all';
  figure.append(el('p', {class: 'sd-kicker', text: `what the percentage hides · ${TASKS.reduce((a, t) => a + STRIP[t].p_full.length, 0)} decisions`}));
  const stage = el('div', {class: 'ds-stage'});
  figure.append(stage);
  const pic = canvas(stage, (svg, w) => draw(svg, w));

  function draw(svg, W) {
    svg.replaceChildren();
    const sk = sketch(svg, 33);
    const wide = W >= 600, muted = 'var(--sd-muted)', hot = 'var(--sd-orange)', cool = 'var(--sd-blue)';
    const panels = [
      {title: 'the percentage it shows', key: 'p', lo: 0, hi: 1, ticks: [[0, '0%'], [.5, '50%'], [1, '100%']]},
      {title: 'the score behind it', key: 'raw', lo: -5, hi: 3, ticks: [[-5, '−5'], [-2.5, '−2.5'], [0, '0'], [2.5, '+2.5']]},
    ];
    const pw = wide ? (W - 40) / 2 : W - 4, ph = 150;
    panels.forEach((P, pi) => {
      const ox = wide ? 2 + pi * (pw + 36) : 2, oy = wide ? 4 : 4 + pi * (ph + 30);
      sk.text(ox, oy + 12, P.title, {size: 15});
      const rows = [{label: 'every option there', vals: pick(k, `${P.key}_full`), col: cool, y: oy + 56},
                    {label: 'the right answer deleted', vals: pick(k, `${P.key}_del`), col: hot, y: oy + 110}];
      const x0 = ox + 6, x1 = ox + pw - 10, X = v => x0 + (Math.max(P.lo, Math.min(P.hi, v)) - P.lo) / (P.hi - P.lo) * (x1 - x0);
      rows.forEach((R, ri) => {
        sk.text(x0, R.y - 22, R.label, {hand: false, size: 10.5, color: R.col});
        R.vals.forEach((v, i) => {
          const j = ((i * 37) % 17) / 17 - .5;
          svg.append(sv('circle', {cx: X(v), cy: R.y + j * 16, r: 3.2, style: `fill:${R.col};fill-opacity:.55;stroke:none`}));
        });
        const m = R.vals.reduce((a, b) => a + b, 0) / R.vals.length;
        sk.line(X(m), R.y - 12, X(m), R.y + 12, {stroke: 'var(--sd-ink)', width: 2, rough: .4, seed: 40 + pi * 2 + ri});
      });
      const ay = oy + ph - 10;
      sk.line(x0, ay, x1, ay, {stroke: 'var(--sd-line)', width: 1, rough: .3, seed: 50 + pi});
      P.ticks.forEach(([v, t]) => sk.text(X(v), ay + 13, t, {anchor: v === P.hi ? 'end' : v === P.lo ? 'start' : 'middle', hand: false, size: 10, color: muted}));
    });
    return wide ? ph + 22 : 2 * ph + 56;
  }

}
