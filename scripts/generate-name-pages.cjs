/* Run from the repository root after changing name or pronunciation data. */
const fs = require('node:fs');
const path = require('node:path');
const build = function(namesData, pronunciationData, index, sitemap, orikiData) {
  const names = JSON.parse(namesData.match(/window\.MAMAS_NAMES\s*=\s*(\[.*\]);/)[1]);
  const pronunciations = JSON.parse(pronunciationData.match(/window\.MAMAS_PRONUNCIATION_DATA\s*=\s*(\{.*\});/)[1]);
  const oriki = JSON.parse(orikiData.match(/window\.MAMAS_ORIKI_DETAILS\s*=\s*(\{.*\});/)[1]);
  const detail = n=>oriki[n.c+'|'+n.n];
  const isOriki = n=>n.c==='Oriki'||!!detail(n);
  const matches = (n,c)=>c==='Oriki'?isOriki(n):n.c===c;
  const origin = 'https://www.mamaslove.ng';
  const esc = s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const slug = s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
  const url = n=>'/baby-names/'+slug(n.c)+'/'+slug(n.n);
  const label = c=>c==='Yoruba'?'Yorùbá':c==='Oriki'?'Yorùbá Oríkì':c;
  const gender = g=>g==='girl'?'Girl':g==='boy'?'Boy':'Unisex';
  if(new Set(names.map(url)).size!==names.length) throw new Error('Duplicate name URL');
  const files = {};
  const groups = [...new Set(names.map(n=>n.c))];
  for (const name of names) {
    const praise = detail(name);
    const meaning = praise?praise.meaning:name.m;
    const group = names.filter(n=>praise?isOriki(n):n.c===name.c);
    const pos = group.indexOf(name);
    const related = [...group.slice(pos+1,pos+5), ...group.slice(Math.max(0,pos-4),pos)].slice(0,6);
    const pron = pronunciations[name.c+'|'+name.n]||name.n;
    const title = `${name.n} ${praise?(meaning?'Oríkì praise-name meaning, pronunciation & usage':'Oríkì praise-name, pronunciation & usage'):(meaning?'name meaning, pronunciation & origin':'name, pronunciation & origin')}${names.filter(n=>n.n===name.n).length>1?' ('+label(name.c)+')':''} | Mama’s Love`;
    const description = praise?`${name.n} is a Yorùbá personal praise-name (Oríkì). ${[praise.meaning,praise.context].filter(Boolean).join(' ')}`.trim():`${name.n} is ${name.c==='English'?'an English-language':name.c==='Oriki'?'a Yorùbá Oríkì':'a '+label(name.c)} ${name.g==='unisex'?'unisex name':name.g+' name'}. ${meaning?meaning+' ':''}Explore its pronunciation and download a personalised baby name card.`;
    files[url(name).slice(1)+'.html'] = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6737830482121192" crossorigin="anonymous"></script>
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#352044">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${esc(origin+url(name))}">
<meta property="og:type" content="website">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${esc(origin+url(name))}">
<base href="/">
<link rel="icon" href="/favicon.ico">
<link rel="stylesheet" href="/assets/footer.css?v=contact-1">
<link rel="stylesheet" href="/assets/site-effects.css?v=discover-1">
<link rel="stylesheet" href="/assets/navigation.css?v=polish-1">
<link rel="stylesheet" href="/assets/site-review.css?v=floral-1">
<link rel="stylesheet" href="/assets/names.css?v=discover-1">
<link rel="stylesheet" href="/assets/discovery.css?v=discover-1">
<link rel="stylesheet" href="/assets/name-detail.css?v=1">
<script src="/assets/navigation.js?v=copy-3" defer></script>
<script src="/assets/site-footer.js?v=copy-3" defer></script>
<script src="/assets/name-card.js?v=${meaning?'auto-pron-1':'no-meaning-1'}" defer></script>
<script src="/assets/name-detail.js?v=1" defer></script>
<script src="/assets/social.js?v=facebook-2" defer></script>
</head>
<body>
<main id="main" class="name-detail" data-name="${esc(name.n)}" data-gender="${esc(name.g)}" data-category="${esc(name.c)}" data-meaning="${esc(meaning)}" data-pronunciation="${esc(pron)}">
<nav class="name-breadcrumb" aria-label="Breadcrumb"><a href="/">Home</a> › <a href="/names">Baby names</a> › <a href="/names#origin-${slug(praise?'Oriki':name.c)}">${esc(praise?'Yorùbá Oríkì':label(name.c))}</a> › <span>${esc(name.n)}</span></nav>
<div class="name-detail-grid">
<section class="name-detail-info">
<span class="name-detail-origin">${esc(praise?'Yorùbá Oríkì':label(name.c))} · ${gender(name.g)}</span>
<h1>${esc(name.n)}</h1>
<dl>${meaning?`<dt>${praise?'Oríkì meaning':'Name meaning'}</dt><dd>${esc(meaning)}</dd>`:''}${praise&&praise.spelling?`<dt>Yorùbá spelling</dt><dd lang="yo">${esc(praise.spelling)}</dd>`:''}<dt>Pronunciation</dt><dd>${esc(pron)}</dd><dt>Name collection</dt><dd>${esc(praise?'Yorùbá Oríkì':name.c==='English'?'English-language usage':label(name.c))}</dd><dt>Usage</dt><dd>${gender(name.g)}</dd></dl>
${praise&&praise.context?`<section class="oriki-description"><h2>Meaning and traditional use</h2><p>${esc(praise.context)}</p><p>This is an individual praise-name (orúkọ-oríkì). Lineage praise poetry may add further detail specific to the family.</p></section>\n`:''}<p class="name-detail-note">Pronunciation is an approximate guide. Meanings may vary with spelling, language and family tradition.${praise?' Oríkì praise-names may carry additional lineage meaning.':''}</p>
<button id="saveName" type="button" class="name-detail-button" aria-pressed="false">♡ Save name</button>
<a class="name-detail-back" href="/names#nameFinder">Browse all baby names</a>
</section>
<section class="name-detail-preview" aria-labelledby="cardHeading"><h2 id="cardHeading">Your ${esc(name.n)} name card</h2><canvas id="detailCanvas" width="1800" height="1350" role="img" aria-label="${esc(name.n)} name card preview"></canvas><label for="detailTheme">Card colour</label><select id="detailTheme"><option value="plum">Orchid garden</option><option value="rose">Rose bouquet</option><option value="sage">Sage blossoms</option></select><button class="name-detail-button" id="detailDownload" type="button" disabled>Download name card ↓</button><p id="detailStatus" role="status" aria-live="polite">Preparing preview…</p></section>
</div>
<section class="name-detail-related"><h2>More ${esc(praise?'Yorùbá Oríkì':label(name.c))} names</h2><ul>${related.map(n=>`<li><a href="${url(n)}"><strong>${esc(n.n)}</strong>${(praise&&detail(n)?detail(n).meaning:n.m)?`<span>${esc(praise&&detail(n)?detail(n).meaning:n.m)}</span>`:''}</a></li>`).join('')}</ul></section>
</main>
<footer><p>Mama’s Love · <a href="/names">Baby names and meanings</a></p></footer>
</body>
</html>
`;
  }
  const directory=`<!-- NAME_DIRECTORY_START -->
<section class="name-directory shell" id="all-name-links" aria-labelledby="name-directory-heading">
<h2 id="name-directory-heading">Explore all ${names.length} baby names</h2>
${groups.map(c=>`<details id="origin-${slug(c)}"><summary>${esc(label(c))} names (${names.filter(n=>matches(n,c)).length})</summary><ul>${names.filter(n=>matches(n,c)).map(n=>`<li><a href="${url(n)}">${esc(n.n)}</a></li>`).join('')}</ul></details>`).join('\n')}
</section>
<!-- NAME_DIRECTORY_END -->`;
  if(index.includes('<!-- NAME_DIRECTORY_START -->')) index=index.replace(/<!-- NAME_DIRECTORY_START -->[\s\S]*?<!-- NAME_DIRECTORY_END -->/,directory);
  else index=index.replace('</main>',directory+'\n</main>');
  files['names.html']=index;
  const cleaned=sitemap.replace(/\s*<url><loc>https:\/\/www\.mamaslove\.ng\/baby-names\/[^<]*<\/loc><\/url>/g,'');
  files['sitemap.xml']=cleaned.replace('</urlset>',names.map(n=>`  <url><loc>${origin+url(n)}</loc></url>`).join('\n')+'\n</urlset>');
  files['sitemap-baby-names.xml']='<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+names.map(n=>`  <url><loc>${origin+url(n)}</loc></url>`).join('\n')+'\n</urlset>\n';
  return files;
};
const files = build(...['assets/names-data.js','assets/name-pronunciation-data.js','names.html','sitemap.xml','assets/oriki-details.js'].map(p=>fs.readFileSync(p,'utf8')));
for(const [file,html] of Object.entries(files)){fs.mkdirSync(path.dirname(file),{recursive:true});fs.writeFileSync(file,html)}
console.log('Generated',Object.keys(files).length-3,'name pages and updated the index and sitemap.');
