/* noise-remix.js v0.1: the hand-noise dock. A noise dial, Remix, Lock, pen, grain, a variant tray and the
   audit, for any HTML tool: LinkedIn Studio, the Taste Vault, a deck page, a case study. It drives hand.js
   (same folder; loaded automatically when the page hasn't loaded it).

   Connect a tool. The tool owns its DOM and its saved document; the dock owns the look:
     const nr = NoiseRemix.connect({
       name: 'linkedin-studio',        // storage key and label
       root: '#strip',                 // where marks live; redraws never leave it (element, selector or function)
       surfaces: '.slide > .bg',       // what gets grain, inside root (null: only what the page marked itself)
       mount: '#noise-dock',           // optional: draw the dock inline here instead of floating
       get: () => deck.hand,           // optional: read the saved recipe (default: localStorage)
       set: r => { deck.hand = r; save(); },
       defaultOn: false,               // a document with no recipe yet starts with the hand off
       observe: '#grid',               // optional: redraw when this part of the page re-renders itself
       frames: 'iframe.preview',       // optional: same-origin iframes that get the same recipe
       frameSurfaces: 'body', frameUnder: true,
       canMark: range => true,         // optional: may this selection become a mark?
       onMark: el => commit(el),       // optional: a mark was added or removed in the DOM; write it back to your data
       exportHtml: () => {}, exportLabel: 'Save as PDF',   // optional: replaces "Download HTML"
       labels: { remix: 'Remix noise' },
       collapsed: true,                // a floating dock starts as a small pill (remembered per tool)
     });
   After every render of root (after fonts load and text is fitted) call nr.refresh() or NoiseRemix.refresh().
   A second copy of the same content (a print copy): nr.applyTo(element) draws it with the same seeds and locks.
   Headless (Playwright, a renderer): NoiseRemix.applyRecipe(recipe, { root, surfaces }).
   Briefs and prompts: NoiseRemix.briefLines(recipe) returns plain lines that carry the recipe.
   Page mode (any HTML, no code): <script src="noise-remix.js" data-page></script>, or ?dock=1 on a page that loads it.

   Recipe, stored with the document (small JSON):
     { v: 1, on: true, noise: 2, seed: 1, ink: '' | '#D9A441', font: '' | 'Kalam',
       grain: 'film' | 'paper' | 'riso' | 'dither' | 'off' | '' (as the page set it), grainLevel: null | 0–4,
       under: false, locks: { '<mark key>': { level, seed } } }
   Mark keys come from hand.js (kind|first 60 chars of text|nth). Edit the words and that mark's lock falls off.
   Alt+N shows or hides a floating dock. Esc leaves pick mode and closes the variant tray.
*/
(function (global) {
  'use strict';
  const doc = global.document, VERSION = '0.1.0';
  const ME = doc.currentScript;
  const BASE = ME && ME.src ? ME.src.replace(/[^/]*$/, '') : '';
  const QS = new URLSearchParams((global.location && global.location.search) || '');
  const PAGE = !!(ME && ME.hasAttribute('data-page')) || QS.get('dock') === '1';

  const INKS = [['auto: the text colour', ''], ['ochre', '#D9A441'], ['red pencil', '#C8442F'], ['ink', '#1E1B16'], ['cream', '#EDE6DA']];
  const FONTS = [['pen: auto', ''], ['Kalam', 'Kalam'], ['Caveat', 'Caveat'], ['Gochi Hand', 'Gochi Hand'], ['Nanum Pen', 'Nanum Pen Script'], ['Reenie Beanie', 'Reenie Beanie'], ['Perm. Marker', 'Permanent Marker']];
  const GRAINS = [['film', 'film'], ['paper', 'paper'], ['riso', 'riso'], ['dither', 'dither (anti-banding)'], ['', 'as the page set it'], ['off', 'off']];
  const NAMES = ['computed', 'barely', 'hand', 'loose', 'loud'];
  const LEVEL_ATTR = { grain: 'data-grain', tilt: 'data-tilt', ink: 'data-ink', rough: 'data-rough', misreg: 'data-misreg' };
  const MARKS_FOR_WORDS = [['underline', 1, 'underline', 'Hand underline'], ['underline', 2, '×2', 'Double underline'], ['underline', 3, '×3', 'Triple underline: once per deck'],
    ['circle', 1, 'circle', 'Loose circle'], ['highlight', 1, 'highlight', 'Marker swipe'], ['strike', 1, 'strike', 'Strike-through (a visible edit)']];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const isNum = x => x !== null && x !== undefined && x !== '' && !isNaN(+x);
  const fmt = n => (Math.round(n * 100) / 100).toString();
  const levelName = n => NAMES[Math.round(clamp(+n || 0, 0, 4))];
  const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  function hash(s) { let h = 2166136261 >>> 0; s = String(s); for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0) % 99991 + 1; }
  const nextFrame = () => new Promise(r => (global.requestAnimationFrame || setTimeout)(() => r(), 16));

  /* ---------- the recipe ---------- */
  function blank(on) { return { v: 1, on: !!on, noise: 2, seed: 1, ink: '', font: '', grain: 'film', grainLevel: null, under: false, locks: {} }; }
  function normalize(r, on) {
    const o = Object.assign(blank(on === undefined ? true : on), r && typeof r === 'object' ? JSON.parse(JSON.stringify(r)) : {});
    o.v = 1; o.on = o.on !== false;
    o.noise = isNum(o.noise) ? clamp(+o.noise, 0, 4) : 2;
    o.seed = (Math.floor(Math.abs(+o.seed) || 0) % 100000) || 1;
    if (!GRAINS.some(g => g[0] === o.grain)) o.grain = 'film';
    o.grainLevel = isNum(o.grainLevel) ? clamp(+o.grainLevel, 0, 4) : null;
    o.under = !!o.under;
    o.ink = typeof o.ink === 'string' && /^(#[0-9a-f]{3,8}|)$/i.test(o.ink.trim()) ? o.ink.trim() : '';
    o.font = FONTS.some(f => f[1] === o.font) ? o.font : '';
    const L = {};
    if (o.locks && typeof o.locks === 'object') for (const k in o.locks) { const v = o.locks[k]; if (v && isNum(v.level) && isNum(v.seed)) L[k] = { level: clamp(+v.level, 0, 4), seed: Math.floor(Math.abs(+v.seed)) || 1 }; }
    o.locks = L;
    return o;
  }

  /* ---------- hand.js: use the page's copy, or load the one next to this file ---------- */
  const PENDING = new WeakMap();
  function ensureHand(d) {
    d = d || doc; const w = d.defaultView;
    if (w && w.Hand) return Promise.resolve(w.Hand);
    if (PENDING.has(d)) return PENDING.get(d);
    const p = new Promise((res, rej) => {
      d.documentElement.setAttribute('data-hand-manual', '');   // the dock decides where and when to draw
      const head = d.head || d.documentElement;
      if (!Array.from(d.querySelectorAll('link[rel="stylesheet"]')).some(l => /hand\.css(\?|$)/.test(l.href))) {
        const l = d.createElement('link'); l.rel = 'stylesheet'; l.href = BASE + 'hand.css'; l.setAttribute('data-nr-css', ''); head.appendChild(l);
      }
      const s = d.createElement('script'); s.src = BASE + 'hand.js'; s.setAttribute('data-nr-js', '');
      s.onload = () => (w.Hand ? res(w.Hand) : rej(new Error('hand.js loaded but window.Hand is missing')));
      s.onerror = () => rej(new Error('Could not load ' + BASE + 'hand.js (keep hand.js next to noise-remix.js)'));
      head.appendChild(s);
    });
    PENDING.set(d, p); return p;
  }

  /* ---------- applying a recipe to one root (also used headless) ---------- */
  const ORIG = new WeakMap(), VARS = new WeakMap();
  function setAttr(el, a, v) {   // remember what the page had, so the next refresh (or "off") can put it back
    let o = ORIG.get(el); if (!o) { o = {}; ORIG.set(el, o); }
    if (!(a in o)) o[a] = el.getAttribute(a);
    if (v === null) el.removeAttribute(a); else el.setAttribute(a, String(v));
    el.setAttribute('data-nr', '');
  }
  function restore(R) {
    const els = Array.from(R.querySelectorAll('[data-nr]')); if (R.hasAttribute && R.hasAttribute('data-nr')) els.push(R);
    for (const el of els) {
      const o = ORIG.get(el);
      if (o) for (const a in o) { if (o[a] === null) el.removeAttribute(a); else el.setAttribute(a, o[a]); }
      ORIG.delete(el); el.removeAttribute('data-nr');
    }
  }
  function setVar(el, name, v) {
    let o = VARS.get(el); if (!o) { o = {}; VARS.set(el, o); }
    if (!(name in o)) o[name] = el.style.getPropertyValue(name);
    if (v) el.style.setProperty(name, v); else if (o[name]) el.style.setProperty(name, o[name]); else el.style.removeProperty(name);
  }
  function resolveRoot(root, d) {
    d = d || doc;
    if (typeof root === 'function') root = root();
    if (typeof root === 'string') { try { root = d.querySelector(root); } catch (e) { root = null; } }
    return root || d.body;
  }
  function surfacesIn(R, sel) {
    if (!sel) return [];
    const out = [];
    try { if (R.matches && R.matches(sel)) out.push(R); out.push(...R.querySelectorAll(sel)); } catch (e) { console.warn('noise-remix: bad surfaces selector', sel); }
    return out.filter(el => !el.closest('[data-nr-ui]'));
  }
  function applyRecipe(recipe, opts) {
    opts = opts || {};
    const r = normalize(recipe, true), R = resolveRoot(opts.root, opts.doc), d = R.ownerDocument, H = opts.Hand || d.defaultView.Hand;
    if (!H) throw new Error('hand.js is not loaded in this document');
    restore(R);
    if (!r.on) {
      H.clear(R); setVar(R, '--hand-color', ''); setVar(R, '--hand-font', '');
      d.defaultView.__handDone = true; return { on: false, locked: 0 };
    }
    setVar(R, '--hand-color', r.ink);
    setVar(R, '--hand-font', r.font ? `'${r.font}', 'Ink Free', 'Segoe Print', cursive` : '');
    for (const el of surfacesIn(R, opts.surfaces)) {
      if (r.grain === 'off') { if (el.hasAttribute('data-grain')) setAttr(el, 'data-grain', null); continue; }
      if (r.grainLevel !== null) setAttr(el, 'data-grain', r.grainLevel);
      else if (!isNum(el.getAttribute('data-grain'))) setAttr(el, 'data-grain', '');
      if (r.grain) setAttr(el, 'data-grain-kind', r.grain);
      if (r.under || opts.under) setAttr(el, 'data-grain-under', '');
    }
    let locked = 0;
    if (Object.keys(r.locks).length) {
      for (const m of H.keys(R)) {
        const L = r.locks[m.key]; if (!L) continue;
        setAttr(m.el, LEVEL_ATTR[m.kind] || 'data-intensity', L.level); setAttr(m.el, 'data-seed', L.seed); locked++;
      }
    }
    H.apply({ root: R, noise: r.noise, seed: r.seed });
    return { on: true, locked };
  }

  function briefLines(recipe) {
    const r = normalize(recipe, true);
    if (!r.on) return [];
    const inkName = (INKS.find(x => x[1] && x[1].toLowerCase() === r.ink.toLowerCase()) || [])[0];
    const g = r.grain === 'off' ? 'no added grain' : `${r.grain || 'film'} grain at intensity ${fmt(r.grainLevel === null ? r.noise : r.grainLevel)} over flat fills and gradients${r.under ? ', drawn under the content' : ''}`;
    return [
      `Hand-noise recipe (hand-noise skill, intensity 0 computed to 4 loud): noise ${fmt(r.noise)} (${levelName(r.noise)}), seed ${r.seed}.`,
      `Surface: ${g}. Screenshots, charts, tables and real UI stay crisp.`,
      `Hand marks in ${r.ink ? r.ink + (inkName ? ' (' + inkName + ')' : '') : 'the text colour'}${r.font ? ', notes in ' + r.font : ''}: 1–2 emphasis marks per slide or section at most (hand underline, loose circle, marker swipe), at most 2 handwritten notes of 8 words or fewer, one triple underline in the whole piece.`,
      'Structure exact, surface noisy: grid, type and numbers stay computed. The flaws are visual only: no fake typos, no wrong numbers.',
    ];
  }

  /* ---------- the dock (shadow DOM, so no page CSS leaks in or out) ---------- */
  const DOCK_CSS = `
  :host{all:initial;display:block;font:12px/1.4 ui-sans-serif,system-ui,'Segoe UI',sans-serif;
    --fg:#efe8dc;--mut:rgba(239,232,220,.62);--bg:rgba(22,20,17,.97);--line:#3d372e;--btn:#2a2620;--acc:#d9a441;--acc-ink:#1a1712}
  :host([data-inline]){--fg:#1a1a18;--mut:#6d6c66;--bg:transparent;--line:#e2e0d8;--btn:#fff;--acc:#1a1a18;--acc-ink:#fff}
  *{box-sizing:border-box}
  .dock{color:var(--fg);background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:10px 12px 12px;box-shadow:0 12px 32px rgba(0,0,0,.32)}
  :host([data-inline]) .dock{border:0;padding:0;box-shadow:none;border-radius:0}
  .hd{display:flex;align-items:center;gap:8px;cursor:grab;user-select:none}
  :host([data-inline]) .hd{cursor:default}
  .hd b{font-family:Kalam,'Ink Free','Segoe Print',cursive;font-weight:400;font-size:20px;line-height:1;color:var(--acc)}
  :host([data-inline]) .hd b{display:none}
  .sub{color:var(--mut);font-size:11px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:150px}
  .sp{flex:1}
  .r{display:flex;flex-wrap:wrap;gap:6px;align-items:center;margin-top:8px}
  button,select{font:inherit;font-size:12px;color:var(--fg);background:var(--btn);border:1px solid var(--line);border-radius:7px;padding:4px 8px;cursor:pointer;line-height:1.3}
  select{padding:3px 4px;max-width:150px}
  button:hover,select:hover{border-color:var(--acc)}
  button:focus-visible,select:focus-visible,input:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
  button.pri{background:var(--acc);color:var(--acc-ink);border-color:var(--acc);font-weight:600}
  button[aria-pressed="true"]{box-shadow:inset 0 0 0 1.5px var(--acc)}
  button:disabled{opacity:.4;cursor:default;border-color:var(--line)}
  input[type=range]{flex:1;min-width:110px;accent-color:var(--acc);margin:0}
  output{font:600 12px/1 ui-monospace,'Cascadia Mono',Consolas,monospace;min-width:92px;text-align:right}
  .mono{font:11px/1.3 ui-monospace,'Cascadia Mono',Consolas,monospace;color:var(--mut)}
  .lb{color:var(--mut);font-size:11px;min-width:36px}
  .sw{width:22px;height:22px;padding:0;border-radius:50%;background:var(--c);border:1.5px solid var(--line);font-size:10px;color:var(--mut);line-height:1}
  .sw[aria-pressed="true"]{outline:2px solid var(--acc);outline-offset:1px;box-shadow:none}
  input[type=color]{width:26px;height:24px;padding:0;border:1px solid var(--line);border-radius:6px;background:none;cursor:pointer}
  label.ck{display:flex;gap:4px;align-items:center;color:var(--mut);font-size:11px;cursor:pointer}
  .sel{margin-top:6px;min-height:15px}
  details{margin-top:9px;border-top:1px solid var(--line);padding-top:7px}
  summary{cursor:pointer;color:var(--fg);font-size:12px}
  ol{margin:6px 0 0;padding-left:18px;max-height:190px;overflow:auto;display:grid;gap:5px}
  li{cursor:pointer;color:var(--mut);font-size:11.5px} li:hover{color:var(--fg)}
  li b{font:600 10px/1 ui-monospace,Consolas,monospace;text-transform:uppercase;margin-right:5px}
  li.fix b{color:#e0705a} li.warn b{color:#c9932e} li.try b{color:#7fa6cf}
  .msg{min-height:15px;margin-top:7px;color:var(--mut);font-size:11px}
  .off .body .dim{opacity:.42;pointer-events:none}
  .pill{display:none;border:0;background:transparent;padding:7px 13px;border-radius:999px;font:600 12px/1 ui-monospace,'Cascadia Mono',Consolas,monospace;color:var(--fg)}
  :host([data-collapsed]) .dock{padding:0;border-radius:999px}
  :host([data-collapsed]) .hd,:host([data-collapsed]) .body{display:none}
  :host([data-collapsed]) .pill{display:block}
  `;
  const TRAY_CSS = `
  .nr-tray{position:fixed;left:16px;bottom:16px;z-index:2147483646;max-width:min(1060px,calc(100vw - 32px));max-height:72vh;overflow:auto;background:#16140f;color:#efe8dc;border:1px solid #3d372e;border-radius:12px;padding:12px 14px 14px;box-shadow:0 14px 40px rgba(0,0,0,.42);font:12px/1.35 ui-sans-serif,system-ui,'Segoe UI',sans-serif;text-align:left}
  .nr-tray *{box-sizing:border-box}
  .nr-tray .nr-h{display:flex;gap:8px;align-items:center;flex-wrap:wrap;margin-bottom:10px}
  .nr-tray .nr-h b{font-family:Kalam,'Ink Free','Segoe Print',cursive;font-size:20px;font-weight:400;color:#d9a441;line-height:1}
  .nr-tray .nr-t{max-width:260px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .nr-tray .nr-now,.nr-tray .nr-col,.nr-tray .nr-rowh{font:11px/1.3 ui-monospace,'Cascadia Mono',Consolas,monospace;color:rgba(239,232,220,.65)}
  .nr-tray button{font:inherit;color:inherit;background:#2a2620;border:1px solid #4a4339;border-radius:7px;padding:4px 9px;cursor:pointer}
  .nr-tray button:hover{border-color:#d9a441}
  .nr-tray .nr-grid{display:grid;grid-template-columns:62px repeat(5,minmax(150px,1fr));gap:8px}
  .nr-tray .nr-col{text-align:center;align-self:end}
  .nr-tray .nr-rowh{align-self:center}
  .nr-cell{position:relative;min-height:88px;padding:16px 12px;border-radius:8px;overflow:hidden;cursor:pointer;display:flex;align-items:center;justify-content:center;outline:1px solid rgba(255,255,255,.08);text-align:center}
  .nr-cell:hover{outline:2px solid #d9a441}
  .nr-cell.nr-on{outline:2.5px solid #efe8dc}
  .nr-cell .nr-tag{position:absolute;right:6px;top:5px;font:10px/1 ui-monospace,Consolas,monospace;color:#fff;mix-blend-mode:difference;opacity:.7;z-index:99}
  .nr-hover{position:fixed;z-index:2147483645;pointer-events:none;border:2px dashed #d9a441;border-radius:5px;box-shadow:0 0 0 9999px rgba(0,0,0,.08);transition:all .08s ease-out;display:none}
  .nr-hover.nr-flash{border-style:solid;box-shadow:none}
  .nr-hover span{position:absolute;left:-2px;top:-22px;background:#d9a441;color:#1a1712;font:600 11px/1 ui-monospace,Consolas,monospace;padding:4px 6px;border-radius:4px;white-space:nowrap}
  `;
  function lightCss() {
    if (doc.getElementById('nr-light-css')) return;
    const s = doc.createElement('style'); s.id = 'nr-light-css'; s.textContent = TRAY_CSS; (doc.head || doc.documentElement).appendChild(s);
  }

  function dockHTML(A, inline) {
    const L = A.labels || {};
    const inks = INKS.map(([n, v]) => `<button class="sw" data-ink="${v}" title="Pen: ${esc(n)}${v ? ' ' + v : ''}" style="--c:${v || 'transparent'}">${v ? '' : 'A'}</button>`).join('');
    const fonts = FONTS.map(([n, v]) => `<option value="${esc(v)}">${esc(n)}</option>`).join('');
    const grains = GRAINS.map(([v, n]) => `<option value="${v}">${esc(n)}</option>`).join('');
    const levels = '<option value="">grain = dial</option>' + [0, 1, 2, 3, 4].map(l => `<option value="${l}">grain ${l} ${NAMES[l]}</option>`).join('');
    const words = MARKS_FOR_WORDS.map(([k, s, t, title]) => `<button class="mk" data-mark="${k}:${s}" title="${esc(title)}" disabled>${esc(t)}</button>`).join('');
    return `<style>${DOCK_CSS}</style>
    <div class="dock" part="dock">
      <div class="hd" data-drag><b>Noise</b><span class="sub">${esc(A.title || A.name || '')}</span><span class="sp"></span>
        <label class="ck" title="Turn the hand layer on or off"><input type="checkbox" data-k="on"> on</label>
        ${inline ? '' : '<button data-a="collapse" title="Collapse (Alt+N hides the dock)">–</button>'}</div>
      <div class="body">
        <div class="r dim"><input type="range" min="0" max="4" step="0.25" data-k="noise" aria-label="Noise intensity, 0 computed to 4 loud"><output data-o="noise"></output></div>
        <div class="r dim"><button class="pri" data-a="remix" title="New seed for everything that isn't locked">${esc(L.remix || 'Remix')}</button><span class="mono" data-o="seed"></span><span class="sp"></span>
          <button data-a="lockall" title="Keep every mark exactly as it is drawn now">Lock all</button><button data-a="unlock" title="Let every mark follow the dial again">Unlock</button>
          <button data-a="before" title="Hold to see it without the hand">Before</button></div>
        <div class="r dim"><span class="lb">Pen</span>${inks}<input type="color" data-k="inkc" title="Custom pen colour"><select data-k="font" title="Handwriting for notes">${fonts}</select></div>
        <div class="r dim"><span class="lb">Grain</span><select data-k="grain" title="Grain kind on the surfaces">${grains}</select><select data-k="grainLevel" title="Grain level">${levels}</select>
          <label class="ck" title="Grain under the content: text and screenshots stay crisp"><input type="checkbox" data-k="under"> under</label></div>
        <div class="r dim"><button data-a="pick" title="Click a mark or a surface on the canvas to see it at every level and lock the one you like">Pick a mark</button>
          <span class="lb">Words</span>${words}</div>
        <div class="sel mono dim" data-o="sel">Select a few words on the canvas to mark them.</div>
        <details data-o="auditbox"><summary data-o="audit">Audit</summary><ol data-o="findings"></ol></details>
        <div class="r"><button data-a="copy" title="The recipe as JSON">Copy recipe</button><button data-a="brief" title="Plain lines for a brief or prompt">Copy brief lines</button>
          <button data-a="html">${esc(A.exportLabel || 'Download HTML')}</button></div>
        <div class="msg" data-o="msg" role="status"></div>
      </div>
      <button class="pill" data-a="expand"></button>
    </div>`;
  }

  async function copyText(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {
      const t = doc.createElement('textarea'); t.value = text; t.setAttribute('data-nr-ui', ''); t.style.cssText = 'position:fixed;left:-9999px;top:0';
      doc.body.appendChild(t); t.select(); let ok = false; try { ok = doc.execCommand('copy'); } catch (e2) {} t.remove(); return ok;
    }
  }
  const elOf = n => (n && n.nodeType === 1 ? n : n && n.parentElement) || null;

  /* ---------- one connected tool ---------- */
  const HOOKED = new WeakSet();
  let CURRENT = null;
  class Dock {
    constructor(A) {
      this.A = Object.assign({ name: 'page', surfaces: null, defaultOn: false }, A || {});
      this.store = 'noise-remix:' + this.A.name + ':' + ((global.location && global.location.pathname) || '');
      this._seen = undefined; this.r = normalize(null, this.A.defaultOn); this.rows = 2; this.lastRange = null;
      this.adopt(true);
      if (QS.get('noise') !== null || QS.get('seed') !== null) {   // ?noise=&seed= try a look without saving it
        if (isNum(QS.get('noise'))) { this.r.noise = clamp(+QS.get('noise'), 0, 4); this.r.on = true; }
        if (isNum(QS.get('seed'))) this.r.seed = Math.floor(+QS.get('seed')) || 1;
      }
      lightCss();
      this.ui();
      this.bind();
      if (this.A.observe) this.watch();
      ensureHand(doc).then(H => { if (!H.config.root) H.config.root = this.rootEl(); }).catch(e => this.say(e.message));
      this.refresh();
    }
    rootEl() { return resolveRoot(this.A.root); }
    adopt(first) {   // the tool's saved recipe wins when it changes under us (Open JSON, Undo, another tab)
      let g = null;
      if (this.A.get) { try { g = this.A.get(); } catch (e) { g = null; } }
      else { try { const s = localStorage.getItem(this.store); g = s ? JSON.parse(s) : null; } catch (e) { g = null; } }
      const j = JSON.stringify(g == null ? null : g);
      if (j === this._seen) return false;
      this._seen = j;
      this.r = g ? normalize(g, true) : (first && this.A.initial ? normalize(this.A.initial(), this.A.defaultOn) : normalize(null, this.A.defaultOn));
      return true;
    }
    save() {
      const copy = JSON.parse(JSON.stringify(this.r)); this._seen = JSON.stringify(copy);
      if (this.A.set) { try { this.A.set(copy); } catch (e) { console.warn('noise-remix set', e); } }
      else { try { localStorage.setItem(this.store, this._seen); } catch (e) {} }
    }
    update(patch, opts) {
      this.r = normalize(Object.assign(this.r, patch || {}), true);
      this.save(); this.sync();
      if (!opts || opts.draw !== false) this.refresh();
    }
    refresh() {
      if (this.dead) return Promise.resolve();
      if (this._busy) { this._again = true; return this._busy; }
      this._busy = (async () => {
        try {
          const H = await ensureHand(doc);
          do {
            this._again = false;
            await nextFrame();
            this.adopt();
            const R = this.rootEl(); if (!R) break;
            if (doc.fonts && doc.fonts.ready) await doc.fonts.ready;
            if (this.r.font && doc.fonts && doc.fonts.load) { try { await doc.fonts.load(`24px "${this.r.font}"`); } catch (e) {} }
            if (this._before) { H.clear(R); this.frames(); continue; }
            applyRecipe(this.r, { root: R, surfaces: this.A.surfaces, Hand: H });
            this.frames();
          } while (this._again);
          this.sync(); this.auditSoon();
        } catch (e) { console.warn('noise-remix', e); this.say('Could not draw: ' + e.message); }
        finally { this._busy = null; }
        try { doc.dispatchEvent(new CustomEvent('noise-remix:drawn', { detail: { name: this.A.name, recipe: JSON.parse(JSON.stringify(this.r)) } })); } catch (e) {}
      })();
      return this._busy;
    }
    async applyTo(el, extra) {   // another copy of the same content (a print copy): same seeds, same locks
      const H = await ensureHand(doc);
      if (doc.fonts && doc.fonts.ready) await doc.fonts.ready;
      return applyRecipe(this.r, Object.assign({ root: el, surfaces: this.A.surfaces, Hand: H }, extra || {}));
    }
    briefLines() { return briefLines(this.r); }
    recipe() { return JSON.parse(JSON.stringify(this.r)); }
    setRecipe(r) { this.r = normalize(r, true); this.save(); this.sync(); return this.refresh(); }

    /* iframes (same origin only): the same recipe on their body */
    frames() {
      if (!this.A.frames) return;
      let list = []; try { list = Array.from(doc.querySelectorAll(this.A.frames)); } catch (e) { return; }
      for (const f of list) {
        if (!HOOKED.has(f)) { HOOKED.add(f); f.addEventListener('load', () => this.frame(f)); }
        this.frame(f);
      }
    }
    async frame(f) {
      let d = null; try { d = f.contentDocument; } catch (e) { return; }
      if (!d || !d.body || !d.body.childElementCount) return;
      try {
        const H = await ensureHand(d);
        if (d.fonts && d.fonts.ready) await d.fonts.ready;
        if (this._before) { H.clear(d.body); return; }
        applyRecipe(this.r, { root: d.body, surfaces: this.A.frameSurfaces || 'body', under: this.A.frameUnder !== false, Hand: H });
      } catch (e) { console.warn('noise-remix frame', e); }
    }
    watch() {
      const t = resolveRoot(this.A.observe); if (!t || typeof MutationObserver === 'undefined') return;
      const ours = n => n.nodeType !== 1 ? !(n.nodeType === 3 && n.nodeValue.trim()) : (n.classList.contains('hand-gen') || n.classList.contains('hand-wrap') || n.classList.contains('hand-defs') || !!n.closest('[data-nr-ui]'));
      let timer = null;
      this.mo = new MutationObserver(recs => {
        if (recs.some(rec => [...rec.addedNodes, ...rec.removedNodes].some(n => !ours(n)))) { clearTimeout(timer); timer = setTimeout(() => this.refresh(), 90); }
      });
      this.mo.observe(t, { childList: true, subtree: true });
    }

    /* ---------- UI ---------- */
    ui() {
      const mount = this.A.mount ? resolveRoot(this.A.mount) : null, inline = !!(this.A.mount && mount && mount !== doc.body);
      const host = this.host = doc.createElement('div');
      host.setAttribute('data-nr-ui', ''); host.setAttribute('data-hand-ignore', ''); host.className = 'noise-remix-dock';
      if (inline) { host.setAttribute('data-inline', ''); mount.appendChild(host); }
      else {
        host.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:2147483647;width:356px;max-width:calc(100vw - 32px)';
        try { const p = JSON.parse(localStorage.getItem('noise-remix:dock-pos') || 'null'); if (p && p.left >= 0 && p.top >= 0 && p.left < innerWidth - 60 && p.top < innerHeight - 40) Object.assign(host.style, { left: p.left + 'px', top: p.top + 'px', right: 'auto', bottom: 'auto' }); } catch (e) {}
        doc.body.appendChild(host);
        let c = null; try { c = localStorage.getItem('noise-remix:collapsed:' + this.A.name); } catch (e) {}
        if (c === '1' || (c === null && this.A.collapsed)) host.setAttribute('data-collapsed', '');
      }
      this.inline = inline;
      const sr = this.sr = host.attachShadow({ mode: 'open' });
      sr.innerHTML = dockHTML(this.A, inline);
      this.$ = s => sr.querySelector(s);
      this.hover = doc.createElement('div'); this.hover.className = 'nr-hover'; this.hover.setAttribute('data-nr-ui', ''); this.hover.setAttribute('data-hand-ignore', ''); doc.body.appendChild(this.hover);
      this.sync();
    }
    sync() {
      if (!this.sr) return;
      const r = this.r, $ = this.$;
      $('.dock').classList.toggle('off', !r.on);
      $('[data-k="on"]').checked = r.on;
      $('[data-k="noise"]').value = r.noise;
      $('[data-o="noise"]').textContent = `${fmt(r.noise)} ${levelName(r.noise)}`;
      $('[data-o="seed"]').textContent = 'seed ' + r.seed;
      const n = Object.keys(r.locks).length;
      $('[data-a="unlock"]').textContent = n ? `Unlock ${n}` : 'Unlock'; $('[data-a="unlock"]').disabled = !n;
      this.sr.querySelectorAll('.sw').forEach(b => b.setAttribute('aria-pressed', String((b.getAttribute('data-ink') || '').toLowerCase() === r.ink.toLowerCase())));
      if (r.ink) $('[data-k="inkc"]').value = r.ink.length === 4 ? '#' + r.ink.slice(1).split('').map(c => c + c).join('') : r.ink.slice(0, 7);
      $('[data-k="font"]').value = r.font;
      $('[data-k="grain"]').value = r.grain;
      $('[data-k="grainLevel"]').value = r.grainLevel === null ? '' : String(r.grainLevel);
      $('[data-k="under"]').checked = r.under;
      $('[data-a="pick"]').setAttribute('aria-pressed', String(!!this.picking));
      $('.pill').textContent = r.on ? `Noise ${fmt(r.noise)} · seed ${r.seed}` : 'Noise off';
    }
    say(t) { if (!this.sr) return; const m = this.$('[data-o="msg"]'); m.textContent = t || ''; clearTimeout(this._sayT); if (t) this._sayT = setTimeout(() => { m.textContent = ''; }, 6000); }
    bind() {
      const sr = this.sr, $ = this.$;
      sr.addEventListener('input', e => {
        const k = e.target.getAttribute('data-k'); if (!k) return;
        if (k === 'noise') this.update({ noise: +e.target.value, on: true });
        if (k === 'inkc') this.update({ ink: e.target.value });
      });
      sr.addEventListener('change', e => {
        const k = e.target.getAttribute('data-k'); if (!k) return;
        if (k === 'on') this.update({ on: e.target.checked });
        if (k === 'font') this.update({ font: e.target.value });
        if (k === 'grain') this.update({ grain: e.target.value });
        if (k === 'grainLevel') this.update({ grainLevel: e.target.value === '' ? null : +e.target.value });
        if (k === 'under') this.update({ under: e.target.checked });
      });
      // keep the page's text selection when a mark button is pressed
      sr.addEventListener('mousedown', e => { if (e.target.closest && e.target.closest('.mk')) e.preventDefault(); });
      sr.addEventListener('click', e => {
        const b = e.target.closest && e.target.closest('button'); if (!b) return;
        const a = b.getAttribute('data-a'), ink = b.getAttribute('data-ink'), mk = b.getAttribute('data-mark');
        if (ink !== null) return this.update({ ink, on: true });
        if (mk) { const [k, s] = mk.split(':'); return this.markSelection(k, +s); }
        if (a === 'remix') { this.update({ seed: Math.floor(Math.random() * 99998) + 1, on: true }); this.say('New seed. Locked marks kept their shape.'); }
        if (a === 'lockall') this.lockAll();
        if (a === 'unlock') { this.update({ locks: {} }); this.say('Every mark follows the dial again.'); }
        if (a === 'pick') this.pick();
        if (a === 'copy') copyText(JSON.stringify(this.r, null, 2)).then(ok => this.say(ok ? 'Recipe copied.' : 'Copy blocked by the browser.'));
        if (a === 'brief') { const t = briefLines(this.r).join('\n'); copyText(t || 'Noise is off.').then(ok => this.say(ok ? 'Brief lines copied.' : 'Copy blocked by the browser.')); }
        if (a === 'html') { if (this.A.exportHtml) this.A.exportHtml(this); else this.download(); }
        if (a === 'collapse') { this.host.setAttribute('data-collapsed', ''); this.sync(); try { localStorage.setItem('noise-remix:collapsed:' + this.A.name, '1'); } catch (e) {} }
        if (a === 'expand') { this.host.removeAttribute('data-collapsed'); try { localStorage.setItem('noise-remix:collapsed:' + this.A.name, '0'); } catch (e) {} }
      });
      const before = $('[data-a="before"]');
      const hold = on => { if (this._before === on) return; this._before = on; before.setAttribute('aria-pressed', String(on)); this.refresh(); };
      before.addEventListener('pointerdown', () => hold(true));
      ['pointerup', 'pointerleave', 'pointercancel'].forEach(ev => before.addEventListener(ev, () => hold(false)));
      before.addEventListener('keydown', e => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); hold(true); } });
      before.addEventListener('keyup', () => hold(false));
      sr.addEventListener('click', e => {
        const li = e.target.closest && e.target.closest('li[data-i]'); if (!li) return;
        const f = (this.findings || [])[+li.getAttribute('data-i')]; if (f && f.el) this.flash(f.el, f.level);
      });
      if (!this.inline) {   // drag the floating dock by its header
        const hd = $('[data-drag]');
        hd.addEventListener('pointerdown', e => {
          if (e.target.closest('button,input,label,select')) return;
          const r0 = this.host.getBoundingClientRect(), x0 = e.clientX, y0 = e.clientY; hd.setPointerCapture(e.pointerId);
          const mv = ev => { const l = clamp(r0.left + ev.clientX - x0, 0, innerWidth - 80), t = clamp(r0.top + ev.clientY - y0, 0, innerHeight - 40); Object.assign(this.host.style, { left: l + 'px', top: t + 'px', right: 'auto', bottom: 'auto' }); };
          const up = () => { hd.removeEventListener('pointermove', mv); hd.removeEventListener('pointerup', up); const r = this.host.getBoundingClientRect(); try { localStorage.setItem('noise-remix:dock-pos', JSON.stringify({ left: Math.round(r.left), top: Math.round(r.top) })); } catch (e) {} };
          hd.addEventListener('pointermove', mv); hd.addEventListener('pointerup', up);
        });
      }
      this._key = e => {
        if (e.altKey && (e.key === 'n' || e.key === 'N') && !this.inline) { e.preventDefault(); this.host.style.display = this.host.style.display === 'none' ? '' : 'none'; }
        if (e.key === 'Escape') { if (this.picking) this.pick(false); else if (this.tray) this.closeTray(); }
      };
      doc.addEventListener('keydown', this._key);
      this._selT = null;
      this._sel = () => { clearTimeout(this._selT); this._selT = setTimeout(() => this.readSelection(), 60); };
      doc.addEventListener('selectionchange', this._sel);
    }
    readSelection() {
      const s = doc.getSelection(), R = this.rootEl(), out = this.$('[data-o="sel"]');
      const set = (rg, msg) => { this.lastRange = rg; this.sr.querySelectorAll('.mk').forEach(b => { b.disabled = !rg; }); out.textContent = msg; };
      if (!s || !s.rangeCount || s.isCollapsed) { if (doc.activeElement !== this.host) set(null, 'Select a few words on the canvas to mark them.'); return; }
      const rg = s.getRangeAt(0), a = elOf(rg.startContainer), b = elOf(rg.endContainer);
      if (!R || !a || !b || !R.contains(a) || !R.contains(b) || a.closest('[data-nr-ui]')) return set(null, 'Select a few words on the canvas to mark them.');
      if (this.A.canMark && !this.A.canMark(rg)) return set(null, 'A mark stays inside one text block.');
      const t = rg.toString().trim().replace(/\s+/g, ' ');
      if (!t) return set(null, 'Select a few words on the canvas to mark them.');
      const n = t.split(' ').length;
      set(rg.cloneRange(), `"${t.length > 38 ? t.slice(0, 36) + '…' : t}"${n > 5 ? ' · long: 1–4 words mark best' : ''}`);
    }
    markSelection(kind, strokes) {
      const rg = this.lastRange; if (!rg) return this.say('Select a few words on the canvas first.');
      const span = doc.createElement('span'); span.setAttribute('data-hand', kind); if (strokes > 1) span.setAttribute('data-strokes', String(strokes));
      try { rg.surroundContents(span); } catch (e) { span.appendChild(rg.extractContents()); rg.insertNode(span); }
      span.querySelectorAll('.hand-gen').forEach(n => n.remove());
      try { doc.getSelection().removeAllRanges(); } catch (e) {}
      this.lastRange = null; this.readSelection();
      if (!this.r.on) this.update({ on: true }, { draw: false });
      if (this.A.onMark) this.A.onMark(span, kind); else this.refresh();
      this.say(kind === 'underline' && strokes >= 3 ? 'Triple underline: keep it for the one thesis line.' : 'Marked. Pick it to try other levels.');
    }
    lockAll() {
      const H = global.Hand, R = this.rootEl(); if (!H || !R) return;
      const locks = Object.assign({}, this.r.locks); let n = 0;
      for (const m of H.marks(R)) if (!m.locked && m.seed != null && !locks[m.key]) { locks[m.key] = { level: m.level, seed: m.seed }; n++; }
      this.update({ locks }, { draw: false }); this.say(n ? `${n} marks locked. Remix now only moves new ones.` : 'Nothing new to lock.');
    }
    download() {
      const clone = doc.documentElement.cloneNode(true);
      clone.querySelectorAll('[data-nr-ui], #nr-light-css, script[src*="noise-remix"]').forEach(n => n.remove());
      clone.setAttribute('data-hand-baked', ''); clone.removeAttribute('data-hand-manual');
      const blob = new Blob(['<!DOCTYPE html>\n' + clone.outerHTML], { type: 'text/html' }), u = URL.createObjectURL(blob), a = doc.createElement('a');
      a.href = u; a.download = (doc.title || 'page').replace(/[^\w-]+/g, '-').replace(/^-|-$/g, '') + '.hand.html'; doc.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(u), 4000);
      this.say('Saved with the marks baked in; it opens the same anywhere.');
    }

    /* ---------- audit ---------- */
    auditSoon() { clearTimeout(this._auT); this._auT = setTimeout(() => this.audit(), 250); }
    audit() {
      const H = global.Hand, R = this.rootEl(); if (!H || !R || !this.sr) return;
      let f = [];
      if (this.r.on) { try { f = H.audit({ root: R }); } catch (e) { console.warn('noise-remix audit', e); } }
      this.findings = f;
      const c = k => f.filter(x => x.level === k).length;
      this.$('[data-o="audit"]').textContent = !this.r.on ? 'Audit (hand is off)' : f.length ? `Audit · ${c('fix')} fix · ${c('warn')} warn · ${c('try')} try` : 'Audit · nothing to fix';
      this.$('[data-o="findings"]').innerHTML = f.slice(0, 40).map((x, i) => `<li class="${esc(x.level)}" data-i="${i}" title="Show it"><b>${esc(x.level)}</b>${esc(x.where)}: ${esc(x.msg)}</li>`).join('');
    }
    flash(el, label) {
      try { el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'smooth' }); } catch (e) {}
      setTimeout(() => {
        const rc = el.getBoundingClientRect(); if (!rc.width && !rc.height) return;
        Object.assign(this.hover.style, { display: 'block', left: rc.left - 4 + 'px', top: rc.top - 4 + 'px', width: rc.width + 8 + 'px', height: rc.height + 8 + 'px' });
        this.hover.classList.add('nr-flash'); this.hover.innerHTML = label ? `<span>${esc(label)}</span>` : '';
        clearTimeout(this._flT); this._flT = setTimeout(() => { this.hover.style.display = 'none'; this.hover.classList.remove('nr-flash'); }, 1600);
      }, 320);
    }

    /* ---------- pick a mark -> variant tray ---------- */
    markAt(x, y) {
      const H = global.Hand, R = this.rootEl(); if (!H || !R) return null;
      let best = null, bestArea = Infinity, bestText = false;
      for (const m of H.marks(R)) {
        const rc = m.el.getBoundingClientRect();
        if (!(x >= rc.left && x <= rc.right && y >= rc.top && y <= rc.bottom)) continue;
        const area = rc.width * rc.height, text = m.kind !== 'grain';
        if ((text && !bestText) || (text === bestText && area < bestArea)) { best = m; bestArea = area; bestText = text; }
      }
      return best;
    }
    pick(on) {
      this.picking = on === undefined ? !this.picking : !!on;
      if (this.picking && !this.r.on) this.update({ on: true });
      if (this.picking) {
        if (!this._pk) {
          const inUi = e => e.composedPath().some(n => n && n.nodeType === 1 && n.hasAttribute && n.hasAttribute('data-nr-ui'));
          this._pk = {
            move: e => {
              if (inUi(e)) return; const m = this.markAt(e.clientX, e.clientY);
              if (!m) { this.hover.style.display = 'none'; return; }
              const rc = m.el.getBoundingClientRect();
              Object.assign(this.hover.style, { display: 'block', left: rc.left - 4 + 'px', top: rc.top - 4 + 'px', width: rc.width + 8 + 'px', height: rc.height + 8 + 'px' });
              this.hover.classList.remove('nr-flash'); this.hover.innerHTML = `<span>${esc(m.kind)} · ${fmt(m.level)}${m.locked ? ' · locked' : ''}</span>`;
            },
            down: e => { if (inUi(e)) return; if (this.markAt(e.clientX, e.clientY)) { e.preventDefault(); e.stopPropagation(); } },
            click: e => {
              if (inUi(e)) return; const m = this.markAt(e.clientX, e.clientY); if (!m) return;
              e.preventDefault(); e.stopPropagation(); this.pick(false); this.rows = 2; this.openTray(m.key);
            },
          };
        }
        doc.addEventListener('mousemove', this._pk.move, true); doc.addEventListener('mousedown', this._pk.down, true); doc.addEventListener('click', this._pk.click, true);
        doc.documentElement.style.cursor = 'crosshair';
        this.say('Pick mode: click a mark or a surface. Esc to stop.');
      } else if (this._pk) {
        doc.removeEventListener('mousemove', this._pk.move, true); doc.removeEventListener('mousedown', this._pk.down, true); doc.removeEventListener('click', this._pk.click, true);
        doc.documentElement.style.cursor = ''; this.hover.style.display = 'none';
      }
      this.sync();
    }
    cellFor(src, kind, level, seed, R) {
      const cell = doc.createElement('div'); cell.className = 'nr-cell';
      const opaque = n => { for (; n && n.nodeType === 1; n = n.parentElement) { const c = getComputedStyle(n).backgroundColor; if (c && c !== 'transparent' && !/rgba\([^)]*,\s*0\)$/.test(c)) return c; } return '#ffffff'; };
      cell.style.backgroundColor = opaque(src);   // the paper the mark sits on
      const own = getComputedStyle(src).backgroundImage;
      if (kind === 'grain' && own && own !== 'none') { cell.style.backgroundImage = own; cell.style.backgroundSize = 'cover'; cell.style.backgroundPosition = 'center'; }
      const rs = getComputedStyle(R);
      for (const v of ['--hand-color', '--hand-font']) { const x = rs.getPropertyValue(v).trim(); if (x) cell.style.setProperty(v, x); }
      if (kind === 'grain') {
        const g = doc.createElement('div');
        g.style.cssText = 'position:absolute;inset:0';
        g.setAttribute('data-grain', String(level)); g.setAttribute('data-seed', String(seed));
        g.setAttribute('data-grain-kind', src.getAttribute('data-grain-kind') || 'film');
        if (src.hasAttribute('data-grain-under')) g.setAttribute('data-grain-under', '');
        cell.appendChild(g);
      } else {
        const c = src.cloneNode(true), cs = getComputedStyle(src), fs = parseFloat(cs.fontSize) || 16, nfs = Math.min(fs, 30), k = nfs / fs;
        c.querySelectorAll('.hand-gen').forEach(n => n.remove());
        [c, ...c.querySelectorAll('*')].forEach(n => ['id', 'data-nr', 'data-hand-last', 'contenteditable', 'data-path', 'data-to', 'data-place', 'data-placed'].forEach(a => n.removeAttribute(a)));
        c.removeAttribute('style');
        Object.assign(c.style, { fontFamily: cs.fontFamily, fontWeight: cs.fontWeight, fontStyle: cs.fontStyle, fontSize: nfs + 'px', lineHeight: '1.25',
          letterSpacing: cs.letterSpacing === 'normal' ? 'normal' : (parseFloat(cs.letterSpacing) * k) + 'px', textTransform: cs.textTransform, color: cs.color,
          display: kind === 'box' || kind === 'bracket' ? 'block' : 'inline', maxWidth: '100%', margin: '0', position: 'relative' });
        c.setAttribute(LEVEL_ATTR[kind] || 'data-intensity', String(level)); c.setAttribute('data-seed', String(seed));
        cell.appendChild(c);
      }
      cell.insertAdjacentHTML('beforeend', `<span class="nr-tag">${level}</span>`);
      cell.dataset.level = level; cell.dataset.seed = seed;
      return cell;
    }
    openTray(key) {
      const H = global.Hand, R = this.rootEl(); if (!H || !R) return;
      const m = H.marks(R).find(x => x.key === key);
      if (!m) { this.closeTray(); return this.say('That mark is gone (its words changed, or the slide moved).'); }
      this.trayKey = key;
      const lock = this.r.locks[key], cur = { level: m.level, seed: m.seed != null ? m.seed : this.r.seed };
      const seeds = [cur.seed]; for (let i = 1; seeds.length < this.rows; i++) { const s = hash(key + '|' + this.r.seed + '|' + i); if (!seeds.includes(s)) seeds.push(s); }
      const tray = this.tray || (this.tray = doc.createElement('div'));
      tray.className = 'nr-tray'; tray.setAttribute('data-nr-ui', ''); tray.setAttribute('data-hand-ignore', '');
      if (!tray.isConnected) doc.body.appendChild(tray);
      const text = (m.el.textContent || '').trim().replace(/\s+/g, ' ');
      const removable = m.el.hasAttribute('data-hand') && m.kind === m.el.getAttribute('data-hand') && /^(SPAN|MARK|EM|STRONG|B|I|U|S)$/.test(m.el.tagName);
      tray.innerHTML = `<div class="nr-h"><b>${esc(m.kind)}</b>${text ? `<span class="nr-t">"${esc(text.slice(0, 80))}"</span>` : ''}
        <span class="nr-now">now: ${fmt(cur.level)} ${levelName(cur.level)} · seed ${cur.seed} · ${lock ? 'locked' : m.locked ? 'set in the page' : 'follows the dial'}</span><span style="flex:1"></span>
        ${lock ? '<button data-t="unlock" title="Follow the dial again">Unlock</button>' : `<button data-t="lock" title="Keep it exactly like this">Lock as drawn</button>`}
        ${removable ? '<button data-t="remove" title="Take the mark off these words">Remove mark</button>' : ''}
        <button data-t="more" title="Two more hands">More seeds</button><button data-t="close" title="Esc">Close</button></div>
        <div class="nr-grid"><span></span>${[0, 1, 2, 3, 4].map(l => `<span class="nr-col">${l} ${NAMES[l]}</span>`).join('')}</div>`;
      const grid = tray.querySelector('.nr-grid');
      seeds.forEach((sd, i) => {
        grid.insertAdjacentHTML('beforeend', `<span class="nr-rowh">${i ? 'seed' : 'this seed'}<br>${sd}</span>`);
        for (let l = 0; l <= 4; l++) {
          const c = this.cellFor(m.el, m.kind, l, sd, R);
          if (sd === cur.seed && Math.abs(l - cur.level) < 0.01) c.classList.add('nr-on');
          c.title = `Lock ${m.kind} at ${l} (${NAMES[l]}), seed ${sd}`;
          grid.appendChild(c);
        }
      });
      grid.querySelectorAll('.nr-cell').forEach(c => { try { H.apply({ root: c }); } catch (e) { console.warn('noise-remix cell', e); } });
      tray.onclick = e => {
        const c = e.target.closest('.nr-cell'), t = e.target.closest('button') && e.target.closest('button').getAttribute('data-t');
        if (c) return this.lockKey(key, +c.dataset.level, +c.dataset.seed);
        if (t === 'lock') return this.lockKey(key, cur.level, cur.seed);
        if (t === 'unlock') { const L = Object.assign({}, this.r.locks); delete L[key]; this.update({ locks: L }, { draw: false }); return this.refresh().then(() => this.openTray(key)); }
        if (t === 'more') { this.rows = Math.min(8, this.rows + 2); return this.openTray(key); }
        if (t === 'close') return this.closeTray();
        if (t === 'remove') return this.removeMark(m.el, key);
      };
    }
    lockKey(key, level, seed) {
      const L = Object.assign({}, this.r.locks); L[key] = { level, seed };
      this.update({ locks: L }, { draw: false });
      this.say(`Locked at ${level} (${levelName(level)}), seed ${seed}.`);
      return this.refresh().then(() => this.openTray(key));
    }
    removeMark(el, key) {
      const parent = el.parentNode; if (!parent) return;
      el.querySelectorAll('.hand-gen').forEach(n => n.remove());
      const L = Object.assign({}, this.r.locks); delete L[key];
      while (el.firstChild) parent.insertBefore(el.firstChild, el);
      parent.removeChild(el); this.closeTray();
      this.update({ locks: L }, { draw: false });
      if (this.A.onMark) this.A.onMark(elOf(parent), null); else this.refresh();
      this.say('Mark removed.');
    }
    closeTray() { if (this.tray) { this.tray.remove(); this.tray = null; } this.trayKey = null; }
    destroy() {
      this.dead = true; this.pick(false); this.closeTray();
      if (this.mo) this.mo.disconnect();
      doc.removeEventListener('keydown', this._key); doc.removeEventListener('selectionchange', this._sel);
      if (this.host) this.host.remove(); if (this.hover) this.hover.remove();
      const R = this.rootEl(); if (R && global.Hand) { restore(R); global.Hand.clear(R); }
      if (CURRENT === this) CURRENT = null;
    }
  }

  function connect(A) { if (CURRENT && CURRENT.A.name === (A && A.name)) CURRENT.destroy(); CURRENT = new Dock(A); return CURRENT; }
  const NoiseRemix = {
    VERSION, connect, applyRecipe, briefLines, normalize, ensureHand,
    refresh: () => (CURRENT ? CURRENT.refresh() : Promise.resolve()),
    current: () => CURRENT,
    INKS, FONTS, GRAINS: GRAINS.map(g => g[0]), LEVELS: NAMES,
  };
  global.NoiseRemix = NoiseRemix;

  if (PAGE) {   // page mode: the whole page is the canvas; its own data-grain surfaces are the grain surfaces
    const go = () => connect({
      name: 'page', title: doc.title || 'this page', root: doc.body, surfaces: '[data-grain]', defaultOn: true,
      initial: () => { const H = global.Hand, g = doc.querySelector('[data-grain]'); return { on: true, noise: H ? H.config.noise : 2, seed: H ? H.config.seed : 1, grain: g ? '' : 'film' }; },
    });
    if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', go); else go();
  }
})(window);
