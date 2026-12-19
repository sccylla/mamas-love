/* The static lessons and published uploads share the same public video library. */
(() => {
  'use strict';
  const initial=window.MAMAS_VIDEOS||[];
  const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  const staticUrl=path=>esc(path)+'?v=videos-2';
  const formatDuration=n=>{n=Math.max(1,Math.round(n));return n<60?n+' seconds':Math.floor(n/60)+' min'+(n%60?' '+n%60+' sec':'');};
  const uploaded=v=>v&&/^[a-f0-9]{8}-[a-f0-9-]{27}$/.test(v.id||'')&&typeof v.video==='string'&&v.video==='/api/video-file?id='+v.id&&Array.isArray(v.steps);
  function lesson(video,featured){
    const title=featured?'h3':'h2',prefix=featured?'featured-':'',id=prefix+esc(video.id),isUpload=uploaded(video);
    const src=isUpload?esc(video.video):staticUrl(video.video);
    const poster=video.poster?(isUpload?esc(video.poster):staticUrl(video.poster)):'';
    const download=isUpload?esc(video.video+'&download=1'):src;
    const steps=Array.isArray(video.steps)?video.steps:[];
    const ratio=isUpload&&Number(video.width)>Number(video.height)?' video-landscape':isUpload&&Number(video.width)===Number(video.height)?' video-square':'';
    const written=steps.length?`<section class="lesson-written" aria-labelledby="${id}-steps"><h${featured?'4':'3'} id="${id}-steps">The steps to remember</h${featured?'4':'3'}><ol class="lesson-steps">${steps.map((step,index)=>`<li><span class="lesson-step-number" aria-hidden="true">${String(index+1).padStart(2,'0')}</span><div><strong>${esc(step.title)}</strong>${step.text?`<p>${esc(step.text)}</p>`:''}</div></li>`).join('')}</ol></section>`:'';
    return `<article class="video-lesson${featured?' video-lesson-featured':''}${ratio}" id="${id}" aria-labelledby="${id}-title"><div class="lesson-player"><video controls playsinline preload="${isUpload?'none':'metadata'}"${poster?' poster="'+poster+'"':''} aria-label="${esc(video.title)}" aria-describedby="${id}-status"><source src="${src}" type="video/mp4">Download the video below to watch it.</video><p class="lesson-status" id="${id}-status" role="status">Press play to watch.</p></div><div class="lesson-content"><span class="lesson-kicker">${esc(video.category)} · ${esc(isUpload?formatDuration(video.duration):video.duration)}</span><${title} class="lesson-title" id="${id}-title">${esc(video.title)}</${title}><p class="lesson-description">${esc(video.description)}</p>${written}<div class="lesson-actions"><a class="lesson-download" href="${download}" download="${esc(video.download)}">Download video · MP4</a>${featured?`<a class="lesson-secondary" href="videos.html#${esc(video.id)}">View in video library</a>`:video.pack?`<a class="lesson-secondary" href="${staticUrl(video.pack)}" download="mamas-love-safer-sleep-pack.zip">Video + caption · ZIP</a>`:''}</div>${featured?'':`<details class="lesson-sharing"><summary>Save or share this video</summary><ol><li>Press Play to watch the lesson.</li><li>Choose Download video to save the MP4 to your device.</li><li>Share the video with someone who may find it useful.</li></ol>${video.caption?`<a href="${staticUrl(video.caption)}" download="mamas-love-caption.txt">Download a caption for your post</a>`:''}</details>`}</div></article>`;
  }
  function render(videos){
    for(const host of document.querySelectorAll('[data-video-library]'))host.innerHTML=videos.map(v=>lesson(v,false)).join('');
    for(const host of document.querySelectorAll('[data-video-feature]'))host.innerHTML=`<section class="video-feature-section" id="videos" aria-labelledby="videoFeatureHeading"><div class="container"><div class="video-feature-heading"><div><span class="lesson-kicker">MAMA’S LOVE VIDEOS</span><h2 id="videoFeatureHeading">Watch a little.<br>Learn something useful.</h2></div><div><p>Short lessons, clear steps and something useful to take into your day.</p><a href="videos.html">Open the video library <span aria-hidden="true">→</span></a></div></div>${videos.slice(0,1).map(v=>lesson(v,true)).join('')}</div></section>`;
    for(const player of document.querySelectorAll('.lesson-player video')){
      player.addEventListener('play',()=>window.dispatchEvent(new CustomEvent('mamas:other-audio-play',{detail:{video:player}})));
      const fail=()=>{player.closest('.lesson-player').querySelector('.lesson-status').textContent='Preview unavailable. Use Download video to save and watch the MP4.';};
      player.addEventListener('error',fail);player.querySelector('source')?.addEventListener('error',fail);
    }
    if(location.hash){let hash=location.hash.slice(1);try{hash=decodeURIComponent(hash)}catch{}const target=document.getElementById(hash);if(target)requestAnimationFrame(()=>target.scrollIntoView());}
  }
  async function mount(){
    if(!document.querySelector('[data-video-library],[data-video-feature]'))return;
    render(initial);
    const pause=except=>document.querySelectorAll('.lesson-player video').forEach(player=>{if(player!==except)player.pause();});
    window.addEventListener('mamas:other-audio-play',event=>pause(event.detail?.video));
    window.addEventListener('mamas:lullaby-play',()=>pause());
    try{
      const res=await fetch('/api/videos',{cache:'no-store',signal:AbortSignal.timeout(5000)});
      if(!res.ok)return;
      const data=await res.json(),fresh=(Array.isArray(data.videos)?data.videos:[]).filter(uploaded);
      if(fresh.length){
        // Don't interrupt a lesson already playing; the new uploads will appear on the next visit.
        if([...document.querySelectorAll('.lesson-player video')].some(v=>!v.paused))return;
        render([...fresh,...initial]);
      }
    }catch{/* The original lessons remain available if storage is offline. */}
  }
  document.readyState==='loading'?document.addEventListener('DOMContentLoaded',mount,{once:true}):mount();
})();
