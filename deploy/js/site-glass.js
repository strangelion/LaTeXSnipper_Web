import { GlassRenderer } from './liquid-glass-renderer.js';

// The site supplies known decorative layers, not a screenshot of the DOM.
// All geometry and optical parameters are in CSS pixels.
const finite=(v,fallback)=>Number.isFinite(v)?v:fallback;
const number=(style,key,fallback)=>finite(parseFloat(style.getPropertyValue(key)),fallback);
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));

export function uniformRadius(values,w,h){
 if(w<=0||h<=0||values.length!==4)return null;
 const pair=values.map(value=>{
  const parts=String(value).trim().split(/\s+/);
  const parse=(v,extent)=>/^\d*\.?\d+(?:px|%)$/.test(v)?parseFloat(v)*(v.endsWith('%')?extent/100:1):v==='0'?0:NaN;
  return [parse(parts[0],w),parse(parts[1]||parts[0],h)];
 });
 if(pair.some(p=>p.some(x=>!Number.isFinite(x)||x<0)))return null;
 const sumRatio=(extent,a,b)=>a+b>0?extent/(a+b):1;
 const f=Math.min(1,sumRatio(w,pair[0][0],pair[1][0]),sumRatio(w,pair[3][0],pair[2][0]),sumRatio(h,pair[0][1],pair[3][1]),sumRatio(h,pair[1][1],pair[2][1]));
 const r=pair.flat().map(v=>v*f);
 return r.every(x=>Math.abs(x-r[0])<.25)?r[0]:null;
}
export function readSiteMaterial(style,rect,role){
 const radius=uniformRadius([style.borderTopLeftRadius,style.borderTopRightRadius,style.borderBottomRightRadius,style.borderBottomLeftRadius],rect.width,rect.height);
 if(radius===null)return null; // Unsupported elliptical/asymmetric corners stay CSS.
 const mode=style.getPropertyValue('--lg-composition').trim();
 const group=style.getPropertyValue('--lg-merge-group').trim();
 const tint=[number(style,'--lg-gpu-tint-r',1),number(style,'--lg-gpu-tint-g',1),number(style,'--lg-gpu-tint-b',1)];
 return {radius,blur:number(style,'--lg-blur',4),bevel:number(style,'--lg-gpu-bevel',12),refraction:number(style,'--lg-gpu-refraction',12),dispersion:number(style,'--lg-gpu-dispersion',.025),ior:number(style,'--lg-gpu-ior',1.5),rim:number(style,'--lg-gpu-rim',.42),tint,tintAmount:number(style,'--lg-gpu-tint',.2),profile:number(style,'--lg-gpu-profile',0),mode:['overlay','stack','merge'].includes(mode)?mode:'stack',zIndex:finite(parseInt(style.zIndex,10),role==='badge'?3:2),mergeGroup:group&&group!=='none'?group:null,mergeSmoothness:number(style,'--lg-merge-smoothness',16)};
}
function localRect(node,bounds){const r=node.getBoundingClientRect();return {x:r.left-bounds.left,y:r.top-bounds.top,w:r.width,h:r.height};}
function drawCanvasLayer(ctx,canvas,bounds,alpha=1){
 if(!canvas||!canvas.width||!canvas.height)return;
 const r=localRect(canvas,bounds);if(!r.w||!r.h)return;
 ctx.save();ctx.globalAlpha=clamp(alpha,0,1);ctx.drawImage(canvas,r.x,r.y,r.w,r.h);ctx.restore();
}
function radial(ctx,x,y,rx,ry,color,opacity,end){
 if(rx<=0||ry<=0)return;
 ctx.save();ctx.translate(x,y);ctx.scale(rx,ry);
 const g=ctx.createRadialGradient(0,0,0,0,0,1);
 g.addColorStop(0,color);g.addColorStop(end,color+'00');g.addColorStop(1,color+'00');
 ctx.globalAlpha=opacity;ctx.fillStyle=g;ctx.fillRect(-1,-1,2,2);ctx.restore();
}
function safeHex(v,fallback){const s=v.trim();return /^#[0-9a-f]{6}$/i.test(s)?s:fallback;}
function paintHeroBase(ctx,host,bounds,style){
 const section=host.closest('.hero-section'),r=section?localRect(section,bounds):{x:0,y:0,w:bounds.width,h:bounds.height};
 const base=safeHex(style.getPropertyValue('--ls-bg'),'#f5f7fb'),warm=safeHex(style.getPropertyValue('--ls-bg-warm'),base);
 const blue=safeHex(style.getPropertyValue('--ls-blue'),'#639aff'),green=safeHex(style.getPropertyValue('--site-success'),'#48d7a0');
 const dark=document.documentElement.dataset.theme==='dark'||(!document.documentElement.dataset.theme&&matchMedia('(prefers-color-scheme: dark)').matches);
 ctx.fillStyle=base;ctx.fillRect(0,0,bounds.width,bounds.height);
 if(!dark){const g=ctx.createLinearGradient(r.x,r.y,r.x+r.w*.35,r.y+r.h);g.addColorStop(0,warm);g.addColorStop(.58,base);g.addColorStop(1,base);ctx.fillStyle=g;ctx.fillRect(0,0,bounds.width,bounds.height);}
 radial(ctx,r.x+r.w*.8,r.y+r.h*.3,r.w*.82,r.h*.62,blue,.2,.62);
 radial(ctx,r.x+r.w*.58,r.y+r.h*.78,r.w*.46,r.h*.4,green,dark?.08:.1,.70);
 if(!dark)radial(ctx,r.x+r.w*.94,r.y+r.h*.16,r.w*.34,r.h*.30,blue,.13,.68);
}
function drawMascot(ctx,scratch,host,bounds,scale){
 const img=host.querySelector('.hero-mascot img');if(!img?.complete||!img.naturalWidth)return;
 const r=localRect(img,bounds);if(!r.w||!r.h)return;
 const ratio=Math.min(r.w/img.naturalWidth,r.h/img.naturalHeight),w=img.naturalWidth*ratio,h=img.naturalHeight*ratio;
 const c=scratch.getContext('2d');c.setTransform(scale,0,0,scale,0,0);c.clearRect(0,0,bounds.width,bounds.height);
 c.save();if('filter' in c)c.filter='brightness(0.85) saturate(0.82) contrast(1.04)';c.drawImage(img,r.x+r.w-w,r.y+r.h-h,w,h);c.restore();
 c.globalCompositeOperation='destination-in';const g=c.createLinearGradient(0,r.y,0,r.y+r.h);g.addColorStop(0,'#fff');g.addColorStop(.78,'#fff');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(0,0,bounds.width,bounds.height);c.globalCompositeOperation='source-over';
 ctx.drawImage(scratch,0,0,bounds.width,bounds.height);
}
function drawParticles(ctx,scratch,canvas,bounds,scale){
 if(!canvas)return;
 const c=scratch.getContext('2d');c.setTransform(scale,0,0,scale,0,0);c.clearRect(0,0,bounds.width,bounds.height);
 drawCanvasLayer(c,canvas,bounds);
 const r=localRect(canvas,bounds);if(!r.w||!r.h)return;
 c.globalCompositeOperation='destination-in';c.save();c.translate(r.x+r.w*.5,r.y+r.h*.46);c.scale(r.w*.72,r.h*.82);
 const g=c.createRadialGradient(0,0,0,0,0,1);g.addColorStop(0,'#fff');g.addColorStop(.22,'#fff');g.addColorStop(.76,'#ffffff00');g.addColorStop(1,'#ffffff00');c.fillStyle=g;c.fillRect(-3,-3,6,6);c.restore();c.globalCompositeOperation='source-over';
 ctx.drawImage(scratch,0,0,bounds.width,bounds.height);
}

export function mountSiteGlassScene(host,{kind}){
 let renderer=null,disposed=false,visible=false,failed=false,frameId=0,lastPaint=-Infinity,lastLive=-Infinity,lastGeometry=-Infinity,lastParticle=null,lastWorld=null;
 let handles=new Map();
 const source=document.createElement('canvas'),scratch=document.createElement('canvas'),worldFrame=document.createElement('canvas');
 source.width=source.height=scratch.width=scratch.height=worldFrame.width=worldFrame.height=1;
 const ctx=source.getContext('2d',{alpha:false});
 if(!ctx||!scratch.getContext('2d')||!globalThis.IntersectionObserver||!globalThis.ResizeObserver){host.dataset.lgGpuState='css-unavailable';return {frame(){},destroy(){delete host.dataset.lgGpuState;}};}
 const compact=matchMedia('(max-width: 720px)'),transparency=matchMedia('(prefers-reduced-transparency: reduce)'),motion=matchMedia('(prefers-reduced-motion: reduce)');
 const saveData=()=>Boolean(navigator.connection?.saveData);
 function restoreReady(){delete host.dataset.lgGpuReady;}
 function paint(canvas=null,now=performance.now()){
  if(!renderer||disposed||!visible||document.hidden)return;
  try{
  const bounds=host.getBoundingClientRect();if(bounds.width<=0||bounds.height<=0)return;
  const scale=Math.min(devicePixelRatio||1,compact.matches?1:1.5,Math.sqrt(1250000/(bounds.width*bounds.height)));
  const w=Math.max(1,Math.round(bounds.width*scale)),h=Math.max(1,Math.round(bounds.height*scale));
  if(source.width!==w||source.height!==h){source.width=scratch.width=w;source.height=scratch.height=h;}
  const style=getComputedStyle(host);
  ctx.setTransform(w/bounds.width,0,0,h/bounds.height,0,0);
  ctx.fillStyle=style.getPropertyValue('--ls-bg').trim()||'#f5f7fb';ctx.fillRect(0,0,bounds.width,bounds.height);
   if(kind==='hero'){
    paintHeroBase(ctx,host,bounds,style);
    if(canvas){
     const r=localRect(canvas,bounds),alpha=Math.max(finite(parseFloat(getComputedStyle(canvas.parentElement).opacity),.55),.72);
     if(r.w>0&&r.h>0){
      // Cache a cropped scene at the bounded source resolution, not a full
      // framebuffer or a DOM screenshot. It remains valid after Three clears.
      if(worldFrame.width!==w||worldFrame.height!==h){worldFrame.width=w;worldFrame.height=h;}
      const wc=worldFrame.getContext('2d');wc.setTransform(w/bounds.width,0,0,h/bounds.height,0,0);wc.clearRect(0,0,bounds.width,bounds.height);
      drawCanvasLayer(wc,canvas,bounds,alpha);lastWorld={width:w,height:h};
     }
    }
    if(lastWorld&&lastWorld.width===w&&lastWorld.height===h)ctx.drawImage(worldFrame,0,0,bounds.width,bounds.height);
    // The DOM mascot stays visible outside the glass; sample its authored image and mask.
    drawMascot(ctx,scratch,host,bounds,w/bounds.width);
   }else if(kind==='cta'){drawParticles(ctx,scratch,canvas||lastParticle||host.closest('section')?.querySelector('[data-lg-backdrop] canvas'),bounds,w/bounds.width);}
   lastPaint=now;renderer.invalidate(true);
   }catch(error){failed=true;stop();host.dataset.lgGpuState='css-source-error';console.warn('[site glass backdrop]',error);}
  }
  function refresh(){
   if(!renderer||disposed||!visible)return;
   const bounds=host.getBoundingClientRect();
   const keep=new Set();
   for(const el of host.querySelectorAll('[data-lg-gpu-role]')){
    const rect=el.getBoundingClientRect(),style=getComputedStyle(el);
    if(rect.width<=0||rect.height<=0||style.visibility==='hidden')continue;
    // Never draw a partial optical surface beyond this scene's texture.
    if(rect.left<bounds.left-1||rect.top<bounds.top-1||rect.right>bounds.right+1||rect.bottom>bounds.bottom+1)continue;
    const layoutRect={width:el.offsetWidth||rect.width,height:el.offsetHeight||rect.height};
    const m=readSiteMaterial(style,layoutRect,el.dataset.lgGpuRole);
    if(!m)continue;
    keep.add(el);if(handles.has(el))handles.get(el).update(m);else handles.set(el,renderer.register(el,m));
   }
  for(const [el,handle] of handles)if(!keep.has(el)){handle.dispose();handles.delete(el);}
  paint();
 }
 function stop(){
  cancelAnimationFrame(frameId);frameId=0;restoreReady();delete host.dataset.lgGpuPreparing;
  renderer?.destroy();renderer=null;handles.clear();delete host.dataset.glassBackend;
  source.width=source.height=scratch.width=scratch.height=worldFrame.width=worldFrame.height=1;lastParticle=null;lastWorld=null;lastPaint=lastLive=lastGeometry=-Infinity;
 }
 function animation(now){
  frameId=0;
  if(!renderer||!visible||document.hidden||motion.matches||kind!=='hero'||failed)return;
  if(now-lastGeometry>=33&&now-lastLive>100){lastGeometry=now;renderer.invalidate();}
  frameId=requestAnimationFrame(animation);
 }
 function sync(){
  if(disposed)return;
  if(!visible||document.hidden||transparency.matches||saveData()){stop();host.dataset.lgGpuState=transparency.matches?'css-reduced-transparency':saveData()?'css-save-data':'css-inactive';return;}
  if(failed){host.dataset.lgGpuState='css-unavailable';return;}
  if(renderer){renderer.setQuality(compact.matches?'medium':'high');refresh();if(kind==='hero'&&!motion.matches&&!frameId)frameId=requestAnimationFrame(animation);return;}
  host.dataset.lgGpuPreparing='true';host.dataset.lgGpuState='initializing';
  const r=new GlassRenderer(host,{source,quality:compact.matches?'medium':'high',preserveLayout:true,maxOpticalLayers:8,
   onStatus(status){
    if(disposed||renderer!==r)return;
    restoreReady();host.dataset.lgGpuState=status.backend==='css'?'css-unavailable':status.backend;
    if(status.backend==='css'){failed=true;stop();if(status.warnings?.length)console.warn('[site glass]',status.warnings.join('; '));}
   },
   onFrame(stats){if(disposed||renderer!==r)return;if(stats.backend!=='css'&&handles.size)host.dataset.lgGpuReady='true';else restoreReady();}
  });
  renderer=r;refresh();if(renderer!==r)return;void r.init().catch(error=>{if(renderer!==r)return;failed=true;stop();host.dataset.lgGpuState='css-unavailable';console.warn('[site glass]',error);});
  if(kind==='hero'&&!motion.matches)frameId=requestAnimationFrame(animation);
 }
 function frame(canvas,now=performance.now()){
  if(kind==='cta')lastParticle=canvas;
  if(!renderer||disposed||!visible||document.hidden||now-lastPaint<1000/30-1)return;
  lastLive=now;paint(canvas,now);
 }
 const observer=new IntersectionObserver(entries=>{visible=entries[0]?.isIntersecting??false;sync();},{threshold:0.01});
 const resize=new ResizeObserver(()=>{if(renderer)refresh();});resize.observe(host);for(const el of host.querySelectorAll('[data-lg-gpu-role]'))resize.observe(el);observer.observe(host);
 const theme=new MutationObserver(()=>{if(renderer)refresh();});theme.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
 const onImage=()=>{if(renderer)refresh();};host.addEventListener('load',onImage,true);
 document.addEventListener('visibilitychange',sync);window.addEventListener('resize',sync);
 for(const media of [compact,transparency,motion])media.addEventListener?.('change',sync);
 return {frame,destroy(){if(disposed)return;disposed=true;observer.disconnect();resize.disconnect();theme.disconnect();host.removeEventListener('load',onImage,true);document.removeEventListener('visibilitychange',sync);window.removeEventListener('resize',sync);for(const media of [compact,transparency,motion])media.removeEventListener?.('change',sync);stop();delete host.dataset.lgGpuState;}};
}
