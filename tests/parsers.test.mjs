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
