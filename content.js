// Smooth Selection: draws the text-selection highlight itself, so it glides
// when the selection changes instead of jumping.
//
// The two ends of a selection are numbers: character positions in the text
// around it. When the selection changes they ease toward their new values, so
// a highlight that grows over several lines fills them in reading order, and
// one that shrinks clears them the same way. Every frame, the text between the
// two ends is measured with Range rects, merged into one bar per line, and
// drawn in an overlay that blends with the page.
//
// Text inside an <input> or <textarea> isn't in the page's DOM, so ranges
// can't measure it. A field's selection is its selectionStart and
// selectionEnd, which ease the same way, and a hidden copy of the field's
// text with the same styles (the mirror) says where they fall, as Smooth
// Caret does for its caret.
//
// Chrome's own highlight is hidden with a ::selection rule only while the
// selection is one this script draws; in a field, only in that field.
// Selections in shadow DOM, editors that draw their own selection, password
// fields, fields that don't say where their selection is (email, number),
// and pages that recolor selected text keep Chrome's highlight.
(() => {
  'use strict';
  if (globalThis.__smoothSelectionLoaded) return;
  globalThis.__smoothSelectionLoaded = true;

  const DEFAULTS = {
    enabled: true,
    disabledSites: [],
    duration: 150, // ms the ends take to arrive; 0 jumps
    easing: 'ease-out', // see glide()
    radius: 4, // px, the bars' corners
    colorMode: 'auto', // 'auto' uses the page's own selection color, else Chrome's
    color: 'rgba(124, 92, 255, 0.4)', // any CSS color; see-through suits light and dark pages alike
    rainbow: false, // turn the hue of `color` with the clock, see rainbowColor(); paused under 'auto'
    rainbowSpeed: 3, // 1 is a 10s lap round the hue wheel, 10 is 1s
  };
  const TEST = !!globalThis.__SMOOTHSELECTION_TEST__;
  // The extension's chrome.*, or a stand-in when this runs as a page script.
  const ext = typeof chrome !== 'undefined' ? chrome : undefined;
  // The pasted-in build (dev/inject/) hands over a stand-in chrome with an
  // inPage object. It says in the console when it leaves a selection to
  // Chrome, so pasting it is never a silent no-op, and its menu replays the
  // glide through inPage.replay.
  const IN_PAGE = !!(ext && ext.inPage);
  // Milliseconds per frame spent measuring text that isn't measured yet. A
  // selection of a whole long page is measured over a few frames, starting
  // from what's on screen.
  const BUDGET = 4;
  const site = topHostname();
  let settings = { ...DEFAULTS };

  // Editors that hide Chrome's highlight and draw their own. A selection
  // inside one is left alone.
  const EDITORS = '.cm-editor, .CodeMirror, .monaco-editor, .ace_editor, .kix-appview-editor';
  // Google Docs, Sheets and Slides draw their documents and selections on a
  // canvas. The page's own selection there sits in a hidden text box.
  const GOOGLE_EDITOR = googleEditor();

  // Hides Chrome's highlight. The :not(#\#) parts only raise the rule's
  // specificity (no element has the id "#"), so page rules like
  // `p::selection { … }` lose to it. A ::selection background is inherited by
  // everything inside, shadow trees included, which is why this is switched
  // off, not narrowed, when Chrome should draw (see setHide). Only an
  // explicit color undoes it, which the second rule gives text fields: the
  // text inside one isn't in the page's DOM to measure, so Chrome keeps
  // drawing that part of a selection.
  //
  // Some pages hide Chrome's highlight themselves and paint their own boxes
  // under the selection. PAINTED lists those boxes, which the rule hides too:
  // Claude's desktop app paints its transcripts' selections this way (a band
  // layer of divs inside the scrolling transcript).
  const PAINTED = '.epitaxy-selection-band-layer';
  const HIDE_CSS = ':not(#\\#):not(#\\#)::selection{background-color:transparent!important}'
    + ':is(input,textarea):not(#\\#):not(#\\#)::selection{background-color:Highlight!important}'
    + `${PAINTED}{visibility:hidden!important}`;
  // A field whose selection this script draws carries this attribute, which
  // its own rule hides Chrome's highlight in (see markFields). It's put on
  // only once the field's text has been measured, so a field this can't
  // measure keeps Chrome's highlight.
  const FIELD_ATTR = 'smooth-selection-field';
  const FIELD_CSS = `[${FIELD_ATTR}]:not(#\\#):not(#\\#)::selection{background-color:transparent!important}`;
  // Text-layout properties the mirror copies from a field: anything that can
  // change where a glyph lands or where a line wraps.
  const MIRROR_PROPS = [
    'direction', 'unicode-bidi', 'writing-mode',
    'font-family', 'font-size', 'font-style', 'font-weight', 'font-stretch',
    'font-variant', 'font-variant-caps', 'font-variant-ligatures', 'font-variant-numeric',
    'font-variant-east-asian', 'font-variant-alternates', 'font-feature-settings',
    'font-variation-settings', 'font-kerning', 'font-optical-sizing', 'font-size-adjust',
    'font-synthesis', 'line-height', 'letter-spacing', 'word-spacing', 'text-transform',
    'text-indent', 'text-align', 'text-align-last', 'text-justify', 'text-rendering',
    'tab-size', 'word-break', 'overflow-wrap', 'line-break', 'hyphens',
    'white-space-collapse', 'text-wrap-mode', 'text-wrap-style', 'text-autospace',
    'text-spacing-trim',
  ];
  // Each layer is a 0x0 box at the document's top-left whose bars sit at
  // document coordinates, so the page scrolling carries them with the text.
  const HOST_CSS = [
    'all:initial', 'display:block', 'position:absolute', 'left:0', 'top:0', 'right:auto', 'bottom:auto',
    'width:0', 'height:0', 'margin:0', 'padding:0', 'border:0', 'overflow:visible',
    'pointer-events:none', 'contain:layout style', 'visibility:visible', 'opacity:1',
    'transform:none', 'filter:none', 'clip-path:none', 'background:transparent',
  ].map((d) => d + '!important').join(';');
  // Shared by every layer's shadow root, and rewritten when the rounding
  // setting changes. A layer in the top layer is a popover, which has a
  // ::backdrop; a page's plain `::backdrop { … }` rule would otherwise paint
  // over everything.
  const barSheet = new CSSStyleSheet();
  let radiusShown = null;
  function setRadius(r) {
    if (r === radiusShown) return;
    radiusShown = r;
    barSheet.replaceSync(`
      :host::backdrop { display: none !important; }
      .bar { position: absolute; left: 0; top: 0; border-radius: ${r}px; }
    `);
  }
  setRadius(DEFAULTS.radius);

  // Text the selection can't be in, or that's never drawn where it sits.
  const SKIP_TEXT = new Set([
    'script', 'style', 'noscript', 'template', 'textarea', 'title', 'select', 'option', 'optgroup',
    'canvas', 'video', 'audio', 'iframe', 'object', 'embed',
  ]);
  // Elements Chrome highlights as a whole when they're selected. They count
  // as one character.
  const OBJECTS = new Set(['img', 'video', 'canvas', 'iframe', 'embed', 'object']);
  const CONTROLS = new Set(['input', 'textarea', 'select']);
  const NOT_TEXT = /^(button|checkbox|color|file|hidden|image|radio|range|reset|submit)$/;
  const TEXT = 0;
  const OBJECT = 1;
  const HOST = 2; // a shadow host whose shadow tree has text of its own

  let index = null; // see TextIndex
  // A segment is a highlighted stretch of text: its ends a..b now, heading for
  // ta..tb. Normally there's one. An old one can still be shrinking away
  // while a new one grows. A segment in a text field has `field`, and its
  // ends count characters of the field's `value` (the text it was made for).
  let segs = [];
  // Layout generation: bumped whenever text may have moved, which makes every
  // cached rect stale. Scrolling the page bumps sgen instead, since the bars
  // are in document coordinates and only fixed or sticky text moves then.
  let gen = 0;
  let sgen = 0;
  let infos = new WeakMap(); // element -> info(), for the current generation
  const selColors = new WeakMap(); // element -> pageColor()
  const recolored = new WeakMap(); // element -> recolors()
  const shadowTexts = new WeakMap(); // element -> whether its shadow tree has text
  const layers = new Map(); // "level|blend" -> overlay layer
  let hideStyle = null;
  let hideSheet = null;
  let hideOn = false;
  let fieldStyle = null;
  let fieldSheet = null;
  let shadowFieldSheet = null; // FIELD_CSS for fields in shadow roots
  const marked = new Set(); // fields carrying FIELD_ATTR
  let mirrorHost = null;
  let mirrorEl = null;
  let mirrorText = null;
  let mirrorCss = '';
  let observer = null;
  let rafId = 0;
  let last = 0;
  let paused = false; // test hook only
  let lastDown = null; // the last pointerdown, see clickPoint()
  let center = null; // a character position near the middle of the screen, see collect()
  let sample = []; // a few drawn entries and where they were, see probe()
  let probeTimer = 0;
  let budgetEnd = 0;
  let budgetOut = false;
  let measured = 0;
  const probe = document.createRange();
  const mr = document.createRange();
  const fr = document.createRange(); // over the mirror's text

  // ---------- the text, as numbers ----------

  // The text nodes (and objects, and shadow hosts with text) around the
  // selection, in document order, each with the number of its first
  // character. It covers only the stretch of the page the selections touch,
  // and grows either way as they do; growing backwards gives numbers below
  // zero, so a segment's ends keep meaning the same text. Any change to the
  // DOM inside it makes it stale (see observe()), and it's rebuilt.
  class TextIndex {
    constructor() {
      this.nodes = [];
      this.kinds = [];
      this.starts = [];
      this.lens = [];
      this.cache = []; // full rects per entry, see fullRects()
      this.startOf = new Map(); // node -> its first character's number
      this.lo = 0;
      this.hi = 0;
      this.dirty = false;
      this.span = document.createRange(); // from the first entry to the last
      this.walker = document.createTreeWalker(document.documentElement, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    }

    get size() {
      return this.nodes.length;
    }

    kind(node) {
      if (node.nodeType === Node.TEXT_NODE) {
        const p = node.parentNode;
        return p && !SKIP_TEXT.has(p.localName) && /\S/.test(node.data) ? TEXT : -1;
      }
      const tag = node.localName;
      if (OBJECTS.has(tag)) return OBJECT;
      if ((tag.includes('-') || node.shadowRoot) && hasShadowText(node)) return HOST;
      return -1;
    }

    // Makes the index cover the text between two boundary points.
    cover(sNode, sOff, eNode, eOff) {
      if (!this.size) {
        const first = nodeAt(sNode, sOff);
        if (first) this.forward(first, true, stopAt(eNode, eOff));
      } else {
        if (pointBefore(sNode, sOff, this.nodes[0], 0)) this.backward(nodeAt(sNode, sOff));
        const tail = this.nodes[this.size - 1];
        if (pointBefore(tail, endOffset(tail), eNode, eOff)) this.forward(tail, false, stopAt(eNode, eOff));
      }
      if (this.size) {
        const tail = this.nodes[this.size - 1];
        this.span.setStart(this.nodes[0], 0);
        this.span.setEnd(tail, endOffset(tail));
      }
    }

    forward(from, include, stop) {
      const w = this.walker;
      w.currentNode = from;
      for (let node = include ? from : w.nextNode(); node && node !== stop.before; node = w.nextNode()) {
        const kind = this.kind(node);
        if (kind >= 0) {
          const len = kind === TEXT ? node.length : 1;
          this.nodes.push(node);
          this.kinds.push(kind);
          this.starts.push(this.hi);
          this.lens.push(len);
          this.cache.push(null);
          this.startOf.set(node, this.hi);
          this.hi += len;
        }
        if (node === stop.after) break;
      }
    }

    // Walks back from the first entry until it has passed `start`. A node's
    // descendants come before it going backwards, so an element as `start`
    // means all of it is covered.
    backward(start) {
      if (!start || start === this.nodes[0]) return;
      const w = this.walker;
      w.currentNode = this.nodes[0];
      const found = [];
      for (let node = w.previousNode(); node; node = w.previousNode()) {
        if (this.kind(node) >= 0) found.push(node);
        if (node === start) break;
      }
      if (!found.length) return;
      found.reverse();
      const kinds = found.map((n) => this.kind(n));
      const lens = found.map((n, i) => (kinds[i] === TEXT ? n.length : 1));
      let at = this.lo - lens.reduce((x, y) => x + y, 0);
      this.lo = at;
      const starts = lens.map((len) => {
        const s = at;
        at += len;
        return s;
      });
      found.forEach((n, i) => this.startOf.set(n, starts[i]));
      this.nodes = found.concat(this.nodes);
      this.kinds = kinds.concat(this.kinds);
      this.starts = starts.concat(this.starts);
      this.lens = lens.concat(this.lens);
      this.cache = new Array(found.length).fill(null).concat(this.cache);
    }

    // The entry holding character i (bias 1), or the one ending at i
    // (bias -1).
    entryAt(i, bias) {
      let lo = 0;
      let hi = this.size - 1;
      while (lo < hi) {
        const m = (lo + hi + 1) >> 1;
        if (bias > 0 ? this.starts[m] <= i : this.starts[m] < i) lo = m;
        else hi = m - 1;
      }
      return lo;
    }

    // The number of a boundary point. With `strict`, null for a point outside
    // the index, so a click there doesn't count as inside a selection.
    toIndex(node, offset, strict) {
      if (!node || !this.size) return null;
      const s = this.startOf.get(node);
      if (s !== undefined && node.nodeType === Node.TEXT_NODE) return s + Math.min(Math.max(offset, 0), node.length);
      try {
        probe.setStart(node, offset);
        probe.collapse(true);
        // The first entry at or after the point.
        let lo = 0;
        let hi = this.size;
        while (lo < hi) {
          const m = (lo + hi) >> 1;
          if (probe.comparePoint(this.nodes[m], 0) < 0) lo = m + 1;
          else hi = m;
        }
        if (strict) {
          if (lo === 0 && probe.comparePoint(this.nodes[0], 0) > 0) return null;
          const tail = this.nodes[this.size - 1];
          if (lo === this.size && probe.comparePoint(tail, endOffset(tail)) < 0) return null;
        }
        return lo < this.size ? this.starts[lo] : this.hi;
      } catch {
        // A point in another tree (a shadow root), or a detached node.
        return null;
      }
    }

    // Whether a mutation could have changed what's in the index.
    touchedBy(record) {
      const t = record.target;
      if (record.type === 'characterData') return this.startOf.has(t) || this.span.intersectsNode(t);
      try {
        if (!this.span.intersectsNode(t)) return false;
        for (const n of record.addedNodes) {
          if (!isOurs(n) && this.span.intersectsNode(n)) return true;
        }
        if (!record.removedNodes.length || [...record.removedNodes].every(isOurs)) return false;
        // Removed nodes are gone; where they were is next to their old
        // siblings.
        const next = record.nextSibling;
        const prev = record.previousSibling;
        if (next) return this.span.comparePoint(next, 0) === 0;
        if (prev) return this.span.comparePoint(prev, endOffset(prev)) === 0;
        return this.span.comparePoint(t, 0) === 0;
      } catch {
        return true;
      }
    }
  }

  function endOffset(node) {
    return node.nodeType === Node.TEXT_NODE ? node.length : node.childNodes.length;
  }

  // Whether point a comes before point b.
  function pointBefore(aNode, aOff, bNode, bOff) {
    try {
      probe.setStart(aNode, aOff);
      probe.collapse(true);
      return probe.comparePoint(bNode, bOff) > 0;
    } catch {
      return false;
    }
  }

  // The first node the walker shows (an element or text) at or after n, in
  // document order, n's own children included.
  function shown(n) {
    while (n && n.nodeType !== Node.ELEMENT_NODE && n.nodeType !== Node.TEXT_NODE) n = n.firstChild || after(n);
    return n;
  }

  // The node that follows n and everything inside it.
  function after(n) {
    for (; n; n = n.parentNode) if (n.nextSibling) return n.nextSibling;
    return null;
  }

  // The first node at or after a boundary point.
  function nodeAt(node, offset) {
    if (node.nodeType === Node.TEXT_NODE) return node;
    if (node.nodeType === Node.DOCUMENT_NODE) return shown(document.documentElement);
    return shown(node.childNodes[offset] || after(node));
  }

  // Where a forward walk stops for a boundary point: after the text node it's
  // in, or before the first node past it.
  function stopAt(node, offset) {
    if (node.nodeType === Node.TEXT_NODE) return { after: node };
    if (node.nodeType === Node.DOCUMENT_NODE) return { before: null };
    return { before: shown(node.childNodes[offset] || after(node)) };
  }

  function hasShadowText(el) {
    let v = shadowTexts.get(el);
    if (v === undefined) {
      const root = shadowOf(el);
      v = !!root && someText(root);
      shadowTexts.set(el, v);
    }
    return v;
  }

  function someText(root) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) {
      if (!SKIP_TEXT.has(n.parentNode.localName) && /\S/.test(n.data)) return true;
    }
    return false;
  }

  function shadowOf(el) {
    try {
      if (ext && ext.dom && ext.dom.openOrClosedShadowRoot) return ext.dom.openOrClosedShadowRoot(el);
    } catch {
      // Fall through to the open root.
    }
    return el.shadowRoot;
  }

  // ---------- reading the page ----------

  function parentOf(el) {
    return el.parentElement || (el.parentNode && el.parentNode.host) || null;
  }

  function elementOf(node) {
    return node && (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement);
  }

  // Any CSS color as [r, g, b, a], by painting a pixel with it. Computed
  // colors can be in any color space (oklch, color(display-p3 …)).
  let pixel = null;
  const colors = new Map();
  function rgba(css) {
    let v = colors.get(css);
    if (v) return v;
    if (!pixel) {
      const c = document.createElement('canvas');
      c.width = c.height = 1;
      pixel = c.getContext('2d', { willReadFrequently: true });
    }
    pixel.clearRect(0, 0, 1, 1);
    pixel.fillStyle = '#000';
    pixel.fillStyle = css;
    pixel.fillRect(0, 0, 1, 1);
    const d = pixel.getImageData(0, 0, 1, 1).data;
    v = [d[0], d[1], d[2], d[3] / 255];
    colors.set(css, v);
    return v;
  }

  function luminance([r, g, b]) {
    const lin = (c) => {
      c /= 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  }

  // What's under the page when nothing paints a background: the root's or
  // body's background, else Chrome's canvas, which is dark for pages that ask
  // for a dark color scheme.
  let rootInfo = null;
  function root() {
    if (rootInfo && rootInfo.g === gen) return rootInfo;
    const html = document.documentElement;
    let bg = rgba(getComputedStyle(html).backgroundColor);
    if (bg[3] < 0.5 && document.body) bg = rgba(getComputedStyle(document.body).backgroundColor);
    if (bg[3] < 0.5) bg = /dark/.test(getComputedStyle(html).colorScheme) && matchMedia('(prefers-color-scheme: dark)').matches ? [18, 18, 18, 1] : [255, 255, 255, 1];
    rootInfo = { g: gen, s: sgen, pinned: false, pos: 'static', block: true, top: false, sc: false, level: 0, flex: false, opaque: true, bg, clip: null };
    return rootInfo;
  }

  // Everything drawing needs to know about the element text sits in, cached
  // until the layout generation changes (and, for fixed or sticky elements,
  // until the page scrolls):
  // - shown, selectable: whether Chrome would highlight its text at all
  // - level, top: the page's stacking order the text sits at, so its bars go
  //   just above it and stay under the page's own headers and menus
  // - dark: whether its text is lighter than what's under it, which picks how
  //   the bars blend (see layerFor)
  // - clip: the box its scrolling and clipping ancestors show, in document
  //   coordinates
  function info(el) {
    let v = infos.get(el);
    if (v && v.g === gen && (!v.pinned || v.s === sgen)) return v;
    const up = parentOf(el);
    const p = up ? info(up) : root();
    const cs = getComputedStyle(el);
    const pos = cs.position;
    const pinned = p.pinned || pos === 'fixed' || pos === 'sticky';
    // z-index applies to positioned elements, and to flex and grid items
    // whether they're positioned or not (Amazon's search box is one, at
    // z-index 198 with everything around it).
    const z = cs.zIndex !== 'auto' && (pos !== 'static' || p.flex);
    // Roughly: does it start a stacking context of its own.
    const sc = z || pos === 'fixed' || pos === 'sticky'
      || cs.opacity !== '1' || cs.transform !== 'none' || cs.filter !== 'none'
      || cs.isolation === 'isolate' || cs.mixBlendMode !== 'normal';
    let top = p.top;
    if (!top) {
      try {
        top = el.matches(':modal, :popover-open');
      } catch {
        // Older Chrome without these.
      }
    }
    const own = rgba(cs.backgroundColor);
    const bg = own[3] >= 0.5 ? own : p.bg;
    const fg = luminance(rgba(cs.color));
    const under = luminance(bg);
    // Text much lighter than its background means a dark page. When they're
    // close, the background is probably an image, so go by the text alone.
    const dark = Math.abs(fg - under) > 0.2 ? fg > under : fg > 0.45;

    let clip = clipAbove(pos, up, p);
    const html = document.documentElement;
    if (el !== html && el !== document.body && cs.display !== 'inline' && cs.display !== 'contents'
        && (cs.overflowX !== 'visible' || cs.overflowY !== 'visible')) {
      const r = el.getBoundingClientRect();
      const l = r.left + el.clientLeft + scrollX;
      const t = r.top + el.clientTop + scrollY;
      const box = { l, t, r: l + el.clientWidth, b: t + el.clientHeight };
      clip = clip ? intersect(clip, box) : box;
    }

    v = {
      g: gen,
      s: sgen,
      pinned,
      pos,
      block: pos !== 'static' || cs.transform !== 'none',
      top,
      sc: p.sc || sc,
      level: p.sc ? p.level : z ? parseInt(cs.zIndex, 10) || 0 : 0,
      // Whether its children are flex or grid items (see z).
      flex: cs.display === 'contents' ? p.flex : /flex|grid/.test(cs.display),
      opaque: p.opaque && cs.opacity !== '0',
      shown: p.opaque && cs.opacity !== '0' && cs.visibility === 'visible',
      // Chrome ignores user-select: none in text you can edit. Claude's
      // Code tab sets it on everything, its message box included.
      selectable: cs.userSelect !== 'none' || el.isContentEditable,
      bg,
      dark,
      clip,
    };
    infos.set(el, v);
    return v;
  }

  // The box an element's scrolling and clipping ancestors show, in document
  // coordinates (null for all of it). pos is its position, up its parent and
  // p the parent's info().
  function clipAbove(pos, up, p) {
    if (pos === 'fixed') return null;
    if (pos !== 'absolute') return p.clip;
    // Only its containing block and what's above that clip it.
    let q = up;
    while (q && !info(q).block) q = parentOf(q);
    return q ? info(q).clip : null;
  }

  function intersect(a, b) {
    return { l: Math.max(a.l, b.l), t: Math.max(a.t, b.t), r: Math.min(a.r, b.r), b: Math.min(a.b, b.b) };
  }

  // The page's own ::selection background for el, to draw with (null for
  // Chrome's default). Our rule hides it, so reading it means switching the
  // rule off for a moment, which restyles the whole page. So it's read only
  // for the element a selection starts in, once per element, and only when
  // a ::selection rule of the page could reach it.
  function pageColor(el) {
    let v = selColors.get(el);
    if (v !== undefined) return v;
    const rules = selectionRules();
    if (rules && !rules.some((s) => reaches(s, el))) {
      v = null;
    } else {
      const was = hideOn;
      if (was) sheetDisabled(true);
      const fieldWas = marked.has(el);
      if (fieldWas) el.removeAttribute(FIELD_ATTR);
      const bg = getComputedStyle(el, '::selection').backgroundColor;
      if (was) sheetDisabled(false);
      if (fieldWas) el.setAttribute(FIELD_ATTR, '');
      v = rgba(bg)[3] > 0.02 ? bg : null;
    }
    selColors.set(el, v);
    return v;
  }

  // Whether a rule for `selector`::selection styles el's selection: it
  // matches el or, since the style is inherited, an element around it.
  function reaches(selector, el) {
    try {
      return !!el.closest(selector);
    } catch {
      return true;
    }
  }

  // The page's ::selection rules, each as a selector for the elements whose
  // selection it styles. Null when a stylesheet can't be read (one from
  // another origin), since it could have some. Read again when the page's
  // stylesheets change.
  let selRules = null;
  let selRulesKey = null;
  function selectionRules() {
    const sheets = [...document.styleSheets, ...document.adoptedStyleSheets].filter((s) => s !== hideSheet && s !== fieldSheet);
    let key = '';
    for (const s of sheets) {
      try {
        key += `${s.cssRules.length},`;
      } catch {
        key += 'x,';
      }
    }
    if (key === selRulesKey) return selRules;
    selRulesKey = key;
    const out = [];
    const walk = (rules) => {
      for (const r of rules) {
        const text = r.selectorText;
        if (text && text.includes('::selection')) {
          // A nested rule's selector depends on its parent's: assume it
          // reaches everything.
          if (r.parentRule && r.parentRule.selectorText) out.push('*');
          else for (const part of splitList(text)) if (part.includes('::selection')) out.push(part.replace(/::selection/g, '').replace(/(^|[\s>+~])$/, '$1*'));
        }
        if (r.cssRules) walk(r.cssRules);
      }
    };
    try {
      for (const s of sheets) walk(s.cssRules);
      selRules = out;
    } catch {
      selRules = null;
    }
    return selRules;
  }

  // A selector list's selectors, split on its top-level commas.
  function splitList(text) {
    const parts = [];
    let depth = 0;
    let from = 0;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '(' || c === '[') depth++;
      else if (c === ')' || c === ']') depth--;
      else if (c === ',' && !depth) {
        parts.push(text.slice(from, i).trim());
        from = i + 1;
      }
    }
    parts.push(text.slice(from).trim());
    return parts;
  }

  // Whether the page recolors selected text in el, which an overlay can't do,
  // so Chrome keeps drawing those selections. Our rule leaves the color alone,
  // so this needs no restyle.
  // Only a page's own ::selection rule counts. The browser's styles can give
  // a ::selection text color of their own (Brave greys a <ul>'s), which made
  // every selection across list items look recolored.
  function recolors(el) {
    let v = recolored.get(el);
    if (v === undefined) {
      const rules = selectionRules();
      v = rules && !rules.some((s) => reaches(s, el))
        ? false
        : !sameColor(getComputedStyle(el, '::selection').color, getComputedStyle(el).color);
      recolored.set(el, v);
    }
    return v;
  }

  // Near enough that recoloring one to the other changes nothing you'd see:
  // white text turned pure white, as Claude's desktop app does on Windows.
  function sameColor(x, y) {
    if (x === y) return true;
    const a = rgba(x);
    const b = rgba(y);
    return Math.max(...[0, 1, 2].map((i) => Math.abs(a[i] - b[i]))) < 40 && Math.abs(a[3] - b[3]) < 0.25;
  }

  // ---------- where Chrome keeps the highlight ----------

  function deepActive() {
    let el = document.activeElement;
    for (;;) {
      const r = el && shadowOf(el);
      const inner = r && r.activeElement;
      if (!inner) return el;
      el = inner;
    }
  }

  // Focus is in a field you type in. Sliders, checkboxes and buttons don't
  // count: clicking one leaves the page's selection where it was.
  function textControl() {
    const el = deepActive();
    return !!el && (el.localName === 'textarea' || (el.localName === 'input' && !NOT_TEXT.test(el.type)));
  }

  // Whether a selection around this element is Chrome's to draw.
  function nativeAt(node) {
    return !!nativeReason(node);
  }

  // Why it is, in words for the console (see tell()), or '' when it isn't.
  function nativeReason(node) {
    const el = elementOf(node);
    if (!el) return '';
    if (el.getRootNode() !== document) return 'the text is inside a shadow root';
    if (CONTROLS.has(el.localName)) return 'it is in a text field';
    if (el.closest(EDITORS)) return 'it is in a code editor that draws its own selection';
    if (recolors(el)) return 'the page changes the color of selected text there, which an overlay can\'t do';
    return '';
  }

  // Says once per reason, in the pasted build only, that a selection was
  // left to Chrome. The extension stays quiet: its console is every site's.
  const told = new Set();
  function tell(why) {
    if (!IN_PAGE || told.has(why)) return;
    told.add(why);
    console.info(`Smooth Selection: Chrome draws this selection because ${why}.`);
  }

  // ---------- the hiding rule ----------

  // A stylesheet for the page holding css: a <style>, or a constructed sheet
  // when the page's CSP forbids inline styles (when this runs as a page
  // script, not in the extension's world) and leaves the <style> empty. A
  // constructed sheet isn't inline, so it still applies.
  function makeSheet(css) {
    let style = document.createElement('style');
    style.textContent = css;
    document.documentElement.append(style);
    let sheet = style.sheet;
    if (!sheet || !sheet.cssRules.length) {
      style.remove();
      style = null;
      sheet = new CSSStyleSheet();
      sheet.replaceSync(css);
      document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    }
    return { style, sheet };
  }

  function ensureSheet() {
    if (hideSheet) return;
    ({ style: hideStyle, sheet: hideSheet } = makeSheet(HIDE_CSS));
    hideSheet.disabled = true;
  }

  function sheetDisabled(off) {
    if (hideSheet) hideSheet.disabled = off;
  }

  // Our bars and Chrome's highlight are never both up for the same text, and
  // a selection is never left with neither. The rule is on unless the
  // selection is Chrome's to draw (a text field, say). Nothing's highlighted
  // while nothing's selected, so it stays on then, and a new selection starts
  // out hidden rather than flashing Chrome's highlight for a frame.
  function setHide(on) {
    if (on === hideOn) return;
    ensureSheet();
    if (hideStyle && !hideStyle.isConnected) document.documentElement.append(hideStyle);
    hideOn = on;
    sheetDisabled(!on);
  }

  // Puts FIELD_ATTR on exactly the fields in `fields`, which hides Chrome's
  // highlight in them and nowhere else. The page's own ::selection rules
  // can't reach into a shadow root, and neither can ours, so a field in one
  // gets the rule in its shadow root.
  function markFields(fields) {
    for (const el of marked) {
      if (fields.has(el)) continue;
      el.removeAttribute(FIELD_ATTR);
      marked.delete(el);
    }
    for (const el of fields) {
      if (!fieldSheet) ({ style: fieldStyle, sheet: fieldSheet } = makeSheet(FIELD_CSS));
      if (fieldStyle && !fieldStyle.isConnected) document.documentElement.append(fieldStyle);
      const root = el.getRootNode();
      if (root !== document) {
        if (!shadowFieldSheet) {
          shadowFieldSheet = new CSSStyleSheet();
          shadowFieldSheet.replaceSync(FIELD_CSS);
        }
        // Checked every time: a component that re-renders can set its
        // stylesheets again and drop this one.
        if (!root.adoptedStyleSheets.includes(shadowFieldSheet)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, shadowFieldSheet];
      }
      if (!el.hasAttribute(FIELD_ATTR)) el.setAttribute(FIELD_ATTR, '');
      marked.add(el);
    }
  }

  // ---------- overlay ----------

  // One layer per stacking level and blend mode. A layer sits at the level of
  // the text it highlights, last in the document, so it's drawn just above
  // that text and below anything the page puts above it (a sticky header).
  // Text in a modal dialog or popover gets a layer in the top layer.
  //
  // The bars are drawn over the text and blend with it, like Chrome's
  // highlight under it: multiply on light pages, where white turns the
  // highlight color and dark text stays dark, and screen on dark ones, where
  // black turns the highlight color and light text stays light.
  function layerFor(level, top, dark) {
    const key = `${top ? 'top' : level}|${dark ? 'screen' : 'multiply'}`;
    let layer = layers.get(key);
    if (!layer) {
      const host = document.createElement('smooth-selection-layer');
      host.style.cssText = `${HOST_CSS};z-index:${top ? 0 : level}!important;mix-blend-mode:${dark ? 'screen' : 'multiply'}!important`;
      if (top) host.setAttribute('popover', 'manual');
      const shadow = host.attachShadow({ mode: 'closed' });
      shadow.adoptedStyleSheets = [barSheet];
      layer = { key, host, shadow, top, bars: [], used: 0, shown: false };
      layers.set(key, layer);
    }
    if (!layer.host.isConnected) {
      document.documentElement.append(layer.host);
      layer.shown = false;
    }
    return layer;
  }

  // Top-layer order is "most recently shown wins", so a layer in the top
  // layer is shown again whenever it starts being used, to land above the
  // dialog that's there now.
  function raise(layer) {
    if (!layer.top || layer.shown) return;
    layer.shown = true;
    try {
      if (layer.host.matches(':popover-open')) layer.host.hidePopover();
      layer.host.showPopover();
    } catch {
      // No popover support; plain z-index it is.
    }
  }

  function isOurs(node) {
    return node === hideStyle || node === fieldStyle || node.localName === 'smooth-selection-layer'
      || node.localName === 'smooth-selection-mirror' || node.localName === 'smooth-selection-menu';
  }

  // Inside a page's own painted selection (PAINTED), which redraws as the
  // selection changes and moves no text.
  function inPainted(node) {
    const el = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
    return !!el && !!el.closest(PAINTED);
  }

  function paint(groups) {
    const origin = new Map();
    for (const g of groups) {
      const layer = layerFor(g.level, g.top, g.dark);
      raise(layer);
      let o = origin.get(layer);
      if (!o) {
        const r = layer.host.getBoundingClientRect();
        o = { x: r.left + scrollX, y: r.top + scrollY };
        origin.set(layer, o);
      }
      for (const L of g.lines) {
        let bar = layer.bars[layer.used];
        if (!bar) {
          bar = document.createElement('div');
          bar.className = 'bar';
          layer.shadow.append(bar);
          layer.bars.push(bar);
        }
        layer.used++;
        const key = `${L.l - o.x},${L.t - o.y},${L.r - L.l},${L.b - L.t},${g.color}`;
        if (bar.key === key) continue;
        bar.key = key;
        const s = bar.style;
        s.display = '';
        s.transform = `translate(${L.l - o.x}px,${L.t - o.y}px)`;
        s.width = `${L.r - L.l}px`;
        s.height = `${L.b - L.t}px`;
        s.background = g.color;
      }
    }
    for (const layer of layers.values()) {
      for (let i = layer.used; i < layer.bars.length; i++) {
        const bar = layer.bars[i];
        if (bar.key === '') continue;
        bar.key = '';
        bar.style.display = 'none';
      }
      if (!layer.used) layer.shown = false;
      layer.used = 0;
    }
  }

  // ---------- measuring ----------

  function overBudget() {
    if (!budgetOut && (++measured & 15) === 0 && performance.now() > budgetEnd) budgetOut = true;
    return budgetOut;
  }

  // Characters [x, y) of entry k, as rects in document coordinates, pushed
  // onto out as l, t, r, b.
  function measure(k, x, y, out) {
    const node = index.nodes[k];
    const kind = index.kinds[k];
    const sx = scrollX;
    const sy = scrollY;
    const push = (r) => {
      if (r.width > 0.5 && r.height > 0.5) out.push(r.left + sx, r.top + sy, r.right + sx, r.bottom + sy);
    };
    if (kind === TEXT) {
      const s = index.starts[k];
      try {
        mr.setStart(node, x - s);
        mr.setEnd(node, y - s);
      } catch {
        // The text changed and the observer hasn't said so yet.
        index.dirty = true;
        return;
      }
      for (const r of mr.getClientRects()) push(r);
    } else if (kind === OBJECT) {
      for (const r of node.getClientRects()) push(r);
    } else {
      shadowRects(shadowOf(node), push);
    }
  }

  // All the text a shadow tree shows, nested shadow trees included. Slotted
  // text belongs to the page's own DOM and is measured there.
  function shadowRects(rootNode, push) {
    if (!rootNode) return;
    const w = document.createTreeWalker(rootNode, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n; (n = w.nextNode());) {
      if (n.nodeType === Node.TEXT_NODE) {
        const p = n.parentElement;
        if (!p || SKIP_TEXT.has(p.localName) || !/\S/.test(n.data)) continue;
        const inf = info(p);
        if (!inf.shown || !inf.selectable) continue;
        mr.selectNodeContents(n);
        for (const r of mr.getClientRects()) push(r);
      } else if (n.localName.includes('-') || n.shadowRoot) {
        shadowRects(shadowOf(n), push);
      }
    }
  }

  // Entry k measured whole, cached for the layout generation. Null when this
  // frame's measuring budget is spent, unless `force`.
  function fullRects(k, force) {
    let c = index.cache[k];
    if (c && c.g === gen && (!c.pinned || c.s === sgen)) return c;
    if (!force && overBudget()) return null;
    const r = [];
    const s = index.starts[k];
    measure(k, s, s + index.lens[k], r);
    c = { g: gen, s: sgen, pinned: info(ownerOf(k)).pinned, r };
    index.cache[k] = c;
    return c;
  }

  // The element whose styles apply to entry k.
  function ownerOf(k) {
    const node = index.nodes[k];
    return index.kinds[k] === TEXT ? node.parentElement || node.parentNode.host : node;
  }

  // ---------- text fields ----------

  // Why a selection in this focused field is Chrome's to draw, in words for
  // the console (see tell()), or '' when it isn't.
  function fieldReason(el) {
    if (el.localName === 'input' && el.type === 'password') return 'it is in a password field';
    // Email, number and date fields don't say where their selection is.
    if (el.selectionStart == null) return `it is in a field of type "${el.type}", which doesn't say where its selection is`;
    if ((getComputedStyle(el).getPropertyValue('-webkit-text-security') || 'none') !== 'none') return 'the field hides what is typed in it';
    if (el.closest(EDITORS)) return 'it is in a code editor that draws its own selection';
    if (recolors(el)) return 'the page changes the color of selected text there, which an overlay can\'t do';
    return '';
  }

  // The focused field when its selection is one this script draws.
  function drawnField() {
    const el = textControl() ? deepActive() : null;
    return el && !fieldReason(el) ? el : null;
  }

  // A segment whose field's text has changed (or that has left the page):
  // its numbers count characters that have moved.
  function staleField(s) {
    return !s.field.isConnected || s.field.value !== s.value;
  }

  function ensureMirror() {
    if (!mirrorHost) {
      mirrorHost = document.createElement('smooth-selection-mirror');
      mirrorHost.style.cssText = `${HOST_CSS};visibility:hidden!important`;
      const shadow = mirrorHost.attachShadow({ mode: 'closed' });
      mirrorEl = document.createElement('div');
      mirrorText = document.createTextNode('');
      mirrorEl.append(mirrorText);
      shadow.append(mirrorEl);
    }
    if (!mirrorHost.isConnected) document.documentElement.append(mirrorHost);
  }

  function num(v) {
    return parseFloat(v) || 0;
  }

  // Chrome keeps every space and newline in a textarea whatever its
  // white-space says; only whether it wraps carries over. The mirror is a
  // plain div, so it gets the preserving value with the same wrapping.
  function textareaWhiteSpace(cs) {
    const ws = cs.getPropertyValue('white-space');
    const wrap = cs.getPropertyValue('text-wrap-mode') || (ws === 'nowrap' || ws === 'pre' ? 'nowrap' : 'wrap');
    if (wrap === 'nowrap') return 'pre';
    return ws === 'break-spaces' || cs.getPropertyValue('white-space-collapse') === 'break-spaces' ? 'break-spaces' : 'pre-wrap';
  }

  // Lays `value` out in the mirror the way the field lays out its text, and
  // returns how mirror coordinates map to document ones (x0, y0 and the
  // scale), and the box the field shows its text in (clip). The field's own
  // scroll position goes straight in: it isn't eased, like a scrolling
  // panel's. Null when the field isn't laid out to measure.
  function fieldLayout(el, value) {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || !el.offsetWidth || !el.offsetHeight || !/^horizontal/.test(cs.writingMode)) return null;
    const box = el.getBoundingClientRect();
    // Transforms around the field scale it.
    const sx = box.width / el.offsetWidth;
    const sy = box.height / el.offsetHeight;
    const isInput = el.localName === 'input';
    // The padding box. Newer Chrome answers clientLeft and clientWidth on an
    // <input> for its inner editor (the part that scrolls sideways), so an
    // input's comes from its borders, which is the same on every version.
    let cl = el.clientLeft;
    let ct = el.clientTop;
    let cw = el.clientWidth;
    let ch = el.clientHeight;
    if (isInput) {
      cl = num(cs.borderLeftWidth);
      ct = num(cs.borderTopWidth);
      cw = Math.max(0, el.offsetWidth - cl - num(cs.borderRightWidth));
      ch = Math.max(0, el.offsetHeight - ct - num(cs.borderBottomWidth));
    }
    const pl = num(cs.paddingLeft);
    const pr = num(cs.paddingRight);
    const pt = num(cs.paddingTop);
    const pb = num(cs.paddingBottom);
    ensureMirror();
    let css = 'all:initial;display:block;position:absolute;left:0;top:0;visibility:hidden;'
      + 'pointer-events:none;box-sizing:content-box;margin:0;padding:0;border:0;height:auto;';
    for (const p of MIRROR_PROPS) {
      const v = cs.getPropertyValue(p);
      if (v) css += `${p}:${v};`;
    }
    css += `white-space:${isInput ? 'pre' : textareaWhiteSpace(cs)};width:${Math.max(0, cw - pl - pr)}px;`;
    if (css !== mirrorCss) {
      mirrorCss = css;
      mirrorEl.style.cssText = css;
    }
    if (mirrorText.data !== value) mirrorText.data = value;
    const m = mirrorEl.getBoundingClientRect();
    // An input's one line sits in the middle of its content box.
    const dy = isInput ? pt + (ch - pt - pb - m.height) / 2 : pt;
    const left = box.left + scrollX;
    const top = box.top + scrollY;
    // Chrome cuts an input's text off at its content box sideways, and a
    // textarea's at its padding box (scrollbars left out).
    let clip = {
      l: left + sx * (cl + (isInput ? pl : 0)),
      t: top + sy * ct,
      r: left + sx * (cl + cw - (isInput ? pr : 0)),
      b: top + sy * (ct + ch),
    };
    const up = parentOf(el);
    const above = clipAbove(cs.position, up, up ? info(up) : root());
    if (above) clip = intersect(clip, above);
    return {
      ml: m.left,
      mt: m.top,
      x0: left + sx * (cl + pl - el.scrollLeft),
      y0: top + sy * (ct + dy - el.scrollTop),
      sx,
      sy,
      clip,
      // Where the field is, for probe().
      at: `${box.left},${box.top},${box.width},${box.height},${el.scrollLeft},${el.scrollTop},${scrollX},${scrollY}`,
    };
  }

  // Characters [x, y) of the text last laid out in the mirror, as rects in
  // document coordinates, pushed onto out as l, t, r, b.
  function fieldRects(F, x, y, out) {
    const n = mirrorText.length;
    fr.setStart(mirrorText, Math.min(Math.max(x, 0), n));
    fr.setEnd(mirrorText, Math.min(Math.max(y, 0), n));
    for (const r of fr.getClientRects()) {
      if (r.width > 0.5 && r.height > 0.5) {
        out.push(F.x0 + F.sx * (r.left - F.ml), F.y0 + F.sy * (r.top - F.mt), F.x0 + F.sx * (r.right - F.ml), F.y0 + F.sy * (r.bottom - F.mt));
      }
    }
  }

  // The segments in text fields, into groups as collect() makes them. Then
  // Chrome's highlight is hidden in each field whose text was measured, and
  // in the focused field (if its selection is one this draws), so a new
  // selection there doesn't flash Chrome's highlight before the first frame.
  function collectFields(groups) {
    const shown = new Set();
    const ch = [];
    const r = [];
    for (const seg of segs) {
      const el = seg.field;
      if (!el || staleField(seg)) continue;
      const inf = info(el);
      const F = inf.shown ? fieldLayout(el, seg.value) : null;
      if (!F) continue;
      shown.add(el);
      seg.at = F.at;
      const ia = Math.floor(seg.a + 1e-6);
      const ib = Math.ceil(seg.b - 1e-6);
      if (seg.b - seg.a < 0.01 || ib <= ia) continue;
      r.length = 0;
      fieldRects(F, ia, ib, r);
      const m = (x, y, out) => fieldRects(F, x, y, out);
      if (seg.a - ia > 0.01) trimStart(m, ia, seg.a - ia, r, ch);
      if (ib - seg.b > 0.01) trimEnd(m, ib, ib - seg.b, r, ch);
      const color = colorOf(seg);
      const key = `${inf.top ? 't' : inf.level}|${inf.dark}|${color}`;
      let g = groups.get(key);
      for (let i = 0; i < r.length; i += 4) {
        const l = Math.max(r[i], F.clip.l);
        const t = Math.max(r[i + 1], F.clip.t);
        const rr = Math.min(r[i + 2], F.clip.r);
        const b = Math.min(r[i + 3], F.clip.b);
        if (rr - l < 0.5 || b - t < 0.5) continue;
        if (!g) {
          g = { level: inf.level, top: inf.top, dark: inf.dark, color, rects: [] };
          groups.set(key, g);
        }
        g.rects.push(l, t, rr, b);
      }
    }
    const focus = isOn() ? drawnField() : null;
    if (focus && !shown.has(focus) && info(focus).shown && fieldLayout(focus, focus.value)) shown.add(focus);
    if (!shown.size && mirrorText && mirrorText.data) mirrorText.data = ''; // no field's text kept around
    markFields(shown);
  }

  // Works out where the segments in a focused field are headed, from its
  // selection as it is now (see update()).
  function updateField(el, snap) {
    // Text that changed under a segment can't glide: its numbers now count
    // other characters. Those go at once.
    const n = segs.length;
    segs = segs.filter((s) => !s.field || !staleField(s));
    if (segs.length !== n) kick();
    // Segments in other fields wind back.
    collapse(null, (s) => s.field && s.field !== el);
    const why = fieldReason(el);
    if (why) {
      tell(why);
      collapse(null, (s) => s.field === el);
      return;
    }
    const from = el.selectionStart;
    const to = el.selectionEnd;
    if (from === to) {
      collapse(from, (s) => s.field === el);
      return;
    }
    let seg = segs.find((s) => s.field === el && !s.dying && s.a <= to && s.b >= from)
      || segs.find((s) => s.field === el && s.b > s.a && s.a <= to && s.b >= from);
    // The end the selection was started from. While the mouse is still
    // dragging, Chrome says the direction is "none": keep the end the drag
    // started from.
    const dir = el.selectionDirection;
    let anchor = dir === 'backward' ? to : from;
    if (dir === 'none' && seg && !seg.dying && (seg.anchor === from || seg.anchor === to)) anchor = seg.anchor;
    if (!seg) {
      seg = { field: el, value: el.value, a: anchor, b: anchor, va: 0, vb: 0 };
      segs.push(seg);
    }
    Object.assign(seg, { anchor, dying: false, own: pageColor(el) });
    aim(seg, from, to);
    if (snap) Object.assign(seg, { a: from, b: to, va: 0, vb: 0 });
    for (const s of segs) {
      if (s === seg || s.dying || s.field !== el) continue;
      const p = Math.min(Math.max(anchor, s.a), s.b);
      aim(s, p, p);
      s.dying = true;
    }
    kick();
  }

  // ---------- drawing ----------

  // The rects of every segment, grouped by layer and color, for what's on
  // screen or near it: a screen above and below, so scrolling doesn't reveal
  // unhighlighted text before the next frame. Measuring starts in the middle
  // of the screen and works outwards. Text on screen is always measured; the
  // rest only within the frame's budget, so a big selection fills in what's
  // off screen over the next few frames. Returns whether anything was left
  // unmeasured.
  function collect(groups) {
    const vh = innerHeight;
    const top = scrollY - vh;
    const bottom = scrollY + 2 * vh;
    const viewTop = scrollY;
    const viewBottom = scrollY + vh;
    let incomplete = false;
    let seen = null;
    let off = 0; // see the walk below
    sample = [];
    const tmp = [];
    const ch = [];
    if (center == null || center < index.lo || center > index.hi) center = middleOfScreen();

    for (const seg of segs) {
      if (seg.field || seg.b - seg.a < 0.01) continue;
      const ia = Math.floor(seg.a + 1e-6);
      const ib = Math.ceil(seg.b - 1e-6);
      if (ib <= ia) continue;
      const ka = index.entryAt(ia, 1);
      const kb = index.entryAt(ib, -1);
      const mid = center != null ? center : seg.anchor;
      const color = colorOf(seg);
      const k0 = Math.min(Math.max(index.entryAt(mid, 1), ka), kb);

      const visit = (k, force) => {
        const s = index.starts[k];
        const e = s + index.lens[k];
        const x = Math.max(s, ia);
        const y = Math.min(e, ib);
        let r;
        if (x > s || y < e) {
          tmp.length = 0;
          measure(k, x, y, tmp);
          r = tmp;
        } else {
          const c = fullRects(k, force);
          if (!c) {
            incomplete = true;
            return;
          }
          r = c.r;
        }
        let near = false;
        let shownHere = false;
        for (let i = 0; i < r.length; i += 4) {
          if (r[i + 3] >= top && r[i + 1] <= bottom) near = true;
          if (r[i + 3] > viewTop && r[i + 1] < viewBottom) shownHere = true;
        }
        off = shownHere ? 0 : off + 1;
        if (!near) return;
        const inf = info(ownerOf(k));
        if (!inf.shown || !inf.selectable) return;
        // Ends partway through a character: part of its width.
        if (index.kinds[k] === TEXT && (k === ka || k === kb)) {
          r = r.slice();
          const m = (x, y, out) => measure(k, x, y, out);
          if (k === ka && seg.a - ia > 0.01) trimStart(m, ia, seg.a - ia, r, ch);
          if (k === kb && ib - seg.b > 0.01) trimEnd(m, ib, ib - seg.b, r, ch);
        }
        const key = `${inf.top ? 't' : inf.level}|${inf.dark}|${color}`;
        let g = groups.get(key);
        for (let i = 0; i < r.length; i += 4) {
          let l = r[i];
          let t = r[i + 1];
          let rr = r[i + 2];
          let b = r[i + 3];
          if (b < top || t > bottom) continue;
          if (inf.clip) {
            l = Math.max(l, inf.clip.l);
            t = Math.max(t, inf.clip.t);
            rr = Math.min(rr, inf.clip.r);
            b = Math.min(b, inf.clip.b);
            if (rr - l < 0.5 || b - t < 0.5) continue;
          }
          if (!g) {
            g = { level: inf.level, top: inf.top, dark: inf.dark, color, rects: [] };
            groups.set(key, g);
          }
          g.rects.push(l, t, rr, b);
          if (b > viewTop && t < viewBottom) {
            if (seen == null) seen = s;
            if (sample.length < 3 && x === s && y === e) sample.push({ node: index.nodes[k], k, l: r[0], t: r[1] });
          }
        }
      };

      // Going each way, measure regardless of the budget until a few
      // entries in a row aren't on screen (one alone may be text parked off
      // screen for screen readers).
      let upOff = 0;
      let downOff = 0;
      for (let up = k0, down = k0 - 1; up <= kb || down >= ka;) {
        if (up <= kb) {
          off = upOff;
          visit(up++, upOff < 3);
          upOff = off;
        }
        if (down >= ka) {
          off = downOff;
          visit(down--, downOff < 3);
          downOff = off;
        }
      }
    }
    // Next time, start from text that was on screen. If none was, from
    // what's in the middle of the screen then.
    center = seen;
    return incomplete;
  }

  // The character position nearest the middle of the screen, clamped to the
  // index.
  function middleOfScreen() {
    const p = pointFrom(innerWidth / 2, innerHeight / 2);
    return p ? index.toIndex(p.node, p.offset) : null;
  }

  // The rect holding character i starts `f` of a character later. m(x, y,
  // out) measures characters [x, y) the way r was measured.
  function trimStart(m, i, f, r, ch) {
    ch.length = 0;
    m(i, i + 1, ch);
    if (!ch.length) return;
    const [cl, ct, cr] = ch;
    const w = cr - cl;
    for (let j = 0; j < r.length; j += 4) {
      if (r[j + 3] <= ct || r[j + 1] >= ch[3]) continue;
      if (Math.abs(r[j] - cl) < 0.5) r[j] = Math.min(r[j + 2], cl + f * w);
      else if (Math.abs(r[j + 2] - cr) < 0.5) r[j + 2] = Math.max(r[j], cr - f * w); // right to left
      return;
    }
  }

  // The rect holding character i - 1 ends `f` of a character sooner.
  function trimEnd(m, i, f, r, ch) {
    ch.length = 0;
    m(i - 1, i, ch);
    if (!ch.length) return;
    const [cl, ct, cr] = ch;
    const w = cr - cl;
    for (let j = r.length - 4; j >= 0; j -= 4) {
      if (r[j + 3] <= ct || r[j + 1] >= ch[3]) continue;
      if (Math.abs(r[j + 2] - cr) < 0.5) r[j + 2] = Math.max(r[j], cr - f * w);
      else if (Math.abs(r[j] - cl) < 0.5) r[j] = Math.min(r[j + 2], cl + f * w); // right to left
      return;
    }
  }

  // One bar per line: rects whose middles share a line and that sit close
  // together merge. Then the small gap between a line and the one under it is
  // split between them, so a paragraph reads as one shape. Paragraph spacing
  // is wider and stays.
  function toLines(rects) {
    const items = [];
    for (let i = 0; i < rects.length; i += 4) items.push({ l: rects[i], t: rects[i + 1], r: rects[i + 2], b: rects[i + 3] });
    items.sort((p, q) => p.t - q.t || p.l - q.l);
    const lines = [];
    const open = [];
    for (const it of items) {
      const mid = (it.t + it.b) / 2;
      let into = null;
      for (let i = open.length - 1; i >= 0; i--) {
        const L = open[i];
        if (L.b < it.t - 1) {
          open.splice(i, 1);
          continue;
        }
        const near = 0.6 * Math.min(it.b - it.t, L.b - L.t) + 2;
        if (mid > L.t && mid < L.b && it.l - L.r < near && L.l - it.r < near) {
          into = L;
          break;
        }
      }
      if (into) {
        into.l = Math.min(into.l, it.l);
        into.r = Math.max(into.r, it.r);
        into.t = Math.min(into.t, it.t);
        into.b = Math.max(into.b, it.b);
      } else {
        const L = { ...it };
        open.push(L);
        lines.push(L);
      }
    }
    lines.sort((p, q) => p.t - q.t);
    for (let i = 0; i < lines.length; i++) {
      const A = lines[i];
      for (let j = i + 1; j < lines.length; j++) {
        const B = lines[j];
        const room = 0.7 * Math.min(A.b - A.t, B.b - B.t);
        if (B.t > A.b + room) break;
        if (B.t < A.b - 1 || B.l >= A.r || B.r <= A.l) continue;
        if (B.t > A.b) A.b = B.t = (A.b + B.t) / 2;
        break;
      }
    }
    // Device pixels, so a resting highlight's edges are crisp.
    const dpr = devicePixelRatio || 1;
    const snap = (v) => Math.round(v * dpr) / dpr;
    for (const L of lines) {
      L.l = snap(L.l);
      L.t = snap(L.t);
      L.r = snap(L.r);
      L.b = snap(L.b);
    }
    return lines.filter((L) => L.r > L.l && L.b > L.t);
  }

  function draw() {
    const groups = new Map();
    let incomplete = false;
    if (index && segs.some((s) => !s.field)) {
      // Bring layout up to date first, so a pending restyle doesn't eat the
      // measuring budget.
      document.documentElement.getBoundingClientRect();
      budgetEnd = performance.now() + BUDGET;
      budgetOut = false;
      measured = 0;
      incomplete = collect(groups);
    }
    collectFields(groups);
    const list = [...groups.values()];
    for (const g of list) g.lines = toLines(g.rects);
    paint(list);
    return incomplete;
  }

  // ---------- frame loop ----------

  function kick() {
    if (!rafId && !paused) {
      last = performance.now();
      rafId = requestAnimationFrame(frame);
    }
  }

  function frame(now) {
    rafId = 0;
    try {
      if (index && index.dirty) {
        // The text under the selection changed. Start over from the
        // selection as it is now, with nothing in flight.
        dropIndex();
        update(true);
      } else if (segs.some((s) => s.field && !s.dying && staleField(s))) {
        // The same, in a text field.
        update(true);
      }
      const dt = Math.min(0.05, Math.max(0, (now - last) / 1000));
      last = now;
      const dur = settings.duration / 1000;
      let moving = false;
      for (const s of segs) {
        if (glide(s, 'a', dur, dt)) moving = true;
        if (glide(s, 'b', dur, dt)) moving = true;
      }
      segs = segs.filter((s) => !(s.dying && s.b - s.a < 0.01) && !(s.field && staleField(s)));
      const incomplete = draw();
      if (index && !segs.some((s) => !s.field)) dropIndex();
      // In rainbow mode the color keeps turning while anything is drawn.
      if ((moving || incomplete || cycling()) && !paused) rafId = requestAnimationFrame(frame);
      else scheduleProbe();
    } catch (err) {
      clearAll();
      if (TEST) throw err;
    }
  }

  // Moves end p ('a' or 'b') of a segment toward its target over dt seconds.
  // Every easing arrives in about `duration` and retargets mid-flight without
  // a kink, the same curves as Smooth Caret's caret:
  // - ease-out: exponential approach; starts fast, settles gently.
  // - ease-in-out: critically damped spring; keeps its velocity across
  //   retargets, so it speeds up and slows down smoothly.
  // - spring: underdamped spring that overshoots a little.
  // - linear: constant speed, set from the gap when the target moves.
  // The springs use their exact solutions, so they're stable at any frame
  // rate. Returns whether the end is still moving.
  function glide(s, p, dur, dt) {
    const t = s[`t${p}`];
    const vk = `v${p}`;
    const x0 = s[p] - t;
    const v0 = s[vk] || 0;
    if (!x0 && !v0) return false;
    if (!(dur > 0)) {
      s[p] = t;
      s[vk] = 0;
      return false;
    }
    const w = 4.74 / dur; // a critically damped spring is ~95% there at t = 4.74/w
    let x1;
    let v1 = 0;
    const mode = settings.easing;
    if (mode === 'linear') {
      const speed = s[`l${p}`] || Math.abs(x0) / dur;
      x1 = x0 - Math.sign(x0) * Math.min(Math.abs(x0), speed * dt);
    } else if (mode === 'ease-in-out') {
      const e = Math.exp(-w * dt);
      x1 = (x0 + (v0 + w * x0) * dt) * e;
      v1 = (v0 - w * (v0 + w * x0) * dt) * e;
    } else if (mode === 'spring') {
      const z = 0.7; // ~5% overshoot
      const wd = w * Math.sqrt(1 - z * z);
      const e = Math.exp(-z * w * dt);
      const b = (v0 + z * w * x0) / wd;
      const c = Math.cos(wd * dt);
      const sn = Math.sin(wd * dt);
      x1 = e * (x0 * c + b * sn);
      v1 = e * (v0 * c - (x0 * wd + z * w * b) * sn);
    } else {
      x1 = x0 * Math.exp((-3 / dur) * dt); // ~95% there at `duration`
    }
    if (Math.abs(x1) < 0.01 && Math.abs(v1) < 0.5) {
      x1 = 0;
      v1 = 0;
    }
    s[p] = t + x1;
    s[vk] = v1;
    return x1 !== 0 || v1 !== 0;
  }

  // Points a segment's ends at new targets. Linear easing covers what's left
  // of the gap in `duration` from when the target moves, so its speed is set
  // here (and on a replay, `restart`).
  function aim(s, ta, tb, restart) {
    const dur = settings.duration / 1000;
    if (restart || ta !== s.ta) s.la = dur > 0 ? Math.abs(ta - s.a) / dur : 0;
    if (restart || tb !== s.tb) s.lb = dur > 0 ? Math.abs(tb - s.b) / dur : 0;
    s.ta = ta;
    s.tb = tb;
  }

  // What a segment is drawn in: the custom color (turning, in rainbow mode),
  // or the page's own selection color for where it started, or Chrome's. A
  // color Chrome can't read falls back to Chrome's, so the selection never
  // goes invisible.
  function colorOf(seg) {
    if (settings.colorMode === 'custom' && typeof settings.color === 'string' && CSS.supports('color', settings.color)) {
      return settings.rainbow ? rainbowColor() : settings.color;
    }
    return seg.own || 'Highlight';
  }

  function cycling() {
    return settings.colorMode === 'custom' && settings.rainbow && segs.length > 0;
  }

  // Keeps the saved color's saturation, brightness and opacity and turns its
  // hue with the wall clock. Smooth Caret and the popup use the same formula,
  // so they all show the same color at the same moment.
  let rainbowBase = null;
  let parseCtx = null;
  function rainbowColor() {
    if (!rainbowBase) rainbowBase = toHsva(settings.color);
    const { h, s, v, a } = rainbowBase;
    const hue = (((h + (Date.now() / 1000) * (settings.rainbowSpeed / 10)) % 1) + 1) % 1;
    const f = (n) => {
      const k = (n + hue * 6) % 6;
      return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255);
    };
    return `rgba(${f(5)}, ${f(3)}, ${f(1)}, ${a})`;
  }

  function toHsva(css) {
    // Canvas normalizes any CSS color to #rrggbb or rgba(r, g, b, a).
    parseCtx ||= document.createElement('canvas').getContext('2d');
    parseCtx.fillStyle = '#000';
    parseCtx.fillStyle = css;
    const c = parseCtx.fillStyle;
    const [r, g, b, a = 1] = c[0] === '#'
      ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255)
      : c.match(/[\d.]+/g).map((n, i) => (i < 3 ? n / 255 : +n));
    const max = Math.max(r, g, b);
    const d = max - Math.min(r, g, b);
    let h = 0;
    if (d) h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return { h: h / 6, s: max ? d / max : 0, v: max, a };
  }

  // Layout can change with no event to go by (a hover style, a transition, an
  // image above loading in). While a highlight is up and still, a few of the
  // drawn entries are measured again now and then, and everything is redrawn
  // if they've moved.
  function scheduleProbe() {
    clearTimeout(probeTimer);
    probeTimer = 0;
    if ((!sample.length && !segs.some((s) => s.field)) || paused) return;
    probeTimer = setTimeout(() => {
      probeTimer = 0;
      if (rafId) return;
      // A field that moved or scrolled with no event to say so.
      for (const s of segs) {
        if (!s.field || !s.at) continue;
        const F = fieldLayout(s.field, s.value);
        if (!F || F.at !== s.at) {
          invalidate();
          return;
        }
      }
      for (const p of sample) {
        if (!index) break;
        if (index.nodes[p.k] !== p.node) continue;
        const r = [];
        measure(p.k, index.starts[p.k], index.starts[p.k] + index.lens[p.k], r);
        if (!r.length || Math.abs(r[0] - p.l) > 0.5 || Math.abs(r[1] - p.t) > 0.5) {
          invalidate();
          return;
        }
      }
      scheduleProbe();
    }, 500);
  }

  function invalidate() {
    gen++;
    if (segs.length) kick();
  }

  // ---------- selection ----------

  // Where the pointer last went down, as a text position. Clicking inside a
  // selection in text that isn't editable makes Chrome drop the selection
  // with no caret at all, so this is how a click there is found.
  function clickPoint() {
    if (!lastDown || performance.now() - lastDown.t > 1000) return null;
    return pointFrom(lastDown.x, lastDown.y);
  }

  function pointFrom(x, y) {
    if (document.caretPositionFromPoint) {
      const p = document.caretPositionFromPoint(x, y);
      return p && { node: p.offsetNode, offset: p.offset };
    }
    const r = document.caretRangeFromPoint && document.caretRangeFromPoint(x, y);
    return r && { node: r.startContainer, offset: r.startOffset };
  }

  function ensureIndex() {
    if (index && !index.dirty) return;
    dropIndex();
    index = new TextIndex();
    observe(true);
    // Nothing was watching the page while there was no index (a theme
    // switch, say), so what's cached about it may be stale.
    gen++;
  }

  function dropIndex() {
    index = null;
    segs = segs.filter((s) => s.field);
    center = null;
    sample = [];
    observe(false);
  }

  // Works out where every segment is headed, from the selection as it is now.
  // `snap` puts them there at once, with no glide.
  function update(snap) {
    if (!isOn()) {
      clearAll();
      return;
    }
    const sel = getSelection();
    if (textControl()) {
      // Focus is in a field you type in. The page's selection is a caret
      // there, and the field keeps a selection of its own, which
      // updateField() draws, or leaves to Chrome. The rule for the page's
      // text is off: a field it reaches gets Chrome's highlight back, so
      // only FIELD_ATTR hides it.
      collapse(null);
      setHide(false);
      updateField(deepActive(), snap);
      return;
    }
    // Focus left the field: its highlight winds back.
    collapse(null, (s) => s.field);
    if (!sel || !sel.rangeCount || sel.isCollapsed) {
      // Nothing selected. A caret, or a click inside the highlight (see
      // clickPoint()), inside a segment makes both its ends close in on that
      // point. Anywhere else, the segment winds back to where it was started.
      const p = !sel || !sel.rangeCount ? clickPoint() : { node: sel.focusNode, offset: sel.focusOffset };
      collapse(p && index ? index.toIndex(p.node, p.offset, true) : null);
      setHide(true);
      return;
    }
    const range = sel.getRangeAt(0);
    const why = nativeReason(sel.anchorNode) || nativeReason(sel.focusNode) || nativeReason(range.commonAncestorContainer);
    if (why) {
      tell(why);
      collapse(null);
      setHide(false);
      return;
    }
    if (!index || index.dirty) {
      // A stale index means the text changed under the highlight: start over,
      // with nothing in flight.
      if (index) snap = true;
      ensureIndex();
    }
    index.cover(range.startContainer, range.startOffset, range.endContainer, range.endOffset);
    const from = index.toIndex(range.startContainer, range.startOffset);
    const to = index.toIndex(range.endContainer, range.endOffset);
    if (from == null || to == null || to - from < 1) {
      // Nothing in it this can draw (an empty line, say).
      collapse(null);
      setHide(false);
      return;
    }
    // The end the selection was started from, which it winds back to.
    const at = index.toIndex(sel.anchorNode, sel.anchorOffset);
    const anchor = at != null && Math.abs(at - to) < Math.abs(at - from) ? to : from;
    const own = pageColor(elementOf(sel.anchorNode));

    // Reuse a segment that touches the new selection, so it turns into it
    // without sweeping over text that's in neither.
    let seg = segs.find((s) => !s.field && !s.dying && s.a <= to && s.b >= from)
      || segs.find((s) => !s.field && s.b > s.a && s.a <= to && s.b >= from);
    if (!seg) {
      seg = { a: anchor, b: anchor, va: 0, vb: 0 };
      segs.push(seg);
    }
    Object.assign(seg, { anchor, dying: false, own });
    aim(seg, from, to);
    if (snap) {
      Object.assign(seg, { a: from, b: to, va: 0, vb: 0 });
    }
    for (const s of segs) {
      if (s === seg || s.dying || s.field) continue;
      // Shrink toward the new selection.
      const p = Math.min(Math.max(anchor, s.a), s.b);
      aim(s, p, p);
      s.dying = true;
    }
    setHide(true);
    kick();
  }

  // Plays the live highlight again from where it was started.
  function replay() {
    for (const s of segs) {
      if (s.dying) continue;
      Object.assign(s, { a: s.anchor, b: s.anchor, va: 0, vb: 0 });
      aim(s, s.ta, s.tb, true);
    }
    kick();
  }

  // Ends the segments `which` picks (those in the page's text, unless told
  // otherwise). A point c inside one makes both its ends close in on it;
  // otherwise it winds back to where it was started.
  function collapse(c, which = (s) => !s.field) {
    for (const s of segs) {
      if (s.dying || !which(s)) continue;
      const p = c != null && c >= s.a && c <= s.b ? c : s.anchor;
      aim(s, p, p);
      s.dying = true;
    }
    if (segs.length) kick();
  }

  // ---------- keeping up with the page ----------

  // While there's an index, DOM changes inside it make it stale (rebuilt on
  // the next frame), and any other change may move text (cached rects go).
  function observe(on) {
    if (!on) {
      if (observer) observer.disconnect();
      return;
    }
    if (!observer) {
      observer = new MutationObserver((records) => {
        if (!index) return;
        let moved = false;
        for (const r of records) {
          // A class or style change on the selected text or around it. Pages
          // that animate other elements this way would otherwise redraw every
          // frame; changes elsewhere that move the text are caught by probe().
          if (inPainted(r.target) || r.attributeName === FIELD_ATTR) continue;
          if (r.type === 'attributes') {
            if (!moved && index.span.intersectsNode(r.target)) moved = true;
            continue;
          }
          if (r.type === 'childList' && [...r.addedNodes, ...r.removedNodes].every((n) => isOurs(n) || inPainted(n))) continue;
          moved = true;
          if (!index.dirty && index.touchedBy(r)) index.dirty = true;
        }
        if (moved) invalidate();
      });
    }
    observer.observe(document, { childList: true, subtree: true, characterData: true, attributes: true });
  }

  function clearAll() {
    segs = [];
    dropIndex();
    paint([]);
    markFields(new Set());
    if (mirrorText) mirrorText.data = '';
    setHide(false);
    clearTimeout(probeTimer);
    probeTimer = 0;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }

  // ---------- settings ----------

  function googleEditor() {
    try {
      const loc = window.top.location;
      return loc.hostname === 'docs.google.com' && /^\/(document|spreadsheets|presentation|drawings)\//.test(loc.pathname);
    } catch {
      return false;
    }
  }

  function topHostname() {
    try {
      return window.top.location.hostname;
    } catch {
      // Cross-origin frame: the top origin is still readable here.
      const ao = location.ancestorOrigins;
      if (ao && ao.length) {
        try {
          return new URL(ao[ao.length - 1]).hostname;
        } catch {
          // Opaque origin.
        }
      }
      return location.hostname;
    }
  }

  function isOn() {
    return settings.enabled && !(settings.disabledSites || []).includes(site) && !GOOGLE_EDITOR;
  }

  function applySettings() {
    rainbowBase = null;
    setRadius(Math.min(Math.max(+settings.radius || 0, 0), 50));
    if (!isOn()) clearAll();
    // A color change shows on the next frame; motion changes apply to the
    // next move.
    else if (segs.length) kick();
    else update(true);
  }

  function loadSettings() {
    try {
      ext.storage.local.get(DEFAULTS, (s) => {
        settings = { ...DEFAULTS, ...s };
        applySettings();
      });
      ext.storage.onChanged.addListener((changes, area) => {
        if (area !== 'local') return;
        for (const [key, { newValue }] of Object.entries(changes)) settings[key] = newValue ?? DEFAULTS[key];
        applySettings();
      });
    } catch {
      // No extension context (the extension was reloaded under us). Defaults.
      applySettings();
    }
  }

  // ---------- wiring ----------

  document.addEventListener('selectionchange', () => update(false));
  // Decide before a drag paints anything: Chrome's highlight in fields,
  // editors and on pages that recolor selected text, ours everywhere else.
  addEventListener('pointerdown', (e) => {
    lastDown = { x: e.clientX, y: e.clientY, t: performance.now() };
    if (isOn() && !segs.some((s) => !s.dying && !s.field)) setHide(!nativeAt(e.composedPath()[0]));
  }, true);
  addEventListener('focusin', () => {
    if (!isOn() || !textControl()) return;
    setHide(false);
    // Hide Chrome's highlight in the field before a selection there paints
    // (see collectFields).
    kick();
  }, true);
  // A field losing focus keeps its selection and says nothing, but Chrome
  // stops drawing it, so its highlight winds back. Focus has moved on once
  // this task is over.
  addEventListener('focusout', () => {
    if (segs.some((s) => s.field && !s.dying)) setTimeout(() => update(false));
  }, true);
  addEventListener('scroll', (e) => {
    if (!segs.length) return;
    // The page scrolling only moves fixed and sticky text; anything else
    // scrolling moves the text inside it.
    if (e.target === document || e.target === document.documentElement) {
      sgen++;
      center = null;
    } else {
      gen++;
    }
    kick();
  }, { capture: true, passive: true });
  addEventListener('resize', invalidate);
  // An image above the selection loading in, a transition or animation ending.
  addEventListener('load', () => segs.length && invalidate(), true);
  addEventListener('transitionend', () => segs.length && invalidate(), true);
  addEventListener('animationend', () => segs.length && invalidate(), true);
  if (document.fonts) document.fonts.addEventListener('loadingdone', () => segs.length && invalidate());
  loadSettings();
  if (GOOGLE_EDITOR) tell('Google Docs draws its documents and selections on a canvas');
  if (IN_PAGE) ext.inPage.replay = replay;

  // In the extension's popup, popup.js sends changes straight here so the
  // try-it text follows each control without waiting on storage. Only
  // listened for on extension pages (and dev/popup.html), so web pages can't
  // send it.
  if (location.protocol === 'chrome-extension:' || TEST) {
    addEventListener('smoothselection:preview', (e) => {
      Object.assign(settings, e.detail);
      applySettings();
    });
    // The popup plays the highlight again from where it was started, to show
    // a new glide or easing.
    addEventListener('smoothselection:replay', replay);
  }

  if (TEST) {
    globalThis.__smoothSelectionDebug = {
      // Runs one frame now, for tests where rAF is slow or paused.
      tick(now = performance.now()) {
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
        frame(now);
      },
      // Puts every segment where it's headed and draws that.
      settle() {
        for (const s of segs) {
          Object.assign(s, { a: s.ta, b: s.tb, va: 0, vb: 0 });
        }
        this.tick(last + 16);
      },
      pause(on) {
        paused = on;
        if (rafId) cancelAnimationFrame(rafId);
        rafId = 0;
        if (!on) kick();
      },
      update(snap) {
        update(snap);
      },
      // The drawn bars in viewport coordinates, with their layer's blend.
      bars() {
        const out = [];
        for (const layer of layers.values()) {
          for (const bar of layer.bars) {
            if (bar.style.display === 'none') continue;
            const r = bar.getBoundingClientRect();
            out.push({ l: r.left, t: r.top, r: r.right, b: r.bottom, blend: layer.host.style.mixBlendMode, z: layer.host.style.zIndex, top: layer.top, color: bar.style.background, radius: getComputedStyle(bar).borderTopLeftRadius });
          }
        }
        return out;
      },
      state() {
        return {
          hide: hideOn,
          segs: segs.map((s) => ({ ...s, field: s.field && (s.field.id || s.field.localName) })),
          index: index && { size: index.size, lo: index.lo, hi: index.hi, dirty: index.dirty },
          gen,
          sgen,
        };
      },
      set(s) {
        Object.assign(settings, s);
        applySettings();
      },
      // The index's entries: text (or tag), whether still in the page, and
      // how many rects they had when last measured.
      entries() {
        if (!index) return [];
        return index.nodes.map((n, k) => ({
          k,
          start: index.starts[k],
          text: n.nodeType === Node.TEXT_NODE ? n.data.slice(0, 24) : `<${n.localName}>`,
          connected: n.isConnected,
          rects: index.cache[k] ? index.cache[k].r.length / 4 : null,
        }));
      },
      // The fields Chrome's highlight is hidden in.
      marked() {
        return [...marked].map((el) => el.id || el.localName);
      },
      invalidate,
      replay,
    };
  }
})();
