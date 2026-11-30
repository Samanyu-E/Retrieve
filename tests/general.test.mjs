import test from 'node:test';
import assert from 'node:assert/strict';
import {approvedPayload,validateRecord,generalRows,isISODate,defaultRows} from '../lib/model.mjs';
import {suggestionSource} from '../lib/ai-suggestions.mjs';
import {validateGeneralSuggestions,applyGeneralSuggestions} from '../lib/general-suggestions.mjs';
import {createSuggestionsHandler} from '../lib/suggestions-server.mjs';
const doc={id:'doc',version:'v1',name:'Agreement.docx',ownerId:'owner'},section={id:'section',title:'Contract renewal terms',location:'Body paragraphs 1-4',text:'Client: Acme Ltd\nRenewal: 2027-01-15\nNotice: 30 days\nAmount: USD 1,250\nThe agreement renews for one year.',elements:[{id:'manual',rows:[]}]};
const row=(category,value,valueType)=>({category,value,valueType,needsReview:false,unit:'',scope:''});
const general=rows=>({id:'r',rows,context:{recordType:'general'},status:'approved',revision:2,approvedAt:'today'});
test('general records approve text, numbers and dates without unrelated population or unit',()=>{
  const r=general([row('Clause','The agreement renews for one year.','text'),row('Amount',1250,'number'),row('Renewal','2027-01-15','date')]);
  assert.deepEqual(validateRecord(r),[]);const payload=approvedPayload(r,doc,section);
  assert.equal(payload.schema,'retrieve.record.v2');assert.equal(payload.values[0].field,'Clause');assert.equal(payload.values[1].value,1250);assert.equal(payload.values[1].value_type,'number');assert.equal(payload.values[0].unit,null);assert.equal(payload.values[0].scope,null);assert.equal(payload.source.location,'Body paragraphs 1-4');
});
test('typed records reject missing text, invalid dates, string numbers and unresolved flags',()=>{
  for(const r of [row('Blank','','text'),row('Number','12','number'),row('Date','2026-02-30','date'),row('Date','12/15/2026','date'),row('Unknown',1,'currency'),{...row('Unchecked',0,'number'),needsReview:true}])assert(validateRecord(general([r])).length);
  assert(isISODate('2028-02-29'));assert(!isISODate('2027-02-29'));assert(!isISODate('0000-01-01'));
  assert(validateRecord(general([row('Amount',101,'number')].map(r=>({...r,unit:'%'})))).some(e=>e.includes('between')));
  assert(validateRecord(general([row('Party','Acme','text'),row(' party ','Other','text')])).some(e=>e.includes('duplicate')));
});
test('legacy records retain their original approval rules and JSON schema',()=>{
  const rows=[{category:'Parking',value:42,unit:'percent',population:'Weekend shoppers',needsReview:false}];
  assert.equal(approvedPayload({id:'r',rows,context:{},status:'approved'},doc,section).schema,'retrieve.record.v1');
  assert(validateRecord({rows:[{category:'Party',value:42,needsReview:false}],context:{}}).some(e=>e.includes('population')));
  const converted=generalRows(rows,{},true);assert.equal(converted[0].scope,'Weekend shoppers');assert.equal(converted[0].valueType,'number');assert.equal(converted[0].needsReview,true);assert.equal(rows[0].valueType,undefined);
  const native=defaultRows({rows:[{category:'Party',value:'Acme',valueType:'text'}]},section);assert.equal(native[0].value,'Acme');
});
const source=suggestionSource(section,'manual');
const item=(label,value,valueType,quote,unit='')=>({label,value,valueType,quote,unit,evidenceId:'s1'});
const output=()=>({description:[],scope:[],notes:[],fields:[
  item('Renewal date','2027-01-15','date','Renewal: 2027-01-15'),item('Amount','1,250','number','Amount: USD 1,250','USD'),item('Clause','The agreement renews for one year.','text','The agreement renews for one year.'),
]});
test('AI general fields require exact evidence and preserve typed values',()=>{
  const result=validateGeneralSuggestions(output(),source);assert.equal(result.omitted,0);assert.equal(result.suggestions.find(s=>s.label==='Amount').value,1250);
  const bad=output();bad.fields=[item('Invented','100','number','Amount: USD 1,250','USD'),item('Substring','250','number','Amount: USD 1,250'),item('Unknown unit','30','number','Notice: 30 days','USD'),item('Date','2027-02-30','date','Renewal: 2027-01-15'),item('Paraphrase','It renews yearly','text','The agreement renews for one year.')];
  const rejected=validateGeneralSuggestions(bad,source);assert.equal(rejected.omitted,5);assert(!rejected.suggestions.some(s=>s.field==='field'));
});
test('AI applies selected new fields only, preserves edits, and invalidates approval',()=>{
  const record=general([row('Amount',1400,'number')]);record.context.description='My description';
  const response={...validateGeneralSuggestions(output(),source),source:{location:section.location,version:'v1'},model:'test',generatedAt:'today'};
  const before=structuredClone(record),result=applyGeneralSuggestions(record,response,response.suggestions.map(s=>s.id));
  assert.deepEqual(record,before);assert.equal(result.record.rows[0].value,1400);assert.equal(result.record.context.description,'My description');assert.equal(result.record.rows.length,3);assert.equal(result.record.rows[1].needsReview,true);assert.equal(result.record.status,'needs_review');assert.equal(result.record.approvedAt,null);assert(result.record.context.aiSuggestions.fields.some(s=>s.label==='Clause'&&s.quote==='The agreement renews for one year.'));
});
test('numeric citations retain a printed minus sign and cannot take digits from scientific notation',()=>{
  const source=suggestionSource({...section,text:'Balance: -42.\nRate: 1e3'},'manual'),block=source.blocks.find(b=>b.kind==='Source text');
  const output={description:[],scope:[],notes:[],fields:[{...item('Balance','-42','number','Balance: -42.'),evidenceId:block.id},{...item('Wrong sign','42','number','Balance: -42.'),evidenceId:block.id},{...item('Wrong rate','3','number','Rate: 1e3'),evidenceId:block.id}]};
  const checked=validateGeneralSuggestions(output,source);assert.equal(checked.omitted,2);assert.equal(checked.suggestions.find(s=>s.field==='field').value,-42);
});
test('server selects general schema explicitly and retains source authentication and quota',async()=>{
  let body,quota=0;
  const handler=createSuggestionsHandler({env:{CLOUDFLARE_ACCOUNT_ID:'a'.repeat(32),CLOUDFLARE_API_TOKEN:'test',RETRIEVE_AI_MODE:'enabled'},authenticate:async()=>({id:'owner'}),loadSource:async()=>({doc,section}),reserve:async()=>{quota++;return true;},fetchImpl:async(_url,init)=>{body=JSON.parse(init.body);return Response.json({result:{response:output()}});}});
  const request=reviewType=>new Request('https://example.test',{method:'POST',body:JSON.stringify({documentId:'doc',sectionId:'section',elementId:'manual',reviewType,consent:true})});
  const response=await handler(request('general'));assert.equal(response.status,200);assert(body.response_format.json_schema.properties.fields);assert.equal(quota,1);assert.equal((await response.json()).suggestions.find(s=>s.label==='Amount').value,1250);
  assert.equal((await handler(request('bad'))).status,400);assert.equal(quota,1);
});

