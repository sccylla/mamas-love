'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs');
const os=require('node:os');
const path=require('node:path');
const {collect,generate}=require('../scripts/generate-sitemaps.cjs');
const root=fs.mkdtempSync(path.join(os.tmpdir(),'mamas-sitemaps-'));
function write(p,html){const location=path.join(root,p);fs.mkdirSync(path.dirname(location),{recursive:true});fs.writeFileSync(location,html)}
const origin='https://www.mamaslove.ng';
const canonical=p=>'<head><link rel="canonical" href="'+origin+p+'"></head>';
try {
 write('index.html',canonical('/'));write('new-page.html',canonical('/new-page'));write('alias.html',canonical('/new-page'));
 write('baby-names/yoruba/example.html',canonical('/baby-names/yoruba/example'));write('family.html',canonical('/family'));
 write('admin.html',canonical('/admin'));write('noindex.html','<head><meta content="noindex, follow" name="robots"></head>');
 write('lib/private.html',canonical('/lib/private'));write('assets/private.html',canonical('/assets/private'));write('video-studio/index.html',canonical('/video-studio'));
 assert.deepEqual(collect(root),['/','/baby-names/yoruba/example','/family','/new-page','/video-studio'].map(p=>origin+p));
 generate(root);assert.match(fs.readFileSync(path.join(root,'sitemap.xml'),'utf8'),/\/blog<\/loc>/);
 assert.match(fs.readFileSync(path.join(root,'sitemap-baby-names.xml'),'utf8'),/\/baby-names\/yoruba\/example/);
 assert.doesNotMatch(fs.readFileSync(path.join(root,'sitemap-family.xml'),'utf8'),/example|new-page/);
}finally{fs.rmSync(root,{recursive:true,force:true})}
const cmsPath=require.resolve('../lib/cms');
const post={id:'new-post',title:'A & B <test>',summary:'A published post',category:'Family',image:'woman.webp',sections:[{heading:'First',paragraphs:['<script>not markup</script>']}],status:'published',updatedAt:'2026-12-19T00:00:00Z'};
let state=[post,{...post,id:'draft-post',status:'draft'}];let outage=false;
require.cache[cmsPath]={id:cmsPath,filename:cmsPath,loaded:true,exports:{defaults:[],configured:()=>true,allPosts:async()=>{if(outage)throw new Error('test outage');return state},validId:id=>/^[a-z0-9-]+$/.test(id)}};
const blog=require('../api/blog');
async function get(url){const headers={};let body;const res={setHeader:(k,v)=>headers[k]=v,end:v=>body=v};await blog({url,method:'GET'},res);return {status:res.statusCode,headers,body}}
(async()=>{
 let r=await get('/sitemap-blog.xml');assert.equal(r.status,200);assert.match(r.body,/\/blog\/new-post/);assert.doesNotMatch(r.body,/draft-post/);assert.match(r.body,/<lastmod>2026-12-19/);
 r=await get('/blog/new-post');assert.equal(r.status,200);assert.match(r.body,/A &amp; B &lt;test&gt;/);assert.match(r.body,/&lt;script&gt;not markup/);
 r=await get('/blog');assert.match(r.body,/\/blog\/new-post/);assert.doesNotMatch(r.body,/draft-post/);
 assert.equal((await get('/blog/draft-post')).status,404);
 state=[];assert.doesNotMatch((await get('/sitemap-blog.xml')).body,/new-post/);assert.equal((await get('/blog/new-post')).status,404);
 outage=true;assert.equal((await get('/sitemap-blog.xml')).status,503);
 console.log('Sitemap discovery tests passed');
})().catch(e=>{console.error(e);process.exitCode=1});
