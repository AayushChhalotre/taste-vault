/* Taste Vault ⇄ hand-noise dock (noise-remix). Load after app.js:
     <script src="vendor/noise-remix/noise-remix.js" defer></script>
     <script src="noise-remix.adapter.js" defer></script>
   Update the vendored copy with: python -E <hand-noise skill>/scripts/hand.py connect <this folder>

   What it does, without touching app.js:
   - grain (and any hand marks you add) on the style specimens (.style-preview), redrawn whenever the grid re-renders;
     screenshots and real-UI references are never textured;
   - the open pattern specimen (#detailSpecimen) gets the same recipe, with the grain kept under its UI;
   - when the hand is on, every copied design brief ends with the recipe, so a build carries the same surface.
   The recipe is saved in this browser (localStorage), separate from data/gallery.json. */
(function () {
  'use strict';
  if (!window.NoiseRemix) { console.warn('noise-remix.adapter: load vendor/noise-remix/noise-remix.js first'); return; }
  const nr = NoiseRemix.connect({
    name: 'taste-vault',
    title: 'Taste Vault specimens',
    root: '#grid',
    surfaces: '.style-preview',
    observe: '#grid',
    frames: '#detailSpecimen',
    frameSurfaces: 'body',
    frameUnder: true,
    defaultOn: false,
    collapsed: true,
    labels: { remix: 'Remix noise' },
  });
  window.TasteVaultNoise = nr;

  // Briefs carry the recipe while the hand is on. app.js keeps its functions as page globals, so wrap them in place.
  function withRecipe(text) {
    const lines = NoiseRemix.briefLines(nr.recipe());
    return lines.length && typeof text === 'string' ? `${text}\n\nSurface treatment (hand-noise recipe):\n${lines.map(l => '- ' + l).join('\n')}` : text;
  }
  function wrap(name) {
    const f = window[name];
    if (typeof f !== 'function' || f.__noiseRemix) return false;
    const g = function () { return withRecipe(f.apply(this, arguments)); };
    g.__noiseRemix = true;
    window[name] = g;
    return true;
  }
  const names = ['buildBrief', 'styleBrief'];
  const tryWrap = () => names.map(wrap);
  tryWrap();
  document.addEventListener('DOMContentLoaded', tryWrap);
  // the collection brief is assembled inline in app.js around buildBrief(), so it is covered by the buildBrief wrap
})();
