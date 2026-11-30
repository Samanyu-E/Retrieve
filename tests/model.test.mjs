import test from 'node:test';
import assert from 'node:assert/strict';
import {DEMO_DOCUMENTS} from '../lib/demo.mjs';
import {searchSections,defaultRows,validateRecord,approvedPayload,reviseRecord,numberValue,classifyColor,reviewElementId} from '../lib/model.mjs';
test('a remembered visual description retrieves the older exact draft first',()=>{
 const results=searchSections(DEMO_DOCUMENTS,'the purple chart about why weekend shoppers skip downtown');
 assert.equal(results[0].doc.version,'Draft 2');assert.equal(results[0].section.location,'Slide 14');
 assert(!searchSections(DEMO_DOCUMENTS,'weekend downtown',{latest:true}).some(r=>r.doc.version==='Draft 2'));
});
test('missing bar labels cannot silently become approved values',()=>{
 const d=DEMO_DOCUMENTS[0],s=d.sections[0],r={id:'r',status:'approved',rows:defaultRows(s.elements[0],s)};
 assert.equal(r.rows[0].population,'Weekend shoppers only');assert.equal(r.rows[3].value,null);
 assert(validateRecord(r).some(e=>e.includes('numeric')));assert.throws(()=>approvedPayload(r,d,s));
});
test('approved exports preserve typed values, version, evidence and footnotes',()=>{
 const d=DEMO_DOCUMENTS[0],s=d.sections[0],r={id:'r',status:'approved',revision:2,approvedAt:'2026-11-28',rows:defaultRows(s.elements[0],s).slice(0,3),context:s.context};
 const payload=approvedPayload(r,d,s);assert.equal(payload.values[0].value,42);assert.equal(payload.values[0].population,'Weekend shoppers only');assert.equal(payload.source.version,'Draft 2');assert.equal(payload.source.location,'Slide 14');assert(payload.context.footnotes.includes('n=384'));
 const edited=reviseRecord(r,[{...r.rows[0],value:43}]);assert.equal(edited.status,'needs_review');assert.equal(edited.approvedAt,null);assert.throws(()=>approvedPayload(edited,d,s));
});
test('invalid percentages and duplicate categories require review',()=>{
 const row={category:'Parking',series:'',value:101,unit:'percent',population:'Weekend shoppers',needsReview:false};
 const errors=validateRecord({rows:[row,{...row,category:'parking'}]});assert(errors.some(x=>x.includes('between')));assert(errors.some(x=>x.includes('duplicate')));
});
test('numbers preserve missing values and zero',()=>{assert.equal(numberValue(''),null);assert.equal(numberValue(null),null);assert.equal(numberValue('0'),0);assert.equal(numberValue('1,234'),1234);assert.equal(numberValue('42%'),42);assert.equal(numberValue('unknown'),null);});
test('removed source files are excluded from search',()=>{assert.equal(searchSections([{...DEMO_DOCUMENTS[0],sourceStatus:'removed'}],'').length,0);});
test('native chart colors support visual keywords',()=>assert.equal(classifyColor('7754bd'),'purple'));

test('text percentages measure query coverage independently of other results and ignore repeated words',()=>{
 const docs=[{id:'d',name:'Notes.pdf',version:'v1',kind:'pdf',createdAt:'2026-11-29',sections:[{id:'a',text:'purple parking'},{id:'b',text:'purple'},{id:'c',text:'park'}]}];
 const results=searchSections(docs,'purple parking purple');
 assert.equal(results.find(r=>r.section.id==='a').textMatchPercentage,100);
 assert.equal(results.find(r=>r.section.id==='b').textMatchPercentage,50);
 assert.equal(searchSections(docs,'purple crowds price population')[0].textMatchPercentage,25);
 assert.equal(searchSections(docs,'parking').find(r=>r.section.id==='c').textMatchPercentage,25);
 assert(searchSections(docs,'').every(r=>r.textMatchPercentage===null));
 assert(searchSections(docs,'the slide').every(r=>r.textMatchPercentage===null));
});


test('result badges use the same content selection as the review dialog',()=>{
 const section={elements:[{id:'image',rows:[]},{id:'chart',rows:[{value:42}]},{id:'table',rows:[{value:12}]}]};
 assert.equal(reviewElementId(section),'chart');assert.equal(reviewElementId(section,'image'),'image');assert.equal(reviewElementId({elements:[{id:'image',rows:[]}]}),'image');assert.equal(reviewElementId({elements:[]}),'manual');
});
