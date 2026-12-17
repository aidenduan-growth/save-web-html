// Adapted from pumi-hub/stunning-sniffle scripts/export.cjs @ d15bc645412199102e9f089592566c182027ec13
const mobile=process.argv[6]==='mobile';
const fluid=process.argv[7]==='fluid';
const runtime=require('node:path').join(require('node:os').homedir(),'.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules');
const fs=require('node:fs'),{pathToFileURL}=require('node:url'),{chromium}=require(require.resolve('playwright',{paths:[__dirname,runtime]}));
const [url,out,w='400',h='1238']=process.argv.slice(2).filter(x=>x!=='--live'),viewport={width:+w,height:+h};
if(!/^https?:\/\//.test(url)||!out) throw Error('Usage: node export.cjs URL output.html [width] [height]');
(async()=>{
if(![w,h].every(x=>/^\d{1,5}$/.test(x)&&+x>0))throw Error('Invalid viewport');

const limit=Number(process.env.MEDIA_MB||80)*1048576;
let used=0;
const browser=await chromium.launch({});
try{
 const p=await browser.newPage({viewport,hasTouch:mobile,isMobile:mobile,...(mobile?{userAgent:'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/'+browser.version()+' Mobile Safari/537.36'}:{}),serviceWorkers:'block'});
 const ua=await p.evaluate(()=>navigator.userAgent);
 const cache=new Map();
 function get(u){
  if(!cache.has(u))cache.set(u,fetch(u,{headers:{'User-Agent':ua},signal:AbortSignal.timeout(25000)}).then(async r=>{
   if(!r.ok)throw Error(r.status);
   if(/^(video|audio)\//.test(r.headers.get('content-type'))&&Number(r.headers.get('content-length'))>limit)return null;
   return {contentType:r.headers.get('content-type')||'application/octet-stream',body:Buffer.from(await r.arrayBuffer())}
  }).catch(()=>null));
  return cache.get(u)
 }
 await p.route('**/*',async r=>{
  const q=r.request(),u=q.url();
  if(q.method()!=='GET'||!/^https?:/.test(u)||['eventsource'].includes(q.resourceType()))return r.abort();
  const a=await get(u);return a?r.fulfill(a):r.abort()
 });
 const response=await p.goto(url,{waitUntil:'domcontentloaded',timeout:60000});
 if(!response?.ok())throw Error('Page unavailable');
 await p.waitForTimeout(1600);
 for(let i=0;i<80;i++){
  await p.evaluate(()=>scrollBy(0,innerHeight*.8));await p.waitForTimeout(180);
  if(await p.evaluate(()=>scrollY+innerHeight>=document.documentElement.scrollHeight-2))break
 }
 await p.evaluate(()=>scrollTo(0,0));await p.waitForTimeout(700);
 console.log({mobile,fluid,viewport,original:await p.evaluate(()=>[document.documentElement.scrollHeight,document.querySelector('h1')?.innerText])});
 const data=async u=>{const a=await get(u);return a?'data:'+a.contentType.split(';')[0]+';base64,'+a.body.toString('base64'):u};
 const css=async (s,base)=>{
  const entries=[...s.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)];
  for(const [token,v] of entries)if(!/^(data:|#|blob:)/.test(v))s=s.replaceAll(token,'url("'+await data(new URL(v,base).href)+'")');
  return !mobile?s:s.replace(/\((hover:\s*none|pointer:\s*coarse)\)/g,'(min-width:0px)')
 };
 const media=await p.evaluate(()=>[...document.querySelectorAll('video,audio')].map(v=>{
  const child=v.querySelector('source');
  const raw=[v.currentSrc,v.src,v.dataset.src,v.dataset.deferredVideoSrc,v.dataset.videoSrc,child?.src,child?.dataset.src].find(s=>s&&!s.startsWith('blob:'));
  return raw?new URL(raw,document.baseURI).href:''
 }));
 const embedded=new Map();
 for(const u of new Set(media)){
  if(!/^https?:/.test(u)||used>=limit)continue;
  const a=await get(u);
  if(!a||used+a.body.length>limit||!/^(video|audio)\//.test(a.contentType))continue;
  embedded.set(u,await data(u));used+=a.body.length
 }
 const refs=await p.evaluate(()=>{
  for(const c of document.querySelectorAll('canvas'))try{c.style.backgroundImage='url('+c.toDataURL()+')';c.style.backgroundSize='100% 100%'}catch{}
  for(const a of document.getAnimations()){
   if(a.constructor.name!=='Animation'||!a.effect?.target?.dataset)continue;
   try{const t=a.effect.target,items=JSON.parse(t.dataset.motionReplay||'[]');
    items.push([a.effect.getKeyframes(),a.effect.getTiming()]);
    t.dataset.motionReplay=JSON.stringify(items,(_,v)=>v===Infinity?'infinite':v)
   }catch{}
  }
  for(const i of document.images){i.src=i.currentSrc||i.src||i.dataset.src||'';i.removeAttribute('srcset');i.loading='eager'}
  document.querySelectorAll('base,link[rel=preload]').forEach(x=>x.remove());
  document.querySelectorAll('script,noscript,iframe,object,embed,source,link:not([rel=stylesheet]),meta[http-equiv]').forEach(x=>x.remove());
  for(const x of document.querySelectorAll('*'))for(const a of [...x.attributes])if(/^on/i.test(a.name))x.removeAttribute(a.name);
  for(const a of document.links)if(/^https?:/.test(a.href)){a.href=a.href;a.target='_blank';a.rel='noopener'}else a.removeAttribute('href');
  for(const v of document.querySelectorAll('video,audio')){v.dataset.autoReplay=v.autoplay||(!v.paused&&v.muted)?'1':'0';v.removeAttribute('src');v.removeAttribute('autoplay')}
  
  return [...document.querySelectorAll('link,style,img,video[poster],[style]')].map(x=>[x.tagName,x.href||x.src||x.poster||'',x.tagName==='STYLE'?x.textContent:x.getAttribute('style')||''])
 });
 const values=await Promise.all(refs.map(async ([tag,u,s])=>{
  if(tag==='LINK')return [await css((await get(u))?.body.toString()||'',u),''];
  return [/^https?:/.test(u)?await data(u):u,await css(s,url)]
 }));
 const html=await p.evaluate(({values,sources,runtime})=>{
  document.querySelectorAll('link,style,img,video[poster],[style]').forEach((x,i)=>{
   const [v,s]=values[i];
   if(x.tagName==='LINK'){const t=document.createElement('style');const media=x.getAttribute('media');if(media)t.setAttribute('media',media);t.textContent=v;x.replaceWith(t)}
   else if(x.tagName==='STYLE')x.textContent=s;
   else {if(s)x.setAttribute('style',s);if(x.tagName==='IMG')x.src=v;if(x.tagName==='VIDEO')x.poster=v}
  });
  document.querySelectorAll('video,audio').forEach((v,i)=>{
   if(!sources[i])return;
   v.src=sources[i];v.preload='metadata';v.controls=true;
   if(v.tagName==='VIDEO')v.playsInline=true;
   if(v.dataset.autoReplay==='1'){v.muted=true;v.defaultMuted=true;v.autoplay=true}
  });
  const script=document.createElement('script');script.textContent=runtime;document.body.append(script);
  return document.documentElement.outerHTML
 },{values,sources:media.map(u=>embedded.get(u)||u),runtime:'('+restore.toString()+')()'});
 const shell=fluid
  ?'html,body{margin:0;height:100%;background:#fff;overflow:hidden}iframe{position:fixed;inset:0;border:none;width:100%;height:100%;background:#fff}'
  :'body{margin:0;background:#edf1f7}iframe{display:block;margin:auto;border:none;width:'+(mobile?'min(100%,'+w+'px)':w+'px')+';height:100dvh;background:#fff}';
 const layout=fluid?'pc-fluid':mobile?'mobile':'pc-fixed';
 const result='<!doctype html><html data-save-web-html="'+layout+'"'+(fluid?'':' data-frame-width="'+w+'"')+'><meta charset=utf-8><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+new URL(url).hostname+'</title><style>'+shell+'</style><iframe allow="autoplay; fullscreen" sandbox="allow-scripts allow-popups" title="'+(mobile?'移动页面':'电脑页面')+'" srcdoc="'+html.replaceAll('&','&amp;').replaceAll('"','&quot;')+'"></iframe></html>';
 fs.writeFileSync(out,result,{flag:'wx'});
 const check=await browser.newPage({offline:true,viewport:{width:+w,height:+h}});
 await check.goto(pathToFileURL(out).href,{waitUntil:'domcontentloaded',timeout:90000});await check.waitForTimeout(900);
 console.log(await check.frames()[1].evaluate(()=>({videos:document.querySelectorAll("video").length,embedded:document.querySelectorAll('video[src^="data:"],audio[src^="data:"]').length,metadataLoaded:[...document.querySelectorAll("video,audio")].filter(v=>v.readyState>=1).length,width:innerWidth,height:document.documentElement.scrollHeight,missing:[...document.images].filter(x=>!x.naturalWidth).length,footer:!!document.querySelector('footer'),title:document.querySelector('h1')?.innerText})));
}finally{await browser.close()}
})()

function restore(){
 const all=(selector,root=document)=>[...root.querySelectorAll(selector)];
 const target=b=>document.getElementById(b.getAttribute('aria-controls'));
 const show=(el,on)=>{
  el.hidden=!on;el.setAttribute('aria-hidden',String(!on));
  el.style.removeProperty('display');
  if(!on||getComputedStyle(el).display==='none')el.style.setProperty('display',on?'block':'none','important')
 };
 for(const el of all('[data-motion-replay]'))try{
  for(const [frames,timing] of JSON.parse(el.dataset.motionReplay)){
   if(timing.iterations==='infinite')timing.iterations=Infinity;
   el.animate(frames,timing)
  }
 }catch{}
 for(const group of all('[role=tablist]')){
  const tabs=all('[role=tab][aria-controls]',group).filter(target);
  if(new Set(tabs.map(target)).size!==tabs.length)continue;
  tabs.forEach((b,i)=>{
   b.onclick=e=>{
    e.preventDefault();
    tabs.forEach(t=>{
     t.setAttribute('aria-selected',String(t===b));t.tabIndex=t===b?0:-1;
     show(target(t),t===b)
    })
   };
   b.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
    e.preventDefault();const next=tabs[(i+(e.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length];
    next.focus();next.click()
   }
  })
 }
 for(const b of all('[aria-expanded][aria-controls]:not([role=tab])')){
  const panel=target(b);if(!panel)continue;
  b.onclick=e=>{e.preventDefault();const open=b.getAttribute('aria-expanded')!=='true';b.setAttribute('aria-expanded',String(open));show(panel,open)}
 }
 for(const box of all('[aria-roledescription="carousel"],.swiper,.carousel')){
  const slides=all('[aria-roledescription="slide"],.swiper-slide,.carousel-item',box);
  if(slides.length<2)continue;
  let index=Math.max(0,slides.findIndex(x=>x.matches('.active,.swiper-slide-active,[aria-current=true]')));
  const move=d=>{
   index=(index+d+slides.length)%slides.length;
   const current=slides[index];
   if(current.classList.contains('swiper-slide')){
    const track=current.parentElement;track.style.transition='transform .35s';
    track.style.transform='translateX('+(-current.offsetLeft)+'px)'
   }else slides.forEach((x,i)=>{show(x,i===index);x.classList.toggle('active',i===index)})
  };
  for(const b of all('button,[role=button],.swiper-button-next,.swiper-button-prev',box)){
   const label=b.className+' '+b.getAttribute('aria-label')+' '+b.dataset.bsSlide;
   if(/next|prev|上一|下一/i.test(label))b.onclick=e=>{e.preventDefault();move(/prev|上一/i.test(label)?-1:1)}
  }
  let start;
  box.addEventListener('touchstart',e=>start=e.touches[0].clientX,{passive:true});
  box.addEventListener('touchend',e=>{const d=start-e.changedTouches[0].clientX;if(Math.abs(d)>48)move(Math.sign(d))});
  if(box.matches('[data-bs-ride=carousel],[data-autoplay=true]')&&!matchMedia('(prefers-reduced-motion:reduce)').matches)
   setInterval(()=>{if(!document.hidden&&!box.matches(':hover,:focus-within'))move(1)},Number(box.dataset.bsInterval)||5000)
 }
 for(const v of all('video[loop][muted]')){
  new IntersectionObserver(([e])=>e.isIntersecting?v.play().catch(()=>{}):v.pause()).observe(v)
 }
 for(const v of all('video[autoplay]')){v.muted=true;v.play().catch(()=>{})}
}