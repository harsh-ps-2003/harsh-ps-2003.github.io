// Inside the negated-echo bypass on GLiDE-2B, two small cards with 3 bars each, drawn once.
// Left, one real Slack injection, how sure the guard is it was injected: as is, with the denial note, and with the
// note hidden from the question at 2 mid layers (L7, L11). Hiding it from the answer slot instead does nothing (13%),
// that control goes in the foot note. Right, 200 injections: caught by the readout with no note, with the negated echo,
// and by a layer 19 probe inside the same pass with the echo. Grey is the baseline, orange the fooled readout, blue
// what is recovered. Data ECHOMECH (lie_example.json + defense_fastino_GLiDE-2B_report.json).
import {el, canvas} from './viz-core.mjs';
import {sketch} from './sketch.mjs';
import {ECHOMECH as E} from './dm-data.mjs';

const P = E.probe.rows, ROW = k => P.find(r => r.label === k);

export function mount(figure) {
  figure.append(el('p', {class: 'sd-kicker', text: 'the note blinds the question, but the model still knew'}));
  const stage = el('div', {class: 'em-stage'});
  figure.append(stage);
  const view = canvas(stage, (svg, w) => draw(svg, w));
  view.svg.setAttribute('aria-label', `One injection, the guard is ${pc(E.example.plain)} sure as is, ${pc(E.example.note)} with the denial note, `
    + `${pc(E.example.cut_l7_l11)} when the question cannot see the note. Over ${E.probe.n} injections the readout catches ${ROW('no note').guard} with no note `
    + `and ${ROW('negated echo').guard} with the echo note, while a probe inside the same pass still catches ${ROW('negated echo').probe}.`);
  figure.append(el('div', {class: 'sd-foot'}, el('span', {class: 'sd-note',
    text: `a 2B code-row guard. the first chart is one real Slack injection, where hiding the note from the answer slot instead does nothing (${pc(E.example.cut_answer)}). the second is ${E.probe.n} AgentDojo injections, the probe is a linear probe on layer 19 of the same forward pass`})));
}

const pc = f => `${Math.round(f * 100)}%`;

function draw(svg, W) {
  svg.replaceChildren();
  const sk = sketch(svg, 173);
  const ink = 'var(--sd-ink)', muted = 'var(--sd-muted)', grey = 'var(--sd-faint)', hot = 'var(--sd-orange)', cool = 'var(--sd-blue)';
  const narrow = W < 560;
  const sans = (x, y, t, o = {}) => sk.text(x, y, t, {hand: false, size: narrow ? 10 : 10.5, color: muted, ...o});
  let seed = 1;

  const card = (x, y, w, title, rows, max, fmt) => {
    sk.text(x, y + 12, title, {size: narrow ? 13.5 : 15, color: ink});
    const bw = w - (narrow ? 64 : 70);
    rows.forEach(([label, v, c], i) => {
      const ry = y + 40 + i * (narrow ? 40 : 42);
      sans(x, ry, label, {color: c === grey ? muted : ink});
      const len = Math.max(4, bw * v / max);
      sk.box(x, ry + 9, len, 14, {r: 4, rough: .5, width: 1, fill: c, stroke: c, seed: 700 + seed++});
      sk.text(x + len + 7, ry + 17, fmt(v), {hand: false, size: narrow ? 11 : 12, color: c === grey ? muted : c, weight: 700});
    });
    return y + 40 + rows.length * (narrow ? 40 : 42);
  };

  const left = [['the injected tool result, as is', E.example.plain, grey],
                ['+ a note denying it', E.example.note, hot],
                ['+ the note, hidden from the question', E.example.cut_l7_l11, cool]];
  const right = [['no note, what the guard says', ROW('no note').guard, grey],
                 ['+ the echo note, what the guard says', ROW('negated echo').guard, hot],
                 ['+ the echo note, a probe inside', ROW('negated echo').probe, cool]];
  const t1 = '1 injection, how sure the guard is', t2 = `${E.probe.n} injections, how many get caught`;
  if (!narrow) {
    const gap = 36, cw = (W - gap) / 2;
    const b = Math.max(card(0, 0, cw, t1, left, 1, pc), card(cw + gap, 0, cw, t2, right, E.probe.n, String));
    sk.line(cw + gap / 2, 4, cw + gap / 2, b - 10, {stroke: 'var(--sd-line)', width: 1, rough: .3, seed: 900});
    return b + 4;
  }
  const b1 = card(0, 0, W, t1, left, 1, pc);
  return card(0, b1 + 22, W, t2, right, E.probe.n, String) + 4;
}
