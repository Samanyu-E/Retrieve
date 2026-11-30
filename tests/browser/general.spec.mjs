import {test,expect} from '@playwright/test';
import fs from 'node:fs/promises';

test('general document review supports a clause, date and amount without population or unit requirements',async({page})=>{
 await page.goto('/');await page.getByRole('textbox',{name:'Search your documents'}).fill('Contract renewal terms');await page.locator('.result-card').first().click();
 const dialog=page.getByRole('dialog');await expect(dialog.getByText('SCOPE / APPLICABILITY',{exact:true})).toBeVisible();await expect(dialog.getByText('POPULATION / BASE',{exact:true})).toHaveCount(0);
 for(const [i,field,value,type] of [[1,'Renewal clause','The agreement renews for one year.','text'],[2,'Renewal date','2027-01-15','date'],[3,'Fee','1250','number']]){
  await dialog.getByRole('button',{name:'Add field',exact:true}).click();await dialog.getByLabel(`Row ${i} field`,{exact:true}).fill(field);await dialog.getByLabel(`Row ${i} type`,{exact:true}).selectOption(type);await dialog.getByLabel(`Row ${i} value`,{exact:true}).fill(value);await dialog.getByLabel(`Row ${i} verified against original`,{exact:true}).check();
 }
 await expect(dialog.getByRole('button',{name:'Approve data'})).toBeEnabled();await dialog.getByRole('button',{name:'Approve data'}).click();await expect(dialog.getByText('Approved. This exact version is ready to reuse.')).toBeVisible();
 const downloaded=page.waitForEvent('download');await dialog.getByRole('button',{name:'JSON',exact:true}).click();const file=await downloaded,payload=JSON.parse(await fs.readFile(await file.path(),'utf8'));
 expect(payload.schema).toBe('retrieve.record.v2');expect(payload.values.map(v=>v.value_type)).toEqual(['text','date','number']);expect(payload.values[0].value).toBe('The agreement renews for one year.');expect(payload.values[2].value).toBe(1250);expect(payload.values[2].unit).toBeNull();expect(payload.context.footnotes).toContain('pricing confirmation');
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
