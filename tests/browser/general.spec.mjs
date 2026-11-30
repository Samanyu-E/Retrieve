import {test,expect} from '@playwright/test';
import fs from 'node:fs/promises';
import JSZip from 'jszip';

test('general document review supports a clause, date and amount without population or unit requirements',async({page})=>{
 await page.goto('/');await page.getByRole('textbox',{name:'Search your documents'}).fill('Contract renewal terms');await page.locator('.result-card').first().click();
 const dialog=page.getByRole('dialog');await expect(dialog.getByRole('region',{name:'Review context',exact:true}).getByText('SCOPE / APPLICABILITY',{exact:true})).toBeVisible();await expect(dialog.getByText('POPULATION / BASE',{exact:true})).toHaveCount(0);
 const context=dialog.getByRole('region',{name:'Review context',exact:true});
 await dialog.getByLabel('Scope / applicability (optional)',{exact:true}).fill('');await expect(context.getByText('No scope added to this review.',{exact:true})).toBeVisible();
 await dialog.getByLabel('Scope / applicability (optional)',{exact:true}).fill('Revised contract scope');await dialog.getByLabel('Notes / exceptions (optional)',{exact:true}).fill('Subject to pricing confirmation. Reviewed manually.');
 await expect(context.getByText('Revised contract scope',{exact:true})).toBeVisible();await expect(context.getByText('Subject to pricing confirmation. Reviewed manually.',{exact:true})).toBeVisible();await expect(context).toContainText('Unsaved changes');
 await dialog.getByText('Context detected on import',{exact:true}).click();const imported=dialog.locator('details').filter({has:page.getByText('Context detected on import',{exact:true})});await expect(imported).toContainText('Client: Acme Example Ltd.');await expect(imported).not.toContainText('Revised contract scope');
 for(const [i,field,value,type] of [[1,'Renewal clause','The agreement renews for one year.','text'],[2,'Renewal date','2027-01-15','date'],[3,'Fee','1250','number']]){
  await dialog.getByRole('button',{name:'Add field',exact:true}).click();await dialog.getByLabel(`Row ${i} field`,{exact:true}).fill(field);await dialog.getByLabel(`Row ${i} type`,{exact:true}).selectOption(type);await dialog.getByLabel(`Row ${i} value`,{exact:true}).fill(value);await dialog.getByLabel(`Row ${i} verified against original`,{exact:true}).check();
 }
 await expect(dialog.getByRole('button',{name:'Approve data'})).toBeEnabled();await dialog.getByRole('button',{name:'Approve data'}).click();await expect(dialog.getByText('Approved. This exact version is ready to reuse.')).toBeVisible();
 const downloaded=page.waitForEvent('download');await dialog.getByRole('button',{name:'JSON',exact:true}).click();const file=await downloaded,payload=JSON.parse(await fs.readFile(await file.path(),'utf8'));
 expect(payload.context.scope).toBe('Revised contract scope');expect(payload.schema).toBe('retrieve.record.v2');expect(payload.values.map(v=>v.value_type)).toEqual(['text','date','number']);expect(payload.values[0].value).toBe('The agreement renews for one year.');expect(payload.values[2].value).toBe(1250);expect(payload.values[2].unit).toBeNull();expect(payload.context.footnotes).toContain('pricing confirmation');
 const excel=page.waitForEvent('download');await dialog.getByRole('button',{name:'Excel',exact:true}).click();expect((await excel).suggestedFilename()).toMatch(/\.xlsx$/);
 await dialog.getByLabel('Row 2 value',{exact:true}).fill('2027-02-30');await expect(dialog.getByRole('button',{name:'Approve data'})).toBeDisabled();await expect(dialog.getByRole('button',{name:'JSON',exact:true})).toBeDisabled();
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
});

test('existing numeric records stay in their original format until explicitly converted',async({page})=>{
 await page.addInitScript(()=>localStorage.setItem('retrieve.demo.reviews',JSON.stringify([{id:'old-record',documentId:'demo-doc-downtown',sectionId:'demo-section-downtown',elementId:'demo-chart-downtown',title:'Legacy review',rows:[{category:'Parking difficulty',value:42,unit:'percent',population:'Weekend shoppers only',needsReview:false}],context:{population:'Weekend shoppers only'},status:'approved',revision:2,approvedAt:'2026-11-28'}])));
 await page.goto('/');await page.getByRole('textbox',{name:'Search your documents'}).fill('purple weekend downtown');await page.locator('.result-card').first().click();const dialog=page.getByRole('dialog');
 await expect(dialog.getByText('This saved record uses the original numeric format.',{exact:false})).toBeVisible();await expect(dialog.getByLabel('Row 1 type',{exact:true})).toHaveCount(0);await expect(dialog.getByRole('button',{name:'JSON',exact:true})).toBeEnabled();
 await dialog.getByRole('button',{name:'Use general fields',exact:true}).click();await expect(dialog.getByLabel('Row 1 type',{exact:true})).toHaveValue('number');await expect(dialog.getByLabel('Row 1 scope',{exact:true})).toHaveValue('Weekend shoppers only');await expect(dialog.getByRole('button',{name:'JSON',exact:true})).toBeDisabled();await expect(dialog.getByLabel('Row 1 verified against original',{exact:true})).not.toBeChecked();
});


test('real browser Word parsing retains native clauses, table types and referenced footnotes',async({page})=>{
 const zip=new JSZip();zip.file('word/document.xml','<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body><w:p><w:r><w:t>Ac</w:t></w:r><w:r><w:t>me contract</w:t><w:footnoteReference w:id="1"/></w:r></w:p><w:p><w:r><w:t>The agreement renews for one year.</w:t></w:r></w:p><w:tbl><w:tr><w:tc><w:p><w:r><w:t>Field</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Value</w:t></w:r></w:p></w:tc></w:tr><w:tr><w:tc><w:p><w:r><w:t>Party</w:t></w:r></w:p></w:tc><w:tc><w:p><w:r><w:t>Acme</w:t></w:r></w:p></w:tc></w:tr></w:tbl></w:body></w:document>');
 zip.file('word/footnotes.xml','<w:footnotes xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:footnote w:id="1"><w:p><w:r><w:t>Subject to confirmation.</w:t></w:r></w:p></w:footnote></w:footnotes>');
 const parser=(await fs.readFile('lib/parsers.js','utf8')).replaceAll('import("jszip")',"Promise.resolve({default:window.JSZip})").replaceAll("import('jszip')","Promise.resolve({default:window.JSZip})");
 await page.route('**/__word_test__/parsers.js',route=>route.fulfill({contentType:'text/javascript',body:parser}));await page.route('**/__word_test__/model.mjs',route=>route.fulfill({contentType:'text/javascript',path:'lib/model.mjs'}));
 await page.goto('/');await page.addScriptTag({path:'node_modules/jszip/dist/jszip.min.js'});
 const doc=await page.evaluate(async bytes=>{const {parseFile}=await import('/__word_test__/parsers.js');return parseFile(new File([new Uint8Array(bytes)],'Agreement.docx'));},Array.from(await zip.generateAsync({type:'uint8array'})));
 expect(doc.kind).toBe('docx');expect(doc.sections).toHaveLength(2);expect(doc.sections[0].text).toBe('Acme contract\nThe agreement renews for one year.');expect(doc.sections[0].context.footnotes).toBe('Subject to confirmation.');expect(doc.sections[0].location).toBe('Body paragraphs 1-2');expect(doc.sections[1].elements[0].rows[0].value).toBe('Acme');expect(doc.sections[1].elements[0].rows[0].valueType).toBe('text');
});
