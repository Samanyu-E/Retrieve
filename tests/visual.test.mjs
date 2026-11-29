import test from 'node:test';
import assert from 'node:assert/strict';
import {VISUAL_MODEL,normalizeVector,rankVisualSections,visualPosition,mergeSearchResults} from '../lib/visual-model.mjs';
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

test('combined search keeps text order, exact image selections and distinct source versions without duplicate slides',()=>{
 const a={doc:{id:'draft'},section:{id:'slide-1'},score:100},b={doc:{id:'final'},section:{id:'slide-1'},score:50};
 const visualA={...a,score:.4,visual:true,elementId:'logo'},imageOnly={doc:{id:'draft'},section:{id:'slide-2'},score:.9,visual:true};
 const text=[a,b],images=[imageOnly,visualA];
 assert.deepEqual(mergeSearchResults(text,images),[visualA,b,imageOnly]);
 assert.deepEqual(mergeSearchResults(text,[]),text);assert.deepEqual(mergeSearchResults([],images),images);
 assert.equal(text[0],a);assert.equal(text[0].elementId,undefined);
});

test('image percentages use raw similarity rather than ranking boosts and retain both scores on merged hits',()=>{
 const image=vector().map((_,i)=>i===0?.4:i===1?Math.sqrt(.84):0);
 const source=doc('logo',[{vector:image,elementId:'logo',bounds:{x:.8,y:0,w:.1,h:.1},colors:['blue']}]);
 const matches=rankVisualSections([source],vector(),{query:'blue logo top right'});
 assert.equal(matches[0].visualMatchPercentage,40);assert(matches[0].score>.4);
 const merged=mergeSearchResults([{doc:source,section:source.sections[0],score:8,textMatchPercentage:75}],matches);
 assert.equal(merged.length,1);assert.equal(merged[0].textMatchPercentage,75);assert.equal(merged[0].visualMatchPercentage,40);assert.equal(merged[0].elementId,'logo');
});
