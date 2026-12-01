import {GlassRenderer,presets} from './liquid-glass-renderer.js';
const $=id=>document.getElementById(id),stage=$('stage'),bg=$('backdrop'),ctx=bg.getContext('2d'),status=$('status');
let state={...presets.liquid},moving=false,expanded=false,anim=0,loopId=0;
function background(t=0){const w=bg.width,h=bg.height;if(!w||!h)return;const g=ctx.createLinearGradient(0,0,w,h);g.addColorStop(0,'#216b85');g.addColorStop(.55,'#4a9993');g.addColorStop(1,'#ab749e');ctx.fillStyle=g;ctx.fillRect(0,0,w,h);const x=w*(.48+.24*Math.sin(t/1700)),y=h*.46;const radial=ctx.createRadialGradient(x-w*.04,y-h*.04,0,x,y,w*.15);radial.addColorStop(0,'#fff297');radial.addColorStop(.45,'#f5bf46');radial.addColorStop(1,'#c45545');ctx.fillStyle=radial;ctx.beginPath();ctx.arc(x,y,w*.15,0,Math.PI*2);ctx.fill();ctx.strokeStyle='#ffffff9c';ctx.lineWidth=Math.max(1,w/900);const step=Math.max(21,w/22);for(let i=0;i<w;i+=step){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,h);ctx.stroke();}for(let i=0;i<h;i+=step){ctx.beginPath();ctx.moveTo(0,i);ctx.lineTo(w,i);ctx.stroke();}ctx.fillStyle='#ffffffbf';ctx.font='600 '+w*.055+'px system-ui';ctx.fillText('REFRACTION',w*.08,h*.36);ctx.font=w*.025+'px system-ui';ctx.fillText('0123456789 · RGB · GRID',w*.08,h*.84);}
const renderer=new GlassRenderer(stage,{source:bg,onFrame:s=>{$('composition-stats').textContent='光学表面 '+s.surfaces+' · 局部快照 '+s.snapshots+' · 降级 '+s.degraded+' · 分组拆分 '+s.splitGroups;},onStatus:s=>{status.textContent='实际后端: '+s.backend+'\n'+(s.warnings?.join('\n')||'');}});
const island=renderer.register($('island'),state),lens=renderer.register($('lens'),{...state,radius:1000}),panel=renderer.register($('panel'),state);
window.glassLab={renderer,background,stage,bg};
function size(){const r=stage.getBoundingClientRect(),d=Math.min(devicePixelRatio,2),w=Math.max(1,Math.round(r.width*d)),h=Math.max(1,Math.round(r.height*d));if(bg.width!==w)bg.width=w;if(bg.height!==h)bg.height=h;background();renderer.invalidate(true);}
const observer=new ResizeObserver(size);observer.observe(stage);size();
const fields=[['radius','圆角',0,90,1],['bevel','曲面宽度',1,60,1],['refraction','折射强度',0,64,1],['dispersion','色散',0,.2,.005],['blur','模糊',0,16,.5],['rim','边缘反射',0,1,.02],['tintAmount','染色',0,.8,.02],['ior','折射率',1,2,.05]];
const controls=new Map();
function apply(){const mode=$('composition').value,mergeSmoothness=Number($('smoothness').value),lensTop=$('lens-top').checked;const m={...state,mode,mergeGroup:'lab',mergeSmoothness};$('smoothness-value').value=String(mergeSmoothness);for(const key of ['blur','refraction','optics','tint'])if(!$('toggle-'+key).checked){if(key==='optics'){m.rim=0;m.dispersion=0;}else if(key==='tint')m.tintAmount=0;else m[key]=0;}island.update({...m,zIndex:0});lens.update({...m,radius:1000,zIndex:lensTop?2:1});panel.update({...m,zIndex:lensTop?1:2});}
for(const [key,label,min,max,step] of fields){const l=document.createElement('label');l.htmlFor=key;l.textContent=label;const o=document.createElement('output');o.textContent=state[key];l.append(o);const input=document.createElement('input');Object.assign(input,{id:key,type:'range',min,max,step,value:state[key]});input.oninput=()=>{state[key]=Number(input.value);o.value=input.value;apply();};$('ranges').append(l,input);controls.set(key,[input,o]);}
for(const el of document.querySelectorAll('[data-debug-toggle]'))el.addEventListener('change',apply);
for(const id of ['composition','smoothness','lens-top'])$(id).addEventListener('input',apply);
$('profile').onchange=e=>{state.profile=Number(e.target.value);apply();};$('preset').onchange=e=>{state={...presets[e.target.value]};for(const [key,[input,o]] of controls){input.value=state[key];o.value=input.value;}$('profile').value=state.profile;apply();};$('backend').onchange=e=>void renderer.setBackend(e.target.value);$('quality').onchange=e=>renderer.setQuality(e.target.value);
function loop(t){loopId=0;if(moving&&!document.hidden){background(t);renderer.invalidate(true);loopId=requestAnimationFrame(loop);}}
$('motion').onclick=()=>{moving=!moving;$('motion').textContent=moving?'暂停动态背景':'启动动态背景';$('motion').setAttribute('aria-pressed',String(moving));if(moving&&!loopId)loopId=requestAnimationFrame(loop);else if(!moving){cancelAnimationFrame(loopId);loopId=0;}};
function visibility(){if(document.hidden){cancelAnimationFrame(loopId);loopId=0;}else if(moving&&!loopId)loopId=requestAnimationFrame(loop);}
document.addEventListener('visibilitychange',visibility);
const islandEl=$('island');let width=210,height=64,vw=0,vh=0,last=0;
function spring(t){const dt=Math.min(.032,(t-(last||t))/1000);last=t;const tw=expanded?Math.min(stage.clientWidth*.85,390):210,th=expanded?112:64;if(matchMedia('(prefers-reduced-motion: reduce)').matches){width=tw;height=th;vw=vh=0;}else{vw+=(240*(tw-width)-27*vw)*dt;vh+=(240*(th-height)-27*vh)*dt;width+=vw*dt;height+=vh*dt;}islandEl.style.width=width+'px';islandEl.style.height=height+'px';renderer.invalidate();if(Math.abs(tw-width)+Math.abs(th-height)+Math.abs(vw)+Math.abs(vh)>.15)anim=requestAnimationFrame(spring);else{islandEl.style.width=tw+'px';islandEl.style.height=th+'px';width=tw;height=th;anim=0;last=0;renderer.invalidate();}}
islandEl.onclick=()=>{expanded=!expanded;islandEl.setAttribute('aria-expanded',String(expanded));if(!anim)anim=requestAnimationFrame(spring);};
function makeDraggable(el){
 let drag=null;
 function move(x,y){el.style.left=Math.max(0,Math.min(stage.clientWidth,x))+'px';el.style.top=Math.max(0,Math.min(stage.clientHeight,y))+'px';renderer.invalidate();}
 el.onpointerdown=e=>{if(e.button!==0||drag)return;el.setPointerCapture(e.pointerId);const r=el.getBoundingClientRect();drag={id:e.pointerId,dx:e.clientX-r.left-r.width/2,dy:e.clientY-r.top-r.height/2};};
 el.onpointermove=e=>{if(!drag||drag.id!==e.pointerId)return;const r=stage.getBoundingClientRect();move(e.clientX-r.left-drag.dx,e.clientY-r.top-drag.dy);};
 el.onlostpointercapture=()=>{drag=null;};
 el.onkeydown=e=>{const delta={ArrowLeft:[-8,0],ArrowRight:[8,0],ArrowUp:[0,-8],ArrowDown:[0,8]}[e.key];if(!delta)return;e.preventDefault();const r=el.getBoundingClientRect(),host=stage.getBoundingClientRect();move(r.left-host.left+r.width/2+delta[0],r.top-host.top+r.height/2+delta[1]);};
 return move;
}
const moveLens=makeDraggable($('lens')),movePanel=makeDraggable($('panel'));
$('overlap-example').onclick=()=>{moveLens(stage.clientWidth*.45,stage.clientHeight*.59);movePanel(stage.clientWidth*.58,stage.clientHeight*.59);};
apply();
window.addEventListener('pagehide',e=>{if(e.persisted)return;cancelAnimationFrame(anim);cancelAnimationFrame(loopId);observer.disconnect();document.removeEventListener('visibilitychange',visibility);renderer.destroy();},{once:false});
await renderer.init();
