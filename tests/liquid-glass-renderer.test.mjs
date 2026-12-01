import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {material,pack,scissor,presets,qualities} from '../public/js/liquid-glass-renderer.js';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
test('optical parameters remain finite and bounded',()=>{
  const m=material({radius:-1,bevel:NaN,refraction:10000,dispersion:Infinity,tint:[-1,2,NaN],ior:9,profile:99});
  assert.equal(m.radius,0);assert.equal(m.bevel,24);assert.equal(m.refraction,96);
  assert.deepEqual(m.tint,[0,1,1]);assert.equal(m.ior,2.5);assert.equal(m.profile,2);
  for(const p of Object.values(presets)) assert.deepEqual(material(p),p);
  assert.equal(qualities.low.scale,.5);
});
test('both shader backends use a 20-float parameter layout and bounded scissor',()=>{
  const view={cssW:100,cssH:80,w:200,h:160},rect={x:-5,y:70,w:30,h:30};
  const p=pack(view,rect,material());
  assert.equal(p.byteLength,80);assert.deepEqual([...p.slice(0,8)],[100,80,200,160,-5,70,30,30]);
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
