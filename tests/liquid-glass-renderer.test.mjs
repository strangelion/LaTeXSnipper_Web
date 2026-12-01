import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {material,pack,scissor,presets,qualities,composition,planComposition,PARAM_BYTES} from '../public/js/liquid-glass-renderer.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('optical parameters remain finite and bounded',()=>{
  const m=material({radius:-1,bevel:NaN,refraction:10000,dispersion:Infinity,tint:[-1,2,NaN],ior:9,profile:99});
  assert.equal(m.radius,0);assert.equal(m.bevel,24);assert.equal(m.refraction,96);
  assert.deepEqual(m.tint,[0,1,1]);assert.equal(m.ior,2.5);assert.equal(m.profile,2);
  for(const p of Object.values(presets)) assert.deepEqual(material(p),p);
  assert.equal(qualities.low.scale,.5);
});
test('both shader backends use a 64-float parameter layout and bounded scissor',()=>{
  const view={cssW:100,cssH:80,w:200,h:160},rect={x:-5,y:70,w:30,h:30};
  const p=pack(view,rect,material());
  assert.equal(p.byteLength,PARAM_BYTES);assert.equal(p.byteLength,256);assert.deepEqual([...p.slice(0,8)],[100,80,200,160,-5,70,30,30]);
  assert.deepEqual(scissor(view,rect),{x:0,y:136,w:54,h:24});
  assert.equal(scissor(view,{x:110,y:0,w:10,h:10}).w,0);
});
test('lab uses the shared styles and deployed ES module with explicit fallback',()=>{
  const page=read('design/liquid-glass-lab.html');
  assert.match(page,/data-glass-backend="css"/);
  assert.match(page,/src="\/js\/liquid-glass-lab\.js"/);
  assert.match(page,/href="\/styles\/liquid-glass\.css"/);
  const js=read('public/js/liquid-glass-lab.js');
  assert.match(js,/from '\.\/liquid-glass-renderer\.js'/);
  const css=read('styles/liquid-glass.css');
  assert.match(css,/\[data-glass-backend="css"\] \.glass-surface/);
  const deploy=read('scripts/assemble-deploy.mjs');
  for(const file of ['liquid-glass-lab.js','liquid-glass-renderer.js'])assert.ok(deploy.includes('js/'+file));
});

const surface=(x,zIndex=0,mode='stack',mergeGroup=null)=>({rect:{x,y:0,w:100,h:80},m:material(),c:{mode,zIndex,mergeGroup,mergeSmoothness:24}});
test('stack samples only lower surfaces within refraction and blur reach',()=>{
 assert.equal(planComposition([surface(0),surface(300)]).snapshots,0);
 const plan=planComposition([surface(60,2),surface(0,1)]);
 assert.deepEqual(plan.surfaces.map(s=>[s.rect.x,s.stack]),[[0,false],[60,true]]);
 assert.ok(plan.surfaces[1].capture.w>plan.surfaces[1].rect.w);
 assert.equal(planComposition([surface(0),surface(125)]).snapshots,1);
 assert.equal(planComposition([surface(0),surface(60,0,'overlay')]).snapshots,0);
 assert.equal(planComposition([surface(0),surface(20),surface(40)],{maxOpticalLayers:2}).degraded,1);
 assert.equal(planComposition([surface(0),surface(20),surface(300),surface(320)],{maxOpticalLayers:2}).snapshots,2);
});
test('merge builds one continuous field only for compatible contiguous nearby groups',()=>{
 const p=planComposition([surface(0,0,'merge','g'),surface(60,0,'merge','g')]);
 assert.equal(p.surfaces.length,1);assert.equal(p.surfaces[0].shapes.length,2);
 assert.ok(p.surfaces[0].rect.w>160);
 const view={cssW:200,cssH:100,w:200,h:100},s=p.surfaces[0],a=pack(view,s.rect,s.m,s);
 assert.deepEqual([...a.slice(20,24)],[2,24,0,40]);
 assert.deepEqual([...a.slice(24,32)],[0,0,100,80,60,0,100,80]);
 assert.equal(planComposition([surface(0,0,'merge','g'),surface(300,0,'merge','g')]).surfaces.length,2);
 assert.equal(planComposition([surface(0,0,'merge','g'),surface(60,0,'merge','h')]).surfaces.length,2);
 assert.equal(planComposition([surface(0,0,'merge','g'),surface(20,1,'overlay'),surface(40,2,'merge','g')]).surfaces.length,3);
 assert.equal(planComposition(Array.from({length:9},(_,i)=>surface(i*4,0,'merge','g'))).splitGroups,1);
 assert.deepEqual(composition({mode:'bad',mergeSmoothness:900,zIndex:Infinity}),{mode:'stack',mergeGroup:null,mergeSmoothness:128,zIndex:0});
});
test('GPU regional copies and explicit composition controls are present',()=>{
 const js=read('public/js/liquid-glass-renderer.js'),page=read('design/liquid-glass-lab.html');
 assert.match(js,/gl\.copyTexSubImage2D/);assert.match(js,/encoder\.copyTextureToTexture/);
 assert.match(js,/pass=begin\('load'\)/);assert.match(js,/shapeDistance/);
 for(const mode of ['stack','overlay','merge']) assert.ok(page.includes('value="'+mode+'"'));
});
test('rotated surfaces preserve AABB for clipping and pack unrotated shape with angle',()=>{
 const angle=-2.5*Math.PI/180;
 const plan=planComposition([{rect:{x:10,y:10,w:210,h:110},shapeRect:{x:15,y:15,w:200,h:100},angle,m:material(),c:{mode:'stack',zIndex:2}}]);
 assert.equal(plan.surfaces.length,1);
 assert.equal(plan.surfaces[0].angle,angle);
 assert.deepEqual(plan.surfaces[0].shapes[0].rect,{x:15,y:15,w:200,h:100});
 const a=pack({cssW:400,cssH:300,w:400,h:300},plan.surfaces[0].rect,plan.surfaces[0].m,plan.surfaces[0]);
 assert.ok(Math.abs(a[8]-angle)<1e-6);
 assert.deepEqual([...a.slice(24,28)],[15,15,200,100]);
});
