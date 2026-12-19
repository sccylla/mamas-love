'use strict';
const fs = require('node:fs');
const path = require('node:path');
const origin = 'https://www.mamaslove.ng';
const excluded = new Set(['api','assets','data','downloads','lib','scripts','tests','node_modules','admin']);
const familyRoots = new Set(['family','name-collections','family-tools','pregnancy-guide','pregnancy-week','baby-development','baby-month','parenting-guides','guides']);
const escape = value => value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
function attr(tag, name) {
  return tag.match(new RegExp('\\b'+name+'\\s*=\\s*(?:"([^"]*)"|\\x27([^\\x27]*)\\x27|([^\\s>]+))','i'))?.slice(1).find(v=>v!==undefined);
}
function collect(root) {
  const pages = new Set();
  function walk(dir, relative='') {
    for (const entry of fs.readdirSync(dir,{withFileTypes:true})) {
      if (entry.name.startsWith('.') || excluded.has(entry.name)) continue;
      const rel=relative?relative+'/'+entry.name:entry.name;
      const full=path.join(dir,entry.name);
      if(entry.isDirectory()){walk(full,rel);continue;}
      if(!entry.isFile() || !rel.endsWith('.html') || /(^|\/)(admin|404|500)(?:\.html|\/)/i.test(rel))continue;
      const html=fs.readFileSync(full,'utf8');
      const head=html.split(/<\/head>/i)[0];
      if((head.match(/<meta\b[^>]*>/gi)||[]).some(tag=>/^(robots|googlebot)$/i.test(attr(tag,'name')||'') && /\b(noindex|none)\b/i.test(attr(tag,'content')||'')))continue;
      const canonical=(head.match(/<link\b[^>]*>/gi)||[]).find(tag=>/\bcanonical\b/i.test(attr(tag,'rel')||''));
      const route='/'+rel.replace(/(^|\/)index\.html$/,'$1').replace(/\.html$/,'').replace(/\/$/,'');
      const expected=route==='/'?'/':route;
      let url;
      try { url=new URL(canonical?attr(canonical,'href'):expected,origin); } catch { continue; }
      if(url.origin!==origin||url.search||url.hash||url.pathname!==expected)continue;
      pages.add(url.href);
    }
  }
  walk(root);
  return [...pages].sort();
}
function xml(urls) {
  if(!urls.length||urls.length>50000)throw new Error('Invalid sitemap URL count: '+urls.length);
  return '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.map(url=>'  <url><loc>'+escape(url)+'</loc></url>').join('\n')+'\n</urlset>\n';
}
function generate(root) {
  const all=[...new Set([...collect(root),origin+'/blog'])].sort();
  const names=all.filter(url=>new URL(url).pathname.startsWith('/baby-names/'));
  const family=all.filter(url=>familyRoots.has(new URL(url).pathname.split('/')[1]));
  for(const [file,urls] of [['sitemap.xml',all],['sitemap-baby-names.xml',names],['sitemap-family.xml',family]]) {
    fs.writeFileSync(path.join(root,file),xml(urls));
    console.log(file+': '+urls.length+' canonical URLs');
  }
}
if(require.main===module)generate(path.resolve(__dirname,'..'));
module.exports={collect,generate,xml};
