'use strict';
const cms=require('../lib/cms');
const videos=require('../lib/videos');
module.exports=async(req,res)=>{
  try{
    if(req.method==='GET'){
      const data=await videos.list();
      return cms.reply(res,200,data);
    }
    if(req.method!=='POST'){res.setHeader('Allow','GET, POST');return cms.reply(res,405,{error:'Method not allowed.'});}
    const user=await cms.session(req);
    const input=await cms.body(req,800*1024);
    if(input.action==='start') return cms.reply(res,201,await videos.start(input,user.username));
    if(input.action==='chunk') return cms.reply(res,200,await videos.chunk(input,user.username));
    if(input.action==='publish') return cms.reply(res,201,{video:await videos.publish(input,user.username)});
    if(input.action==='cancel'){await videos.cancel(input,user.username);return cms.reply(res,200,{ok:true});}
    if(input.action==='remove'){await videos.remove(input);return cms.reply(res,200,{ok:true});}
    if(input.action==='update') return cms.reply(res,200,{video:await videos.update(input)});
    throw cms.fail(400,'Choose a valid video action.');
  }catch(error){cms.errorReply(res,error);}
};
