import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {uniformRadius,readSiteMaterial} from '../public/js/site-glass.js';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('site optics respects measured rounded rectangles and capsules; unsupported corners stay CSS',()=>{
 assert.equal(uniformRadius(['22px','22px','22px','22px'],240,160),22);
 assert.equal(uniformRadius(['999px','999px','999px','999px'],90,36),18);
 assert.equal(uniformRadius(['50%','50%','50%','50%'],40,40),20);
 assert.equal(uniformRadius(['50%','50%','50%','50%'],80,40),null);
 assert.equal(uniformRadius(['12px','18px','12px','18px'],100,80),null);
});
const style=(radius,props)=>({borderTopLeftRadius:radius,borderTopRightRadius:radius,borderBottomLeftRadius:radius,borderBottomRightRadius:radius,zIndex:'auto',getPropertyValue:k=>props[k]||''});
test('individual control profiles retain radius blur and composition from computed style',()=>{
 const panel=readSiteMaterial(style('22px',{'--lg-blur':'5px','--lg-composition':'stack','--lg-gpu-bevel':'18','--lg-gpu-tint':'.7'}),{width:240,height:160},'formula');
 const badge=readSiteMaterial(style('999px',{'--lg-blur':'2px','--lg-composition':'overlay','--lg-gpu-bevel':'10','--lg-gpu-tint':'.5'}),{width:90,height:36},'badge');
 assert.deepEqual([panel.radius,panel.blur,panel.mode,panel.bevel,panel.zIndex],[22,5,'stack',18,2]);
 assert.deepEqual([badge.radius,badge.blur,badge.mode,badge.bevel,badge.zIndex],[18,2,'overlay',10,3]);
 assert.equal(readSiteMaterial(style('50%',{}),{width:90,height:36},'badge'),null);
 const merged=readSiteMaterial(style('12px',{'--lg-composition':'merge','--lg-merge-group':'tools','--lg-merge-smoothness':'24'}),{width:90,height:36},'control');
 assert.equal(merged.mergeGroup,'tools');assert.equal(merged.mergeSmoothness,24);
});
test('actual production scenes use guarded GPU enhancement and preserve native content',()=>{
 const landing=read('src/components/LandingPage.jsx'),cta=read('src/components/scenes/FinalCta.jsx');
 assert.match(landing,/useSiteGlassScene\('hero'\)/);
 assert.match(landing,/data-lg-gpu-role="formula"/);
 assert.equal((landing.match(/data-lg-gpu-role="badge"/g)||[]).length,3);
 assert.match(cta,/useSiteGlassScene\('cta'\)/);
 assert.match(cta,/data-lg-gpu-role="cta"/);
 const adapter=read('public/js/site-glass.js'),css=read('styles/liquid-glass.css'),renderer=read('public/js/liquid-glass-renderer.js');
 assert.match(adapter,/preserveLayout:true/);
 assert.match(adapter,/onFrame\(stats\)/);
 assert.match(adapter,/renderer\?\.destroy\(\)/);
 assert.match(css,/data-lg-gpu-ready="true"/);
 assert.match(renderer,/preserveLayout\?'lg-gpu-surface':'glass-surface'/);
 assert.match(read('scripts/assemble-deploy.mjs'),/js\/site-glass\.js/);
});

test('production material contrast and corner clipping do not regress',()=>{
 const css=read('styles/liquid-glass.css'),download=read('styles/download.css');
 const formula=css.match(/html \.site-glass-scene \[data-lg-gpu-role="formula"\] \{([^}]+)\}/)?.[1]||'';
 const badge=css.match(/html \.site-glass-scene \[data-lg-gpu-role="badge"\] \{([^}]+)\}/)?.[1]||'';
 assert.match(formula,/--lg-gpu-tint:\s*\.16/);
 assert.match(badge,/--lg-gpu-tint:\s*\.20/);
 assert.doesNotMatch(css,/\.lg-surface--panel\s*\{[^}]*clip-path:\s*(?:border-box|inset)/);
 assert.match(css,/\.lg-surface\[data-lg-action="primary"\]:not\(\.disabled\):not\(\[aria-disabled="true"\]\)\s*\{[^}]*background-color:\s*var\(--site-blue,/);
 assert.match(css,/\.lg-gpu-surface\s*\{[^}]*box-shadow:\s*none/);
 assert.match(download,/download-btn\.lg-surface\[data-lg-action="primary"\]\[hidden\]\s*\{\s*display:\s*none/);
 const shader=read('public/js/liquid-glass-renderer.js');
 assert.match(shader,/float shade=clamp/);
 assert.match(shader,/let shade=clamp/);
});
