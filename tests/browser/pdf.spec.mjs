import {test,expect} from '@playwright/test';
import fs from 'node:fs/promises';
import {createHash} from 'node:crypto';

// A real PDF with native text and a purple rectangle; no private source data.
function pdfFixture(pages=2){
 const objects=['<< /Type /Catalog /Pages 2 0 R >>',`<< /Type /Pages /Kids [${Array.from({length:pages},(_,i)=>`${4+i*2} 0 R`).join(' ')}] /Count ${pages} >>`,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];
 for(let i=0;i<pages;i++){
  const content=`0.45 0.2 0.7 rg 30 30 100 50 re f\n0 0 0 rg BT /F1 18 Tf 30 160 Td (Weekend shoppers only - Page ${i+1}) Tj ET`;
  objects.push(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 400 240] /Resources << /Font << /F1 3 0 R >> >> /Contents ${5+i*2} 0 R >>`,`<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`);
 }
 let body='%PDF-1.4\n',offsets=[0];
 objects.forEach((value,i)=>{offsets.push(Buffer.byteLength(body));body+=`${i+1} 0 obj\n${value}\nendobj\n`;});
 const xref=Buffer.byteLength(body);body+=`xref\n0 ${objects.length+1}\n0000000000 65535 f \n${offsets.slice(1).map(n=>`${String(n).padStart(10,'0')} 00000 n \n`).join('')}trailer\n<< /Size ${objects.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
 return Buffer.from(body);
}

async function parserHarness(page){
 // Serve the actual parser and pinned PDF.js browser build only inside tests.
 // No test endpoint or document-upload bypass is shipped in the application.
 const parser=await fs.readFile('lib/parsers.js','utf8');
 await page.route('**/__pdf_test__/parsers.js',route=>route.fulfill({contentType:'text/javascript',body:parser.replace('import("pdfjs-dist")','import("/vendor-test-pdf.mjs")')}));
 await page.route('**/__pdf_test__/model.mjs',route=>route.fulfill({contentType:'text/javascript',path:'lib/model.mjs'}));
 await page.route('**/vendor-test-pdf.mjs',route=>route.fulfill({contentType:'text/javascript',path:'node_modules/pdfjs-dist/build/pdf.mjs'}));
 await page.goto('/');
}

test('PDF import retains every page, renders previews, fingerprints original bytes and can run twice',async({page})=>{
 await parserHarness(page);const bytes=pdfFixture();
 const result=await page.evaluate(async(data)=>{
  const {parseFile}=await import('/__pdf_test__/parsers.js');
  const file=new File([new Uint8Array(data)],'Study.pdf',{type:'application/pdf'}),docs=[];
  for(let i=0;i<2;i++)docs.push(await parseFile(file));
  const image=new Image();image.src=docs[0].sections[0].preview.url;await image.decode();
  const canvas=document.createElement('canvas');canvas.width=image.width;canvas.height=image.height;
  const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
  const purple=Array.from(ctx.getImageData(60,210,1,1).data);
  return {docs,purple};
 },Array.from(bytes));
 for(const doc of result.docs){
  expect(doc.sections).toHaveLength(2);expect(doc.fingerprint).toBe(createHash('sha256').update(bytes).digest('hex'));
  for(const [i,section] of doc.sections.entries()){
   expect(section.location).toBe(`Page ${i+1}`);expect(section.text).toContain(`Weekend shoppers only - Page ${i+1}`);
   expect(section.preview.url).toMatch(/^data:image\/jpeg;base64,/);expect(section.elements[0].image).toBe(section.preview.url);
  }
 }
 expect(result.purple[0]).toBeGreaterThan(80);expect(result.purple[1]).toBeLessThan(90);expect(result.purple[2]).toBeGreaterThan(120);
});

test('PDF page limits and malformed files preserve their error and allow the next import',async({page})=>{
 await parserHarness(page);
 const errors=await page.evaluate(async(oversized)=>{
  const {parseFile}=await import('/__pdf_test__/parsers.js'),errors=[];
  for(const data of [new Uint8Array(oversized),new TextEncoder().encode('not a PDF')]){
   try{await parseFile(new File([data],'Invalid.pdf'));errors.push('unexpected success');}catch(e){errors.push(e.message);}
  }
  return errors;
 },Array.from(pdfFixture(101)));
 expect(errors[0]).toContain('100 PDF pages');expect(errors[1]).toMatch(/Invalid PDF/i);
 expect(errors.join(' ')).not.toContain('destroy');
});
