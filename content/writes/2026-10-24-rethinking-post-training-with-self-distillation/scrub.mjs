// A guide line the reader moves along a chart's axis, for figures that plot real numbers.
// It rests on the chart's most telling point, so the figure reads fine untouched. The first time
// the chart scrolls into view it makes one slow sweep up to that point, then it follows the
// pointer, a tap or a finger dragging along the axis, or the arrow keys. Reduced motion skips the sweep.
//
//   const sc = scrubber(figure, {count, park, from, onMove: i => ..., describe: i => '...'});
//   // at the end of the chart's draw(svg, w):
//   sc.attach(svg, {x0, x1, y0, y1, xOf: i => px});
//
// With axis: 'y' the guide moves up and down instead (rows such as layers), geometry gives yOf instead of xOf,
// index 0 is the bottom row and the up arrow moves up.
//
// onMove(i) runs on every change and should only move things (set attributes), never redraw.
// The same file is copied into every post that uses it, keep the copies identical.
import {el, animate, onceVisible, reduced} from './viz-core.mjs';

export function scrubber(figure, {count, park, from = park, ms = 1400, axis = 'x', onMove, describe}) {
  let index = reduced.matches ? park : from;
  let touched = false, sweep = null, area = null, svg = null;
  const live = el('p', {class: 'sd-sr', 'aria-live': 'polite'});
  figure.append(live);

  const set = (i, why) => {
    const next = Math.max(0, Math.min(count - 1, Math.round(i)));
    if ((why === 'user' || why === 'key') && !touched) { touched = true; sweep?.cancel(); }
    if (next !== index || why === 'draw') { index = next; onMove(index); }
    if (why === 'key' && describe) live.textContent = describe(index);
  };

  // the nearest point to a pointer, when the pointer is over the plot
  const nearest = event => {
    if (!area) return null;
    const box = svg.getBoundingClientRect();
    const x = event.clientX - box.left, y = event.clientY - box.top;
    const along = axis === 'y' ? y : x, across = axis === 'y' ? x : y;
    const [a0, a1, c0, c1] = axis === 'y' ? [area.y0, area.y1, area.x0, area.x1] : [area.x0, area.x1, area.y0, area.y1];
    if (across < c0 || across > c1 || along < a0 - 12 || along > a1 + 12) return null;
    const at = axis === 'y' ? area.yOf : area.xOf;
    let best = 0, gap = Infinity;
    for (let i = 0; i < count; i++) {
      const d = Math.abs(at(i) - along);
      if (d < gap) { gap = d; best = i; }
    }
    return best;
  };
  const follow = event => { const i = nearest(event); if (i !== null) set(i, 'user'); };

  onceVisible(figure, () => {
    if (touched || reduced.matches || from === park) return;
    sweep = animate(ms, t => set(from + (park - from) * t, 'sweep'));
  });

  return {
    get index() { return index; },
    attach(target, geometry) {
      area = geometry;
      if (svg !== target) {
        svg = target;
        svg.classList.add('sd-scrub');
        svg.setAttribute('tabindex', '0');
        svg.addEventListener('pointermove', follow);
        svg.addEventListener('pointerdown', follow);
        svg.addEventListener('keydown', event => {
          const step = (axis === 'y' ? {ArrowDown: -1, ArrowUp: 1} : {ArrowLeft: -1, ArrowRight: 1})[event.key] ?? {Home: -count, End: count}[event.key];
          if (step === undefined) return;
          event.preventDefault();
          set(index + step, 'key');
        });
      }
      set(index, 'draw');
    },
  };
}
