// Shared optical renderer. Coordinates are CSS pixels, source must be an opaque,
 // origin-clean canvas covering the host. Never captures arbitrary DOM.
export const presets=Object.freeze({
 liquid:{radius:32,bevel:24,refraction:24,dispersion:.065,blur:1.5,tint:[.89,.96,1],tintAmount:.07,rim:.58,ior:1.5,profile:0},
 clear:{radius:24,bevel:18,refraction:12,dispersion:.015,blur:0,tint:[1,1,1],tintAmount:.025,rim:.38,ior:1.5,profile:0},
 frosted:{radius:24,bevel:16,refraction:5,dispersion:0,blur:5,tint:[.86,.94,1],tintAmount:.29,rim:.25,ior:1.45,profile:0},
 acrylic:{radius:20,bevel:12,refraction:0,dispersion:0,blur:8,tint:[.8,.88,.96],tintAmount:.43,rim:.16,ior:1.45,profile:0}
});
export const qualities=Object.freeze({low:{scale:.5,maxFPS:30},medium:{scale:.75,maxFPS:60},high:{scale:1,maxFPS:60},ultra:{scale:1,maxFPS:120},auto:{scale:1,maxFPS:60}});
const clamp=(v,min,max,fallback)=>Number.isFinite(v)?Math.min(max,Math.max(min,v)):fallback;
export function material(input={},base=presets.liquid){const m={...base,...input};return {radius:clamp(m.radius,0,4096,32),bevel:clamp(m.bevel,.1,256,24),refraction:clamp(m.refraction,0,96,24),dispersion:clamp(m.dispersion,0,.3,.065),blur:clamp(m.blur,0,20,1.5),tint:Array.from({length:3},(_,i)=>clamp(m.tint?.[i],0,1,1)),tintAmount:clamp(m.tintAmount,0,1,.07),rim:clamp(m.rim,0,1,.58),ior:clamp(m.ior,1,2.5,1.5),profile:clamp(Math.round(m.profile),0,2,0)};}
export const MAX_MERGE_SHAPES=8, PARAM_BYTES=256;
export function composition(input={},base={mode:'stack',zIndex:0,mergeGroup:null,mergeSmoothness:24}){
 const c={...base,...input};
 return {mode:['overlay','stack','merge'].includes(c.mode)?c.mode:'stack',zIndex:clamp(c.zIndex,-100000,100000,0),mergeGroup:typeof c.mergeGroup==='string'&&c.mergeGroup.length?c.mergeGroup:null,mergeSmoothness:clamp(c.mergeSmoothness,0,128,24)};
}
function expandRect(r,p){return {x:r.x-p,y:r.y-p,w:r.w+2*p,h:r.h+2*p};}
function intersects(a,b){return a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h;}
function unionRect(a,b){const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y);return {x,y,w:Math.max(a.x+a.w,b.x+b.w)-x,h:Math.max(a.y+a.h,b.y+b.h)-y};}
function sampleReach(m,p){return m.refraction*(m.ior-1)/.5*(1+m.dispersion)+m.blur+p*2;}
export function planComposition(items,{maxOpticalLayers=16,padding=2}={}){
 const limit=Math.floor(clamp(maxOpticalLayers,1,64,16)),ordered=items.map((item,index)=>({...item,c:composition(item.c),index})).sort((a,b)=>a.c.zIndex-b.c.zIndex||a.index-b.index);
 const surfaces=[];let splitGroups=0;
 for(let i=0;i<ordered.length;){
  const first=ordered[i++],members=[first],c=first.c;
  if(c.mode==='merge'&&c.mergeGroup!==null)while(i<ordered.length&&ordered[i].c.mode==='merge'&&ordered[i].c.mergeGroup===c.mergeGroup&&ordered[i].c.mergeSmoothness===c.mergeSmoothness)members.push(ordered[i++]);
  const pending=members.slice();
  while(pending.length){
   const group=[pending.shift()];let changed=true;
   while(changed&&group.length<MAX_MERGE_SHAPES){changed=false;for(let j=0;j<pending.length&&group.length<MAX_MERGE_SHAPES;){if(group.some(a=>intersects(expandRect(a.rect,c.mergeSmoothness+padding),pending[j].rect))){group.push(pending.splice(j,1)[0]);changed=true;}else j++;}}
   if(group.length===MAX_MERGE_SHAPES&&pending.some(b=>group.some(a=>intersects(expandRect(a.rect,c.mergeSmoothness+padding),b.rect))))splitGroups++;
   group.sort((a,b)=>a.c.zIndex-b.c.zIndex||a.index-b.index);
   const shapes=group.map(a=>({rect:a.shapeRect||a.rect,radius:a.m.radius})),m=group[0].m;
   let rect=group.map(a=>a.rect).reduce(unionRect);
   if(group.length>1)rect=expandRect(rect,(group.length-1)*c.mergeSmoothness*.25);
   surfaces.push({rect,m,shapes,smoothness:group.length>1?c.mergeSmoothness:0,angle:group.length===1?(group[0].angle||0):0,mode:c.mode});
  }
 }
 let snapshots=0,degraded=0;
 for(let i=0;i<surfaces.length;i++){
  const s=surfaces[i],region=expandRect(s.rect,sampleReach(s.m,padding));
  const lower=surfaces.slice(0,i).filter(a=>intersects(region,expandRect(a.rect,padding)));
  const wants=s.mode!=='overlay'&&lower.length>0,depth=wants?1+Math.max(...lower.map(a=>a.depth)):1;
  s.stack=wants&&depth<=limit;s.depth=s.stack?depth:1;s.capture=s.stack?region:null;
  if(s.stack)snapshots++;else if(wants)degraded++;
 }
 return {surfaces,snapshots,degraded,splitGroups};
}
export function pack(view,rect,m,shape={}){
 const shapes=shape.shapes?.length?shape.shapes.slice(0,MAX_MERGE_SHAPES):[{rect,radius:m.radius}];
 const a=new Float32Array(PARAM_BYTES/4);
 a.set([view.cssW,view.cssH,view.w,view.h,rect.x,rect.y,rect.w,rect.h,shape.angle||0,m.bevel,m.refraction,m.dispersion,m.blur,m.tintAmount,m.rim,m.ior,...m.tint,m.profile],0);
 a.set([shapes.length,shape.smoothness||0,shape.stack?1:0,Math.min(...shapes.map(s=>Math.min(s.rect.w,s.rect.h)*.5))],20);
 shapes.forEach(({rect:r,radius},i)=>{a.set([r.x,r.y,r.w,r.h],24+i*4);a[56+i]=radius;});
 return a;
}
export function scissor(view,r){
 const sx=view.w/view.cssW,sy=view.h/view.cssH,p=Math.max(2,1.5/sx,1.5/sy);
 const x=Math.max(0,Math.min(view.w,Math.floor((r.x-p)*sx))),y=Math.max(0,Math.min(view.h,Math.floor((r.y-p)*sy)));
 const right=Math.max(0,Math.min(view.w,Math.ceil((r.x+r.w+p)*sx))),bottom=Math.max(0,Math.min(view.h,Math.ceil((r.y+r.h+p)*sy)));
 return {x,y,w:Math.max(0,right-x),h:Math.max(0,bottom-y)};
}
const glVertex=`#version 300 es
void main(){vec2 p=vec2(float((gl_VertexID<<1)&2),float(gl_VertexID&2));gl_Position=vec4(p*2.-1.,0.,1.);}`;
const glFragment=`#version 300 es
precision highp float;
uniform sampler2D bg;
uniform sampler2D previousGlass;
uniform vec4 v[16];
out vec4 outColor;
float sdf(vec2 p,vec2 h,float r){vec2 q=abs(p)-h+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float shapeDistance(vec2 p){
 float d=1e10; int count=int(v[5].x); float ang=v[2].x; float ca=cos(ang),sa=sin(ang);
 for(int i=0;i<8;i++){if(i>=count)break;vec4 r=v[6+i];vec2 h=r.zw*.5;vec2 q=p-r.xy-h;if(abs(ang)>.0001)q=vec2(ca*q.x+sa*q.y,-sa*q.x+ca*q.y);float a=sdf(q,h,min(v[14+i/4][i%4],min(h.x,h.y)));if(i==0){d=a;}else{float k=v[5].y;float u=k>0.?max(k-abs(d-a),0.)/k:0.;d=min(d,a)-u*u*k*.25;}}
 return d;
}
vec3 sampleBg(vec2 p){
 vec2 uv=clamp(p/v[0].xy,vec2(0.),vec2(1.));vec3 c=texture(bg,uv).rgb;
 if(v[5].z>.5){vec4 under=texture(previousGlass,vec2(uv.x,1.-uv.y));c=under.rgb+c*(1.-under.a);}
 return pow(max(c,0.),vec3(2.2));
}
vec3 blurred(vec2 p,float b){vec3 c=sampleBg(p);if(b>0.01){float r=b*.62;c=c*.24+(sampleBg(p+vec2(r,0.))+sampleBg(p+vec2(-r,0.))+sampleBg(p+vec2(0.,r))+sampleBg(p+vec2(0.,-r)))*.11+(sampleBg(p+vec2(b,b))+sampleBg(p+vec2(-b,b))+sampleBg(p+vec2(b,-b))+sampleBg(p-vec2(b,b)))*.08;}return c;}
void main(){vec2 p=vec2(gl_FragCoord.x,v[0].w-gl_FragCoord.y)*v[0].xy/v[0].zw;float d=shapeDistance(p);float aa=max(.5,.75*max(v[0].x/v[0].z,v[0].y/v[0].w));float a=1.-smoothstep(-aa,aa,d);if(a<=0.)discard;
vec2 g=vec2(shapeDistance(p+vec2(.5,0))-shapeDistance(p-vec2(.5,0)),shapeDistance(p+vec2(0,.5))-shapeDistance(p-vec2(0,.5)));vec2 n=g/max(length(g),.0001);float t=clamp(-d/max(.1,min(v[2].y,v[5].w)),0.,1.);float edge=1.-smoothstep(0.,1.,t);float profile=v[4].w;float curve=edge;if(profile>.5&&profile<1.5)curve=-edge;if(profile>1.5)curve=sin(3.14159265*t)*edge;vec2 delta=-n*curve*v[2].z*(v[3].w-1.)/.5;vec2 base=p+delta;vec3 c=blurred(base,v[3].x);if(v[2].w>.0001){c.r=blurred(base+delta*v[2].w,v[3].x).r;c.b=blurred(base-delta*v[2].w,v[3].x).b;}float lum=dot(c,vec3(.2126,.7152,.0722));c=max(mix(vec3(lum),c,1.24),vec3(0.))*1.035;c=mix(c,pow(v[4].rgb,vec3(2.2)),v[3].y);vec2 lp=(p-v[1].xy)/max(v[1].zw,vec2(1.))-.5;float sheen=pow(clamp(1.-abs(dot(lp,vec2(.62,.78))+.12),0.,1.),3.5)*.05*v[3].z*(1.-edge*.5);float f0=pow(abs((1.-v[3].w)/(1.+v[3].w)),2.);float f=pow(edge,2.)*(f0+(1.-f0)*pow(edge,2.5));float l=dot(n,normalize(vec2(-.65,-.76)));float spec=f*(pow(max(l,0.),2.)+.26*pow(max(-l,0.),2.)*edge);float hairline=smoothstep(2.2,0.,-d)*(.18+.52*max(l,0.));float rim=clamp(v[3].z*(spec+hairline*.56),0.,1.);float shade=clamp(v[3].z*pow(edge,3.2)*(.025+.09*max(-l,0.)),0.,.18);c*=1.-shade;c=mix(c,vec3(1.),clamp(rim+sheen,0.,1.));outColor=vec4(pow(max(c,0.),vec3(1./2.2))*a,a);}`;
const wgsl=`struct Params { viewport:vec4f, rect:vec4f, optical:vec4f, appearance:vec4f, tint:vec4f, composition:vec4f, shapes:array<vec4f,8>, radii:array<vec4f,2> };
@group(0) @binding(0) var<uniform> v:Params;
@group(0) @binding(1) var bg:texture_2d<f32>;
@group(0) @binding(2) var samp:sampler;
@group(0) @binding(3) var previousGlass:texture_2d<f32>;
@vertex fn vs(@builtin(vertex_index) i:u32)->@builtin(position) vec4f {let p=vec2f(f32((i<<1u)&2u),f32(i&2u));return vec4f(p*2.-1.,0.,1.);}
fn sdf(p:vec2f,h:vec2f,r:f32)->f32{let q=abs(p)-h+r;return length(max(q,vec2f(0.)))+min(max(q.x,q.y),0.)-r;}
fn shapeDistance(p:vec2f)->f32{
 var d=1e10;let count=u32(v.composition.x);let ang=v.optical.x;let ca=cos(ang);let sa=sin(ang);
 for(var i=0u;i<8u;i++){if(i>=count){break;}let r=v.shapes[i];let h=r.zw*.5;var q=p-r.xy-h;if(abs(ang)>.0001){q=vec2f(ca*q.x+sa*q.y,-sa*q.x+ca*q.y);}let a=sdf(q,h,min(v.radii[i/4u][i%4u],min(h.x,h.y)));if(i==0u){d=a;}else{let k=v.composition.y;var u=0.;if(k>0.){u=max(k-abs(d-a),0.)/k;}d=min(d,a)-u*u*k*.25;}}
 return d;
}
fn sampleBg(p:vec2f)->vec3f{
 let uv=clamp(p/v.viewport.xy,vec2f(0.),vec2f(1.));var c=textureSampleLevel(bg,samp,uv,0.).rgb;
 if(v.composition.z>.5){let under=textureSampleLevel(previousGlass,samp,uv,0.);c=under.rgb+c*(1.-under.a);}
 return pow(max(c,vec3f(0.)),vec3f(2.2));
}
fn blurred(p:vec2f,b:f32)->vec3f{var c=sampleBg(p);if(b>0.01){let r=b*.62;c=c*.24+(sampleBg(p+vec2f(r,0.))+sampleBg(p+vec2f(-r,0.))+sampleBg(p+vec2f(0.,r))+sampleBg(p+vec2f(0.,-r)))*.11+(sampleBg(p+vec2f(b,b))+sampleBg(p+vec2f(-b,b))+sampleBg(p+vec2f(b,-b))+sampleBg(p-vec2f(b,b)))*.08;}return c;}
@fragment fn fs(@builtin(position) pos:vec4f)->@location(0) vec4f{let p=pos.xy*v.viewport.xy/v.viewport.zw;let d=shapeDistance(p);let aa=max(.5,.75*max(v.viewport.x/v.viewport.z,v.viewport.y/v.viewport.w));let a=1.-smoothstep(-aa,aa,d);if(a<=0.){discard;}
let g=vec2f(shapeDistance(p+vec2f(.5,0))-shapeDistance(p-vec2f(.5,0)),shapeDistance(p+vec2f(0,.5))-shapeDistance(p-vec2f(0,.5)));let n=g/max(length(g),.0001);let t=clamp(-d/max(.1,min(v.optical.y,v.composition.w)),0.,1.);let edge=1.-smoothstep(0.,1.,t);let profile=v.tint.w;var curve=edge;if(profile>.5&&profile<1.5){curve=-edge;}if(profile>1.5){curve=sin(3.14159265*t)*edge;}let delta=-n*curve*v.optical.z*(v.appearance.w-1.)/.5;let base=p+delta;var c=blurred(base,v.appearance.x);if(v.optical.w>.0001){c.r=blurred(base+delta*v.optical.w,v.appearance.x).r;c.b=blurred(base-delta*v.optical.w,v.appearance.x).b;}let lum=dot(c,vec3f(.2126,.7152,.0722));c=max(mix(vec3f(lum),c,1.24),vec3f(0.))*1.035;c=mix(c,pow(v.tint.rgb,vec3f(2.2)),v.appearance.y);let lp=(p-v.rect.xy)/max(v.rect.zw,vec2f(1.))-.5;let sheen=pow(clamp(1.-abs(dot(lp,vec2f(.62,.78))+.12),0.,1.),3.5)*.05*v.appearance.z*(1.-edge*.5);let f0=pow(abs((1.-v.appearance.w)/(1.+v.appearance.w)),2.);let f=pow(edge,2.)*(f0+(1.-f0)*pow(edge,2.5));let l=dot(n,normalize(vec2f(-.65,-.76)));let spec=f*(pow(max(l,0.),2.)+.26*pow(max(-l,0.),2.)*edge);let hairline=smoothstep(2.2,0.,-d)*(.18+.52*max(l,0.));let rim=clamp(v.appearance.z*(spec+hairline*.56),0.,1.);let shade=clamp(v.appearance.z*pow(edge,3.2)*(.025+.09*max(-l,0.)),0.,.18);c*=1.-shade;c=mix(c,vec3f(1.),clamp(rim+sheen,0.,1.));return vec4f(pow(max(c,vec3f(0.)),vec3f(1./2.2))*a,a);}`;
function createGL(canvas,onLost){const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false,preserveDrawingBuffer:false});if(!gl)throw Error('WebGL 2 unavailable');
let shaders=[],program,texture,vao,snapshot,sw=0,sh=0;const clean=()=>{for(const s of shaders)gl.deleteShader(s);if(program)gl.deleteProgram(program);if(texture)gl.deleteTexture(texture);if(snapshot)gl.deleteTexture(snapshot);if(vao)gl.deleteVertexArray(vao);};try{const shader=(type,code)=>{const s=gl.createShader(type);shaders.push(s);gl.shaderSource(s,code);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;};program=gl.createProgram();gl.attachShader(program,shader(gl.VERTEX_SHADER,glVertex));gl.attachShader(program,shader(gl.FRAGMENT_SHADER,glFragment));gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));for(const s of shaders)gl.deleteShader(s);shaders=[];texture=gl.createTexture();vao=gl.createVertexArray();gl.bindVertexArray(vao);gl.useProgram(program);const loc=gl.getUniformLocation(program,'v[0]');gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);for(const [p,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,p,v);gl.uniform1i(gl.getUniformLocation(program,'bg'),0);gl.uniform1i(gl.getUniformLocation(program,'previousGlass'),1);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);let tw=0,th=0;const lost=e=>{e.preventDefault();onLost('WebGL context lost');};canvas.addEventListener('webglcontextlost',lost);return {name:'webgl2',maxSize:gl.getParameter(gl.MAX_TEXTURE_SIZE),upload(source){gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);const w=source.videoWidth||source.naturalWidth||source.width,h=source.videoHeight||source.naturalHeight||source.height;if(w!==tw||h!==th){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);tw=w;th=h;}else gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,source);if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL texture upload failed');},draw(view,items){
 gl.viewport(0,0,view.w,view.h);gl.disable(gl.SCISSOR_TEST);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT);
 gl.enable(gl.SCISSOR_TEST);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
 gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);
 gl.activeTexture(gl.TEXTURE1);
 if(items.some(item=>item.stack)){
  if(!snapshot){snapshot=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,snapshot);for(const [p,v] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,p,v);}
  gl.bindTexture(gl.TEXTURE_2D,snapshot);
  if(sw!==view.w||sh!==view.h){gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA8,view.w,view.h,0,gl.RGBA,gl.UNSIGNED_BYTE,null);sw=view.w;sh=view.h;}
 }else{if(snapshot){gl.deleteTexture(snapshot);snapshot=null;sw=sh=0;}gl.bindTexture(gl.TEXTURE_2D,texture);}
 for(const item of items){
  const {rect,m}=item,s=scissor(view,rect);if(!s.w||!s.h)continue;
  if(item.stack){const c=scissor(view,item.capture);if(c.w&&c.h){const y=view.h-c.y-c.h;gl.copyTexSubImage2D(gl.TEXTURE_2D,0,c.x,y,c.x,y,c.w,c.h);}}
  gl.scissor(s.x,view.h-s.y-s.h,s.w,s.h);gl.uniform4fv(loc,pack(view,rect,m,item));gl.drawArrays(gl.TRIANGLES,0,3);
 }
 gl.activeTexture(gl.TEXTURE0);
 if(gl.getError()!==gl.NO_ERROR)throw Error('WebGL optical composition failed');
},destroy(){canvas.removeEventListener('webglcontextlost',lost);clean();gl.getExtension('WEBGL_lose_context')?.loseContext();}};}catch(e){clean();gl.getExtension('WEBGL_lose_context')?.loseContext();throw e;}}
async function createGPU(canvas,onLost){const adapter=await navigator.gpu?.requestAdapter();if(!adapter)throw Error('WebGPU adapter unavailable');const device=await adapter.requestDevice();let context,uniform,texture,group,snapshot,sw=0,sh=0,capacity=0,tw=0,th=0,dead=false;try{context=canvas.getContext('webgpu');if(!context)throw Error('WebGPU canvas unavailable');const format=navigator.gpu.getPreferredCanvasFormat();context.configure({device,format,alphaMode:'premultiplied',usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.COPY_SRC});const module=device.createShaderModule({code:wgsl});const info=await module.getCompilationInfo();const errors=info.messages.filter(m=>m.type==='error');if(errors.length)throw Error(errors.map(m=>m.message).join('\n'));const layout=device.createBindGroupLayout({entries:[{binding:0,visibility:GPUShaderStage.FRAGMENT,buffer:{type:'uniform',hasDynamicOffset:true,minBindingSize:PARAM_BYTES}},{binding:1,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:'float'}},{binding:2,visibility:GPUShaderStage.FRAGMENT,sampler:{type:'filtering'}},{binding:3,visibility:GPUShaderStage.FRAGMENT,texture:{sampleType:'float'}}]});const pipeline=await device.createRenderPipelineAsync({layout:device.createPipelineLayout({bindGroupLayouts:[layout]}),vertex:{module,entryPoint:'vs'},fragment:{module,entryPoint:'fs',targets:[{format,blend:{color:{srcFactor:'one',dstFactor:'one-minus-src-alpha'},alpha:{srcFactor:'one',dstFactor:'one-minus-src-alpha'}}}]},primitive:{topology:'triangle-list'}});const sampler=device.createSampler({minFilter:'linear',magFilter:'linear'});const stride=Math.ceil(PARAM_BYTES/device.limits.minUniformBufferOffsetAlignment)*device.limits.minUniformBufferOffsetAlignment;function bind(){if(texture&&uniform)group=device.createBindGroup({layout,entries:[{binding:0,resource:{buffer:uniform,size:PARAM_BYTES}},{binding:1,resource:texture.createView()},{binding:2,resource:sampler},{binding:3,resource:(snapshot||texture).createView()}]});}device.lost.then(i=>{if(!dead)onLost('WebGPU device lost: '+i.message);});const onError=e=>{if(!dead)onLost('WebGPU: '+e.error.message);};device.addEventListener('uncapturederror',onError);return {name:'webgpu',maxSize:device.limits.maxTextureDimension2D,upload(source){const w=source.videoWidth||source.naturalWidth||source.width,h=source.videoHeight||source.naturalHeight||source.height;if(w!==tw||h!==th){texture?.destroy();texture=device.createTexture({size:[w,h],format:'rgba8unorm',usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.RENDER_ATTACHMENT});tw=w;th=h;bind();}device.queue.copyExternalImageToTexture({source},{texture,colorSpace:'srgb',premultipliedAlpha:false},[w,h]);},draw(view,items){
 const count=Math.max(1,items.length);
 if(count>capacity){uniform?.destroy();capacity=2**Math.ceil(Math.log2(count));uniform=device.createBuffer({size:capacity*stride,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});bind();}
 if(items.some(item=>item.stack)){
  if(!snapshot||sw!==view.w||sh!==view.h){snapshot?.destroy();snapshot=device.createTexture({size:[view.w,view.h],format,usage:GPUTextureUsage.COPY_DST|GPUTextureUsage.TEXTURE_BINDING});sw=view.w;sh=view.h;bind();}
 }else if(snapshot){snapshot.destroy();snapshot=null;sw=sh=0;bind();}
 const data=new Float32Array(count*stride/4);items.forEach((item,i)=>data.set(pack(view,item.rect,item.m,item),i*stride/4));device.queue.writeBuffer(uniform,0,data);
 const encoder=device.createCommandEncoder(),target=context.getCurrentTexture(),targetView=target.createView();
 const begin=loadOp=>{const pass=encoder.beginRenderPass({colorAttachments:[{view:targetView,clearValue:{r:0,g:0,b:0,a:0},loadOp,storeOp:'store'}]});pass.setPipeline(pipeline);return pass;};
 let pass=begin('clear');
 items.forEach((item,i)=>{
  const s=scissor(view,item.rect);if(!s.w||!s.h)return;
  if(item.stack){const c=scissor(view,item.capture);if(c.w&&c.h){pass.end();const origin={x:c.x,y:c.y};encoder.copyTextureToTexture({texture:target,origin},{texture:snapshot,origin},[c.w,c.h]);pass=begin('load');}}
  pass.setScissorRect(s.x,s.y,s.w,s.h);pass.setBindGroup(0,group,[i*stride]);pass.draw(3);
 });
 pass.end();device.queue.submit([encoder.finish()]);
},destroy(){dead=true;device.removeEventListener('uncapturederror',onError);texture?.destroy();snapshot?.destroy();uniform?.destroy();context.unconfigure();device.destroy();}};}catch(e){dead=true;context?.unconfigure();device.destroy();throw e;}}
export class GlassRenderer {
 constructor(host,{source,backend='auto',quality='high',maxOpticalLayers=16,preserveLayout=false,onStatus=()=>{},onFrame=()=>{}}={}){
  if(!host||!source)throw Error('host and source required');
  Object.assign(this,{host,source,requested:backend,quality,maxOpticalLayers,preserveLayout,onStatus,onFrame,items:new Map(),dirty:true,token:0,frame:0,last:0,dead:false,backend:null,canvas:null,failed:new Set(),stats:{frames:0,cpuMs:0}});
  this.resize=new ResizeObserver(()=>this.invalidate());this.resize.observe(host);this.onChange=()=>this.invalidate();
  window.addEventListener('scroll',this.onChange,true);window.addEventListener('resize',this.onChange);document.addEventListener('visibilitychange',this.onChange);host.dataset.glassBackend='css';
 }
 async init(){await this.setBackend(this.requested);return this;}
 register(el,params={}){
  if(!this.host.contains(el)||this.items.has(el))throw Error('invalid or duplicate element');
  const item={m:material(params),c:composition(params)};this.items.set(el,item);el.classList.add(this.preserveLayout?'lg-gpu-surface':'glass-surface');this.applyCSS(el,item);this.resize.observe(el);this.invalidate();
  return {update:params=>{const old=this.items.get(el);if(!old)return;const next={m:material(params,old.m),c:composition(params,old.c)};this.items.set(el,next);this.applyCSS(el,next);this.invalidate();},dispose:()=>{this.resize.unobserve(el);this.items.delete(el);this.clearCSS(el);this.invalidate();}};
 }
 applyCSS(el,{m,c}){el.dataset.glassComposition=c.mode;if(this.preserveLayout)return;el.style.setProperty('--glass-radius',m.radius+'px');el.style.setProperty('--glass-blur',m.blur+'px');el.style.setProperty('--glass-tint','rgba('+m.tint.map(x=>Math.round(x*255)).join(',')+','+m.tintAmount+')');el.style.setProperty('--glass-rim',String(m.rim));}
 clearCSS(el){el.classList.remove(this.preserveLayout?'lg-gpu-surface':'glass-surface');delete el.dataset.glassComposition;delete el.dataset.glassOverlap;if(!this.preserveLayout)for(const p of ['radius','blur','tint','rim','z'])el.style.removeProperty('--glass-'+p);}
 setSource(source){this.source=source;this.invalidate(true);}
 setQuality(q){if(!qualities[q])throw Error('unknown quality');this.quality=q;this.invalidate();}
 invalidate(backgroundChanged=false){if(this.dead)return;if(backgroundChanged)this.dirty=true;this.needs=true;if(!this.frame&&!document.hidden)this.frame=requestAnimationFrame(t=>this.tick(t));}
 tick(t){
  this.frame=0;if(this.dead||document.hidden||!this.needs)return;
  const q=qualities[this.quality]||qualities.high;if(t-this.last<1000/q.maxFPS-1){this.frame=requestAnimationFrame(t=>this.tick(t));return;}
  this.needs=false;this.last=t;const start=performance.now();
  try{
   const a=this.host.getBoundingClientRect();if(a.width<=0||a.height<=0)return;
   const scale=this.backend?Math.min(devicePixelRatio*q.scale,2,this.backend.maxSize/a.width,this.backend.maxSize/a.height):1;
   const w=Math.max(1,Math.round(a.width*scale)),h=Math.max(1,Math.round(a.height*scale)),view={cssW:a.width,cssH:a.height,w,h};
   const items=[];
   for(const [el,{m,c}] of this.items){
    if(!el.isConnected||!el.getClientRects().length)continue;
    const cs=getComputedStyle(el);if(cs.visibility==='hidden')continue;
    const b=el.getBoundingClientRect(),r={x:b.left-a.left,y:b.top-a.top,w:b.width,h:b.height};if(r.w<=0||r.h<=0)continue;
    let angle=0,shapeRect=r;
    if(cs.transform&&cs.transform!=='none'){const mx=cs.transform.match(/^matrix\(([^)]+)\)$/);if(mx){const [ma,mb,mc,md]=mx[1].split(',').map(Number);if(Math.abs(mb)>1e-4||Math.abs(mc)>1e-4){angle=Math.atan2(mb,ma);const ow=el.offsetWidth*Math.hypot(ma,mb),oh=el.offsetHeight*Math.hypot(mc,md);if(ow>0&&oh>0)shapeRect={x:r.x+(r.w-ow)*.5,y:r.y+(r.h-oh)*.5,w:ow,h:oh};}}}
    items.push({el,rect:r,shapeRect,angle,m,c});
   }
   items.sort((a,b)=>a.c.zIndex-b.c.zIndex||((a.el.compareDocumentPosition(b.el)&Node.DOCUMENT_POSITION_FOLLOWING)?-1:1));
   items.forEach((item,i)=>{if(!this.preserveLayout)item.el.style.setProperty('--glass-z',String(i+2));item.el.dataset.glassOverlap=items.slice(0,i).some(lower=>intersects(item.rect,lower.rect))?'true':'false';});
   const padding=Math.max(2,1.5/scale),plan=planComposition(items.filter(({rect:r,c})=>intersects(expandRect(r,c.mode==='merge'?c.mergeSmoothness+padding:padding),{x:0,y:0,w:a.width,h:a.height})),{maxOpticalLayers:this.maxOpticalLayers,padding});
   if(this.backend){if(this.canvas.width!==w)this.canvas.width=w;if(this.canvas.height!==h)this.canvas.height=h;if(this.dirty){this.backend.upload(this.source);this.dirty=false;}this.backend.draw(view,plan.surfaces);}
   Object.assign(this.stats,{frames:this.stats.frames+1,cpuMs:performance.now()-start,surfaces:plan.surfaces.length,snapshots:this.backend?plan.snapshots:0,degraded:plan.degraded,splitGroups:plan.splitGroups});
   this.onFrame({...this.stats,backend:this.backend?.name||'css'});
  }catch(e){if(this.backend)this.fail(this.backend.name,e.message);else this.onStatus({backend:'css',warnings:[e.message]});}
 }
 fail(name,reason){if(this.dead||!name||this.failed.has(name))return;this.failed.add(name);void this.select(this.requested,[name+': '+reason]);}
 async setBackend(name){if(!['auto','webgpu','webgl2','css'].includes(name))throw Error('unknown backend');this.requested=name;this.failed.clear();return this.select(name);}
 async select(name,errors=[]){
  const token=++this.token;this.backend?.destroy();this.backend=null;this.canvas?.remove();this.canvas=null;this.host.dataset.glassBackend='css';
  const candidates=name==='auto'?['webgl2','webgpu']:name==='css'?[]:name==='webgpu'?['webgpu','webgl2']:['webgl2'];
  for(const n of candidates){if(this.dead||token!==this.token)return;if(this.failed.has(n))continue;const c=document.createElement('canvas');c.className='glass-render-layer';c.setAttribute('aria-hidden','true');let b;try{b=await(n==='webgpu'?createGPU(c,r=>{if(token===this.token)this.fail(n,r);}):createGL(c,r=>{if(token===this.token)this.fail(n,r);}));if(this.dead||token!==this.token){b.destroy();return;}this.backend=b;this.canvas=c;this.host.append(c);this.host.dataset.glassBackend=n;this.dirty=true;this.onStatus({backend:n,warnings:errors});this.invalidate();return n;}catch(e){b?.destroy();errors.push(n+': '+e.message);}}
  if(this.dead||token!==this.token)return;this.onStatus({backend:'css',warnings:errors});this.invalidate();return 'css';
 }
 destroy(){if(this.dead)return;this.dead=true;this.token++;cancelAnimationFrame(this.frame);this.resize.disconnect();window.removeEventListener('scroll',this.onChange,true);window.removeEventListener('resize',this.onChange);document.removeEventListener('visibilitychange',this.onChange);this.backend?.destroy();this.canvas?.remove();this.host.dataset.glassBackend='css';for(const el of this.items.keys())this.clearCSS(el);this.items.clear();}
}
