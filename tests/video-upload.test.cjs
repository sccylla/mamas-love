'use strict';
const assert=require('node:assert/strict');
const crypto=require('node:crypto');
const fixture=require('./helpers/redis.cjs');
const { CHUNK }=require('../lib/videos');
(async()=>{
 const storage=await fixture();
 const salt=crypto.randomBytes(24).toString('hex'),password='local-test';
 process.env.ADMIN_PASSWORD_HASH=`scrypt:${salt}:${crypto.scryptSync(password,salt,64,{N:32768,r:8,p:1,maxmem:64*1024*1024}).toString('hex')}`;
 process.env.UPSTASH_REDIS_REST_URL=storage.url;process.env.UPSTASH_REDIS_REST_TOKEN='cms-test-token';
 const app=require('../scripts/dev-server.cjs');await new Promise(resolve=>app.listen(0,'127.0.0.1',resolve));
 const base='http://127.0.0.1:'+app.address().port;let cookie='';
 async function call(path,input,options={}){
   const response=await fetch(base+path,{method:options.method||(input?'POST':'GET'),headers:{...(cookie&&options.auth!==false?{cookie}:{}),...(input?{'Content-Type':'application/json',Origin:base}:{}),...options.headers},...(input?{body:JSON.stringify(input)}:{})});
   const type=response.headers.get('content-type')||'';return {status:response.status,headers:response.headers,data:options.method==='HEAD'?null:type.includes('application/json')?await response.json():Buffer.from(await response.arrayBuffer())};
 }
 const bytes=process.env.TEST_MP4 ? require('node:fs').readFileSync(process.env.TEST_MP4) : Buffer.alloc(CHUNK*2+100,0x37); if(!process.env.TEST_MP4){bytes.writeUInt32BE(24,0);bytes.write('ftyp',4);bytes.write('isom',8);}
 assert.ok(bytes.length>CHUNK+8,'The optional test video must exceed 512 KiB.');const parts=Math.ceil(bytes.length/CHUNK);
 const details={title:'Test video',category:'Family',description:'An uploaded test lesson.',steps:[{title:'Step 1',text:'A reminder.'}],size:bytes.length,width:1280,height:720,duration:40};
 try{
   assert.equal((await call('/api/videos')).data.videos.length,0);
   assert.equal((await call('/api/videos',{action:'start',...details})).status,401);
   const auth=await call('/api/admin',{action:'login',username:'admin',password});assert.equal(auth.status,200);cookie=auth.headers.get('set-cookie').split(';')[0];
   assert.equal((await call('/api/videos',{action:'start',...details,size:21*1048576})).status,413);
   assert.equal((await call('/api/videos',{action:'start',...details},{headers:{Origin:'https://other.example'}})).status,403);
   const begin=await call('/api/videos',{action:'start',...details});assert.equal(begin.status,201);assert.equal(begin.data.parts,parts);const id=begin.data.id;
   assert.equal((await call('/api/video-file?id='+id)).status,404);
   assert.equal((await call('/api/videos',{action:'publish',id})).status,409);
   assert.equal((await call('/api/videos',{action:'chunk',id,index:0,data:Buffer.alloc(CHUNK).toString('base64')})).status,400);
   assert.equal((await call('/api/videos',{action:'chunk',id,index:0,data:bytes.subarray(0,CHUNK).toString('base64')},{auth:false})).status,401);
   for(let i=0;i<parts;i++)assert.equal((await call('/api/videos',{action:'chunk',id,index:i,data:bytes.subarray(i*CHUNK,(i+1)*CHUNK).toString('base64')})).status,200);
   assert.equal((await call('/api/videos')).data.videos.length,0);
   const pub=await call('/api/videos',{action:'publish',id});assert.equal(pub.status,201);
   assert.equal((await call('/api/videos',{action:'publish',id})).status,201); // idempotency
   const publicList=await call('/api/videos',null,{auth:false});assert.equal(publicList.data.videos[0].title,details.title);assert.equal(publicList.data.usedBytes,bytes.length);
   const media='/api/video-file?id='+id;
   let file=await call(media,null,{auth:false});assert.equal(file.status,200);assert.equal(file.headers.get('content-type'),'video/mp4');assert.deepEqual(file.data,bytes);
   file=await call(media,null,{headers:{Range:`bytes=${CHUNK-3}-${CHUNK+8}`}});assert.equal(file.status,206);assert.deepEqual(file.data,bytes.subarray(CHUNK-3,CHUNK+9));assert.equal(file.headers.get('content-range'),`bytes ${CHUNK-3}-${CHUNK+8}/${bytes.length}`);
   file=await call(media,null,{headers:{Range:'bytes=-50'}});assert.equal(file.status,206);assert.deepEqual(file.data,bytes.subarray(-50));
   assert.equal((await call(media,null,{headers:{Range:'bytes=999999999-'}})).status,416);
   file=await call(media,null,{method:'HEAD'});assert.equal(Number(file.headers.get('content-length')),bytes.length);
   assert.match((await call(media+'&download=1')).headers.get('content-disposition'),/^attachment/);
   assert.equal((await call('/api/videos',{action:'update',id,...details,title:'Edited title'})).status,200);
   assert.equal((await call('/api/videos')).data.videos[0].title,'Edited title');
   assert.equal((await call('/api/videos',{action:'remove',id},{auth:false})).status,401);
   assert.equal((await call('/api/videos',{action:'remove',id})).status,200);
   assert.equal((await call('/api/videos')).data.videos.length,0);assert.equal((await call(media)).status,404);
   assert.ok(![...storage.values.keys()].some(key=>key.includes(id)));
   const another=await call('/api/videos',{action:'start',...details});assert.equal(another.status,201);
   assert.equal((await call('/api/videos',{action:'cancel',id:another.data.id})).status,200);
   assert.equal((await call('/api/videos',{action:'publish',id:another.data.id})).status,404);
   console.log('PASS video uploader: authorization, size/type validation, staged upload, publishing, idempotency, byte ranges, download, edit, cancellation and removal.');
 }finally{await Promise.all([new Promise(r=>app.close(r)),new Promise(r=>storage.server.close(r))]);}
})().catch(error=>{console.error(error);process.exitCode=1;});
