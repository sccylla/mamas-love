'use strict';
const { randomUUID } = require('node:crypto');
const cms = require('./cms');
const KEY = 'mamas:cms:videos:v1';
const CHUNK = 512 * 1024;
const LIMIT = 20 * 1024 * 1024;
const TOTAL = 64 * 1024 * 1024;
const EXPIRY = 3600;
const idOK = id => typeof id === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id);
const pending = id => `mamas:cms:video:pending:${id}`;
const part = (id, i) => `mamas:cms:video:part:${id}:${i}`;
function parse(raw) { try { return typeof raw === 'string' ? JSON.parse(raw) : raw; } catch { return null; } }
function fields(input) {
  function value(v, label, min, max) {
    if (typeof v !== 'string' || v.trim().length < min || v.length > max || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(v)) throw cms.fail(400, `${label} must contain ${min}–${max} characters.`);
    return v.trim();
  }
  const steps = input.steps || [];
  if (!Array.isArray(steps) || steps.length > 10) throw cms.fail(400, 'Use up to ten written steps.');
  const poster = input.poster || '';
  if (poster && (typeof poster !== 'string' || !/^\/api\/media\?id=[a-f0-9-]{36}$/.test(poster))) throw cms.fail(400, 'Choose a valid cover picture.');
  return {
    title: value(input.title, 'Video title', 3, 120),
    category: value(input.category, 'Category', 2, 60),
    description: value(input.description, 'Description', 5, 1200),
    steps: steps.map(s=>({ title: value(s?.title, 'Step title', 1, 140), text: value(s?.text || '', 'Step description', 0, 500) })),
    poster,
  };
}
function publicRecord(v) {
  const path = '/api/video-file?id=' + v.id;
  return { id:v.id, title:v.title, category:v.category, description:v.description, steps:v.steps, poster:v.poster, duration:v.duration, width:v.width, height:v.height, size:v.size, createdAt:v.createdAt, video:path, downloadUrl:path+'&download=1', download:v.id+'.mp4' };
}
async function all() {
  const raw = await cms.redis(['HGETALL', KEY]);
  const vals = Array.isArray(raw) ? raw.filter((_,i)=>i%2) : Object.values(raw || {});
  return vals.map(parse).filter(v=>v && idOK(v.id)).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt));
}
async function get(id) {
  if (!idOK(id)) throw cms.fail(404, 'Video not found.');
  const v = parse(await cms.redis(['HGET',KEY,id]));
  if (!v) throw cms.fail(404,'Video not found.');
  return v;
}
async function list() {
  const videos = await all();
  return { videos:videos.map(publicRecord), maxFileBytes:LIMIT, maxLibraryBytes:TOTAL, usedBytes:videos.reduce((n,v)=>n+v.size,0) };
}
async function start(input, username) {
  const size=input.size, duration=input.duration, width=input.width, height=input.height;
  if (!Number.isSafeInteger(size) || size < 24 || size > LIMIT) throw cms.fail(413, 'Choose an MP4 of up to 20 MB.');
  if (!Number.isFinite(duration) || duration <= 0 || duration > 86400 || !Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width<1 || height<1 || width>7680 || height>7680) throw cms.fail(400,'Choose a playable MP4 video.');
  const info=fields(input);
  const used=(await all()).reduce((n,v)=>n+v.size,0);
  if (used+size>TOTAL) throw cms.fail(409,'The video library is full. Remove an older upload first.');
  const id=randomUUID(), parts=Math.ceil(size/CHUNK);
  const entry={id,username,size,duration:Math.max(1,Math.round(duration)),width,height,parts,...info,createdAt:new Date().toISOString()};
  await cms.redis(['SET',pending(id),JSON.stringify(entry),'EX',EXPIRY]);
  return {id,chunkBytes:CHUNK,parts};
}
async function upload(id,username) {
  if (!idOK(id)) throw cms.fail(400,'Invalid upload.');
  const raw=await cms.redis(['GET',pending(id)]), entry=parse(raw);
  if (!entry || entry.username!==username) throw cms.fail(404,'This upload expired. Select the file and try again.');
  return {raw:typeof raw==='string'?raw:JSON.stringify(raw),entry};
}
async function chunk(input,username) {
  const {id,index,data}=input;
  const {raw,entry}=await upload(id,username);
  if (!Number.isSafeInteger(index)||index<0||index>=entry.parts||typeof data!=='string'||data.length>Math.ceil(CHUNK/3)*4||!/^([A-Za-z0-9+/]+={0,2})$/.test(data)) throw cms.fail(400,'Invalid video part.');
  const bytes=Buffer.from(data,'base64');
  if (bytes.length!==Math.min(CHUNK,entry.size-index*CHUNK)||bytes.toString('base64')!==data) throw cms.fail(400,'The video part is incomplete.');
  if (index===0 && (bytes.length<24 || bytes.toString('ascii',4,8)!=='ftyp')) throw cms.fail(400,'This is not a supported MP4 file. Export it as H.264 MP4 and try again.');
  const ok=await cms.redis(['EVAL',`-- video-chunk
if redis.call('GET',KEYS[1])~=ARGV[1] then return 0 end
redis.call('SET',KEYS[2],ARGV[2],'EX',ARGV[3]); return 1`,2,pending(id),part(id,index),raw,data,EXPIRY]);
  if (Number(ok)!==1) throw cms.fail(409,'The upload is no longer active.');
  return {received:index+1};
}
async function publish(input,username) {
  const id=input.id;
  if (!idOK(id)) throw cms.fail(400,'Invalid upload.');
  const existing=parse(await cms.redis(['HGET',KEY,id]));
  if(existing) return publicRecord(existing);
  const {raw,entry}=await upload(id,username);
  const {username:owner,...record}=entry;
  const keys=[KEY,pending(id),...Array.from({length:entry.parts},(_,i)=>part(id,i))];
  const result=await cms.redis(['EVAL',`-- video-publish
if redis.call('GET',KEYS[2])~=ARGV[1] then return -1 end
for i=3,#KEYS do if redis.call('EXISTS',KEYS[i])==0 then return -2 end end
local used=0
for _,v in ipairs(redis.call('HVALS',KEYS[1])) do used=used+cjson.decode(v).size end
if used+tonumber(ARGV[4])>tonumber(ARGV[5]) then return -3 end
for i=3,#KEYS do redis.call('PERSIST',KEYS[i]) end
redis.call('HSET',KEYS[1],ARGV[2],ARGV[3]); redis.call('DEL',KEYS[2]); return 1`,keys.length,...keys,raw,id,JSON.stringify(record),record.size,TOTAL]);
  if(Number(result)===-3) throw cms.fail(409,'The video library is full. Remove an older upload first.');
  if(Number(result)!==1) throw cms.fail(409,'The upload is incomplete or expired. Please try again.');
  return publicRecord(record);
}
async function cancel(input,username) {
  const id=input.id;
  const {raw,entry}=await upload(id,username);
  const keys=[pending(id),...Array.from({length:entry.parts},(_,i)=>part(id,i))];
  await cms.redis(['EVAL',`-- video-cancel
if redis.call('GET',KEYS[1])~=ARGV[1] then return 0 end
for i=1,#KEYS do redis.call('DEL',KEYS[i]) end
return 1`,keys.length,...keys,raw]);
}
async function remove(input) {
  const v=await get(input.id);
  const keys=[KEY,...Array.from({length:v.parts},(_,i)=>part(v.id,i))];
  await cms.redis(['EVAL',`-- video-remove
if redis.call('HDEL',KEYS[1],ARGV[1])==0 then return 0 end
for i=2,#KEYS do redis.call('DEL',KEYS[i]) end
return 1`,keys.length,...keys,v.id]);
}
async function update(input) {
  const v=await get(input.id);
  const modified={...v,...fields({...input,poster:v.poster})};
  const result=await cms.redis(['EVAL',`-- video-update
if redis.call('HEXISTS',KEYS[1],ARGV[1])==0 then return 0 end
redis.call('HSET',KEYS[1],ARGV[1],ARGV[2]); return 1`,1,KEY,v.id,JSON.stringify(modified)]);
  if(Number(result)!==1) throw cms.fail(404,'Video not found.');
  return publicRecord(modified);
}
function range(value,size) {
  if (!value) return {start:0,end:size-1,partial:false};
  const m=/^bytes=(\d*)-(\d*)$/.exec(value);
  if(!m||(!m[1]&&!m[2]))return null;
  let start=m[1]?Number(m[1]):Math.max(0,size-Number(m[2]));
  let end=m[1]&&m[2]?Math.min(size-1,Number(m[2])):size-1;
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>=size||end<start)return null;
  return {start,end,partial:true};
}
module.exports={CHUNK,LIMIT,TOTAL,part,list,get,start,chunk,publish,cancel,remove,update,range};
