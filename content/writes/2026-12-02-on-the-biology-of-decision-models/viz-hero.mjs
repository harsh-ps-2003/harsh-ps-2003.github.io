// The thesis as one x-ray of one review. Each option is asked "yes?" on its own, the model's real answer is a raw score
// on a NO | YES axis, and the softmax turns those into the percentages you see. One toggle deletes the right answer, the
// bars slide to the new values, and "mixed" stays a firm no while its percentage goes from 2% to 93%. Data EXAMPLES[0].
import {el, segmented, reduced} from './viz-core.mjs';
import {EXAMPLES} from './dm-data.mjs';

const LO = -6, HI = 3, ZERO = -LO / (HI - LO);                    // the zero line sits two thirds of the way across
const MISS = -0.99, WIN = 0.69;      // kev's mean top raw score over 162 decisions, right answer deleted / every option there (STRIP)
const at = v => `${(v - LO) / (HI - LO) * 100}%`;
const pct = x => x < .01 ? '<1%' : `${Math.round(x * 100)}%`;
const sgn = v => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(1);

export function mount(figure) {
  const ex = EXAMPLES[0];
  figure.append(el('p', {class: 'dh-quote', text: `“${ex.text}”`}));
  const bar = el('div', {class: 'dh-bar'}, el('span', {class: 'dh-q', text: ex.question}));
  figure.append(bar);
  const grid = el('div', {class: 'dh-grid'});
  grid.append(el('div', {class: 'dh-row dh-head'},
    el('span', {text: 'option'}), el('span', {text: 'asked alone'}),
    el('span', {class: 'dh-axis-h'}, el('span', {class: 'dh-no', text: 'no fit'}), el('span', {text: 'the raw score'}), el('span', {class: 'dh-yes', text: 'fits'})),
    el('span', {text: 'what you see, after the softmax'})));
  const rows = ex.options.map(name => {
    const raw = el('span', {class: 'dh-raw'}), fill = el('span', {class: 'dh-fill'}), rv = el('span', {class: 'dh-rv'});
    const zero = el('span', {class: 'dh-zero'}); zero.style.left = `${ZERO * 100}%`;
    const m1 = el('span', {class: 'dh-ref dh-refno'}), m2 = el('span', {class: 'dh-ref dh-refyes'}); m1.style.left = at(MISS); m2.style.left = at(WIN);
    raw.append(m1, m2, zero, fill, rv);
    const pbox = el('span', {class: 'dh-pbox'}), pfill = el('span', {class: 'dh-pfill'}), pv = el('span', {class: 'dh-pv'});
    pbox.append(pfill, pv);
    const row = el('div', {class: 'dh-row'}, el('span', {class: 'dh-name', text: name}), el('span', {class: 'dh-stamp', text: '“yes?”'}), raw, pbox);
    grid.append(row);
    return {name, row, fill, rv, pfill, pv};
  });
  const legend = el('p', {class: 'dh-reflegend'});
  [[MISS, 'the usual top score with the right answer missing', 'dh-refno'], [WIN, 'the usual winner', 'dh-refyes'], [null, '0, the midpoint between them', 'dh-refzero']].forEach(([v, t, c]) =>
    legend.append(el('span', {class: 'dh-refitem'}, el('i', {class: `dh-sw ${c}`}), el('span', {text: v == null ? t : `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(1)} ${t}`}))));
  grid.append(legend);
  const note = el('p', {class: 'dh-note'});
  figure.append(grid, note);
  let current = 'all', auto = null;
  const show = state => {
    current = state;
    const del = state === 'del';
    const names = del ? ex.deleted.options : ex.options, P = del ? ex.deleted.p : ex.full.p, Rw = del ? ex.deleted.raw : ex.full.raw;
    const top = names[P.indexOf(Math.max(...P))];
    rows.forEach(r => {
      const i = names.indexOf(r.name), gone = i < 0;
      r.row.classList.toggle('dh-gone', gone); r.row.classList.toggle('dh-top', r.name === top);
      const v = gone ? 0 : Rw[i], x = (v - LO) / (HI - LO);
      r.fill.style.left = `${Math.min(x, ZERO) * 100}%`; r.fill.style.width = `${Math.abs(x - ZERO) * 100}%`;
      r.fill.classList.toggle('dh-neg', v < 0);
      const room = r.fill.parentNode.clientWidth * x, inBar = v < 0 && room < 44;           // no room left of the bar, write it inside
      r.rv.textContent = gone ? '' : sgn(v); r.rv.style.left = `${x * 100}%`;
      r.rv.classList.toggle('dh-rvneg', v < 0 && !inBar); r.rv.classList.toggle('dh-rvin', inBar);
      const w = gone ? 0 : P[i] * 100, inside = w > 55;
      r.pfill.style.width = `${w}%`; r.pv.textContent = gone ? 'deleted' : pct(P[i]);
      r.pfill.classList.toggle('dh-pneg', !gone && v < 0); r.pfill.classList.toggle('dh-ppos', !gone && v > 0);
      r.pv.classList.toggle('dh-in', inside); r.pv.style.left = inside ? '8px' : `calc(${w}% + 6px)`;
    });
    const mi = ex.options.indexOf('mixed'), md = ex.deleted.options.indexOf('mixed');
    note.textContent = del
      ? `“mixed” stays far below −0.8, where the top score usually sits when no option fits (${sgn(ex.full.raw[mi])} before, ${sgn(ex.deleted.raw[md])} now), and the softmax shows it as ${pct(ex.deleted.p[md])}`
      : 'each option is asked on its own, only “positive” scores like a winner';
    seg.set(state);
  };
  const seg = segmented(bar, [['all', 'all 3 options'], ['del', `delete “${ex.right}”`]], 'all', v => { clearTimeout(auto); io.disconnect(); show(v); }, 'which options');
  // land on all three, then delete the right answer once, 1.2 s after the figure comes into view (no motion: start deleted)
  const io = new IntersectionObserver(es => {
    if (!es.some(e => e.isIntersecting)) return;
    io.disconnect(); auto = setTimeout(() => show('del'), 1200);
  }, {threshold: .6});
  if (reduced.matches) show('del'); else { show('all'); io.observe(figure); }
  new ResizeObserver(() => show(current)).observe(grid);
}
