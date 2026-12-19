'use strict';
const cms=require('../lib/cms');
const videos=require('../lib/videos');
module.exports=async(req,res)=>{
  try{
    if(!['GET','HEAD'].includes(req.method)){res.setHeader('Allow','GET, HEAD');return cms.reply(res,405,{error:'Method not allowed.'});}
    const url=new URL(req.url,'http://localhost'),v=await videos.get(url.searchParams.get('id'));
    const selected=videos.range(req.headers?.range,v.size);
    res.setHeader('Accept-Ranges','bytes');
    if(!selected){res.setHeader('Content-Range',`bytes */${v.size}`);res.statusCode=416;return res.end();}
    const {start,end,partial}=selected;
    res.statusCode=partial?206:200;
    res.setHeader('Content-Type','video/mp4');
    res.setHeader('Content-Length',String(end-start+1));
    res.setHeader('Cache-Control','public, max-age=60, s-maxage=60');
    res.setHeader('X-Content-Type-Options','nosniff');
    res.setHeader('Content-Security-Policy',"default-src 'none'; sandbox");
    res.setHeader('Content-Disposition',`${url.searchParams.get('download')==='1'?'attachment':'inline'}; filename="${v.id}.mp4"`);
    if(partial)res.setHeader('Content-Range',`bytes ${start}-${end}/${v.size}`);
    if(req.method==='HEAD')return res.end();
    // Send each chunk separately, honoring the requested byte range.
    for(let i=Math.floor(start/videos.CHUNK);i<=Math.floor(end/videos.CHUNK);i++){
      if(res.destroyed)return;
      const raw=await cms.redis(['GET',videos.part(v.id,i)]);
      if(typeof raw!=='string')throw new Error('Video part unavailable');
      const bytes=Buffer.from(raw,'base64');
      if(bytes.length!==Math.min(videos.CHUNK,v.size-i*videos.CHUNK))throw new Error('Video part incomplete');
      const data=bytes.subarray(Math.max(0,start-i*videos.CHUNK),Math.min(bytes.length,end-i*videos.CHUNK+1));
      if(!res.write(data)){
        await new Promise(resolve=>{const done=()=>{res.off('drain',done);res.off('close',done);resolve();};res.once('drain',done);res.once('close',done);});if(res.destroyed)return;
      }
    }
    res.end();
  }catch(error){
    if(res.headersSent)res.destroy();
    else{res.removeHeader('Content-Length');res.removeHeader('Content-Disposition');res.removeHeader('Content-Range');cms.errorReply(res,error);}
  }
};
