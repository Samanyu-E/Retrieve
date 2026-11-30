import test from 'node:test';
import assert from 'node:assert/strict';
import {DOMParser} from 'linkedom';
import JSZip from 'jszip';
import {parseCsv,parseFile,createExcel,chartData} from '../lib/parsers.js';
globalThis.DOMParser=DOMParser;
test('PowerPoint keeps a tiny embedded logo and its slide-relative bounds',async()=>{
 const zip=new JSZip();
 zip.file('ppt/presentation.xml','<p:presentation xmlns:p="p" xmlns:r="r"><p:sldSz cx="1000" cy="1000"/><p:sldIdLst><p:sldId r:id="s1"/></p:sldIdLst></p:presentation>');
 zip.file('ppt/_rels/presentation.xml.rels','<Relationships><Relationship Id="s1" Target="slides/slide1.xml"/></Relationships>');
 zip.file('ppt/slides/slide1.xml','<p:sld xmlns:p="p" xmlns:a="a" xmlns:r="r"><p:pic><p:blipFill><a:blip r:embed="logo"/></p:blipFill><p:spPr><a:xfrm><a:off x="850" y="20"/><a:ext cx="100" cy="100"/></a:xfrm></p:spPr></p:pic></p:sld>');
 zip.file('ppt/slides/_rels/slide1.xml.rels','<Relationships><Relationship Id="logo" Target="../media/logo.png"/></Relationships>');zip.file('ppt/media/logo.png',new Uint8Array([1,2,3]));
 const doc=await parseFile(new File([await zip.generateAsync({type:'uint8array'})],'Logo.pptx'));
 assert.equal(doc.sections.length,1);assert.equal(doc.sections[0].location,'Slide 1');assert.equal(doc.sections[0].elements[0].kind,'image');assert.deepEqual(doc.sections[0].elements[0].bounds,{x:.85,y:.02,w:.1,h:.1});
});
test('CSV handles quoted commas, escaped quotes, CRLF and malformed fields',()=>{
 assert.deepEqual(parseCsv('Category,Value\r\n"Parking, downtown",42\r\n"A ""quote""",0'),[['Category','Value'],['Parking, downtown','42'],['A "quote"','0']]);
 assert.throws(()=>parseCsv('"unfinished'),/unfinished/);
});
test('native chart extraction retains missing values and percentage formatting',()=>{
 const xml='<c:chart xmlns:c="http://schemas.openxmlformats.org/drawingml/2006/chart"><c:barChart><c:ser><c:tx><c:v>Wave 2</c:v></c:tx><c:cat><c:strCache><c:pt idx="0"><c:v>Parking</c:v></c:pt><c:pt idx="1"><c:v>Crowding</c:v></c:pt></c:strCache></c:cat><c:val><c:numCache><c:formatCode>0%</c:formatCode><c:pt idx="0"><c:v>0.42</c:v></c:pt></c:numCache></c:val></c:ser></c:barChart></c:chart>';
 const chart=chartData(new DOMParser().parseFromString(xml,'application/xml'),'Slide 14');assert.equal(chart.rows[0].value,42);assert.equal(chart.rows[0].unit,'percent');assert.equal(chart.rows[1].value,null);assert.equal(chart.rows[1].needsReview,true);
});
test('Excel exports typed numbers and literal text safely with complete provenance',async()=>{
 const payload={id:'record',status:'approved',approved_at:'2026-11-28',context:{footnotes:'Weekend shoppers only',description:'Reviewed description',aiSuggestions:{fields:[{quote:'Exact source quote'}]}},source:{filename:'Study.pptx',version:'Draft 2',location:'Slide 14',url:'',fingerprint:'sha'},values:[{category:'=SUM(A1:A2)',series:null,value:42,unit:'percent',population:'Weekend shoppers',evidence:'Slide 14'}]};
 const bytes=await createExcel(payload),zip=await JSZip.loadAsync(bytes),xml=await zip.file('xl/worksheets/sheet1.xml').async('string');
 assert(xml.includes('t="inlineStr"><is><t xml:space="preserve">=SUM(A1:A2)'));assert(xml.includes('<c r="C2"><v>42</v></c>'));assert(xml.includes('Reviewed description'));assert(xml.includes('Exact source quote'));assert(xml.includes('autoFilter ref="A1:Q2"'));assert(!xml.includes('<f>'));assert.equal(JSON.parse(await zip.file('retrieve-provenance.json').async('string')).source.version,'Draft 2');
 const parsed=await parseFile(new File([bytes],'Export.xlsx'));assert.equal(parsed.sections.length,1);assert.equal(parsed.sections[0].elements[0].matrix[1][2],'42');
});
test('CSV indexing retains source context and fingerprints exact bytes',async()=>{
 const file=new File(['Category,Percent,Population\nParking,42%,Weekend shoppers only'],'Study.csv');const a=await parseFile(file),b=await parseFile(file);assert.equal(a.fingerprint,b.fingerprint);assert.equal(a.sections[0].elements[0].rows[0].value,42);assert(a.sections[0].context.population.includes('Weekend shoppers only'));
});

test('Word imports visible text, typed tables and only referenced notes with honest locations',async()=>{
 const zip=new JSZip();
 zip.file('word/document.xml','<w:document xmlns:w="w"><w:body><w:p><w:r><w:t>Ac</w:t></w:r><w:r><w:t>me agreement</w:t></w:r><w:del><w:r><w:t> Deleted clause</w:t><w:footnoteReference w:id="2"/></w:r></w:del><w:r><w:footnoteReference w:id="1"/></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Field</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Value</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>Party</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Acme</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>Due</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>2026-12-15</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>Total</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>1250</w:t></w:r></w:p></w:tc></w:tr></w:tbl><w:p><w:r><w:t>Final paragraph</w:t></w:r></w:p></w:body></w:document>');
 zip.file('word/footnotes.xml','<w:footnotes xmlns:w="w"><w:footnote w:id="1"><w:p><w:r><w:t>Subject to confirmation.</w:t></w:r></w:p></w:footnote><w:footnote w:id="2"><w:p><w:r><w:t>Unrelated note.</w:t></w:r></w:p></w:footnote></w:footnotes>');
 const doc=await parseFile(new File([await zip.generateAsync({type:'uint8array'})],'Agreement.docx'));
 assert.equal(doc.kind,'docx');assert.equal(doc.sections.length,3);assert.equal(doc.sections[0].text,'Acme agreement');assert.equal(doc.sections[0].context.footnotes,'Subject to confirmation.');assert.equal(doc.sections[1].location,'Body table 1');
 const rows=doc.sections[1].elements[0].rows;assert.equal(rows[0].value,'Acme');assert.equal(rows[0].valueType,'text');assert.equal(rows[1].valueType,'date');assert.equal(rows[2].value,1250);assert(rows.every(r=>r.needsReview));
 assert.equal(doc.sections[2].location,'Body paragraphs 10-10');assert.equal(doc.sections[2].context.footnotes,'');assert(!JSON.stringify(doc.sections).includes('Deleted clause'));assert(!JSON.stringify(doc.sections).includes('Unrelated note.'));
});

test('Word rejects expanded XML over its limit and unsupported declarations',async()=>{
 for(const xml of ['<w:document>'+ 'x'.repeat(8*1024*1024)+'</w:document>','<!DOCTYPE test [<!ENTITY x "unsafe">]><document/>']){
  const zip=new JSZip();zip.file('word/document.xml',xml);const file=new File([await zip.generateAsync({type:'uint8array',compression:'DEFLATE'})],'Unsafe.docx');await assert.rejects(parseFile(file),/limit|declarations/);
 }
});

test('general Excel exports preserve text, dates, numeric amounts, types and context',async()=>{
 const payload={schema:'retrieve.record.v2',id:'r',status:'approved',context:{scope:'Matter A',footnotes:'Pricing subject to confirmation.'},source:{filename:'Agreement.docx',version:'v1'},values:[{field:'Clause',value:'=literal contract wording',value_type:'text',scope:'Matter A'},{field:'Amount',value:1250,value_type:'number',unit:'USD'},{field:'Due',value:'2026-12-15',value_type:'date'}]};
 const zip=await JSZip.loadAsync(await createExcel(payload)),xml=await zip.file('xl/worksheets/sheet1.xml').async('string');
 assert(xml.includes('<c r="C3"><v>1250</v></c>'));assert(xml.includes('=literal contract wording'));assert(!xml.includes('<f>'));assert(xml.includes('2026-12-15'));assert(xml.includes('Value type'));assert(xml.includes('Matter A'));assert(xml.includes('autoFilter ref="A1:R4"'));assert.equal(JSON.parse(await zip.file('retrieve-provenance.json').async('string')).schema,'retrieve.record.v2');
});

