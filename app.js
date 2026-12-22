'use strict';
const $ = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let DATA, STYLES, active='all', query='', sort='newest', currentId=null, uploadUrl=null, toastTimer, kindFilter='all', useCaseFilter='all', portfolioTypeFilter='all';
let selected=new Set(), prefs={includeDna:false,overrides:''};
try { prefs={...prefs,...JSON.parse(localStorage.getItem('taste-vault-preferences')||'{}')}; selected=new Set(JSON.parse(localStorage.getItem('taste-vault-selection')||'[]').slice(0,3)); } catch {}
const collectionFor = id => DATA.collections.find(c=>c.id===id);
const entryFor = id => DATA.entries.find(e=>e.id===id);
const imagePath = e => 'images/'+e.file.split('/').map(encodeURIComponent).join('/');
const patternAssetPath = p => p?'images/'+String(p).split('/').map(encodeURIComponent).join('/'):'';
const isPattern = e => e && e.kind==='pattern' && e.pattern;
const isPortfolio = e => e && e.kind==='portfolio' && e.portfolio;
function originalSourceUrl(e){const candidate=e.portfolio?.sourceUrl||e.source?.url||e.sourceUrl||e.url;if(!candidate)return'';try{const url=new URL(candidate);return url.protocol==='http:'||url.protocol==='https:'?url.href:'';}catch{return'';}}
function saveLocal(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch{}}
function notify(message){clearTimeout(toastTimer); const host=[...document.querySelectorAll('dialog[open]')].at(-1)||document.body;host.append($('toast'));$('toast').textContent=message;$('toast').classList.add('show');toastTimer=setTimeout(()=>$('toast').classList.remove('show'),2600);}
function openDialog(id){$(id).showModal();}
function closeDialog(id){$(id).close();}
function tags(words){return (words||[]).map(v=>`<span>${esc(v)}</span>`).join('');}
function setActive(id){active=(id==='all'||id==='patterns'||id==='portfolio-view'||id==='styles'||collectionFor(id))?id:'all';kindFilter='all';useCaseFilter='all';portfolioTypeFilter='all';history.replaceState(null,'','#'+active);render();}
function entrySearchText(e){const p=isPattern(e)?e.pattern:null,pf=isPortfolio(e)?e.portfolio:null;return [e.title,e.family,e.note,...e.vocabulary,collectionFor(e.collection)?.name,p?p.patternKind:'',p?(p.useCases||[]).join(' '):'',p?Object.keys(p.transformCounts||{}).join(' '):'',p?(p.copyPairs||[]).map(c=>c.label+' '+c.short+' '+c.long).join(' '):'',pf?pf.role:'',pf?pf.type:'',pf?(pf.themes||[]).join(' '):'',pf?(pf.angles||[]).join(' '):'',pf?pf.dissection:'',pf?pf.sourceUrl:''].join(' ').toLowerCase();}
function visibleEntries(){let entries=DATA.entries.filter(e=>{if(active==='patterns'&&!isPattern(e))return false;if(active==='portfolio-view'&&!isPortfolio(e))return false;if(active!=='all'&&active!=='patterns'&&active!=='portfolio-view'&&e.collection!==active)return false;if(active==='patterns'&&useCaseFilter!=='all'&&!(e.pattern.useCases||[]).includes(useCaseFilter))return false;if(active==='portfolio-view'&&portfolioTypeFilter!=='all'&&(!isPortfolio(e)||e.portfolio.type!==portfolioTypeFilter))return false;if(active!=='patterns'&&kindFilter==='patterns'&&!isPattern(e))return false;if(active!=='patterns'&&kindFilter==='screenshots'&&isPattern(e))return false;return !query||entrySearchText(e).includes(query);});return entries.sort(sort==='name'?(a,b)=>a.title.localeCompare(b.title):(a,b)=>b.added.localeCompare(a.added));}
function renderFilters(){
 const bar=$('filterBar');if(!bar)return;
 if(active==='styles'){bar.hidden=true;bar.innerHTML='';return;}
 if(active==='portfolio-view'){
  const types=[...new Set(DATA.entries.filter(isPortfolio).map(e=>e.portfolio.type).filter(Boolean))].sort();
  if(!types.length){bar.hidden=true;bar.innerHTML='';return;}
  bar.hidden=false;
  bar.innerHTML=`<button type="button" class="filter-chip${portfolioTypeFilter==='all'?' active':''}" data-pt="all">All types</button>`+types.map(t=>`<button type="button" class="filter-chip${portfolioTypeFilter===t?' active':''}" data-pt="${esc(t)}">${esc(t)}</button>`).join('');
  bar.querySelectorAll('[data-pt]').forEach(b=>b.onclick=()=>{portfolioTypeFilter=b.dataset.pt;render();});
  return;
 }
 if(active==='patterns'){
  const cases=[...new Set(DATA.entries.filter(isPattern).flatMap(e=>e.pattern.useCases||[]))].sort();
  if(!cases.length){bar.hidden=true;bar.innerHTML='';return;}
  bar.hidden=false;
  bar.innerHTML=`<button type="button" class="filter-chip${useCaseFilter==='all'?' active':''}" data-uc="all">All use cases</button>`+cases.map(u=>`<button type="button" class="filter-chip${useCaseFilter===u?' active':''}" data-uc="${esc(u)}">${esc(u)}</button>`).join('');
  bar.querySelectorAll('[data-uc]').forEach(b=>b.onclick=()=>{useCaseFilter=b.dataset.uc;render();});
  return;
 }
 const scope=DATA.entries.filter(e=>active==='all'||e.collection===active);
 const pats=scope.filter(isPattern).length;
 if(!pats){bar.hidden=true;bar.innerHTML='';return;}
 bar.hidden=false;
 bar.innerHTML=`<button type="button" class="filter-chip${kindFilter==='all'?' active':''}" data-kf="all">All (${scope.length})</button><button type="button" class="filter-chip${kindFilter==='screenshots'?' active':''}" data-kf="screenshots">Screenshots (${scope.length-pats})</button><button type="button" class="filter-chip${kindFilter==='patterns'?' active':''}" data-kf="patterns">Patterns (${pats})</button>`;
 bar.querySelectorAll('[data-kf]').forEach(b=>b.onclick=()=>{kindFilter=b.dataset.kf;render();});
}
function visibleStyles(){return STYLES.styles.filter(s=>!query||[s.name,...s.vocabulary,...s.recognize].join(' ').toLowerCase().includes(query)).sort(sort==='name'?(a,b)=>a.name.localeCompare(b.name):()=>0);}
function renderNav(){
 const nav=(id,label,count,icon)=>`<button class="nav-item${active===id?' active':''}" data-collection="${esc(id)}"${active===id?' aria-current="page"':''}>${icon}<span>${esc(label)}</span><span class="nav-count">${count}</span></button>`;
 const patternCount=DATA.entries.filter(isPattern).length, portfolioCount=DATA.entries.filter(isPortfolio).length;
 $('libraryNav').innerHTML=nav('all','All references',DATA.entries.length,'<span class="nav-icon" aria-hidden="true">▦</span>')+nav('patterns','Patterns',patternCount,'<span class="nav-icon" aria-hidden="true">▶</span>')+nav('portfolio-view','Portfolios',portfolioCount,'<span class="nav-icon" aria-hidden="true">◇</span>')+nav('styles','Style guide',STYLES.styles.length,'<span class="nav-icon" aria-hidden="true">◈</span>');
 $('collectionNav').innerHTML=DATA.collections.map(c=>nav(c.id,c.name,DATA.entries.filter(e=>e.collection===c.id).length,`<span class="collection-dot" style="--dot:${/^#[0-9a-f]{6}$/i.test(c.accent)?c.accent:'#8b91a0'}" aria-hidden="true"></span>`)).join('');
 $('collectionCount').textContent=DATA.collections.length;
 $('libraryCount').textContent=DATA.entries.length+' references · '+DATA.collections.length+' collections';
 $('collectionSelect').innerHTML='<option value="all">All references</option><option value="patterns">Patterns ('+patternCount+')</option><option value="portfolio-view">Portfolios ('+portfolioCount+')</option>'+DATA.collections.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('')+'<option value="styles">Style guide</option>';
 $('collectionSelect').value=active;
  document.querySelectorAll('[data-collection]').forEach(button=>button.onclick=()=>setActive(button.dataset.collection));
  const arcButtons=[...document.querySelectorAll('.arc-navigation .nav-item')],arcCenter=(arcButtons.length-1)/2;
  arcButtons.forEach((button,index)=>button.style.setProperty('--lift',`${Math.abs(index-arcCenter)*2}px`));
}
function positionCategoryCards(track){
  const rows=new Map(),horizontal=getComputedStyle(track).display!=='grid';
  track.querySelectorAll('.category-card').forEach(button=>{
    const row=horizontal?0:button.offsetTop;
    if(!rows.has(row))rows.set(row,[]);
    rows.get(row).push(button);
  });
  rows.forEach(buttons=>{
    const centers=buttons.map(button=>button.offsetLeft+button.offsetWidth/2);
    const midpoint=horizontal?track.scrollLeft+track.clientWidth/2:(Math.min(...centers)+Math.max(...centers))/2;
    const half=horizontal?Math.max(1,track.clientWidth/2-32):Math.max(1,(Math.max(...centers)-Math.min(...centers))/2);
    buttons.forEach((button,index)=>{
      const distance=Math.min(1,Math.abs(centers[index]-midpoint)/half);
      button.style.setProperty('--arc-lift',`${Math.round(distance*distance*24)}px`);
    });
  });
}
function renderCategories(){
  const track=$('categoryTrack');if(!track)return;
  const viewCards=[
    {id:'all',name:'All references',count:DATA.entries.length,icon:'▦'},
    {id:'patterns',name:'Patterns',count:DATA.entries.filter(isPattern).length,icon:'▶'},
    {id:'portfolio-view',name:'Portfolios',count:DATA.entries.filter(isPortfolio).length,icon:'◇'},
    {id:'styles',name:'Style guide',count:STYLES.styles.length,icon:'◈'}
  ];
  const cards=[...viewCards,...DATA.collections.map(c=>({id:c.id,name:c.name,count:DATA.entries.filter(e=>e.collection===c.id).length,accent:c.accent}))];
  track.innerHTML=cards.map(c=>{
    const isActive=c.id===active;
    const mark=c.icon?`<span class="cat-icon" aria-hidden="true">${c.icon}</span>`:`<span class="cat-dot" style="background:${/^#[0-9a-f]{6}$/i.test(c.accent||'')?c.accent:'#8b91a0'}" aria-hidden="true"></span>`;
    return `<button type="button" class="category-card squiggly${c.icon?' view-card':''}${isActive?' active':''}" data-collection="${esc(c.id)}" aria-pressed="${isActive}">${mark}<span class="cat-name">${esc(c.name)}</span><span class="cat-count">${c.count}</span></button>`;
  }).join('');
  track.querySelectorAll('[data-collection]').forEach(button=>button.onclick=()=>setActive(button.dataset.collection));
  track.onscroll=()=>positionCategoryCards(track);
  requestAnimationFrame(()=>positionCategoryCards(track));
  if(!window.categoryArcResizeBound){window.categoryArcResizeBound=true;window.addEventListener('resize',()=>requestAnimationFrame(()=>positionCategoryCards($('categoryTrack'))));}
}
function render(){
  renderNav();
  renderCategories();
 const collection=collectionFor(active), isStyles=active==='styles', isPatternsView=active==='patterns', isPortfoliosView=active==='portfolio-view', list=isStyles?visibleStyles():visibleEntries();
 $('pageTitle').firstChild.textContent=isStyles?'Style guide':isPatternsView?'Patterns':isPortfoliosView?'Portfolios':collection?.name||'All references';
 $('resultCount').textContent=list.length;
 $('pageDescription').textContent=isStyles?'Explore the visual languages behind the work.':isPatternsView?'Recorded interaction flows with verbatim copy shifts, measured motion DNA, and clickable specimens.':isPortfoliosView?'Personal portfolios, studio sites, and curated directories with roles, themes, and dissection angles.':collection?'A different point of view. Saved for the right project.':'Collect what catches your eye. Make it your own.';
 $('collectionDetailsButton').hidden=!collection;
 $('browseHint').hidden=isStyles;
 renderFilters();
 $('footerCount').textContent=list.length+(isStyles?' styles':' references')+(query?' matching “'+$('searchInput').value+'”':' in view');
 $('emptyState').hidden=list.length>0;
 $('grid').innerHTML=isStyles?list.map(styleCard).join(''):list.map(referenceCard).join('');
 document.querySelectorAll('[data-open]').forEach(b=>b.onclick=()=>openReference(b.dataset.open));
 document.querySelectorAll('[data-select]').forEach(b=>b.onclick=()=>toggleSelection(b.dataset.select));
 document.querySelectorAll('[data-style-brief]').forEach(b=>b.onclick=()=>copyText(styleBrief(b.dataset.styleBrief)));
 document.querySelectorAll('[data-style-vocabulary]').forEach(b=>b.onclick=()=>copyText(STYLES.styles.find(s=>s.id===b.dataset.styleVocabulary).vocabulary.join(', '),'Vocabulary copied'));
 renderTray();
}
const referencePath = e => (DATA.meta.imagesPath||'images/')+e.file;
function referenceCard(e){const pat=isPattern(e),pf=isPortfolio(e)?e.portfolio:null,badge=pat?`<span class="pattern-badge">▶ ${esc(e.pattern.capture?.copyPairs||0)} pairs · ${esc(e.pattern.patternKind||'pattern')}</span>`:pf?`<span class="pattern-badge portfolio-badge">${esc(pf.type)} portfolio</span>`:e.verdict?`<span class="pattern-badge verdict-badge">Ranked ${esc(e.verdict.rank||'')} by you</span>`:e.review&&e.review.status==='pending'?`<span class="pattern-badge review-badge">To review${e.motion?' · motion':''}</span>`:'',meta=pat?`${esc(collectionFor(e.collection).name)} · ${esc((e.pattern.useCases||[])[0]||'interaction')}`:pf?`${esc(pf.role)} · ${esc((pf.themes||[])[0]||'portfolio')}`:esc(collectionFor(e.collection).name);return `<article class="reference-card${pat?' is-pattern':''}${pf?' is-portfolio':''}"><button class="select-reference${selected.has(e.id)?' selected':''}" data-select="${esc(e.id)}" aria-label="${selected.has(e.id)?'Deselect':'Select'} ${esc(e.title)} for comparison" aria-pressed="${selected.has(e.id)}">${selected.has(e.id)?'✓':'+'}</button><button class="image-button" data-open="${esc(e.id)}" aria-label="Open ${esc(e.title)}"><img loading="lazy" src="${imagePath(e)}" alt="${esc(e.title)}">${badge}<span class="open-label">${pat?'Open specimen ↗':pf?'View portfolio ↗':'View reference ↗'}</span></button><div class="card-meta"><div><h2>${esc(e.title)}</h2><p><span class="collection-dot" style="--dot:${/^#[0-9a-f]{6}$/i.test(collectionFor(e.collection).accent)?collectionFor(e.collection).accent:'#8b91a0'}" aria-hidden="true"></span>${meta}</p></div><span class="card-arrow" aria-hidden="true">↗</span></div></article>`;}
function styleCard(s){return `<article class="style-card"><div class="style-preview spx-${esc(s.id)}">${SPECIMENS[s.id]||''}</div><div class="style-copy"><h2>${esc(s.name)}</h2><p>${s.recognize.map(esc).join(' · ')}</p><div class="tags">${tags(s.vocabulary)}</div>${s.warning?`<p class="style-warning">${esc(s.warning)}</p>`:''}<div class="style-links">${s.canonical.filter(c=>/^https?:\/\//.test(c.url)).map(c=>`<a href="${esc(c.url)}" target="_blank" rel="noopener noreferrer">${esc(c.name)} ↗</a>`).join('')}</div><div class="style-actions"><button class="button" data-style-brief="${esc(s.id)}">Copy brief</button><button class="button quiet" data-style-vocabulary="${esc(s.id)}">Vocabulary</button></div></div></article>`;}
function renderTray(){
 $('compareTray').hidden=!selected.size;
 $('trayThumbs').innerHTML=[...selected].map(id=>{const e=entryFor(id);return `<img src="${imagePath(e)}" alt="${esc(e.title)}">`;}).join('');
 $('selectionCount').textContent=selected.size+' / 3 selected';
 $('compareButton').disabled=selected.size<2;
 if(currentId){$('detailSelect').textContent=selected.has(currentId)?'Remove from comparison':'Select to compare';$('detailSelect').setAttribute('aria-pressed',selected.has(currentId));}
}
function toggleSelection(id){
 const focused=document.activeElement?.dataset?.select;
 if(selected.has(id))selected.delete(id);else if(selected.size<3)selected.add(id);else{notify('Three selected. Remove one to add another.');return;}
 saveLocal('taste-vault-selection',[...selected]);render();
 if(focused)document.querySelector(`[data-select="${CSS.escape(focused)}"]`)?.focus();
}
function setStageView(mode){
 const e=entryFor(currentId);if(!e||!isPattern(e))return;
 const a=e.pattern.assets||{}, spec=$('detailSpecimen'), img=$('detailImage'), stage=$('imageStage');
 document.querySelectorAll('.stage-tab').forEach(b=>b.classList.toggle('active',b.dataset.stage===mode));
 stage.classList.remove('zoomed');$('zoomButton').textContent='Zoom in';$('zoomButton').setAttribute('aria-pressed','false');
 if(mode==='specimen'&&a.specimen){
  img.hidden=true;spec.hidden=false;$('zoomButton').hidden=true;stage.classList.add('has-specimen');
  const url=patternAssetPath(a.specimen);if(spec.dataset.src!==url){spec.src=url;spec.dataset.src=url;}
 }else{
  spec.hidden=true;img.hidden=false;$('zoomButton').hidden=false;stage.classList.remove('has-specimen');
  const target=mode==='keyframes'?a.keyframeSheet:mode==='diff'?(a.diffs&&a.diffs[0]):a.contactSheet;
  img.src=target?patternAssetPath(target):imagePath(e);
 }
}
function openReference(id){
 const e=entryFor(id);if(!e)return;currentId=id;
 const list=visibleEntries(), at=list.findIndex(x=>x.id===id), pat=isPattern(e),pf=isPortfolio(e)?e.portfolio:null;
 $('inspectorLabel').textContent=at>=0?`${pf?'Portfolio':pat?'Pattern':'Reference'} ${at+1} of ${list.length}`:(pf?'Portfolio':pat?'Pattern':'Reference');
 $('previousReference').disabled=at<=0;$('nextReference').disabled=at<0||at>=list.length-1;
 $('detailImage').alt=e.title;
 $('detailCollection').textContent=collectionFor(e.collection).name+(pat?' · '+e.pattern.patternKind:pf?' · '+pf.type:'');$('detailTitle').textContent=e.title;$('detailFamily').textContent=e.family;
 const sourceUrl=originalSourceUrl(e),sourceLink=$('detailSourceLink');sourceLink.hidden=!sourceUrl;if(sourceUrl){sourceLink.href=sourceUrl;sourceLink.removeAttribute('title');sourceLink.setAttribute('aria-label','Visit original website for '+e.title);$('detailSourceText').textContent='Visit original website';}else{sourceLink.removeAttribute('href');sourceLink.removeAttribute('title');sourceLink.removeAttribute('aria-label');$('detailSourceText').textContent='';}
 $('detailNote').textContent=e.note||'A visual reference for your next project.';$('detailVocabulary').innerHTML=tags(e.vocabulary);
 $('detailPlacement').textContent=e.heroUsage||'Use the reference to guide composition and hierarchy.';$('detailRecipe').textContent=e.imageRecipe||'No image recipe saved.';$('copyImagePrompt').disabled=!e.imageRecipe;$('recipeDetail').hidden=(pat||pf)&&!e.imageRecipe;
 $('detailPreferenceStatus').textContent=(prefs.includeDna?'Includes your general preferences.':'Reference-led brief · House DNA is off.')+(prefs.overrides.trim()?' Project notes included.':'');
 const vd=e.verdict, rv=e.review;$('verdictSection').hidden=!vd;if(vd){$('detailVerdict').innerHTML=[].concat(vd.quote||[]).map(q=>`<p>“${esc(q)}”</p>`).join('');$('detailVerdictMeta').textContent=[vd.rank?`Ranked ${vd.rank}`:'',vd.date||'',vd.source?'Source: '+vd.source:''].filter(Boolean).join(' · ');}
 $('detailReview').hidden=!(rv&&rv.status==='pending');if(rv&&rv.status==='pending')$('detailReview').textContent=`To review: added by intake${rv.proposedCollection&&rv.proposedCollection!==e.collection?`, proposed collection “${rv.proposedCollection.replace(/^new:/,'new: ')}”`:''}. ${rv.note||''}`.trim();
 $('stageTabs').hidden=!pat;$('patternSummarySection').hidden=!pat;$('portfolioSummarySection').hidden=!pf;$('openSpecimenTab').hidden=!(pat&&e.pattern.assets?.specimen);
 if(pf){
  $('portfolioType').textContent=pf.type;$('portfolioRole').textContent=pf.role;$('portfolioThemes').innerHTML=tags(pf.themes||[]);$('portfolioDissection').textContent=pf.dissection;
  $('portfolioAngles').innerHTML=(pf.angles||[]).map(angle=>`<li>${esc(angle)}</li>`).join('');
  $('portfolioSourceRow').href=pf.sourceRowUrl||'#';$('portfolioSourceRow').hidden=!pf.sourceRowUrl;
 }
 if(pat){
  const p=e.pattern, ms=p.motion?.summary, a=p.assets||{};
  $('openSpecimenTab').href=patternAssetPath(a.specimen);
  $('diffStageTab').hidden=!(a.diffs&&a.diffs.length);
  $('patternUseCases').innerHTML=tags(p.useCases||[]);
  $('patternMotionCard').innerHTML=ms?`<div class="motion-row"><strong>${esc(ms.dominantEasing)}</strong><span>${ms.expandDurationMs}ms open / ${ms.collapseDurationMs}ms close · glow ${ms.glowFadeMs}ms</span></div><code>${esc(ms.cssBezier)}</code>`:`<span class="muted">${p.capture?.copyPairs||0} copy pairs · ${p.capture?.contentStates||0} states</span>`;
  $('patternLinks').innerHTML=[a.specimen?`<a class="button" href="${patternAssetPath(a.specimen)}" target="_blank" rel="noopener">Specimen ↗</a>`:'',a.teardown?`<a class="button" href="${patternAssetPath(a.teardown)}" target="_blank" rel="noopener">Teardown.md ↗</a>`:'',a.copyRules?`<a class="button" href="${patternAssetPath(a.copyRules)}" target="_blank" rel="noopener">Copy rules ↗</a>`:''].join('');
  setStageView(a.specimen?'specimen':'contact');
 }else{
  $('detailSpecimen').hidden=true;$('detailSpecimen').src='';$('detailSpecimen').dataset.src='';
  $('detailImage').hidden=false;$('detailImage').src=imagePath(e);$('zoomButton').hidden=false;$('imageStage').classList.remove('has-specimen');
  $('imageStage').classList.remove('zoomed');$('zoomButton').textContent='Zoom in';$('zoomButton').setAttribute('aria-pressed','false');
 }
 const thumbList=list.length?list:[e];
 $('inspectorThumbs').innerHTML=thumbList.map(item=>`<button type="button" class="inspector-thumb${item.id===id?' active':''}" data-inspector-thumb="${esc(item.id)}" aria-label="Open ${esc(item.title)}"><img src="${imagePath(item)}" alt=""><span>${esc(item.title)}</span></button>`).join('');
 document.querySelectorAll('[data-inspector-thumb]').forEach(button=>button.onclick=()=>openReference(button.dataset.inspectorThumb));
 renderTray();if(!$('inspector').open)openDialog('inspector');$('imageStage').scrollTop=0;$('imageStage').scrollLeft=0;document.querySelector('.detail-panel').scrollTop=0;
}
function navigateReference(delta){const list=visibleEntries(), index=list.findIndex(e=>e.id===currentId);if(index>=0&&list[index+delta])openReference(list[index+delta].id);}
function openComparison(){
 const entries=[...selected].map(entryFor);if(entries.length<2)return;
 $('comparisonGrid').style.setProperty('--compare-columns',entries.length);
 $('comparisonGrid').innerHTML=entries.map(e=>`<article class="compare-item"><div class="compare-image"><img src="${imagePath(e)}" alt="${esc(e.title)}"></div><h3>${esc(e.title)}</h3><p class="detail-family">${esc(e.family)}</p><div class="tags">${tags(e.vocabulary.slice(0,3))}</div><p>${esc(e.note)}</p><button class="button" data-inspect="${esc(e.id)}">Inspect reference ↗</button></article>`).join('');
 document.querySelectorAll('[data-inspect]').forEach(b=>b.onclick=()=>openReference(b.dataset.inspect));openDialog('comparison');
}
function preferenceBrief(){return [prefs.includeDna?`General preferences (defaults, not absolute rules):\n${DATA.dna.constants.map(s=>'- '+s).join('\n')}\nUsually avoid: ${DATA.dna.never.join('; ')}.`:'',prefs.overrides.trim()?`Project-specific directions (take priority):\n${prefs.overrides.trim()}`:'','Follow the selected references and explicit project directions when they differ from general preferences.'].filter(Boolean).join('\n\n');}
function entrySection(e){if(isPortfolio(e)){const p=e.portfolio;return `Portfolio: ${e.title}\nRole: ${p.role} (${p.type})\nSource: ${p.sourceUrl}\nThemes: ${(p.themes||[]).join(', ')}\nDissection: ${p.dissection}\nAngles to borrow: ${(p.angles||[]).join('; ')}\nWhat to borrow: ${e.note}`;}if(isPattern(e)){const p=e.pattern, ms=p.motion?.summary;const rules=(p.interactionRules||[]).map(r=>'- '+r.rule).join('\n');const pairs=(p.copyPairs||[]).map(c=>`- ${c.label}: "${c.short}" → "${c.long}" [${(c.transforms||[]).join(', ')}]`).join('\n');const tok=p.motion?.cssTokens?Object.entries(p.motion.cssTokens).map(([k,v])=>`${k}: ${v};`).join(' '):'';return `Pattern: ${e.title} (${p.patternKind})\nUse cases: ${(p.useCases||[]).join(', ')}\nSpecimen: ${referencePath({file:p.assets?.specimen||e.file})}\nWhat to borrow: ${e.note}\n\nInteraction rules:\n${rules}\n${ms?`\nMotion tokens: ${tok} (${ms.dominantEasing}, overshoot ${ms.maxOvershootPct}%, copy ${ms.copyTransition})\n`:''}\nCopy pairs:\n${pairs}`;}return `Reference: ${e.title}\nScreenshot: ${referencePath(e)}\nAesthetic: ${e.family} (${collectionFor(e.collection).name})\nVocabulary: ${e.vocabulary.join(', ')}\nWhat to borrow: ${e.note}\nComposition: ${e.heroUsage||'Use the reference image for composition.'}${e.imageRecipe?'\nImage recipe: '+e.imageRecipe:''}${e.verdict?`\nVerdict (verbatim, ranked ${e.verdict.rank||'-'}): ${[].concat(e.verdict.quote||[]).map(q=>'"'+q+'"').join(' / ')}`:''}${e.review&&e.review.status==='pending'?'\nStatus: not yet reviewed; check the description against the screenshot.':''}`;}
function buildBrief(entries){return `Build [describe the website or product] for [audience].\nPrimary action: [what the visitor should do].\nRequired content: [sections and copy].\n\n${entries.map(entrySection).join('\n\n---\n\n')}\n\n${entries.length>1?'Use these as a reference set. If they represent different aesthetics, create one direction per reference before choosing one; do not automatically blend them.\n\n':''}${preferenceBrief()}\n\nRead the reference images before designing. Borrow their visual treatment and hierarchy; write for our product and use our content. Do not reuse sample claims or endorsements. Generate original image assets where useful with the available image-generation tool, using the recipes and composition notes. Build real responsive HTML text, controls, and components around those assets. Verify the result in a browser on desktop and mobile.`;}
function styleBrief(id){const s=STYLES.styles.find(x=>x.id===id);return `Build [project] for [audience].\nPrimary action: [action].\n\nAesthetic: ${s.name}\nVocabulary: ${s.vocabulary.join(', ')}\nReferences: ${s.canonical.map(c=>c.name+' '+c.url).join('\n')}\nDirection to explore: ${s.risk}\nImage direction: ${s.imageStyle||'Use type and layout to lead.'}\n\n${preferenceBrief()}\n\nImplement as a responsive interface and verify desktop and mobile in a browser.`;}
function imagePrompt(e){return `${e.imageRecipe}\n\nComposition: ${e.heroUsage||'Use the reference composition.'}\n\nUse ${referencePath(e)} as a style reference. Match treatment, texture, palette and balance while adapting the subject to our project. Return the artwork asset only; keep interface text and controls in code.`;}
async function copyText(text,message='Brief copied'){
 try{await navigator.clipboard.writeText(text);notify(message);}catch{$('copyFallback').value=text;if(!$('copyDialog').open)openDialog('copyDialog');$('copyFallback').focus();$('copyFallback').select();}
}
function openCollection(){const c=collectionFor(active);if(!c)return;$('collectionDialogTitle').textContent=c.name;$('collectionDescription').textContent=c.description;$('collectionUse').textContent=c.deployFor;$('collectionVocabulary').innerHTML=tags(c.vocabulary);$('collectionRisk').textContent=c.risk;openDialog('collectionDialog');}
function openPreferences(){$('includeDna').checked=!!prefs.includeDna;$('projectOverrides').value=prefs.overrides;$('dnaConstants').innerHTML=DATA.dna.constants.map(s=>`<li>${esc(s)}</li>`).join('');$('dnaNever').innerHTML=DATA.dna.never.map(s=>`<li>${esc(s)}</li>`).join('');openDialog('preferences');}
function openAdd(){
 $('addForm').reset();$('uploadPreview').hidden=true;$('uploadError').textContent='';$('uploadLabel').textContent='Choose a screenshot';
 $('referenceCollection').innerHTML=DATA.collections.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
 if(collectionFor(active))$('referenceCollection').value=active;
 openDialog('addDialog');
}
function openCapture(){
 $('captureForm').reset();$('captureError').textContent='';
 $('captureCollection').innerHTML='<option value="">Auto-detect aesthetic family</option>'+DATA.collections.map(c=>`<option value="${esc(c.id)}">${esc(c.name)}</option>`).join('');
 if(collectionFor(active))$('captureCollection').value=active;
 openDialog('captureDialog');
}
async function submitCapture(event){
 event.preventDefault();const url=$('captureUrl').value.trim();if(!url)return;
 $('captureError').textContent='';
 const button=$('runCapture');button.disabled=true;const isVid=/\.(mp4|mov|webm|mkv|m4v|avi)(\?|#|$)/i.test(url);button.textContent=isVid?'Analyzing video & motion…':'Capturing & Analyzing…';
 try{
  const col=$('captureCollection').value;
  const response=await fetch('/api/capture-url',{method:'POST',headers:{"Content-Type":"application/json"},body:JSON.stringify({url,collection:col||undefined})});
  const result=await response.json().catch(()=>({error:'Capture service unavailable.'}));
  if(!response.ok)throw new Error(result.error||'Failed to ingest source.');
  DATA=await (await fetch('data/gallery.json',{cache:'no-store'})).json();query='';$('searchInput').value='';
  if(result.entry&&isPattern(result.entry))setActive('patterns');else if(result.entry&&result.entry.collection)setActive(result.entry.collection);
  closeDialog('captureDialog');notify(`Ingested "${result.entry.title}"!`);
 }catch(err){$('captureError').textContent=err.message;}finally{button.disabled=false;button.textContent='Ingest into Vault';}
}
function fileBase64(file){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=()=>reject(new Error('Unable to read that file.'));reader.readAsDataURL(file);});}
async function submitReference(event){event.preventDefault();const file=$('referenceFile').files[0];if(!file)return;
 $('uploadError').textContent='';if(file.size>20*1024*1024){$('uploadError').textContent='Please choose an image smaller than 20 MB.';return;}
 if(!['image/png','image/jpeg','image/webp'].includes(file.type)){$('uploadError').textContent='Please choose a PNG, JPEG or WebP image.';return;}
 const button=$('saveReference');button.disabled=true;button.textContent='Saving…';
 try{
  const response=await fetch('/api/references',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:$('referenceTitle').value.trim(),collection:$('referenceCollection').value,note:$('referenceNote').value.trim(),vocabulary:$('referenceVocabulary').value.split(',').map(s=>s.trim()).filter(Boolean),imageRecipe:$('referenceRecipe').value.trim(),image:await fileBase64(file)})});
  const result=await response.json().catch(()=>({error:'Saving is unavailable. Start the Taste Vault server and try again.'}));if(!response.ok)throw new Error(result.error||'Could not save this reference.');
  DATA=await (await fetch('data/gallery.json',{cache:'no-store'})).json();query='';$('searchInput').value='';setActive(result.entry.collection);closeDialog('addDialog');notify('Reference saved to your library');
 }catch(error){$('uploadError').textContent=error.message;}finally{button.disabled=false;button.textContent='Save reference';}
}
async function boot(){
 const readOnly=document.querySelector('meta[name="taste-vault-mode"]')?.content==='read-only';
 if(readOnly){
  $('captureUrlButton').hidden=true;$('addButton').hidden=true;
  const note=document.createElement('span');note.className='muted hosted-note';note.textContent='Read-only hosted vault';document.querySelector('.top-actions').append(note);
 }
 try{
  [DATA,STYLES]=await Promise.all(['data/gallery.json','data/styles.json'].map(async url=>{const r=await fetch(url,{cache:'no-store'});if(!r.ok)throw new Error('Unable to load your library.');return r.json();}));
  selected=new Set([...selected].filter(id=>entryFor(id)));setActive(location.hash.slice(1)||'all');
 }catch(error){$('grid').innerHTML=`<div class="empty-state"><h2>Your library couldn't load</h2><p>${esc(error.message)} Refresh the page to try again.</p></div>`;return;}
 $('searchInput').oninput=event=>{query=event.target.value.trim().toLowerCase();render();};$('sortSelect').onchange=event=>{sort=event.target.value;render();};$('collectionSelect').onchange=event=>setActive(event.target.value);
 $('resetSearch').onclick=()=>{query='';$('searchInput').value='';setActive('all');};
 $('clearSelection').onclick=()=>{selected.clear();saveLocal('taste-vault-selection',[]);render();};$('compareButton').onclick=openComparison;$('copyCombinedBrief').onclick=()=>copyText(buildBrief([...selected].map(entryFor)));
 $('detailSelect').onclick=()=>toggleSelection(currentId);$('copyReferenceBrief').onclick=()=>copyText(buildBrief([entryFor(currentId)]));$('copyImagePrompt').onclick=()=>copyText(imagePrompt(entryFor(currentId)),'Image prompt copied');
 $('previousReference').onclick=()=>navigateReference(-1);$('nextReference').onclick=()=>navigateReference(1);
 $('zoomButton').onclick=()=>{const zoomed=$('imageStage').classList.toggle('zoomed');$('zoomButton').textContent=zoomed?'Fit image':'Zoom in';$('zoomButton').setAttribute('aria-pressed',zoomed);};
 $('preferencesButton').onclick=openPreferences;$('savePreferences').onclick=()=>{prefs={includeDna:$('includeDna').checked,overrides:$('projectOverrides').value};saveLocal('taste-vault-preferences',prefs);closeDialog('preferences');notify('Preferences saved');};
 $('collectionDetailsButton').onclick=openCollection;
 $('copyCollectionBrief').onclick=()=>{const c=collectionFor(active);copyText(`Collection: ${c.name}\n${c.description}\nVocabulary: ${c.vocabulary.join(', ')}\nDirection to explore: ${c.risk}\n\n`+buildBrief(DATA.entries.filter(e=>e.collection===active)));};
 $('copyCollectionVocabulary').onclick=()=>copyText(collectionFor(active).vocabulary.join(', '),'Vocabulary copied');
 $('captureUrlButton').onclick=openCapture;$('captureForm').onsubmit=submitCapture;
 $('addButton').onclick=openAdd;$('addForm').onsubmit=submitReference;
 $('referenceFile').onchange=()=>{const file=$('referenceFile').files[0];if(uploadUrl)URL.revokeObjectURL(uploadUrl);$('uploadPreview').hidden=true;$('uploadError').textContent='';if(!file)return;$('uploadLabel').textContent=file.name;if(file.size>20*1024*1024){$('uploadError').textContent='Please choose an image smaller than 20 MB.';return;}uploadUrl=URL.createObjectURL(file);$('uploadPreview').src=uploadUrl;$('uploadPreview').hidden=false;if(!$('referenceTitle').value)$('referenceTitle').value=file.name.replace(/\.[^.]+$/,'').replace(/[-_]/g,' ');};
 document.querySelectorAll('[data-close]').forEach(b=>b.onclick=()=>closeDialog(b.dataset.close));
 document.querySelectorAll('dialog').forEach(dialog=>{dialog.addEventListener('click',event=>{if(event.target!==dialog)return;const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();});dialog.addEventListener('close',()=>{if(dialog.contains($('toast')))document.body.append($('toast'));});});
 document.querySelectorAll('.stage-tab').forEach(b=>b.onclick=()=>setStageView(b.dataset.stage));
 window.addEventListener('hashchange',()=>{const id=location.hash.slice(1);if(id==='all'||id==='patterns'||id==='styles'||collectionFor(id))setActive(id);});
 document.addEventListener('keydown',event=>{const editing=/INPUT|TEXTAREA|SELECT/.test(event.target.tagName);if(event.key==='/'&&!editing&&!document.querySelector('dialog[open]')){event.preventDefault();$('searchInput').focus();}if($('inspector').open&&!editing&&!$('copyDialog').open){if(event.key==='ArrowLeft')navigateReference(-1);if(event.key==='ArrowRight')navigateReference(1);}});
}
boot();
