// Shared by the store image pages: draws selection highlights over text in
// the pictures, mid-glide, with the extension's own easing curves.

// One rect per line for characters [from, to) of el's [data-text] text,
// relative to el.
function lineRects(el, from, to) {
  const text = el.querySelector('[data-text]').firstChild;
  const r = document.createRange();
  r.setStart(text, from);
  r.setEnd(text, to);
  const box = el.getBoundingClientRect();
  const lines = [];
  for (const c of r.getClientRects()) {
    if (!c.width) continue;
    const line = lines.find((l) => Math.abs(l.top - (c.top - box.top)) < c.height / 2);
    if (line) {
      line.left = Math.min(line.left, c.left - box.left);
      line.right = Math.max(line.right, c.right - box.left);
    } else {
      lines.push({ left: c.left - box.left, right: c.right - box.left, top: c.top - box.top, height: c.height });
    }
  }
  return lines;
}

// Where the caret at character k sits, relative to el: x, plus its line.
// A space where a line wraps has no box, so that one is measured from the
// character before it.
function caretAt(el, k) {
  const text = el.querySelector('[data-text]').firstChild;
  const [c] = k < text.length ? lineRects(el, k, k + 1) : [];
  if (c) return { x: c.left, top: c.top, height: c.height };
  const [p] = lineRects(el, k - 1, k);
  return { x: p.right, top: p.top, height: p.height };
}

function piece(el, cls, x, y, w, h, style) {
  const b = document.createElement('i');
  b.className = cls;
  Object.assign(b.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` }, style);
  el.append(b);
  return b;
}

// A selection from character `from` to `to`, with its highlight `progress`
// (0..1) of the way there: lines fill in reading order, the moving end smears
// ahead in fading steps, like the logo's lines, and a dashed outline and an
// I-beam show where it's headed.
// `color` is a CSS color, or a function of position along the selection
// (0..1) for rainbow highlights.
function highlight(el, from, to, { color = 'var(--hl)', radius = 4, progress = 1, smear = 200, target = true, ibeam = true } = {}) {
  const paint = (t) => (typeof color === 'function' ? color(t) : color);
  const k = from + (to - from) * progress;
  const whole = Math.floor(k);
  const lines = lineRects(el, from, to);
  const total = lines.reduce((sum, l) => sum + l.right - l.left, 0);
  const pad = 1; // the real bars are a pixel taller than the line box

  if (target && progress < 1) {
    for (const l of lines) {
      piece(el, 'target', l.left, l.top - pad, l.right - l.left, l.height + 2 * pad, {
        borderColor: paint(1), borderRadius: `${radius}px`,
      });
    }
  }
  // The highlighted part, cut at the moving end.
  const edge = whole > from ? caretAt(el, Math.min(whole, to)) : null;
  let edgeX = edge?.x;
  if (edge && whole < to && k > whole) {
    const next = caretAt(el, whole + 1);
    if (next.top === edge.top) edgeX += (next.x - edge.x) * (k - whole);
  }
  let before = 0;
  for (const l of lines) {
    const onEdge = edge && l.top === edge.top;
    const right = onEdge ? edgeX : l.right;
    if (edge && l.top > edge.top) break;
    const t0 = before / total;
    const t1 = (before + right - l.left) / total;
    // Around the moving end the highlight smears ahead of itself: from a bit
    // before the end it breaks into slices, each fainter than the last, like
    // the logo's lines.
    const len = onEdge && progress < 1 ? Math.min(smear, l.right - right) : 0;
    const h = l.height + 2 * pad;
    let background = typeof color === 'function' ? `linear-gradient(90deg, ${paint(t0)}, ${paint(t1)})` : paint(1);
    let width = right - l.left;
    if (len > 0) {
      const c = paint(t1);
      const from = Math.max(l.left, right - 50);
      width = right + len - l.left;
      const px = (x) => `${(x - l.left).toFixed(1)}px`;
      const mix = (a) => `color-mix(in srgb, ${c} ${Math.round(a * 100)}%, transparent)`;
      const cuts = [0, 0.3, 0.56, 0.79, 1].map((f) => from + f * (right + len - from));
      const alphas = [0.72, 0.46, 0.26, 0.12];
      const gap = 6;
      const soft = 1; // slightly soft slice edges
      const stops = [`${typeof color === 'function' ? paint(t0) : c} 0px`, `${c} ${px(from - soft)}`];
      alphas.forEach((a, i) => {
        stops.push(`transparent ${px(cuts[i] + soft)}`, `transparent ${px(cuts[i] + gap - soft)}`);
        stops.push(`${mix(a)} ${px(cuts[i] + gap + soft)}`, `${mix(a)} ${px(cuts[i + 1] - soft)}`);
      });
      background = `linear-gradient(90deg, ${stops.join(', ')})`;
    }
    piece(el, 'hl', l.left, l.top - pad, width, h, { background, borderRadius: `${radius}px` });
    before += l.right - l.left;
    if (onEdge) {
      break;
    }
  }
  if (ibeam) {
    const end = caretAt(el, to);
    const h = end.height * 1.1;
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'ibeam');
    svg.setAttribute('viewBox', '0 0 12 32');
    Object.assign(svg.style, { left: `${end.x - h * 0.19}px`, top: `${end.top - h * 0.04}px`, width: `${h * 0.375}px`, height: `${h}px` });
    svg.innerHTML = '<path d="M2 2.5c2.2 0 3.4.6 4 1.8.6-1.2 1.8-1.8 4-1.8M6 4.3v23.4M2 29.5c2.2 0 3.4-.6 4-1.8.6 1.2 1.8 1.8 4 1.8M3.6 16h4.8" fill="none" stroke="#fff" stroke-width="3.4" stroke-linecap="round"/>'
      + '<path d="M2 2.5c2.2 0 3.4.6 4 1.8.6-1.2 1.8-1.8 4-1.8M6 4.3v23.4M2 29.5c2.2 0 3.4-.6 4-1.8.6 1.2 1.8 1.8 4 1.8M3.6 16h4.8" fill="none" stroke="#111" stroke-width="1.5" stroke-linecap="round"/>';
    el.append(svg);
  }
}

// Positions of one end of the highlight over a jump of `to` px with the
// extension's easing (glide() in content.js), one per 60fps frame.
function frames(easing, duration, to, count) {
  const dur = duration / 1000;
  const dt = 1 / 60;
  const w = 4.74 / dur;
  const speed = to / dur;
  let x = -to;
  let v = 0;
  const out = [0];
  while (out.length < count) {
    let x1;
    let v1 = 0;
    if (easing === 'linear') {
      x1 = Math.min(0, x + speed * dt);
    } else if (easing === 'ease-in-out') {
      const e = Math.exp(-w * dt);
      x1 = (x + (v + w * x) * dt) * e;
      v1 = (v - w * (v + w * x) * dt) * e;
    } else if (easing === 'spring') {
      const z = 0.7;
      const wd = w * Math.sqrt(1 - z * z);
      const e = Math.exp(-z * w * dt);
      const b = (v + z * w * x) / wd;
      x1 = e * (x * Math.cos(wd * dt) + b * Math.sin(wd * dt));
      v1 = e * (v * Math.cos(wd * dt) - (x * wd + z * w * b) * Math.sin(wd * dt));
    } else {
      x1 = x * Math.exp((-3 / dur) * dt);
    }
    x = x1;
    v = v1;
    out.push(to + x);
  }
  return out;
}

// Keeps a .popup the height of the popup inside it, scaled, and centered
// vertically in a stage `stageHeight` tall.
function fitPopup(wrap, scale, stageHeight) {
  const frame = wrap.querySelector('iframe');
  frame.addEventListener('load', () => {
    const ui = frame.contentDocument.querySelector('.ui');
    new ResizeObserver(() => {
      wrap.style.height = `${ui.offsetHeight}px`;
      wrap.style.top = `${Math.round((stageHeight - ui.offsetHeight * scale) / 2)}px`;
    }).observe(ui);
  });
  wrap.style.transform = `scale(${scale})`;
}
