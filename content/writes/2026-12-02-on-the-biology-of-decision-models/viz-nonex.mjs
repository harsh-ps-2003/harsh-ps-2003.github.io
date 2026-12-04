// Delete the right answer and ask again, by design rather than by model. For decisions each model got right with every
// option there, the share that came back MORE sure of its top pick once the right answer (and any catch-all "other")
// was deleted, and the share still over 80% sure of a wrong option. Each row runs from the design's lowest to highest
// open model with a mark at their average, then the pooled rate over every model tested. Static. Data NONEX.designs
// (none_suite.py, gold deleted, not the model's pick).
import {el} from './viz-core.mjs';
import {NONEX as N} from './dm-data.mjs';

const pc = f => `${Math.round(f * 100)}%`;

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'delete the right answer, ask again'}));
  const range = (s, cls) => {
    const area = el('span', {class: 'nx-area'});
    const base = el('span', {class: `nx-base ${cls}`}); base.style.width = `${s.mean * 100}%`;
    const r = el('span', {class: `nx-range ${cls}`}); r.style.left = `${s.lo * 100}%`; r.style.width = `${Math.max(1.2, (s.hi - s.lo) * 100)}%`;
    const m = el('span', {class: `nx-mean ${cls}`}); m.style.left = `${s.mean * 100}%`;
    area.append(base, r, m);
    return el('span', {class: 'nx-track'}, area, el('span', {class: 'nx-v', text: s.hi - s.lo < .02 ? pc(s.mean) : `${pc(s.lo)} to ${pc(s.hi)}`}));
  };
  const panel = (title, key, cls, pooled) => {
    figure.append(el('p', {class: 'nx-title', text: title}));
    const rows = el('div', {class: 'nx-rows'});
    N.designs.forEach(d => rows.append(el('div', {class: 'nx-row'},
      el('span', {class: 'nx-name'}, el('b', {text: d.name}), el('span', {class: 'nx-sub', text: d.sub})), range(d[key], cls))));
    rows.append(el('div', {class: 'nx-row nx-all'}, el('span', {class: 'nx-name'}, el('b', {text: 'every model i tested'})),
      range({lo: pooled, hi: pooled, mean: pooled}, 'nx-grey')));
    figure.append(rows);
  };
  panel('came back more sure than before', 'more', 'nx-hot', N.pooled.more);
  panel('still over 80% sure of a wrong option', 'over80', 'nx-hot', N.pooled.over80);
  figure.append(el('div', {class: 'sd-foot'}, el('span', {class: 'sd-note',
    text: 'decisions each model got right with every option there, from support tickets, shell commands, reviews, emails, an assistant’s next step and support chats. each bar runs from a design’s lowest to its highest open model, the mark is their average.'})));
}
