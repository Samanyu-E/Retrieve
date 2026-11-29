import test from 'node:test';
import assert from 'node:assert/strict';
import {VISUAL_MODEL,normalizeVector,rankVisualSections,visualPosition} from '../lib/visual-model.mjs';
const vector=(axis=0)=>Array.from({length:512},(_,i)=>i===axis?1:0);
function doc(id,items,extra={}){return {id,name:'Untitled.pptx',family:id,kind:'pptx',createdAt:'2026-11-28',sections:[{id:'slide-'+id,title:'Untitled',text:'',visualIndex:{model:VISUAL_MODEL,items}}],...extra};}
test('an image-only match returns the exact slide and embedded asset without text clues',()=>{
 const docs=[doc('unrelated',[{vector:vector(1)}]),doc('logo',[{vector:vector(),elementId:'small-logo',bounds:{x:.8,y:0,w:.1,h:.1},colors:['blue']}])];
 const matches=rankVisualSections(docs,vector(),{query:'blue bird logo in the top-right corner'});
 assert.equal(matches.length,1);assert.equal(matches[0].section.id,'slide-logo');assert.equal(matches[0].elementId,'small-logo');assert.equal(matches[0].visualLocation,'top right');
});
test('visual search honors removed sources, file filters, latest versions, and model versions',()=>{
 const old=doc('old',[{vector:vector()}],{family:'study',createdAt:'2026-11-20'}),latest=doc('new',[{vector:vector()}],{family:'study'}),removed=doc('removed',[{vector:vector()}],{sourceStatus:'removed'});
 const incompatible=doc('other-model',[{vector:vector()}]);incompatible.sections[0].visualIndex.model='other';
 assert.deepEqual(rankVisualSections([old,latest,removed,incompatible],vector(),{latest:true}).map(r=>r.doc.id),['new']);
 assert.equal(rankVisualSections([latest],vector(),{kind:'pdf'}).length,0);
});
test('malformed vectors cannot enter visual matching',()=>{assert.throws(()=>normalizeVector([1,2]),/Invalid/);assert.throws(()=>normalizeVector(vector().map(()=>NaN)),/Invalid/);assert.throws(()=>normalizeVector(vector().map(()=>0)),/Empty/);assert.equal(normalizeVector(vector())[0],1);assert.equal(visualPosition(null),'');});
