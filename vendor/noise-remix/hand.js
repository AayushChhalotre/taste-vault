/* hand.js v0.2: the humanizing layer for HTML decks, reports, case studies and carousels.

   The idea: a perfect gradient, line or circle reads as computed. Sprinkle seeded noise on the
   *surface* and it reads as made. The *structure* (grid, type, data) stays exact.
   Content stays fixed; intensity + seed decide the hand (same idea as LinkedIn Studio's Remix).

   Mark any element; nothing else in the page needs to change:
     <span data-hand="underline" data-strokes="2">feel safe</span>     hand underline, 1–3 strokes
     <span data-hand="circle">22 hrs</span>                            loose loop around it
     <span data-hand="highlight">the one line</span>                   marker swipe behind the text
     <span data-hand="scribble">Option C</span>                        crossed out (a visible cut)
     <span data-hand="strike">₹40k</span>                              single strike-through
     <span data-hand="edit" data-with="fewer, right">more</span>       visible edit: strike + handwritten fix
     <div  data-hand="box">…</div>     <div data-hand="bracket" data-side="left">…</div>
     <span data-hand="note" data-to="#id" data-place="auto">why</span> handwritten note + arrow to #id
     <i    data-hand="arrow" data-from="#a" data-to="#b"></i>          free-flowing arrow
     <section data-grain="3">…</section>                               grain over a gradient or surface
     <img data-tilt data-tape="2">   <div data-ink="2" class="stamp">   <h1 data-misreg="1">

   Intensity 0–4 (0 = computed, 2 = hand, 4 = loud). Resolution order:
     mark's data-intensity / data-grain / data-tilt value  >  closest ancestor [data-noise]
     >  ?noise= in the URL  >  <html data-noise>  >  2
   An explicit data-intensity or data-seed means "locked". ?vary=<selector> unlocks marks inside it,
   so a renderer can try levels and seeds on one element without touching the rest of the slide.
   Seeds: data-seed  >  hash(global seed, kind, text, nth time that kind+text appears). Not document order,
   so adding a mark elsewhere never redraws the others. Global seed: ?seed= or <html data-hand-seed>.

   API: Hand.apply({root}), Hand.remix(), Hand.audit({root}), Hand.lock(root), Hand.marks(root), Hand.keys(root), Hand.config.
   root scopes a redraw to one part of the page (a tool's canvas, a print copy) and leaves the rest alone.
   Every mark has a key: kind|first 60 chars of its text|nth time that pair appears in the scope. Tools that
   rebuild their DOM from JSON store locks by key and re-apply them after each render (see noise-remix.js).
   Elements inside [data-hand-ignore] are skipped unless that container is the scope itself.
   Fires a 'hand:applied' event on document after every apply.
   Add ?hand-panel=1 to the URL for a small panel: noise slider, Remix, Lock, Audit, Download.
   For tools, load noise-remix.js instead: the full dock (noise, Remix, Lock, pen, grain, variants, audit).
*/
(function (global) {
  'use strict';
  const doc = global.document;
  const VERSION = '0.3.0';

  /* ---------- seeded randomness ---------- */
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hash(s) { let h = 2166136261 >>> 0; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  const uni = (r, a, b) => a + (b - a) * r();
  const sym = (r, m) => (r() * 2 - 1) * m;
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  function smooth1D(r, knots) {   // smooth value noise on [0,1] -> [-1,1]
    const v = []; for (let i = 0; i <= knots; i++) v.push(r() * 2 - 1);
    return t => { const x = clamp(t, 0, 0.99999) * knots, i = Math.floor(x), f = x - i, s = f * f * (3 - 2 * f); return v[i] + (v[i + 1] - v[i]) * s; };
  }

  /* ---------- the ladder: 0 = computed, 4 = loud hand ----------
     tilt: line angle (deg) | bow: sag (fraction of length) | wob: wobble (× stroke width) | over: overshoot
     taper/press: pen pressure | spiral: loop opening | slant: marker chisel angle | jit: position jitter (px)
     grainA: overlay grain (mid-tones, gradients) | grainB: grain centred on the surface colour (flat paper) | rough: edge displacement (px) | speck: missing-ink threshold | obj: object tilt (deg)
     mis: misregistration offset (px) */
  const LEVELS = [
    { tilt: 0,   bow: 0,     wob: 0,    over: 0,    taper: 0,    press: 0,    spiral: 0,     slant: 0,  jit: 0,   grainA: 0,    grainB: 0,     rough: 0,   speck: 0.84, obj: 0,   mis: 0 },
    { tilt: 0.8, bow: 0.012, wob: 0.45, over: 0.03, taper: 0.08, press: 0.10, spiral: 0.025, slant: 7,  jit: 0.7, grainA: 0.08, grainB: 0.035, rough: 1.2, speck: 0.80, obj: 0.5, mis: 0.5 },
    { tilt: 1.6, bow: 0.025, wob: 0.9,  over: 0.06, taper: 0.12, press: 0.20, spiral: 0.045, slant: 12, jit: 1.4, grainA: 0.14, grainB: 0.065, rough: 2.4, speck: 0.75, obj: 1.0, mis: 1.0 },
    { tilt: 2.6, bow: 0.040, wob: 1.5,  over: 0.10, taper: 0.16, press: 0.30, spiral: 0.07,  slant: 17, jit: 2.2, grainA: 0.22, grainB: 0.10,  rough: 4.0, speck: 0.70, obj: 1.6, mis: 1.6 },
    { tilt: 3.8, bow: 0.060, wob: 2.4,  over: 0.15, taper: 0.20, press: 0.42, spiral: 0.10,  slant: 23, jit: 3.2, grainA: 0.32, grainB: 0.15,  rough: 6.5, speck: 0.64, obj: 2.4, mis: 2.4 },
  ];
  function ladder(level) {
    const i = clamp(+level || 0, 0, 4), a = Math.floor(i), b = Math.min(4, a + 1), f = i - a, A = LEVELS[a], B = LEVELS[b], o = { level: i };
    for (const k in A) o[k] = A[k] + (B[k] - A[k]) * f;
    o.v = Math.min(1, i / 3);          // variability factor for jitters that should vanish at 0
    return o;
  }

  /* ---------- config ---------- */
  const qs = new URLSearchParams((global.location && global.location.search) || '');
  const num = (x, d) => (x === null || x === undefined || x === '' || isNaN(+x)) ? d : +x;
  const html = doc.documentElement;
  const CFG = {
    noise: num(qs.get('noise'), num(html.getAttribute('data-noise'), 2)),
    seed: num(qs.get('seed'), num(html.getAttribute('data-hand-seed'), 1)),
    vary: qs.get('vary') || null,
    panel: qs.get('hand-panel') === '1',
    auto: !html.hasAttribute('data-hand-manual'),
    root: null,          // element or selector: where apply/audit/lock look by default (null = whole page)
    motion: qs.get('hand-motion') || html.getAttribute('data-hand-motion') || '',   // '' = per element (data-animate); 'off' = never animate
  };
  const media = qy => { try { return !!(global.matchMedia && global.matchMedia(qy).matches); } catch (e) { return false; } };
  const reducedMotion = () => media('(prefers-reduced-motion: reduce)');
  const moreContrast = () => media('(prefers-contrast: more)');

  function inVary(el) { if (!CFG.vary) return false; try { return !!el.closest(CFG.vary); } catch (e) { return false; } }
  function levelFor(el, own) {
    if (inVary(el)) return CFG.noise;
    if (own !== null && own !== undefined && own !== '' && !isNaN(+own)) return +own;
    const anc = el.parentElement && el.parentElement.closest('[data-noise]');
    if (anc && anc !== html) return num(anc.getAttribute('data-noise'), CFG.noise);
    return CFG.noise;
  }
  // Seeds come from (global seed, kind, text, nth occurrence of that kind+text), not from document
  // order, so adding a mark elsewhere never redraws the marks you already like.
  let SEEN = new Map();
  let SEED_CACHE = new WeakMap();
  function seedFor(el, kind) {
    if (!inVary(el) && el.hasAttribute('data-seed')) return num(el.getAttribute('data-seed'), 1) >>> 0;
    let per = SEED_CACHE.get(el); if (!per) { per = {}; SEED_CACHE.set(el, per); }
    const key = CFG.seed + '|' + (inVary(el) ? 'v' : '') + '|' + kind;
    if (per[key] !== undefined) return per[key];
    const base = kind + '|' + (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60), n = (SEEN.get(base) || 0) + 1; SEEN.set(base, n);
    return (per[key] = hash(CFG.seed + '|' + base + '|' + n + (inVary(el) ? '|vary' : '')));
  }
  function isLocked(el, attr) { return !inVary(el) && (el.hasAttribute('data-seed') || (attr && el.getAttribute(attr) !== null && el.getAttribute(attr) !== '' && !isNaN(+el.getAttribute(attr)))); }

  /* ---------- scope, keys and the record of what was drawn ---------- */
  function scopeEl(r) {
    if (r === undefined) r = CFG.root;
    if (!r) return doc;
    if (typeof r === 'string') { try { return doc.querySelector(r) || doc; } catch (e) { return doc; } }
    return r;
  }
  function inScope(el, S) {   // skip marks inside [data-hand-ignore] (a dock's variant tray) unless that container is the scope
    const ig = el.closest('[data-hand-ignore]');
    return !ig || (S !== doc && (ig === S || ig.contains(S)));
  }
  const q = (S, sel) => { const out = Array.from(S.querySelectorAll(sel)); if (S.nodeType === 1 && S.matches(sel)) out.unshift(S); return out.filter(el => inScope(el, S)); };   // the scope itself counts (a body that is the surface)
  const MARK_SEL = '[data-hand],[data-grain],[data-tilt],[data-ink],[data-rough],[data-misreg],[data-tape]';
  const textKey = el => (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  function kindsOf(el) {
    const k = [];
    if (el.hasAttribute('data-hand')) k.push(el.getAttribute('data-hand') || 'mark');
    for (const a of ['grain', 'tilt', 'ink', 'rough', 'misreg', 'tape']) if (el.hasAttribute('data-' + a)) k.push(a);
    return k;
  }
  // Keys are counted over the whole scope in document order, locked or not, so a lock never renumbers its neighbours.
  let KEYS = new WeakMap();
  function indexKeys(S) {
    const seen = new Map(), out = [];
    for (const el of q(S, MARK_SEL)) {
      const per = new Map(), text = textKey(el);
      for (const kind of kindsOf(el)) {
        const base = kind + '|' + text, n = (seen.get(base) || 0) + 1; seen.set(base, n);
        per.set(kind, base + '|' + n); out.push({ el, kind, key: base + '|' + n });
      }
      KEYS.set(el, per);
    }
    return out;
  }
  function keyOf(el, kind) { const per = KEYS.get(el); return per ? (kind ? per.get(kind) : per.values().next().value) || null : null; }
  let DRAWN = new WeakMap();
  function record(el, kind, level, seed) { let m = DRAWN.get(el); if (!m) { m = new Map(); DRAWN.set(el, m); } m.set(kind, { level, seed }); }
  function colorFor(el) {   // always a concrete colour: SVG attributes can't take var()
    const v = el.getAttribute('data-color') || getComputedStyle(el).getPropertyValue('--hand-color').trim();
    if (!v) return getComputedStyle(el).color;
    if (!/var\(|currentcolor/i.test(v)) return v;
    const probe = doc.createElement('span'); probe.style.color = v; el.appendChild(probe);
    const c = getComputedStyle(probe).color; probe.remove(); return c;
  }
  function bgLuminance(el) {   // luminance of the first opaque background up the tree (0 dark .. 1 light)
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const c = getComputedStyle(n).backgroundColor, m = c && c.match(/rgba?\(([^)]+)\)/);
      if (m) { const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); if (p.length < 4 || p[3] > 0.5) return (0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]) / 255; }
    }
    return 1;
  }

  /* ---------- style bookkeeping: everything we touch can be undone ---------- */
  const ORIG = new WeakMap(), TOUCHED = new Set();
  function setStyle(el, prop, val) {
    let o = ORIG.get(el); if (!o) { o = {}; ORIG.set(el, o); }
    if (!(prop in o)) o[prop] = el.style.getPropertyValue(prop);
    el.style.setProperty(prop, val); TOUCHED.add(el);
  }
  function restoreAll(S) {   // S = scope: restore only what's inside it (plus anything the page already removed)
    for (const el of Array.from(TOUCHED)) {
      if (S && S !== doc && el.isConnected && !S.contains(el)) continue;
      const o = ORIG.get(el);
      if (o) { for (const p in o) { if (o[p]) el.style.setProperty(p, o[p]); else el.style.removeProperty(p); } ORIG.delete(el); }
      TOUCHED.delete(el);
    }
  }
  function ensurePositioned(el) { if (getComputedStyle(el).position === 'static') setStyle(el, 'position', 'relative'); }

  /* ---------- geometry: centre lines -> pressure strokes -> filled outline ---------- */
  const SVGNS = 'http://www.w3.org/2000/svg';
  function svgEl(tag, attrs) { const e = doc.createElementNS(SVGNS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); return e; }
  const fx = n => (Math.round(n * 10) / 10).toString();

  function lineCenter(r, x0, y0, x1, y1, L, ext) {
    const len = Math.hypot(x1 - x0, y1 - y0) || 1;
    const tiltScale = clamp(260 / len, 0.35, 1);                     // long lines drift less in degrees
    const a = Math.atan2(y1 - y0, x1 - x0) + sym(r, L.tilt * tiltScale) * Math.PI / 180;
    const ux = Math.cos(a), uy = Math.sin(a), nx = -uy, ny = ux;
    const s = ext ? ext[0] : sym(r, L.over * 0.5) * len;                 // start: a little early or late
    const e = ext ? ext[1] : uni(r, 0.3, 1) * L.over * len;             // end: follow-through
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const ax = cx - ux * (len / 2 + s), ay = cy - uy * (len / 2 + s), total = len + s + e;
    const bow = sym(r, L.bow) * total, N = Math.max(10, Math.round(total / 5)), pts = [];
    for (let i = 0; i <= N; i++) { const t = i / N, b = bow * 4 * t * (1 - t); pts.push([ax + ux * total * t + nx * b, ay + uy * total * t + ny * b]); }
    return pts;
  }
  function spline(V, step) {   // Catmull-Rom through vertices
    step = step || 5; const out = [];
    for (let i = 0; i < V.length - 1; i++) {
      const p0 = V[Math.max(0, i - 1)], p1 = V[i], p2 = V[i + 1], p3 = V[Math.min(V.length - 1, i + 2)];
      const n = Math.max(2, Math.round(Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / step));
      for (let k = 0; k < n; k++) {
        const t = k / n, t2 = t * t, t3 = t2 * t;
        out.push([0, 1].map(j => 0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2 + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3)));
      }
    }
    out.push(V[V.length - 1].slice());
    return out;
  }
  function bezier(p0, p1, p2, p3, step) {
    const n = Math.max(12, Math.round((Math.hypot(p1[0] - p0[0], p1[1] - p0[1]) + Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) + Math.hypot(p3[0] - p2[0], p3[1] - p2[1])) / (step || 5))), out = [];
    for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; out.push([0, 1].map(j => u * u * u * p0[j] + 3 * u * u * t * p1[j] + 3 * u * t * t * p2[j] + t * t * t * p3[j])); }
    return out;
  }
  function strokePath(r, pts, w, L) {      // wobble along the normal, pressure + taper, then outline
    const n = pts.length; if (n < 2) return '';
    const cum = [0]; for (let i = 1; i < n; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    const total = cum[n - 1] || 1;
    const k1 = smooth1D(r, Math.max(3, Math.round(total / 110))), k2 = smooth1D(r, Math.max(5, Math.round(total / 30))), kp = smooth1D(r, 5);
    const amp = L.wob * Math.max(1, w * 0.45), P = [], W = [];
    for (let i = 0; i < n; i++) {
      const t = cum[i] / total, a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
      const off = amp * (k1(t) * 0.75 + k2(t) * 0.25);
      P.push([pts[i][0] - dy * off, pts[i][1] + dx * off]);
      let wf = 1;
      if (L.thin > 0 && i > 0 && i < n - 1) {   // ink thins where the pen turns fast (velocity), pools on straights
        const ax = pts[i][0] - pts[i - 1][0], ay = pts[i][1] - pts[i - 1][1], bx = pts[i + 1][0] - pts[i][0], by = pts[i + 1][1] - pts[i][1];
        const turn = Math.abs(Math.atan2(ax * by - ay * bx, ax * bx + ay * by));
        wf *= 1 - L.thin * Math.min(1, turn / 0.5);
      }
      if (L.taper > 0) { const tin = Math.min(1, t / L.taper), tout = Math.min(1, (1 - t) / (L.taper * 1.7)); wf = 0.3 + 0.7 * Math.sqrt(Math.max(0, Math.min(tin, tout))); }
      W.push(Math.max(0.4, w * wf * (1 + L.press * kp(t))));
    }
    return outlinePath(P, W);
  }
  function outlinePath(P, W) {
    const n = P.length, Lf = [], Rt = [], T = [];
    for (let i = 0; i < n; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(n - 1, i + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d; T.push([dx, dy]);
      const h = W[i] / 2;
      Lf.push([P[i][0] - dy * h, P[i][1] + dx * h]); Rt.push([P[i][0] + dy * h, P[i][1] - dx * h]);
    }
    const cap = (c, h, t, back) => {     // semicircle: left side -> tip -> right side (end), reversed for start
      const out = [], l = [-t[1], t[0]];
      for (let k = 1; k < 6; k++) {
        const f = Math.PI * k / 6, co = Math.cos(f), si = Math.sin(f);
        out.push(back ? [c[0] - h * (l[0] * co + t[0] * si), c[1] - h * (l[1] * co + t[1] * si)] : [c[0] + h * (l[0] * co + t[0] * si), c[1] + h * (l[1] * co + t[1] * si)]);
      }
      return out;
    };
    const Q = [...Lf, ...cap(P[n - 1], W[n - 1] / 2, T[n - 1], false), ...Rt.reverse(), ...cap(P[0], W[0] / 2, T[0], true)];
    const m = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], f = p => fx(p[0]) + ',' + fx(p[1]);
    let d = 'M' + f(m(Q[Q.length - 1], Q[0]));
    for (let i = 0; i < Q.length; i++) d += 'Q' + f(Q[i]) + ' ' + f(m(Q[i], Q[(i + 1) % Q.length]));
    return d + 'Z';
  }
  function loopCenter(r, cx, cy, rx, ry, L) {
    const turns = 1 + (L.v > 0 ? uni(r, 0.05, 0.1 + L.over * 2.2) : 0);
    const a0 = L.v > 0 ? uni(r, -2.6, -1.3) : -Math.PI / 2, dir = L.v > 0 && r() < 0.5 ? -1 : 1;
    const rot = sym(r, L.tilt * 2.5) * Math.PI / 180, k1 = smooth1D(r, 6), cr = Math.cos(rot), sr = Math.sin(rot);
    const N = Math.max(48, Math.round(Math.PI * (rx + ry) * turns / 5)), pts = [];
    for (let i = 0; i <= N; i++) {
      const t = i / N, a = a0 + dir * t * turns * Math.PI * 2, k = 1 - L.spiral + 2 * L.spiral * t + L.wob * 0.012 * k1(t);
      const x = rx * k * Math.cos(a), y = ry * k * Math.sin(a);
      pts.push([cx + x * cr - y * sr, cy + x * sr + y * cr]);
    }
    return pts;
  }

  /* ---------- placement: SVG layers that measure where they landed ---------- */
  function hostFor(el) {
    let host = el;
    if (/^(IMG|CANVAS|VIDEO|INPUT|IFRAME|PICTURE|OBJECT|TEXTAREA|SELECT)$/i.test(el.tagName) || (el instanceof SVGElement)) {
      if (!(el.parentElement && el.parentElement.classList.contains('hand-wrap'))) {
        const w = doc.createElement('span'); w.className = 'hand-wrap';
        w.style.cssText = 'display:inline-block;position:relative;line-height:0;vertical-align:' + (getComputedStyle(el).verticalAlign || 'baseline');
        el.parentNode.insertBefore(w, el); w.appendChild(el);
      }
      host = el.parentElement;
    } else if (getComputedStyle(el).overflow !== 'visible' && el.parentElement) {
      host = el.parentElement;
    }
    ensurePositioned(host);
    if (getComputedStyle(host).isolation !== 'isolate') setStyle(host, 'isolation', 'isolate');
    return host;
  }
  let CUR = null;   // layers drawn by the mark being drawn now (for motion)
  function layer(host, z, first) {
    const s = svgEl('svg', { class: 'hand-gen hand-svg', width: '10', height: '10', 'aria-hidden': 'true' });
    s.style.cssText = `position:absolute;left:0;top:0;width:10px;height:10px;overflow:visible;pointer-events:none;z-index:${z}`;
    // In an inline host (a marked phrase) the layer goes first: appended last, Chrome can give its out-of-flow placeholder
    // a line of its own at the end of editable or balanced text, which adds an empty line and moves the layout.
    if (first || getComputedStyle(host).display === 'inline') host.insertBefore(s, host.firstChild); else host.appendChild(s);
    if (CUR) CUR.push(s);
    const o = s.getBoundingClientRect(), scale = (o.width / 10) || 1;
    return { svg: s, toLocal: rc => ({ x: (rc.left - o.left) / scale, y: (rc.top - o.top) / scale, w: rc.width / scale, h: rc.height / scale }), scale };
  }
  function frameOf(el) {
    return el.closest('[data-hand-frame]') || el.closest('.slide-frame') || el.closest('.slide') || el.closest('section') || doc.body;
  }
  // The text's own line boxes (one rect per line), so marks hug the words, not the container.
  // Call before inserting any layer into the element.
  function fragments(el) {
    let rs;
    if (/^(IMG|CANVAS|VIDEO|svg)$/i.test(el.tagName)) rs = [el.getBoundingClientRect()];
    else if (getComputedStyle(el).display === 'inline') rs = Array.from(el.getClientRects());
    else { const rg = doc.createRange(); rg.selectNodeContents(el); rs = Array.from(rg.getClientRects()); }
    rs = rs.filter(x => x.width > 0.5 && x.height > 0.5);
    if (!rs.length) return [el.getBoundingClientRect()];
    const lines = [];
    for (const q of rs.sort((a, b) => a.top - b.top || a.left - b.left)) {
      const ln = lines.find(l => Math.abs(l.top - q.top) < Math.min(l.bottom - l.top, q.height) * 0.5);
      if (ln) { ln.left = Math.min(ln.left, q.left); ln.right = Math.max(ln.right, q.right); ln.top = Math.min(ln.top, q.top); ln.bottom = Math.max(ln.bottom, q.bottom); }
      else lines.push({ left: q.left, right: q.right, top: q.top, bottom: q.bottom });
    }
    return lines.map(l => ({ left: l.left, top: l.top, width: l.right - l.left, height: l.bottom - l.top }));
  }
  function addPath(svg, d, fill, opacity, extra) {
    if (!d) return null;
    const p = svgEl('path', Object.assign({ d, fill, 'fill-opacity': String(opacity == null ? 1 : opacity) }, extra || {}));
    svg.appendChild(p); return p;
  }

  /* ---------- marks ---------- */
  // data-pressure (0..2, x the ladder's pen pressure) and data-thinning (0..1, ink thins on fast turns).
  function penOf(el, L) {
    const p = num(el.getAttribute('data-pressure'), 1), t = num(el.getAttribute('data-taper'), 1);
    return Object.assign(L, { press: L.press * clamp(p, 0, 3), taper: L.taper * clamp(t, 0, 3), thin: clamp(num(el.getAttribute('data-thinning'), 0.22 * L.v), 0, 0.8) });
  }
  function markCtx(el, kind, idx) {
    const level = levelFor(el, el.getAttribute('data-intensity'));
    const seed = seedFor(el, kind, idx);
    const cs = getComputedStyle(el), fs = parseFloat(cs.fontSize) || 16;
    el.setAttribute('data-hand-last', `${kind}:${level}:${seed}`);   // read back by hand.py to lock a variant
    record(el, kind, level, seed);
    return {
      el, kind, idx, seed, level, L: penOf(el, ladder(level)), r: mulberry32(seed), fs,
      color: colorFor(el), opacity: num(el.getAttribute('data-opacity'), 1),
      w: num(el.getAttribute('data-width'), null),
      strokes: clamp(Math.round(num(el.getAttribute('data-strokes'), 1)), 1, 4),
      pad: num(el.getAttribute('data-pad'), null),
      style: el.getAttribute('data-style') || '',
    };
  }

  const MARKS = {
    underline(c) {
      const frs = fragments(c.el), host = hostFor(c.el), ly = layer(host, 1), w = c.w || clamp(c.fs * 0.075, 1.6, 9), pad = c.pad == null ? c.fs * 0.12 : c.pad;
      const off = num(c.el.getAttribute('data-offset'), 0.06);
      for (const rc of frs) {
        const R = ly.toLocal(rc), len = R.w + 2 * pad, y = R.y + R.h * (1 - off);
        if (c.style === 'zigzag' && c.strokes > 1) {      // one continuous back-and-forth stroke
          const gap = Math.max(w * 1.8, c.fs * 0.1), V = [];
          for (let k = 0; k <= c.strokes - 1; k++) {
            const left = R.x - pad + sym(c.r, c.L.jit * 3) + (k ? uni(c.r, 0, 0.05) * len * c.L.v : 0);
            const right = R.x + R.w + pad + sym(c.r, c.L.jit * 3) - (k ? uni(c.r, 0, 0.1) * len * c.L.v : 0);
            const yy = y + k * gap + sym(c.r, c.L.jit);
            if (k % 2 === 0) { V.push([left, yy]); V.push([right, yy + sym(c.r, c.L.tilt * 2)]); } else { V.push([right, yy]); V.push([left, yy + sym(c.r, c.L.tilt * 2)]); }
          }
          addPath(ly.svg, strokePath(c.r, spline(V, 4), w, c.L), c.color, c.opacity);
          continue;
        }
        for (let k = 0; k < c.strokes; k++) {
          const gap = Math.max(w * 1.7, c.fs * 0.1) * (1 + sym(c.r, 0.2 * c.L.v));
          let x0 = R.x - pad + (k ? uni(c.r, 0, 0.06) * len * c.L.v : 0) + sym(c.r, c.L.jit * 2);
          let x1 = R.x + R.w + pad - (k ? uni(c.r, 0, 0.14) * len * c.L.v : 0) + sym(c.r, c.L.jit * 2);
          const yy = y + k * gap + sym(c.r, c.L.jit);
          if (k % 2 === 1 && c.L.v > 0) [x0, x1] = [x1, x0];                       // the return stroke
          addPath(ly.svg, strokePath(c.r, lineCenter(c.r, x0, yy, x1, yy, c.L), w * (k ? uni(c.r, 0.8, 1) : 1), c.L), c.color, c.opacity);
        }
      }
    },
    circle(c) {
      const frs = fragments(c.el), host = hostFor(c.el), ly = layer(host, 1), w = c.w || clamp(c.fs * 0.07, 1.6, 7);
      const rs = frs.map(ly.toLocal);
      const union = [Math.min(...rs.map(q => q.x)), Math.min(...rs.map(q => q.y)), Math.max(...rs.map(q => q.x + q.w)), Math.max(...rs.map(q => q.y + q.h))];
      // A phrase that wraps gets one loop per line: one loop around both lines would also circle words outside the mark.
      const wrapped = rs.length > 1 && (union[2] - union[0]) * (union[3] - union[1]) > 1.6 * rs.reduce((s, q) => s + q.w * q.h, 0);
      const groups = wrapped ? rs.map(q => [q.x, q.y, q.x + q.w, q.y + q.h]) : [union];
      const padX = c.pad == null ? Math.max(8, c.fs * 0.35) : c.pad, padY = c.pad == null ? Math.max(5, c.fs * 0.18) : c.pad * 0.6;
      for (const [x0, y0, x1, y1] of groups) {
        const cx = (x0 + x1) / 2 + sym(c.r, c.L.jit * 2), cy = (y0 + y1) / 2 + sym(c.r, c.L.jit);
        const rx = (x1 - x0) / 2 + padX * (wrapped ? 0.7 : 1), ry = (y1 - y0) / 2 + padY;
        for (let k = 0; k < c.strokes; k++) {
          const g = 1 + k * 0.06 * (1 + c.L.v);
          addPath(ly.svg, strokePath(c.r, loopCenter(c.r, cx + sym(c.r, k * 3 * c.L.v), cy, rx * g, ry * g, c.L), w * (k ? 0.85 : 1), c.L), c.color, c.opacity);
        }
      }
    },
    highlight(c) {
      const frs = fragments(c.el), host = hostFor(c.el), ly = layer(host, -1, true), L = c.L, r = c.r;
      const dark = bgLuminance(c.el) < 0.4, alpha = num(c.el.getAttribute('data-opacity'), dark ? 0.4 : 0.45);
      const cover = c.el.getAttribute('data-cover') === 'full' ? [0.08, 0.96] : [0.4, 0.95];
      const id = 'hg' + c.seed.toString(36) + c.idx;
      const pool = L.press * 1.4;
      ly.svg.style.mixBlendMode = dark ? 'normal' : 'multiply';
      const defs = svgEl('defs', {}), lg = svgEl('linearGradient', { id, x1: '0', x2: '1', y1: '0', y2: '0' });
      [[0, 1 + pool], [0.06, 1], [0.94, 1], [1, 1 + pool * 1.3]].forEach(([o, k]) => lg.appendChild(svgEl('stop', { offset: String(o), 'stop-color': c.color, 'stop-opacity': String(clamp(alpha * k, 0, 1)) })));
      defs.appendChild(lg); ly.svg.appendChild(defs);
      for (const rc of frs) {
        const R = ly.toLocal(rc), pad = c.pad == null ? c.fs * 0.18 : c.pad;
        const yT = R.y + R.h * cover[0], yB = R.y + R.h * cover[1], h = yB - yT;
        const x0 = R.x - pad + sym(r, L.jit * 2), x1 = R.x + R.w + pad + sym(r, L.jit * 3);
        const s = Math.tan(L.slant * Math.PI / 180) * h, amp = L.wob * 1.1, M = Math.max(8, Math.round((x1 - x0) / 14));
        const nt = smooth1D(r, M), nb = smooth1D(r, M), rot = sym(r, L.tilt * 0.45) * Math.PI / 180, cx = (x0 + x1) / 2, cy = (yT + yB) / 2;
        const P = [];
        for (let i = 0; i <= M; i++) { const t = i / M; P.push([x0 + s / 2 + (x1 - x0) * t, yT + amp * nt(t)]); }
        for (let i = M; i >= 0; i--) { const t = i / M; P.push([x0 - s / 2 + (x1 - x0) * t, yB + amp * nb(t)]); }
        const Q = P.map(([x, y]) => [cx + (x - cx) * Math.cos(rot) - (y - cy) * Math.sin(rot), cy + (x - cx) * Math.sin(rot) + (y - cy) * Math.cos(rot)]);
        const p = svgEl('path', { d: 'M' + Q.map(q => fx(q[0]) + ',' + fx(q[1])).join('L') + 'Z', fill: `url(#${id})` });
        ly.svg.appendChild(p);
      }
    },
    strike(c) {
      const frs = fragments(c.el), host = hostFor(c.el), ly = layer(host, 2), w = c.w || clamp(c.fs * 0.07, 1.6, 7);
      for (const rc of frs) {
        const R = ly.toLocal(rc), y = R.y + R.h * 0.56, pad = c.pad == null ? c.fs * 0.08 : c.pad;
        for (let k = 0; k < c.strokes; k++) {
          const yy = y + (k - (c.strokes - 1) / 2) * w * 2.2;
          addPath(ly.svg, strokePath(c.r, lineCenter(c.r, R.x - pad, yy + sym(c.r, R.h * 0.08 * c.L.v), R.x + R.w + pad, yy - sym(c.r, R.h * 0.1 * c.L.v), c.L), w, c.L), c.color, c.opacity);
        }
      }
    },
    scribble(c) {
      const frs = fragments(c.el), host = hostFor(c.el), ly = layer(host, 2), w = c.w || clamp(c.fs * 0.06, 1.4, 6);
      const passes = Math.round(num(c.el.getAttribute('data-passes'), 3 + Math.round(c.L.v * 2)));
      for (const rc of frs) {
        const R = ly.toLocal(rc), V = [], pad = c.pad == null ? c.fs * 0.1 : c.pad;
        for (let k = 0; k <= passes; k++) {
          const t = k / passes, y = R.y + R.h * (0.24 + 0.56 * t) + sym(c.r, R.h * 0.07 * c.L.v);
          const x = k % 2 === 0 ? R.x - pad + sym(c.r, pad * c.L.v) : R.x + R.w + pad + sym(c.r, pad * c.L.v);
          V.push([x, y]);
        }
        addPath(ly.svg, strokePath(c.r, spline(V, 4), w, c.L), c.color, c.opacity);
      }
    },
    box(c) {
      const bb = c.el.getBoundingClientRect(), host = hostFor(c.el), ly = layer(host, 1), w = c.w || clamp(c.fs * 0.06, 1.4, 5);
      const R = ly.toLocal(bb), pad = c.pad == null ? Math.max(6, c.fs * 0.3) : c.pad;
      const x0 = R.x - pad, y0 = R.y - pad, x1 = R.x + R.w + pad, y1 = R.y + R.h + pad;
      const sides = [[x0, y0, x1, y0], [x1, y0, x1, y1], [x1, y1, x0, y1], [x0, y1, x0, y0]];
      for (let k = 0; k < c.strokes; k++) for (const [a, b, cc, d] of sides) {
        const len = Math.hypot(cc - a, d - b), ext = [uni(c.r, -0.2, 1) * c.L.over * 1.4 * len, uni(c.r, 0, 1) * c.L.over * 1.6 * len];
        addPath(ly.svg, strokePath(c.r, lineCenter(c.r, a + sym(c.r, c.L.jit * 2), b + sym(c.r, c.L.jit * 2), cc + sym(c.r, c.L.jit * 2), d + sym(c.r, c.L.jit * 2), Object.assign({}, c.L, { tilt: c.L.tilt * 0.5 }), ext), w, c.L), c.color, c.opacity);
      }
    },
    bracket(c) {
      const bb = c.el.getBoundingClientRect(), host = hostFor(c.el), ly = layer(host, 1), w = c.w || clamp(c.fs * 0.06, 1.4, 5);
      const R = ly.toLocal(bb), side = c.el.getAttribute('data-side') || 'left', pad = c.pad == null ? Math.max(8, c.fs * 0.4) : c.pad;
      const d = clamp(R.h * 0.08, 6, 16), xs = side === 'left' ? R.x - pad : R.x + R.w + pad, s = side === 'left' ? 1 : -1, j = () => sym(c.r, c.L.jit * 1.5);
      const V = [[xs + s * d + j(), R.y + j()], [xs + s * d * 0.35 + j(), R.y + d * 0.9], [xs + s * d * 0.35 + j(), R.y + R.h / 2 - d], [xs + j(), R.y + R.h / 2 + j()],
        [xs + s * d * 0.35 + j(), R.y + R.h / 2 + d], [xs + s * d * 0.35 + j(), R.y + R.h - d * 0.9], [xs + s * d + j(), R.y + R.h + j()]];
      addPath(ly.svg, strokePath(c.r, spline(V, 4), w, c.L), c.color, c.opacity);
    },
    crossout(c) {   // a hand X over a whole element: "not this one" (options, rejected drafts, sold out)
      const bb = c.el.getBoundingClientRect(), host = hostFor(c.el), ly = layer(host, 2), w = c.w || clamp(c.fs * 0.07, 1.6, 7);
      const R = ly.toLocal(bb), pad = c.pad == null ? Math.max(4, c.fs * 0.15) : c.pad, j = () => sym(c.r, c.L.jit * 2 + R.w * 0.02 * c.L.v);
      const x0 = R.x - pad, y0 = R.y - pad, x1 = R.x + R.w + pad, y1 = R.y + R.h + pad;
      addPath(ly.svg, strokePath(c.r, lineCenter(c.r, x0 + j(), y0 + j(), x1 + j(), y1 + j(), c.L), w, c.L), c.color, c.opacity);
      addPath(ly.svg, strokePath(c.r, lineCenter(c.r, x1 + j(), y0 + j(), x0 + j(), y1 + j(), c.L), w * uni(c.r, 0.82, 1), c.L), c.color, c.opacity);
    },
    hachure(c) {   // Rough.js-style scan-line fill behind an element: data-angle (deg), data-gap (px), data-cross="1" for crosshatch
      const bb = c.el.getBoundingClientRect(), host = hostFor(c.el), ly = layer(host, -1, true), w = c.w || clamp(c.fs * 0.045, 1, 3);
      const R = ly.toLocal(bb), pad = c.pad == null ? 0 : c.pad, gap0 = num(c.el.getAttribute('data-gap'), Math.max(5, c.fs * 0.38));
      const X0 = R.x - pad, Y0 = R.y - pad, X1 = R.x + R.w + pad, Y1 = R.y + R.h + pad, op = num(c.el.getAttribute('data-opacity'), 0.55);
      const angles = [num(c.el.getAttribute('data-angle'), -41)]; if (c.el.getAttribute('data-cross') === '1') angles.push(angles[0] + 82);
      for (const deg of angles) {
        const a = deg * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), nx = -dy, ny = dx, cx = (X0 + X1) / 2, cy = (Y0 + Y1) / 2;
        const proj = [[X0, Y0], [X1, Y0], [X0, Y1], [X1, Y1]].map(([x, y]) => (x - cx) * nx + (y - cy) * ny), lo = Math.min(...proj), hi = Math.max(...proj);
        for (let o = lo + gap0 * uni(c.r, 0.3, 0.8); o < hi; o += gap0 * (1 + sym(c.r, 0.18 * c.L.v))) {
          const px = cx + nx * o, py = cy + ny * o; let t0 = -1e9, t1 = 1e9;   // clip the line to the box (Liang-Barsky)
          for (const [p, q] of [[-dx, px - X0], [dx, X1 - px], [-dy, py - Y0], [dy, Y1 - py]]) {
            if (Math.abs(p) < 1e-9) { if (q < 0) { t0 = 1; t1 = 0; } continue; }
            const t = q / p; if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
          }
          if (t1 - t0 < gap0 * 0.6) continue;
          const sh = (t1 - t0) * 0.04 * c.L.v;
          const Lh = Object.assign({}, c.L, { over: 0 });
          addPath(ly.svg, strokePath(c.r, lineCenter(c.r, px + dx * (t0 + uni(c.r, 0, sh)), py + dy * (t0 + uni(c.r, 0, sh)), px + dx * (t1 - uni(c.r, 0, sh)), py + dy * (t1 - uni(c.r, 0, sh)), Lh), w, c.L), c.color, op);
        }
      }
    },
    check(c) { tick(c, false); },
    cross(c) { tick(c, true); },
    edit(c) {   // a visible edit: strike the draft word, write the better one above it
      MARKS.strike(Object.assign({}, c, { strokes: 1, r: mulberry32(c.seed ^ 0x51) }));
      const host = hostFor(c.el), t = doc.createElement('span');
      t.className = 'hand-gen hand-edit-text'; t.textContent = c.el.getAttribute('data-with') || '';
      t.style.cssText = `position:absolute;left:0;top:0;white-space:nowrap;pointer-events:none;color:${c.color};font-family:var(--hand-font, 'Kalam', 'Ink Free', 'Segoe Print', cursive);font-size:${fx(c.fs * num(c.el.getAttribute('data-size'), 0.8))}px;line-height:1;z-index:3`;
      host.appendChild(t);
      const o = t.getBoundingClientRect(), tr = c.el.getBoundingClientRect(), sc = (host.getBoundingClientRect().width / (host.offsetWidth || 1)) || 1;
      const L = c.L, dx = (tr.left + tr.width / 2 - o.width / 2 - o.left) / sc + sym(c.r, L.jit * 4), dy = (tr.top - o.height * 0.95 - o.top) / sc;
      t.style.left = fx(dx) + 'px'; t.style.top = fx(dy) + 'px';
      t.style.transform = `rotate(${fx(sym(c.r, 1 + L.tilt * 1.6))}deg)`;
    },
  };

  function tick(c, cross) {   // a hand tick or cross beside the element (data-side="left" | "right")
    const frs = fragments(c.el), host = hostFor(c.el), ly = layer(host, 2), R = ly.toLocal(frs[0]);
    const sz = num(c.el.getAttribute('data-size'), 0.9) * Math.min(R.h, c.fs * 1.2), w = c.w || clamp(c.fs * 0.085, 1.8, 6);
    const side = c.el.getAttribute('data-side') || 'left', gap = c.pad == null ? c.fs * 0.35 : c.pad;
    const x = side === 'left' ? R.x - gap - sz : R.x + R.w + gap, y = R.y + (R.h - sz) / 2, j = () => sym(c.r, c.L.jit * 1.2);
    if (cross) {
      addPath(ly.svg, strokePath(c.r, lineCenter(c.r, x + j(), y + j(), x + sz + j(), y + sz + j(), c.L), w, c.L), c.color, c.opacity);
      addPath(ly.svg, strokePath(c.r, lineCenter(c.r, x + sz + j(), y + j(), x + j(), y + sz + j(), c.L), w, c.L), c.color, c.opacity);
    } else {
      const V = [[x + j(), y + sz * 0.55 + j()], [x + sz * 0.36 + j(), y + sz * 0.92 + j()], [x + sz * 1.05 + j(), y - sz * 0.05 + j()]];
      addPath(ly.svg, strokePath(c.r, spline(V, 3), w, Object.assign({}, c.L, { taper: Math.max(0.12, c.L.taper) })), c.color, c.opacity);
    }
  }

  function placeNote(el, idx) {
    const place = el.getAttribute('data-place'); if (!place) return;
    const target = el.getAttribute('data-to') && safeQuery(el.getAttribute('data-to'));
    if (!target) return;
    setStyle(el, 'position', 'absolute'); setStyle(el, 'left', '0px'); setStyle(el, 'top', '0px'); setStyle(el, 'margin', '0');
    const o = el.getBoundingClientRect(), t = target.getBoundingClientRect(), frame = frameOf(el).getBoundingClientRect();
    const sc = (el.offsetParent ? el.offsetParent.getBoundingClientRect().width / (el.offsetParent.offsetWidth || 1) : 1) || 1;
    const dx = num(el.getAttribute('data-dx'), 0), dy = num(el.getAttribute('data-dy'), 0), gap = num(el.getAttribute('data-gap'), 28) * sc;
    const cand = {
      right: [t.right + gap, t.top + t.height / 2 - o.height / 2],
      left: [t.left - gap - o.width, t.top + t.height / 2 - o.height / 2],
      below: [t.left + t.width * 0.45, t.bottom + gap * 0.8],
      above: [t.left + t.width * 0.45, t.top - gap * 0.8 - o.height],
      'below-left': [t.left - o.width * 0.3, t.bottom + gap * 0.8],
      'above-left': [t.left - o.width * 0.3, t.top - gap * 0.8 - o.height],
    };
    let order = place === 'auto' ? ['right', 'below', 'above', 'left', 'below-left', 'above-left'] : [place];
    let best = cand[order[0]] || cand.right;
    if (place === 'auto') {
      const blockers = Array.from(frameOf(el).querySelectorAll('h1,h2,h3,h4,p,li,td,th,img,figure,svg:not(.hand-svg),[data-hand]'))
        .filter(b => b !== el && b !== target && !b.contains(el) && !el.contains(b) && !b.closest('.hand-gen')).map(b => b.getBoundingClientRect()).filter(b => b.width && b.height);
      for (const k of order) {
        const [x, y] = cand[k], box = { left: x, top: y, right: x + o.width, bottom: y + o.height };
        const inside = box.left >= frame.left + 8 && box.right <= frame.right - 8 && box.top >= frame.top + 8 && box.bottom <= frame.bottom - 8;
        const hit = blockers.some(b => !(box.right < b.left || box.left > b.right || box.bottom < b.top || box.top > b.bottom));
        if (inside && !hit) { best = cand[k]; el.setAttribute('data-placed', k); break; }
      }
    }
    setStyle(el, 'left', fx((best[0] - o.left) / sc + dx) + 'px');
    setStyle(el, 'top', fx((best[1] - o.top) / sc + dy) + 'px');
  }

  function drawArrow(fromEl, toEl, opts, idx) {
    const frame = frameOf(toEl); ensurePositioned(frame);
    const ly = layer(frame, 40), level = levelFor(opts.el, opts.el.getAttribute('data-intensity')), L = ladder(level);
    const r = mulberry32(seedFor(opts.el, 'arrow', idx) ^ 0xA7), fs = parseFloat(getComputedStyle(fromEl).fontSize) || 16;
    const A = ly.toLocal(fromEl.getBoundingClientRect()), B = ly.toLocal(toEl.getBoundingClientRect());
    const ac = [A.x + A.w / 2, A.y + A.h / 2], bc = [B.x + B.w / 2, B.y + B.h / 2], dx = bc[0] - ac[0], dy = bc[1] - ac[1], gap = 6 + 5 * L.v;
    const horiz = Math.abs(dx) * (A.h + B.h) > Math.abs(dy) * (A.w + B.w) * 0.6;
    const s = horiz ? [dx > 0 ? A.x + A.w + gap : A.x - gap, ac[1] + sym(r, A.h * 0.15 * L.v)] : [ac[0] + sym(r, A.w * 0.2 * L.v), dy > 0 ? A.y + A.h + gap : A.y - gap];
    const e = horiz ? [dx > 0 ? B.x - gap : B.x + B.w + gap, bc[1] + sym(r, B.h * 0.2 * L.v)] : [bc[0] + sym(r, B.w * 0.2 * L.v), dy > 0 ? B.y - gap : B.y + B.h + gap];
    const ex = e[0] - s[0], ey = e[1] - s[1], dist = Math.hypot(ex, ey) || 1, n = [-ey / dist, ex / dist];
    const bend = num(opts.el.getAttribute('data-bend'), uni(r, 0.12, 0.3) * (r() < 0.5 ? -1 : 1)) * dist * (L.v > 0 ? 1 : 0.6);
    const c1 = [s[0] + ex * 0.3 + n[0] * bend, s[1] + ey * 0.3 + n[1] * bend], c2 = [s[0] + ex * 0.72 + n[0] * bend * 0.55, s[1] + ey * 0.72 + n[1] * bend * 0.55];
    const w = num(opts.el.getAttribute('data-width'), clamp(fs * 0.09, 1.8, 4.2)), color = opts.color;
    let pts = bezier(s, c1, c2, e);
    if (opts.el.getAttribute('data-style') === 'loop' && pts.length > 12) {     // a doodler's loop-de-loop
      const i = Math.round(pts.length * 0.42), m = pts[i], a = pts[i - 1], b = pts[i + 1];
      let tx0 = b[0] - a[0], ty0 = b[1] - a[1]; const tl0 = Math.hypot(tx0, ty0) || 1; tx0 /= tl0; ty0 /= tl0;
      const side = bend >= 0 ? -1 : 1, rl = clamp(dist * 0.075, 8, 20), u = [ty0 * side, -tx0 * side], c = [m[0] - u[0] * rl, m[1] - u[1] * rl], loop = [];
      for (let k = 1; k < 28; k++) { const th = (k / 28) * Math.PI * 2; loop.push([c[0] + rl * (Math.cos(th) * u[0] + Math.sin(th) * tx0), c[1] + rl * (Math.cos(th) * u[1] + Math.sin(th) * ty0)]); }
      pts = [...pts.slice(0, i + 1), ...loop, ...pts.slice(i)];
    }
    addPath(ly.svg, strokePath(r, pts, w, L), color, 1);
    let tx = e[0] - c2[0], ty = e[1] - c2[1]; const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
    const head = opts.el.getAttribute('data-head') || 'arrow';
    if (head === 'dot') { const rd = w * 1.5 + 1; addPath(ly.svg, strokePath(r, loopCenter(r, e[0], e[1], rd * 0.5, rd * 0.5, ladder(0)), rd, ladder(0)), color, 1); return; }
    if (head === 'none') return;
    const hl = clamp(dist * 0.12, 11, 24) * (fs / 16) ** 0.3;
    for (const sgn of [1, -1]) {
      const ang = (26 + sym(r, 7 * L.v)) * Math.PI / 180 * sgn, bx = -tx, by = -ty;
      const wx = bx * Math.cos(ang) - by * Math.sin(ang), wy = bx * Math.sin(ang) + by * Math.cos(ang), len = hl * uni(r, 0.85, 1.1);
      const tip = [e[0] + sym(r, L.jit * 0.6), e[1] + sym(r, L.jit * 0.6)];
      addPath(ly.svg, strokePath(r, lineCenter(r, tip[0], tip[1], tip[0] + wx * len, tip[1] + wy * len, Object.assign({}, L, { tilt: L.tilt * 2 }), [0, 0]), w * 0.95, Object.assign({}, L, { taper: Math.max(L.taper, 0.0) })), color, 1);
    }
  }

  /* ---------- surfaces: grain, ink, rough, tilt, tape, misregistration ---------- */
  // Grey noise tile. centre = [r,g,b] 0..1 puts the noise's mean on that colour (no veil); null = mid-grey.
  function grainURL(seed, freq, octaves, contrast, tile, centre) {
    const k = contrast, c = centre || [0.5, 0.5, 0.5], m = 0.33 * k, off = c.map(v => fx3(v - 0.495 * k));
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='${tile}' height='${tile}'><filter id='g' x='0' y='0' width='100%' height='100%' color-interpolation-filters='sRGB'><feTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='${octaves}' seed='${seed % 997}' stitchTiles='stitch'/><feColorMatrix type='matrix' values='${m} ${m} ${m} 0 ${off[0]}  ${m} ${m} ${m} 0 ${off[1]}  ${m} ${m} ${m} 0 ${off[2]}  0 0 0 0 1'/></filter><rect width='100%' height='100%' filter='url(#g)'/></svg>`;
    return `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`;
  }
  const fx3 = n => (Math.round(n * 1000) / 1000).toString();
  function bgColor(el) {   // first opaque background colour up the tree, as [r,g,b] 0..1
    for (let n = el; n && n.nodeType === 1; n = n.parentElement) {
      const c = getComputedStyle(n).backgroundColor, m = c && c.match(/rgba?\(([^)]+)\)/);
      if (m) { const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); if (p.length < 4 || p[3] > 0.5) return [p[0] / 255, p[1] / 255, p[2] / 255]; }
    }
    return [1, 1, 1];
  }
  function grain(el, idx) {
    const level = levelFor(el, el.getAttribute('data-grain')), L = ladder(level); if (L.grainA <= 0.001) return;
    const kind = el.getAttribute('data-grain-kind') || 'film', seed = seedFor(el, 'grain', idx), dark = bgLuminance(el) < 0.35;
    el.setAttribute('data-hand-last', `grain:${level}:${seed}`);
    record(el, 'grain', level, seed);
    ensurePositioned(el);
    // Shown smaller than its layout size (an editor thumbnail, a zoomed-out canvas), fine grain renders at full contrast
    // per device pixel instead of averaging out the way a downscaled export does. Thin it so the preview matches the export.
    const shown = el.getBoundingClientRect().width / (el.offsetWidth || 1), view = shown > 0 && shown < 0.98 ? clamp(Math.pow(shown, 0.8), 0.25, 1) : 1;
    const under = el.hasAttribute('data-grain-under');
    if (!under && moreContrast() && el.getAttribute('data-grain-contrast') !== 'keep') return;   // the reader asked for more contrast: texture over content goes
    if (under && getComputedStyle(el).isolation !== 'isolate') setStyle(el, 'isolation', 'isolate');
    const mk = (url, size, op, bl) => {
      const g = doc.createElement('div'); g.className = 'hand-gen hand-grain'; g.setAttribute('aria-hidden', 'true');
      g.style.cssText = `position:absolute;inset:0;pointer-events:none;z-index:${under ? -1 : 60};background-image:${url};background-size:${size}px ${size}px;opacity:${fx(op * view * 1000) / 1000};mix-blend-mode:${bl};border-radius:inherit`;
      el.appendChild(g);
    };
    // Two layers. A: overlay, shows on mid-tones (gradients, photos). B: normal blend, centred on the
    // surface colour, so flat near-black or near-white paper gets texture without a grey veil.
    // Measured on 11–15 Dec 2026: overlay alone is invisible on #13110E and on #F1ECE2.
    const base = bgColor(el), sz = num(el.getAttribute('data-grain-size'), 1);   // >1 = coarser, survives phone downscaling
    const T = t => Math.round(t * sz), lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
    // Near-black and near-white paper clip half the specks, so they get a little more. A strong gradient over the
    // base colour would be veiled by a layer centred on that base, so it gets less (layer A carries it).
    let kB = lum(base) > 0.8 ? 1.2 : lum(base) < 0.15 ? 1.5 : 1;          // calibrated by local-contrast measurement, 15 Dec 2026
    const stops = (getComputedStyle(el).backgroundImage.match(/rgba?\([^)]+\)/g) || []).map(t => t.match(/[\d.]+/g).map(Number));
    const spread = stops.reduce((mx, q) => Math.max(mx, Math.abs(lum([q[0] / 255, q[1] / 255, q[2] / 255]) - lum(base)) * (q.length > 3 ? q[3] : 1)), 0);
    if (spread > 0.25) kB *= 0.5;
    L.grainB *= kB;
    if (kind === 'paper') {
      mk(grainURL(seed + 7, 0.011, 4, 2.6, T(512), base), T(512), L.grainB * 1.6, 'normal');          // fibre mottle
      mk(grainURL(seed, 0.75, 2, 3, T(220), base), T(220), L.grainB, 'normal');
    } else if (kind === 'riso') {
      mk(grainURL(seed, 0.55, 2, 3, T(260)), T(260), L.grainA * 1.15, el.getAttribute('data-grain-blend') || 'overlay');
      mk(grainURL(seed + 3, 0.55, 2, 3.4, T(260), base), T(260), L.grainB * 1.3, 'normal');
    } else if (kind === 'fibre') {       // paper fibres: long thin streaks, felt not seen
      mk(grainURL(seed + 11, '0.018 0.32', 3, 1.7, T(420), base), T(420), L.grainB * 0.9, 'normal');
      mk(grainURL(seed, 0.8, 2, 3, T(220), base), T(220), L.grainB * 0.7, 'normal');
    } else if (kind === 'halftone') {    // print dot screen; data-halftone-color, data-halftone-size (cell px), data-halftone-angle
      const cell = num(el.getAttribute('data-halftone-size'), 5) * sz, ang = num(el.getAttribute('data-halftone-angle'), 15);
      const ink = el.getAttribute('data-halftone-color') || (dark ? 'rgba(255,248,235,.9)' : 'rgba(30,27,22,.9)');
      const box = doc.createElement('div'); box.className = 'hand-gen hand-grain hand-halftone'; box.setAttribute('aria-hidden', 'true');
      box.style.cssText = `position:absolute;inset:0;overflow:hidden;pointer-events:none;z-index:${under ? -1 : 60};border-radius:inherit;mix-blend-mode:${el.getAttribute('data-grain-blend') || (dark ? 'screen' : 'multiply')}`;
      const g = doc.createElement('div');
      g.style.cssText = `position:absolute;inset:-60%;transform:rotate(${ang}deg);opacity:${fx3(clamp(L.grainA * 1.7, 0, 0.6) * view)};` +
        `background-image:radial-gradient(circle at 50% 50%, ${ink} ${fx(18 + level * 4)}%, transparent ${fx(24 + level * 5)}%);background-size:${fx(cell)}px ${fx(cell)}px`;
      box.appendChild(g); el.appendChild(box);
      mk(grainURL(seed, 0.85, 2, 3, T(220), base), T(220), L.grainB * 0.8, 'normal');   // breaks the screen's machine regularity
    } else if (kind === 'dither') {      // just enough to kill banding in a smooth gradient
      mk(grainURL(seed, 1.3, 1, 3, T(200)), T(200), Math.min(L.grainA, 0.08), el.getAttribute('data-grain-blend') || 'overlay');
    } else {
      mk(grainURL(seed, 0.9 - level * 0.06, 2, 3, T(240)), T(240), L.grainA, el.getAttribute('data-grain-blend') || 'overlay');
      mk(grainURL(seed + 5, 0.9 - level * 0.06, 2, 3.2, T(240), base), T(240), L.grainB, 'normal');
    }
  }
  let DEFS = null;
  function defs() {
    if (DEFS && DEFS.isConnected) return DEFS;
    const s = svgEl('svg', { class: 'hand-defs', width: '0', height: '0', 'aria-hidden': 'true' });
    s.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    DEFS = svgEl('defs', {}); s.appendChild(DEFS); doc.body.appendChild(s);
    return DEFS;
  }
  function inkFilter(level, seed, speck) {
    const L = ladder(level), id = `hand-ink-${Math.round(level * 10)}-${seed % 9973}-${speck ? 1 : 0}`;
    if (doc.getElementById(id)) return id;
    const f = svgEl('filter', { id, x: '-6%', y: '-10%', width: '112%', height: '120%' });
    f.appendChild(svgEl('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.045', numOctaves: '2', seed: String(seed % 997), result: 'warp' }));
    f.appendChild(svgEl('feDisplacementMap', { in: 'SourceGraphic', in2: 'warp', scale: fx(L.rough), xChannelSelector: 'R', yChannelSelector: 'G', result: 'rough' }));
    if (speck) {
      const k = 9, thr = L.speck;
      f.appendChild(svgEl('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.75', numOctaves: '2', seed: String((seed + 17) % 997), result: 'sp' }));
      f.appendChild(svgEl('feColorMatrix', { in: 'sp', type: 'matrix', values: `0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${-k} 0 0 0 ${fx(1 + k * thr)}`, result: 'mask' }));
      f.appendChild(svgEl('feComposite', { in: 'rough', in2: 'mask', operator: 'in' }));
    }
    defs().appendChild(f);
    return id;
  }
  function ink(el, idx, speck) {
    const level = levelFor(el, el.getAttribute(speck ? 'data-ink' : 'data-rough')); if (level <= 0.05) return;
    const id = inkFilter(level, seedFor(el, speck ? 'ink' : 'rough', idx), speck);
    const base = getComputedStyle(el).filter;
    setStyle(el, 'filter', `${base && base !== 'none' ? base + ' ' : ''}url(#${id})`);
  }
  function tilt(el, idx) {
    if (/^(H1|H2|H3|H4|P|LI|TD|TH|TABLE)$/.test(el.tagName)) return;          // never tilt reading text
    const level = levelFor(el, el.getAttribute('data-tilt')), L = ladder(level); if (L.obj <= 0.01) return;
    const r = mulberry32(seedFor(el, 'tilt', idx)), ang = el.hasAttribute('data-tilt-deg') ? num(el.getAttribute('data-tilt-deg'), 0) : sym(r, L.obj);
    const base = getComputedStyle(el).transform;
    setStyle(el, 'transform', `${base && base !== 'none' ? base + ' ' : ''}rotate(${fx(ang * 100) / 100}deg)`);
  }
  function tape(el, idx) {
    const host = hostFor(el), n = el.getAttribute('data-tape') === 'corners' ? 4 : clamp(Math.round(num(el.getAttribute('data-tape'), 2)), 1, 4);
    const level = levelFor(el, el.getAttribute('data-intensity')), L = ladder(level), r = mulberry32(seedFor(el, 'tape', idx));
    const R = el.getBoundingClientRect(), H = host.getBoundingClientRect(), sc = (H.width / (host.offsetWidth || 1)) || 1;
    const w0 = clamp(R.width / sc * 0.2, 40, 120), dark = bgLuminance(host) < 0.35;
    const spots = n === 1 ? [[0.5, 0, 0]] : n === 2 ? [[0, 0, -1], [1, 0, 1]] : n === 3 ? [[0, 0, -1], [1, 0, 1], [0.5, 1, 0]] : [[0, 0, -1], [1, 0, 1], [0, 1, 1], [1, 1, -1]];
    for (const [fxp, fyp, dir] of spots) {
      const t = doc.createElement('span'); t.className = 'hand-gen hand-tape';
      const w = w0 * uni(r, 0.85, 1.15), h = w * uni(r, 0.28, 0.36), ang = dir === 0 ? sym(r, 4) : dir * uni(r, 32, 48) + sym(r, 4 * L.v);
      const teeth = []; const tn = 7;
      for (let i = 0; i <= tn; i++) teeth.push(`${fx(uni(r, 0, 6))}% ${fx(i / tn * 100)}%`);
      const right = []; for (let i = tn; i >= 0; i--) right.push(`${fx(100 - uni(r, 0, 6))}% ${fx(i / tn * 100)}%`);
      const x = (R.left - H.left) / sc + fxp * R.width / sc - w / 2 + sym(r, 6), y = (R.top - H.top) / sc + fyp * R.height / sc - h / 2 + sym(r, 4);
      t.style.cssText = `position:absolute;left:${fx(x)}px;top:${fx(y)}px;width:${fx(w)}px;height:${fx(h)}px;transform:rotate(${fx(ang)}deg);` +
        `background:${dark ? 'rgba(214,194,146,.26)' : 'rgba(238,226,196,.6)'};background-image:${grainURL(seedFor(el, 'tape', idx) + n, 0.7, 2, 1.6, 120)};background-blend-mode:overlay;` +
        `clip-path:polygon(${teeth.join(',')},${right.join(',')});box-shadow:0 1px 1.5px rgba(0,0,0,.12);pointer-events:none;z-index:5`;
      host.appendChild(t);
    }
  }
  function misreg(el, idx) {
    const level = levelFor(el, el.getAttribute('data-misreg')), L = ladder(level); if (L.mis <= 0.01) return;
    const r = mulberry32(seedFor(el, 'misreg', idx)), a = uni(r, 0, Math.PI * 2), d = L.mis * (parseFloat(getComputedStyle(el).fontSize) / 40) ** 0.5 * 1.4;
    const col = el.getAttribute('data-misreg-color') || getComputedStyle(el).getPropertyValue('--hand-misreg').trim() || 'rgba(224,119,80,.55)';
    if (/^(IMG|SVG|CANVAS)$/i.test(el.tagName)) setStyle(el, 'filter', `drop-shadow(${fx(Math.cos(a) * d)}px ${fx(Math.sin(a) * d)}px 0 ${col})`);
    else setStyle(el, 'text-shadow', `${fx(Math.cos(a) * d)}px ${fx(Math.sin(a) * d)}px 0 ${col}`);
  }

  /* ---------- motion: data-animate="draw" (stop-motion reveal, once) | "boil" (3 seeded frames, 4 fps) ----------
     Off under prefers-reduced-motion, in baked pages and with ?hand-motion=off. Print shows the finished mark. */
  const NO_BOIL = /^(edit)$/;
  function motionOf(el) {
    if (CFG.motion === 'off' || reducedMotion() || html.hasAttribute('data-hand-baked')) return '';
    const own = el.getAttribute('data-animate');
    if (own === 'none') return '';
    return own || (CFG.motion === 'draw' || CFG.motion === 'boil' ? CFG.motion : '');
  }
  function drawMark(el, kind, i) {
    const mode = motionOf(el);
    CUR = []; MARKS[kind](markCtx(el, kind, i)); const first = CUR; CUR = null;
    if (mode === 'draw') {
      first.forEach((s, k) => {
        if (!s.animate) return;
        let b; try { b = s.getBBox(); } catch (e) { return; }
        if (!b || !b.width) return;
        const start = 10 - b.x + 2, end = 10 - (b.x + b.width) - 8, big = 4000;
        s.animate([{ clipPath: `inset(-${big}px ${fx(start)}px -${big}px -${big}px)` }, { clipPath: `inset(-${big}px ${fx(end)}px -${big}px -${big}px)` }],
          { duration: num(el.getAttribute('data-duration'), 0.9) * 1000, delay: (num(el.getAttribute('data-delay'), 0) + k * 0.15) * 1000, easing: 'steps(7, end)', fill: 'both' });
      });
    } else if (mode === 'boil' && !NO_BOIL.test(kind)) {
      const frames = [first];
      for (let f = 1; f < 3; f++) {
        CUR = []; const c = markCtx(el, kind, i); c.seed = (c.seed + f * 7919) >>> 0; c.r = mulberry32(c.seed); MARKS[kind](c); frames.push(CUR); CUR = null;
      }
      frames.forEach((set, f) => set.forEach(s => { s.classList.add('hand-boil', 'hand-boil-f' + f); s.style.animationDelay = ['0s', '-0.25s', '-0.5s'][f]; }));
    }
  }

  /* ---------- orchestration ---------- */
  function safeQuery(sel) { try { return doc.querySelector(sel); } catch (e) { return null; } }
  function clear(root) {
    const S = scopeEl(root);
    q(S, '.hand-gen').forEach(n => n.remove());
    restoreAll(S);
  }
  let applying = false;
  // opts: { root, noise, seed, vary, ... }. root is used for this call only; set Hand.config.root to change the default.
  function apply(opts) {
    const o = Object.assign({}, opts || {});
    const root = 'root' in o ? o.root : CFG.root; delete o.root;
    Object.assign(CFG, o);
    if (applying) return; applying = true;
    let S = doc;
    try {
      S = scopeEl(root);
      clear(S);
      SEEN = new Map(); SEED_CACHE = new WeakMap();
      for (const m of indexKeys(S)) DRAWN.delete(m.el);   // forget only this scope: a redraw elsewhere (a variant tray) keeps the page's record
      let idx = 0;
      q(S, '[data-grain]').forEach(el => grain(el, idx++));
      q(S, '[data-ink]').forEach(el => ink(el, idx++, true));
      q(S, '[data-rough]').forEach(el => ink(el, idx++, false));
      q(S, '[data-misreg]').forEach(el => misreg(el, idx++));
      q(S, '[data-hand="note"]').forEach(el => {
        el.classList.add('hand-note');
        const level = levelFor(el, el.getAttribute('data-intensity')), lv = ladder(level), sd = seedFor(el, 'note', idx++), r = mulberry32(sd);
        el.setAttribute('data-hand-last', `note:${level}:${sd}`); record(el, 'note', level, sd);
        placeNote(el, idx);
        if (!el.hasAttribute('data-tilt')) { const base = getComputedStyle(el).transform; setStyle(el, 'transform', `${base && base !== 'none' ? base + ' ' : ''}rotate(${fx(sym(r, 0.6 + lv.obj * 1.4) * 100) / 100}deg)`); }
      });
      q(S, '[data-tilt]').forEach(el => tilt(el, idx++));
      q(S, '[data-tape]').forEach(el => tape(el, idx++));
      q(S, '[data-hand]').forEach(el => {
        const kind = el.getAttribute('data-hand'), i = idx++;
        if (MARKS[kind]) { try { drawMark(el, kind, i); } catch (e) { CUR = null; console.warn('hand.js', kind, e); } }
        else if (kind === 'arrow' || (kind === 'note' && el.getAttribute('data-to'))) {
          const from = kind === 'arrow' ? safeQuery(el.getAttribute('data-from')) : el, to = safeQuery(el.getAttribute('data-to'));
          if (from && to && el.getAttribute('data-arrow') !== 'none') { try { drawArrow(from, to, { el, color: colorFor(el) }, i); } catch (e) { console.warn('hand.js arrow', e); } }
        }
      });
      html.setAttribute('data-hand-applied', String(CFG.seed));
      global.__handDone = true;
      if (CFG.panel) panel();
    } finally { applying = false; }
    try { doc.dispatchEvent(new CustomEvent('hand:applied', { detail: { seed: CFG.seed, noise: CFG.noise, root: S } })); } catch (e) {}
  }
  function remix(seed) { CFG.seed = seed == null ? Math.floor(Math.random() * 99999) + 1 : seed; apply(); return CFG.seed; }
  const LEVEL_ATTR = { grain: 'data-grain', tilt: 'data-tilt', ink: 'data-ink', rough: 'data-rough', misreg: 'data-misreg' };
  function lock(root) {   // freeze the current look: write the resolved level + seed onto every unlocked mark
    let idx = 0; const out = [], S = scopeEl(root);
    const attrOf = el => el.hasAttribute('data-grain') ? 'data-grain' : el.hasAttribute('data-tilt') ? 'data-tilt' : el.hasAttribute('data-ink') ? 'data-ink' : el.hasAttribute('data-rough') ? 'data-rough' : el.hasAttribute('data-misreg') ? 'data-misreg' : 'data-intensity';
    q(S, MARK_SEL).forEach(el => {
      const a = attrOf(el); if (isLocked(el, a)) return;
      const kind = el.getAttribute('data-hand') || a.replace('data-', '');
      const drawn = DRAWN.get(el) && DRAWN.get(el).get(kind);
      el.setAttribute(a, String(levelFor(el, el.getAttribute(a)))); el.setAttribute('data-seed', String(drawn ? drawn.seed : seedFor(el, kind, idx++)));
      out.push(el);
    });
    return out.length;
  }
  // What the last apply drew in this scope: one row per (element, kind), with its key, level, seed and lock state.
  function marks(root) {
    const S = scopeEl(root);
    return indexKeys(S).filter(m => m.kind !== 'arrow').map(m => {
      const d = DRAWN.get(m.el) && DRAWN.get(m.el).get(m.kind), attr = LEVEL_ATTR[m.kind] || 'data-intensity';
      return { el: m.el, kind: m.kind, key: m.key, level: d ? d.level : levelFor(m.el, m.el.getAttribute(attr)), seed: d ? d.seed : null, locked: isLocked(m.el, attr), attr };
    });
  }
  function keys(root) { return indexKeys(scopeEl(root)).map(m => ({ el: m.el, kind: m.kind, key: m.key })); }

  /* ---------- audit: where does it still look computed, and where did the hand go too far ---------- */
  function describe(el, S) {
    const f = frameOf(el), frames = q(S || doc, '[data-hand-frame], .slide-frame, .slide');
    const fi = frames.indexOf(f);
    const t = (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40);
    const cls = Array.from(el.classList).filter(c => c !== 'hand-note' && c !== 'hand-wrap').slice(0, 2);
    return `${fi >= 0 ? 'slide ' + (fi + 1) + ' · ' : ''}<${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}${cls.length ? '.' + cls.join('.') : ''}>${t ? ' "' + t + '"' : ''}`;
  }
  const overlaps = (a, b) => !(a.right <= b.left || a.left >= b.right || a.bottom <= b.top || a.top >= b.bottom);
  function audit(opts) {
    const S = scopeEl(opts && 'root' in opts ? opts.root : undefined), B = S === doc ? doc.body : S;
    const out = [], add = (level, el, msg) => { const f = { level, where: el ? describe(el, S) : 'page', msg }; Object.defineProperty(f, 'el', { value: el || null, enumerable: false }); out.push(f); };
    const all = q(B, '*').filter(el => !el.closest('.hand-gen,.hand-panel,.hand-defs'));
    // a noise layer only counts if it draws something
    const draws = n => { const cs = getComputedStyle(n); return n.classList.contains('hand-grain') || (cs.backgroundImage && cs.backgroundImage !== 'none') || (cs.filter && cs.filter !== 'none') || /^(svg|canvas|img)$/i.test(n.tagName) || n.querySelector('svg,canvas,img'); };
    const realNoise = scope => Array.from(scope.querySelectorAll('[data-grain],.hand-grain,[class*="noise"],[class*="grain"]')).some(n => n.hasAttribute('data-grain') || draws(n));
    const emptyNoise = new Set();
    // 1. still computed
    for (const el of all) {
      const cs = getComputedStyle(el), cls = (el.getAttribute('class') || '');
      if (/noise|grain/i.test(cls) && !el.hasAttribute('data-grain') && !draws(el) && !el.closest('[data-grain]') && !frameOf(el).querySelector('[data-grain]')) emptyNoise.add(el);
      if (cs.backgroundImage && cs.backgroundImage.includes('gradient') && !el.closest('[data-grain]') && !realNoise(el) && !realNoise(frameOf(el)))
        add('fix', el, 'Gradient with no grain over it: reads as computed. Add data-grain="2" to the slide (1 = barely there, 3 = filmic).');
      if (cs.textDecorationLine && cs.textDecorationLine.includes('underline') && !el.closest('a') && el.tagName !== 'A' && (el.textContent || '').trim())
        add('try', el, 'CSS underline is ruler-straight. If it is emphasis, use data-hand="underline".');
      const handish = /underline|scribble|circle|highlight|hand|stroke|swash|squiggle/i;
      if (el.tagName.toLowerCase() === 'svg' && !el.closest('.hand-gen') && (handish.test(el.getAttribute('class') || '') || (el.parentElement && handish.test(el.parentElement.getAttribute('class') || ''))))
        add('try', el.parentElement && handish.test(el.parentElement.getAttribute('class') || '') ? el.parentElement : el, 'A "hand-drawn" mark that is a perfect curve (same shape every time). Replace it with data-hand on the words it marks.');
    }
    if (emptyNoise.size) { const first = emptyNoise.values().next().value; add('fix', first, `${emptyNoise.size} noise/grain layer${emptyNoise.size > 1 ? 's' : ''} that draw nothing (no background, filter or image). The texture you think is there isn't. Add data-grain to the slide instead.`); }
    // 2. the hand went too far
    const marks = q(S, '[data-hand]');
    const byFrame = new Map();
    for (const m of marks) { const f = frameOf(m); if (!byFrame.has(f)) byFrame.set(f, []); byFrame.get(f).push(m); }
    for (const [f, ms] of byFrame) {
      const emph = ms.filter(m => /^(underline|circle|highlight|box)$/.test(m.getAttribute('data-hand')));
      if (emph.length > 2) add('warn', emph[2], `${emph.length} emphasis marks on one slide. Keep 1–2; if everything is marked, nothing is.`);
      const notes = ms.filter(m => m.getAttribute('data-hand') === 'note');
      if (notes.length > 2) add('warn', notes[2], `${notes.length} handwritten notes on one slide. Keep it to 2.`);
      const words = notes.reduce((s, n) => s + (n.textContent || '').trim().split(/\s+/).filter(Boolean).length, 0);
      if (words > 24) add('warn', notes[0], `${words} handwritten words on one slide. Handwriting is for asides; move the rest to type.`);
      const lv = ms.map(m => levelFor(m, m.getAttribute('data-intensity')));
      if (lv.length > 1 && Math.max(...lv) - Math.min(...lv) > 1.5) add('try', ms[0], 'Marks on this slide use very different intensities. One hand per deck reads as one person.');
    }
    const triple = marks.filter(m => m.getAttribute('data-hand') === 'underline' && num(m.getAttribute('data-strokes'), 1) >= 3);
    if (triple.length > 1) add('warn', triple[1], `Triple underline used ${triple.length}×. Save it for the one thesis line in the deck.`);
    const evidence = q(S, 'img, table, canvas, video, [data-evidence], .chart, .screenshot').filter(e => !e.closest('.hand-gen'));
    q(S, '[data-grain]').forEach(g => {   // grain on top of evidence softens it (measured ~5/255 at level 3)
      if (g.hasAttribute('data-grain-under') || levelFor(g, g.getAttribute('data-grain')) <= 0.05) return;
      const ev = evidence.find(e => g.contains(e) && e.getBoundingClientRect().width > 120);
      if (ev) add('try', g, `Grain is drawn on top of ${ev.tagName === 'IMG' ? 'an image' : 'data'} here. Real UI, charts and tables stay crisp with data-grain-under; photos can keep grain on top.`);
    });
    for (const m of marks) {
      const k = m.getAttribute('data-hand'); if (!/^(highlight|scribble|strike|box)$/.test(k)) continue;
      const mr = m.getBoundingClientRect();
      const hit = evidence.find(e => e !== m && !m.contains(e) && !e.contains(m) && overlaps(mr, e.getBoundingClientRect()));
      if (hit) add('warn', m, `${k} sits on evidence (${hit.tagName.toLowerCase()}). Keep data and real UI crisp; annotate beside it.`);
      if (/^(scribble|strike)$/.test(k) && /\d/.test(m.textContent || '') && !m.closest('[data-before]') && !m.hasAttribute('data-before'))
        add('try', m, 'A struck number: label it as the old/est. value (data-before) so it reads as a visible edit, not hidden data.');
    }
    for (const m of marks) if (m.getAttribute('data-hand') === 'circle' && fragments(m).length > 1) add('try', m, 'Circle on words that wrap onto two lines: it draws two loops. Circle one or two words that sit on one line.');
    const seen = new Map();
    q(S, '[data-hand][data-seed]').forEach(m => { const key = m.getAttribute('data-hand') + ':' + m.getAttribute('data-seed'); if (seen.has(key)) add('warn', m, 'Same mark, same seed as another: two identical "hand" marks give the machine away. Change one seed.'); seen.set(key, m); });
    q(S, '[data-tilt]').forEach(el => { if (/^(H1|H2|H3|H4|P|LI|TD|TH|TABLE)$/.test(el.tagName)) add('warn', el, 'Tilt on reading text is skipped. Tilt objects (photos, notes, stamps), never headlines or body.'); });
    const nn = q(S, '.hand-note');
    for (const n of nn) {
      const nr = n.getBoundingClientRect(), f = frameOf(n).getBoundingClientRect();
      if (nr.left < f.left || nr.right > f.right || nr.top < f.top || nr.bottom > f.bottom) add('warn', n, 'Note runs off the slide edge.');
      const hit = Array.from(frameOf(n).querySelectorAll('h1,h2,h3,p,li,td,img')).find(b => b !== n && !b.contains(n) && !n.contains(b) && !b.closest('.hand-gen') && overlaps(nr, b.getBoundingClientRect()));
      if (hit) add('warn', n, `Note overlaps ${describe(hit, S)}. Try data-place="auto" or nudge data-dx/data-dy.`);
    }
    // 3. accessibility: handwriting and highlighted words must stay readable (WCAG 1.4.3), motion stays small
    const rgb = str => { const m = str && str.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,/]+/).filter(Boolean).map(Number); return [p[0] / 255, p[1] / 255, p[2] / 255, p.length > 3 ? p[3] : 1]; };
    const relL = c => { const f = v => v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]); };
    const ratio = (a, b) => { const x = relL(a), y = relL(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    const checkText = (el, bgc, what) => {
      const cs = getComputedStyle(el), fg = rgb(cs.color); if (!fg || !(el.textContent || '').trim()) return;
      const bg = bgc || bgColor(el), mix = [0, 1, 2].map(i => fg[i] * fg[3] + bg[i] * (1 - fg[3]));
      const size = parseFloat(cs.fontSize) || 16, bold = (parseInt(cs.fontWeight, 10) || 400) >= 700, large = size >= 24 || (bold && size >= 18.66);
      const r = ratio(mix, bg), need = large ? 3 : 4.5;
      if (r < need) add('fix', el, `${what} contrast ${r.toFixed(2)}:1, needs ${need}:1 (WCAG AA${large ? ', large text' : ''}). Darken the ink or move it off the busy area.`);
    };
    q(S, '.hand-note, .hand-edit-text').forEach(n => checkText(n, null, n.classList.contains('hand-edit-text') ? 'Edit text' : 'Handwritten note'));
    q(S, '[data-hand="highlight"]').forEach(m => {
      const hl = rgb(getComputedStyle(m).color) || [0.85, 0.64, 0.25, 1], base = bgColor(m), a = num(m.getAttribute('data-opacity'), bgLuminance(m) < 0.4 ? 0.4 : 0.45);
      const hc = (m.getAttribute('data-hand-color') || getComputedStyle(m).getPropertyValue('--hand-color').trim()) ? rgb(colorFor(m)) || hl : hl;
      const under = bgLuminance(m) < 0.4 ? [0, 1, 2].map(i => hc[i] * a + base[i] * (1 - a)) : [0, 1, 2].map(i => base[i] * (1 - a + a * hc[i]));   // multiply on light paper
      checkText(m, under, 'Highlighted text');
    });
    for (const m of marks) if (m.closest('table, pre, code, figure.chart, [data-evidence]')) add('warn', m, 'A hand mark inside a table, code or data figure. Marks are for words and objects; annotate beside the data instead.');
    const anim = q(S, '[data-animate]').filter(m => m.getAttribute('data-animate') !== 'none');
    const animByFrame = new Map(); anim.forEach(m => { const f = frameOf(m); animByFrame.set(f, (animByFrame.get(f) || 0) + 1); });
    for (const [f, n] of animByFrame) if (n > 2) add('warn', anim.find(m => frameOf(m) === f), `${n} animated marks on one slide. Motion is for the one mark that matters; keep 1–2.`);
    anim.filter(m => m.getAttribute('data-animate') === 'boil' && (m.textContent || '').trim().split(/\s+/).length > 6).forEach(m => add('try', m, 'Boiling a mark on a long phrase is busy. Boil small marks (a tick, a circle on one word).'));
    if (!realNoise(B)) add('fix', null, 'No working grain anywhere. Flat fills and gradients read as computed; add data-grain to the slide surface.');
    return out;
  }

  /* ---------- panel (?hand-panel=1): slider, Remix, Lock, Audit, Download ---------- */
  function panel() {
    let p = doc.querySelector('.hand-panel');
    if (!p) {
      p = doc.createElement('div'); p.className = 'hand-panel';
      p.innerHTML = `<b>Hand</b> <label>noise <input type="range" min="0" max="4" step="0.5"></label> <output></output>
        <button data-a="remix">Remix</button><button data-a="lock">Lock</button><button data-a="audit">Audit</button><button data-a="save">Download</button><span class="hand-msg"></span>`;
      doc.body.appendChild(p);
      const rng = p.querySelector('input'), msg = p.querySelector('.hand-msg');
      rng.oninput = () => { CFG.noise = +rng.value; apply(); };
      p.onclick = e => {
        const a = e.target.getAttribute && e.target.getAttribute('data-a'); if (!a) return;
        if (a === 'remix') { remix(); msg.textContent = 'seed ' + CFG.seed; }
        if (a === 'lock') msg.textContent = lock() + ' marks locked';
        if (a === 'audit') { const f = audit(); console.table(f); msg.textContent = f.length + ' findings (console)'; }
        if (a === 'save') {
          const clone = doc.documentElement.cloneNode(true); clone.querySelectorAll('.hand-panel').forEach(n => n.remove());
          const blob = new Blob(['<!DOCTYPE html>\n' + clone.outerHTML], { type: 'text/html' }), u = URL.createObjectURL(blob), aEl = doc.createElement('a');
          aEl.href = u; aEl.download = (doc.title || 'page').replace(/[^\w-]+/g, '-') + '.hand.html'; aEl.click();
        }
      };
    }
    p.querySelector('input').value = CFG.noise; p.querySelector('output').textContent = CFG.noise; p.querySelector('.hand-msg').textContent = 'seed ' + CFG.seed;
  }

  const Hand = { VERSION, config: CFG, apply, remix, lock, audit, clear, marks, keys, keyOf, levelFor, ladder, LEVELS, _geom: { lineCenter, strokePath, loopCenter, spline, bezier, mulberry32, hash } };
  global.Hand = Hand;

  function boot() {
    if (!CFG.auto || html.hasAttribute('data-hand-baked')) { global.__handDone = true; return; }
    const go = () => { apply(); };
    (doc.fonts && doc.fonts.ready ? doc.fonts.ready : Promise.resolve()).then(() => requestAnimationFrame(() => requestAnimationFrame(go)));
    let t = null; global.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(go, 180); });
  }
  if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', boot); else boot();
})(window);
