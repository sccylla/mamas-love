(()=>{'use strict';
const root=document.querySelector('[data-family-tool]');if(!root)return;
const $=id=>document.getElementById(id),out=$('hubOutput'),mode=root.dataset.familyTool;
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const slug=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const nameUrl=n=>'/baby-names/'+slug(n.c)+'/'+slug(n.n);
const names=window.MAMAS_NAMES||[],praise=window.MAMAS_ORIKI_DETAILS||{};
const mean=n=>praise[n.c+'|'+n.n]?.meaning??n.m;
const isOriki=n=>n.c==='Oriki'||!!praise[n.c+'|'+n.n];
const store=(k,v)=>{try{localStorage.setItem('mamas-hub-'+k,JSON.stringify(v))}catch{}};
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem('mamas-hub-'+k))??d}catch{return d}};
const submit=fn=>$('hubForm').addEventListener('submit',e=>{e.preventDefault();fn()});
const fmt=d=>new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeZone:'UTC'}).format(d);
const parseDate=s=>new Date(s+'T00:00:00Z');
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')};
const plus=(d,n)=>new Date(d.getTime()+n*86400000);
const fmtDuration=ms=>{const s=Math.max(0,Math.floor(ms/1000));return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')};
const time=v=>new Date(v).toLocaleString(undefined,{dateStyle:'short',timeStyle:'short'});
function clearBtn(fn){$('hubClear')?.addEventListener('click',()=>{if(confirm('Clear the saved entries on this device?'))fn()})}
if(mode==='name-generator'){
 submit(()=>{const g=$('hubGender').value,c=$('hubOrigin').value,initial=$('hubInitial').value.trim().toLowerCase(),query=$('hubMeaning').value.trim().toLowerCase();
 let pool=names.filter(n=>(g==='all'||n.g===g||n.g==='unisex')&&(c==='all'||(c==='Oriki'?isOriki(n):n.c===c))&&(!initial||slug(n.n).startsWith(initial))&&(!query||mean(n).toLowerCase().includes(query))&&!!mean(n));
 for(let i=pool.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[pool[i],pool[j]]=[pool[j],pool[i]]}
 out.innerHTML=pool.length?'<p>Explore these names and open any card to see more.</p><div class="hub-result-grid">'+pool.slice(0,8).map(n=>'<a class="hub-card" href="'+nameUrl(n)+'"><strong>'+esc(n.n)+'</strong><small>'+esc(mean(n))+'</small><em>'+esc(n.c==='Oriki'?'Yorùbá Oríkì':n.c)+'</em></a>').join('')+'</div>':'No names match. Try clearing the first letter or meaning filter.';
 });}
if(mode==='name-combiner'){
 submit(()=>{const a=$('parentOne').value.trim().replace(/[^\p{L}]/gu,''),b=$('parentTwo').value.trim().replace(/[^\p{L}]/gu,'');if(a.length<2||b.length<2){out.textContent='Enter two names with at least two letters each.';return;}const cap=s=>s.charAt(0).toUpperCase()+s.slice(1).toLowerCase(),parts=s=>[s.slice(0,Math.ceil(s.length/2)),s.slice(Math.floor(s.length/2))],A=parts(a),B=parts(b),blends=[...new Set([A[0]+B[1],B[0]+A[1],A[0]+B[0],B[0]+A[0],a.slice(0,2)+B[1],b.slice(0,2)+A[1],A[0]+b.slice(-2),B[0]+a.slice(-2)].map(cap))];out.innerHTML='<p>Creative blends based on your two names. These are suggestions, not verified traditional names or meanings.</p><div class="hub-result-grid">'+blends.map(n=>'<div class="hub-card"><strong>'+esc(n)+'</strong></div>').join('')+'</div>';});
}
if(mode==='hospital-bag'){
 const checks=[...root.querySelectorAll('input[type=checkbox]')],saved=load('bag',[]);checks.forEach(x=>{x.checked=saved.includes(x.value);x.addEventListener('change',update)});
 function update(){const checked=checks.filter(x=>x.checked).map(x=>x.value);store('bag',checked);out.textContent=checked.length+' of '+checks.length+' items packed.'}
 clearBtn(()=>{checks.forEach(x=>x.checked=false);update()});$('hubPrint').addEventListener('click',()=>print());update();
}
if(mode==='baby-budget'){
 const fields=[...root.querySelectorAll('input[data-cost]')];function update(){const currency=$('hubCurrency').value,total=fields.reduce((s,x)=>s+Math.max(0,Number(x.value)||0),0),target=Math.max(0,Number($('hubTarget').value)||0),format=new Intl.NumberFormat(undefined,{style:'currency',currency,maximumFractionDigits:2});out.innerHTML='<strong>'+format.format(total)+'</strong><p>Estimated total'+(target?' · '+(target>=total?'Remaining: '+format.format(target-total):'Over budget: '+format.format(total-target)):'')+'</p>';};submit(update);root.addEventListener('input',update);root.addEventListener('change',update);update();
}
if(mode==='ovulation'){
 $('hubLmp').max=today();submit(()=>{const d=parseDate($('hubLmp').value),cycle=Number($('hubCycle').value);if(!Number.isFinite(d.getTime())||$('hubLmp').value>today()||!Number.isInteger(cycle)||cycle<21||cycle>35){out.textContent='Enter a past or current date and a cycle length between 21 and 35 days.';return;}const next=plus(d,cycle);out.innerHTML='<p>Estimated next period: <strong>'+fmt(next)+'</strong></p><p>Possible ovulation range in this estimated cycle: <b>'+fmt(plus(next,-16))+' to '+fmt(plus(next,-10))+'</b>.</p><p>Ovulation can occur outside this range. This is not a fertile-window diagnosis or contraception advice.</p>';});
}
if(mode==='contractions'||mode==='sleep-log'){
 const contraction=mode==='contractions',key=mode,valid=v=>Number.isFinite(v)&&v>0;
 let rows=load(key,[]).filter(r=>valid(r.start)&&valid(r.end)&&r.end>=r.start),start=load(key+'-start',null);if(!valid(start)||start>Date.now())start=null;
 const draw=()=>{const el=$('hubTimer');el.textContent=start?fmtDuration(Date.now()-start):'0:00';$('hubStart').disabled=!!start;$('hubStop').disabled=!start;
 out.innerHTML=rows.length?'<table class="hub-table"><thead><tr><th>Started</th><th>Duration</th>'+(contraction?'<th>Start-to-start</th>':'<th>Ended</th>')+'</tr></thead><tbody>'+rows.slice(-30).reverse().map((r,i)=>{const idx=rows.length-1-i,prev=rows[idx-1];return '<tr><td>'+esc(time(r.start))+'</td><td>'+esc(fmtDuration(r.end-r.start))+'</td><td>'+esc(contraction?(prev?fmtDuration(r.start-prev.start):'—'):time(r.end))+'</td></tr>'}).join('')+'</tbody></table>':'No completed entries yet.';};
 $('hubStart').addEventListener('click',()=>{if(start)return;start=Date.now();store(key+'-start',start);draw()});
 $('hubStop').addEventListener('click',()=>{if(!start)return;rows.push({start,end:Date.now()});rows=rows.slice(-200);store(key,rows);start=null;store(key+'-start',null);draw()});
 clearBtn(()=>{rows=[];start=null;store(key,rows);store(key+'-start',null);draw()});
 $('hubExport')?.addEventListener('click',()=>{const csv='Start,End,Duration seconds\n'+rows.map(r=>[new Date(r.start).toISOString(),new Date(r.end).toISOString(),Math.round((r.end-r.start)/1000)].join(',')).join('\n');const url=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download=key+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)});
 setInterval(()=>{if(start)$('hubTimer').textContent=fmtDuration(Date.now()-start)},250);draw();
}
})();