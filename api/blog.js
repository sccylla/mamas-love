'use strict';
const cms=require('../lib/cms');
const origin='https://www.mamaslove.ng';
const esc=value=>String(value??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const defaultIds=new Set(cms.defaults.map(post=>post.id));
const pathFor=post=>defaultIds.has(post.id)?'/guides/'+post.id:'/blog/'+post.id;
const image=value=>/^\/api\/media\?id=[a-f0-9-]{36}$/.test(value||'')?value:/^[a-z0-9-]+\.(webp|png|jpe?g)$/i.test(value||'')?'/assets/'+value:'/assets/woman.webp';
const validSource=url=>{try{return ['http:','https:'].includes(new URL(url).protocol)}catch{return false}};
function shell(title,description,canonical,body){
  return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>'+esc(title)+' | Mama’s Love</title><meta name="description" content="'+esc(description)+'"><link rel="canonical" href="'+esc(origin+canonical)+'"><base href="/"><link rel="icon" href="/favicon.ico"><script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-6737830482121192" crossorigin="anonymous"></script><link rel="stylesheet" href="/assets/style.css?v=lullaby-3"><link rel="stylesheet" href="/assets/brand.css?v=calm-1"><link rel="stylesheet" href="/assets/navigation.css?v=polish-1"><link rel="stylesheet" href="/assets/footer.css?v=contact-1"><link rel="stylesheet" href="/assets/site-review.css?v=floral-1"><link rel="stylesheet" href="/assets/family-hub.css?v=1"><script src="/assets/navigation.js?v=family-1" defer></script><script src="/assets/site-footer.js?v=family-1" defer></script></head><body><main id="main" class="hub-main"><nav class="hub-crumb"><a href="/">Home</a> › <a href="/blog">Blog articles</a></nav>'+body+'</main><footer><a href="/">Mama’s Love</a> · <a href="/family">Family hub</a> · <a href="/learn">Community blog</a></footer></body></html>';
}
async function publicPosts(){
  const posts=cms.configured()?await cms.allPosts():cms.defaults.map(post=>({...post,status:'published'}));
  return posts.filter(post=>post.status==='published'&&cms.validId(post.id));
}
function send(res,status,type,body,head=false){
  res.statusCode=status;
  res.setHeader('Content-Type',type+'; charset=utf-8');
  res.setHeader('Cache-Control','no-store');
  res.setHeader('X-Content-Type-Options','nosniff');
  return res.end(head?undefined:body);
}
module.exports=async(req,res)=>{
  const head=req.method==='HEAD';
  if(req.method!=='GET'&&!head){res.setHeader('Allow','GET, HEAD');return send(res,405,'text/plain','Method not allowed');}
  try{
    const url=new URL(req.url,'http://localhost');
    const posts=await publicPosts();
    const recent=posts.filter(post=>!defaultIds.has(post.id));
    if(url.searchParams.get('view')==='sitemap'||url.pathname==='/sitemap-blog.xml'){
      const urls=['  <url><loc>'+origin+'/blog</loc></url>',...recent.map(post=>{
        const date=new Date(post.updatedAt||post.publishedAt||0);
        const lastmod=Number.isFinite(date.getTime())&&date.getTime()>0?'<lastmod>'+date.toISOString()+'</lastmod>':'';
        return '  <url><loc>'+origin+pathFor(post)+'</loc>'+lastmod+'</url>';
      })];
      return send(res,200,'application/xml','<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'+urls.join('\n')+'\n</urlset>\n',head);
    }
    const id=url.searchParams.get('id')||(/^\/blog\/([a-z0-9-]+)$/.exec(url.pathname)||[])[1];
    if(!id){
      const cards=posts.map(post=>'<a class="hub-card" href="'+esc(pathFor(post))+'"><strong>'+esc(post.title)+'</strong><small>'+esc(post.summary)+'</small><span class="hub-arrow">Read article →</span></a>').join('');
      return send(res,200,'text/html',shell('Blog articles','Explore published Mama’s Love articles and family guides.','/blog','<header class="hub-panel"><h1>Blog articles</h1><p>Explore our published articles and guides.</p><a href="/learn">Open community discussions</a></header><section class="hub-card-grid">'+cards+'</section>'),head);
    }
    const post=recent.find(p=>p.id===id);
    if(!post){
      if(posts.some(p=>p.id===id&&defaultIds.has(id))){res.statusCode=308;res.setHeader('Location','/guides/'+id);return res.end();}
      return send(res,404,'text/plain','Article not found',head);
    }
    const parts=post.sections.map(s=>'<section>'+(s.heading?'<h2>'+esc(s.heading)+'</h2>':'')+s.paragraphs.map(p=>'<p>'+esc(p)+'</p>').join('')+'</section>').join('');
    const photos=(post.gallery||[]).map(p=>'<figure><img src="'+esc(image(p.url))+'" alt="'+esc(p.alt)+'" loading="lazy"><figcaption>'+esc(p.alt)+'</figcaption></figure>').join('');
    const links=(post.sources||[]).filter(s=>validSource(s.url)).map(s=>'<li><a href="'+esc(s.url)+'" rel="noopener noreferrer">'+esc(s.label)+'</a></li>').join('');
    const body='<header class="hub-hero"><div class="hub-hero-copy"><span class="hub-tag">'+esc(post.category)+'</span><h1>'+esc(post.title)+'</h1><p>'+esc(post.summary)+'</p><p>By '+esc(post.author||'Mama’s Love')+'</p></div><img src="'+esc(image(post.image))+'" alt="'+esc(post.imageAlt)+'" width="640" height="480"></header><article class="hub-panel hub-reading">'+parts+photos+'</article>'+(links?'<section class="hub-panel"><h2>Sources & further reading</h2><ul>'+links+'</ul></section>':'')+'<section class="hub-panel"><a class="hub-button" href="/learn#'+esc(post.id)+'">Join the discussion →</a> <a href="/blog">See all articles</a></section>';
    return send(res,200,'text/html',shell(post.title,post.summary,pathFor(post),body),head);
  }catch(error){console.error('Blog discovery unavailable:',error.message);return send(res,503,'text/plain','Temporarily unavailable. Please try again later.',head);}
};
