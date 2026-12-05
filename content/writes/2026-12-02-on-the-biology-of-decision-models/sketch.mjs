// Hand-drawn (Excalidraw style) shapes for the interactive figures.
// rough.js makes the wobbly strokes, the Virgil font does the handwriting.
// Colours are passed as CSS colours or var(--sd-...) and written as inline
// styles, so light and dark mode switch without redrawing anything.
// A fixed seed per shape keeps the wobble identical between redraws.
import rough from './rough.esm.js';
import {sv} from './viz-core.mjs';

const gen = rough.generator();

// One drawing surface. seed makes the wobble repeatable, so a figure that
// redraws on resize or on a click does not jitter.
export function sketch(svg, seed = 1) {
  let n = 0;
  const nextSeed = () => seed * 1000 + (++n);

  const paint = (drawable, {stroke = 'var(--sd-ink)', fill = 'none', width = 1.4, cls, dash} = {}) => {
    const g = sv('g', {class: cls});
    for (const p of gen.toPaths(drawable)) {
      // rough marks fill paths with the fill colour as their stroke
      const isFill = p.fill && p.fill !== 'none';
      const isHachure = !isFill && p.stroke === '#111';
      const style = isFill
        ? `fill:${fill};stroke:none`
        : isHachure
          ? `fill:none;stroke:${fill};stroke-width:${Math.max(.8, width * .7)}`
          : `fill:none;stroke:${stroke};stroke-width:${width}${dash ? `;stroke-dasharray:${dash}` : ''}`;
      g.append(sv('path', {d: p.d, style, 'stroke-linecap': 'round', 'stroke-linejoin': 'round'}));
    }
    svg.append(g);
    return g;
  };
  // rough needs real colours to tell fill and outline paths apart, the
  // real colours are applied in paint()
  const opts = (o = {}) => ({
    seed: o.seed ?? nextSeed(), roughness: o.rough ?? 1.1, bowing: o.bow ?? 1,
    stroke: '#000', strokeWidth: o.width ?? 1.4,
    fill: o.fill && o.fill !== 'none' ? '#111' : undefined,
    fillStyle: o.fillStyle ?? 'solid', hachureGap: o.gap ?? 5, hachureAngle: o.angle ?? -41,
    preserveVertices: true,
  });

  // rounded rectangle, like Excalidraw's default box
  const roundRect = (x, y, w, h, r) => {
    r = Math.min(r, w / 2, h / 2);
    return `M${x + r} ${y} L${x + w - r} ${y} Q${x + w} ${y} ${x + w} ${y + r} L${x + w} ${y + h - r} Q${x + w} ${y + h} ${x + w - r} ${y + h} L${x + r} ${y + h} Q${x} ${y + h} ${x} ${y + h - r} L${x} ${y + r} Q${x} ${y} ${x + r} ${y}Z`;
  };

  const api = {
    svg,
    box(x, y, w, h, o = {}) {
      return paint(gen.path(roundRect(x, y, w, h, o.r ?? 10), opts(o)), o);
    },
    // any svg path, rough.js wobbles it and fills it like a box
    path(d, o = {}) { return paint(gen.path(d, opts(o)), o); },
    ellipse(cx, cy, w, h, o = {}) { return paint(gen.ellipse(cx, cy, w, h, opts(o)), o); },
    line(x1, y1, x2, y2, o = {}) { return paint(gen.line(x1, y1, x2, y2, opts(o)), o); },
    curve(points, o = {}) { return paint(gen.curve(points, opts(o)), o); },
    poly(points, o = {}) { return paint(gen.linearPath(points, opts(o)), o); },
    // arrow from (x1,y1) to (x2,y2), optional bend in px (positive bends left)
    arrow(x1, y1, x2, y2, o = {}) {
      const bend = o.bend ?? 0;
      const mx = (x1 + x2) / 2, my = (y1 + y2) / 2;
      const len = Math.hypot(x2 - x1, y2 - y1) || 1;
      const cx = mx - (y2 - y1) / len * bend, cy = my + (x2 - x1) / len * bend;
      const g = bend ? api.curve([[x1, y1], [cx, cy], [x2, y2]], o) : api.line(x1, y1, x2, y2, o);
      // head points along the last bit of the shaft
      const fx = bend ? cx : x1, fy = bend ? cy : y1;
      const a = Math.atan2(y2 - fy, x2 - fx), s = o.head ?? 9;
      for (const da of [2.6, -2.6]) {
        const hx = x2 + Math.cos(a + da) * s, hy = y2 + Math.sin(a + da) * s;
        g.append(...paint(gen.line(x2, y2, hx, hy, opts({...o, seed: undefined})), o).childNodes);
      }
      return g;
    },
    // handwriting. o.hand false uses the figure's sans font for small print
    text(x, y, str, o = {}) {
      const t = sv('text', {
        x, y, 'text-anchor': o.anchor ?? 'start', 'dominant-baseline': o.baseline ?? 'middle',
        class: `sk-text${o.hand === false ? ' sk-plain' : ''}${o.cls ? ' ' + o.cls : ''}`,
        style: `fill:${o.color ?? 'var(--sd-ink)'};font-size:${o.size ?? 15}px${o.weight ? `;font-weight:${o.weight}` : ''}`,
      });
      t.textContent = str;
      svg.append(t);
      return t;
    },
    group(cls) { const g = sv('g', {class: cls}); svg.append(g); return g; },
  };
  return api;
}

// Draw into a group instead of the svg root, so a part can be shown, hidden
// or faded as one piece. Returns a sketch whose shapes land in g.
export function into(s, g) {
  const wrapped = {};
  for (const [key, fn] of Object.entries(s)) {
    wrapped[key] = typeof fn !== 'function' || key === 'group' ? fn : (...args) => {
      const made = fn(...args);
      if (made && made.parentNode === s.svg) g.append(made);
      return made;
    };
  }
  return wrapped;
}
