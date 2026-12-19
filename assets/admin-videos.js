(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  let list=[],file=null,objectUrl='',metadata=null,editing=null,busy=false,controller=null;
  const mb=n=>(n/1048576).toFixed(1)+' MB';
  const error=msg=>{$('managerError').textContent=msg||'';$('managerError').hidden=!msg;};
  const status=msg=>{$('managerStatus').textContent=msg||'';};
  const make=(tag,value,cls)=>{const node=document.createElement(tag);if(value)node.textContent=value;if(cls)node.className=cls;return node;};
  async function api(path,payload,signal){
    const response=await fetch(path,{credentials:'same-origin',cache:'no-store',signal,...(payload?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)}:{})});
    const data=await response.json().catch(()=>({}));
    if(!response.ok){if(response.status===401){$('videoManager').hidden=true;$('signInPrompt').hidden=false;$('videoLogout').hidden=true;}throw new Error(data.error||'Could not complete the request. Please try again.');}
    return data;
  }
  function setBusy(value){busy=value;$('videoFields').disabled=value;$('videoLogout').disabled=value;$('cancelUpload').disabled=false;$('cancelUpload').hidden=!value||Boolean(editing);$('publishVideo').disabled=value||(!editing&&!metadata);document.querySelectorAll('.video-upload-item button').forEach(button=>button.disabled=value);}
  function resetFile(){if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl='';file=null;metadata=null;$('localPreview').removeAttribute('src');$('localPreview').load();$('localPreview').hidden=true;$('videoFile').value='';$('fileInfo').textContent='No video selected.';$('publishVideo').disabled=!editing;}
  function reset(){editing=null;$('videoForm').reset();resetFile();$('fileArea').hidden=false;$('videoFile').required=false;$('videoFormTitle').textContent='Upload a new video';$('publishVideo').textContent='Upload & publish';$('cancelEdit').hidden=true;$('uploadProgress').hidden=true;$('uploadStatus').textContent='';setBusy(false);}
  function choose(selected){if(busy||editing)return;resetFile();error();if(!selected)return;
    if(!/\.mp4$/i.test(selected.name)||selected.size>20*1048576||selected.size<24){error('Choose an MP4 file of up to 20 MB.');return;}
    file=selected;objectUrl=URL.createObjectURL(file);$('fileInfo').textContent=file.name+' · '+mb(file.size)+' · checking video…';
    $('localPreview').hidden=false;$('localPreview').src=objectUrl;
  }
  $('localPreview').addEventListener('loadedmetadata',()=>{const v=$('localPreview');if(!file||v.currentSrc!==objectUrl)return;if(!Number.isFinite(v.duration)||v.duration<=0||!v.videoWidth){error('This video could not be opened. Try exporting it as H.264 MP4.');resetFile();return;}metadata={duration:v.duration,width:v.videoWidth,height:v.videoHeight};$('fileInfo').textContent=file.name+' · '+mb(file.size)+' · '+Math.ceil(v.duration)+' sec';$('publishVideo').disabled=busy;});
  $('localPreview').addEventListener('error',()=>{if(file){error('This video could not be played. Export the file as H.264 MP4 and try again.');resetFile();}});
  $('videoFile').addEventListener('change',event=>{const selected=event.target.files[0];choose(selected);});
  for(const name of ['dragenter','dragover'])$('dropZone').addEventListener(name,event=>{event.preventDefault();if(!busy)$('dropZone').classList.add('dragover');});
  for(const name of ['dragleave','drop'])$('dropZone').addEventListener(name,event=>{event.preventDefault();$('dropZone').classList.remove('dragover');});
  $('dropZone').addEventListener('drop',event=>{if(!busy)choose(event.dataTransfer.files[0]);});
  // The selection is maintained separately, including drag-and-drop, so no native required-file constraint.
  $('videoFile').required=false;
  function collect(){return {title:$('videoTitle').value,category:$('videoCategory').value,description:$('videoDescription').value,steps:$('videoSteps').value.split('\n').filter(s=>s.trim()).map(s=>{const i=s.indexOf('|');return {title:(i<0?s:s.slice(0,i)).trim(),text:i<0?'':s.slice(i+1).trim()};})};}
  async function thumbnail(signal){const v=$('localPreview');if(v.readyState<2)return '';
    try{const c=document.createElement('canvas'),ratio=Math.min(1,640/Math.max(v.videoWidth,v.videoHeight));c.width=Math.max(1,Math.round(v.videoWidth*ratio));c.height=Math.max(1,Math.round(v.videoHeight*ratio));c.getContext('2d').drawImage(v,0,0,c.width,c.height);const data=c.toDataURL('image/jpeg',.76);if(data.length>780000)return '';const result=await api('/api/media',{data},signal);return result.url;}catch(e){if(signal.aborted)throw e;return '';}
  }
  function encode(blob){return new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(String(reader.result).split(',')[1]);reader.onerror=reject;reader.readAsDataURL(blob);});}
  function edit(v){if(busy)return;editing=v;resetFile();$('fileArea').hidden=true;$('videoFile').required=false;$('videoFormTitle').textContent='Edit video details';$('videoTitle').value=v.title;$('videoCategory').value=v.category;$('videoDescription').value=v.description;$('videoSteps').value=v.steps.map(s=>s.title+(s.text?' | '+s.text:'')).join('\n');$('publishVideo').textContent='Save changes';$('cancelEdit').hidden=false;$('publishVideo').disabled=false;$('uploadStatus').textContent='';error();$('videoTitle').focus();}
  async function refresh(){
    const data=await api('/api/videos');list=data.videos||[];$('videoUsage').textContent=list.length+' uploaded '+(list.length===1?'video':'videos')+' · '+mb(data.usedBytes)+' of '+mb(data.maxLibraryBytes)+' used';$('storageMeter').max=data.maxLibraryBytes;$('storageMeter').value=data.usedBytes;
    const host=$('publishedVideos');host.replaceChildren();
    if(!list.length){host.append(make('p','No uploaded videos yet. Your first published video will appear here.','video-admin-empty'));return;}
    for(const v of list){const card=make('article','','video-upload-item');if(v.poster){const img=make('img');img.src=v.poster;img.alt='';img.loading='lazy';card.append(img);}card.append(make('h3',v.title),make('p',v.category+' · '+mb(v.size),'muted'));const actions=make('div','','video-upload-item-actions');const view=make('a','Watch ↗');view.href='/videos#'+encodeURIComponent(v.id);view.target='_blank';view.rel='noopener';const change=make('button','Edit');change.type='button';change.onclick=()=>edit(v);const remove=make('button','Remove','remove-video');remove.type='button';remove.onclick=async()=>{if(busy||!confirm('Permanently remove "'+v.title+'" and its video file from the website?'))return;setBusy(true);error();try{await api('/api/videos',{action:'remove',id:v.id});if(editing?.id===v.id)reset();await refresh();status('Video removed.');}catch(e){error(e.message);}finally{setBusy(false);}};actions.append(view,change,remove);card.append(actions);host.append(card);}
  }
  $('cancelEdit').onclick=()=>reset();
  $('cancelUpload').onclick=()=>controller?.abort();
  $('videoForm').addEventListener('submit',async e=>{
    e.preventDefault();if(busy||(!editing&&(!file||!metadata)))return;
    error();setBusy(true);let id=null;controller=new AbortController();const signal=controller.signal;
    try{
      const data=collect();
      if(editing){await api('/api/videos',{action:'update',id:editing.id,...data},signal);reset();await refresh();status('Video details updated.');return;}
      $('uploadProgress').hidden=false;$('uploadProgress').value=0;$('uploadStatus').textContent='Preparing the video…';
      const poster=await thumbnail(signal);
      const info=await api('/api/videos',{action:'start',...data,...metadata,size:file.size,poster},signal);id=info.id;
      for(let i=0;i<info.parts;i++){
        if(signal.aborted)throw new DOMException('Upload canceled','AbortError');
        const encoded=await encode(file.slice(i*info.chunkBytes,(i+1)*info.chunkBytes));
        await api('/api/videos',{action:'chunk',id,index:i,data:encoded},signal);
        const p=Math.round((i+1)/info.parts*95);$('uploadProgress').value=p;$('uploadStatus').textContent='Uploading… '+p+'%';
      }
      $('uploadStatus').textContent='Publishing to your website…';
      await api('/api/videos',{action:'publish',id},signal);id=null;$('uploadProgress').value=100;reset();await refresh();status('Video published! It is now visible in the public video library.');
    }catch(err){if(id){try{await api('/api/videos',{action:'cancel',id});}catch{}}$('uploadProgress').hidden=true;$('uploadStatus').textContent='';error(signal.aborted?'Upload canceled.':err.message);}
    finally{controller=null;setBusy(false);}
  });
  $('videoLogout').onclick=async()=>{if(busy)return;try{await api('/api/admin',{action:'logout'});location.href='/admin';}catch(e){error(e.message);}};
  window.addEventListener('beforeunload',event=>{if(busy){event.preventDefault();event.returnValue='';}});
  (async()=>{try{const session=await api('/api/admin');if(!session.authenticated){$('signInPrompt').hidden=false;status('');return;}$('videoLogout').hidden=false;$('videoManager').hidden=false;await refresh();status('');}catch(e){error(e.message);status('');}})();
})();
