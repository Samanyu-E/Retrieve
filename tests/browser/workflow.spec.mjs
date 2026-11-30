import {test,expect} from '@playwright/test';
import fs from 'node:fs/promises';
test('find an older chart, resolve a missing value, approve and export with context',async({page},testInfo)=>{
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await expect(page.getByRole('heading',{name:'Find it again. Make it useful.'})).toBeVisible();
 await page.getByRole('textbox',{name:'Search your documents'}).fill('purple chart about why weekend shoppers skip downtown');
 await expect(page.locator('.result-card').first().locator('.result-review-status')).toHaveText('Needs review');
 await page.locator('.result-card').first().click();
 const dialog=page.getByRole('dialog');await expect(dialog.getByText('Draft 2',{exact:false}).first()).toBeVisible();
 await expect(dialog.getByRole('button',{name:'Approve data'})).toBeDisabled();
 await expect(dialog.getByText('Weekend shoppers only',{exact:true}).first()).toBeVisible();
 // This synthetic test supplies a made-up value to exercise the correction controls.
 await dialog.getByRole('spinbutton',{name:'Row 4 value'}).fill('17');
 await dialog.getByRole('checkbox',{name:'Row 4 verified against original'}).check();
 await dialog.getByRole('button',{name:'Approve data'}).click();
 await expect(dialog.getByText('Approved. This exact version is ready to reuse.')).toBeVisible();
 const promise=page.waitForEvent('download');await dialog.getByRole('button',{name:'JSON',exact:true}).click();const file=await promise;
 const payload=JSON.parse(await fs.readFile(await file.path(),'utf8'));expect(payload.values[0].value).toBe(42);expect(payload.values[0].scope).toBe('Weekend shoppers only');expect(payload.source.version).toBe('Draft 2');expect(payload.source.location).toBe('Slide 14');expect(payload.status).toBe('approved');
 await page.screenshot({path:testInfo.outputPath('review.png'),fullPage:true});
 await dialog.getByRole('button',{name:'Close dialog'}).click();await expect(page.locator('.result-card').first().locator('.result-review-status')).toHaveText('Approved');
 await page.getByRole('button',{name:'list view',exact:true}).click();await expect(page.locator('.result-card').first().locator('.result-review-status')).toHaveText('Approved');await page.reload();await expect(page.locator('.result-card').filter({hasText:'Why weekend shoppers skip downtown'}).locator('.result-review-status')).toHaveText('Approved');
 await page.getByRole('textbox',{name:'Search your documents'}).fill('purple chart about why weekend shoppers skip downtown');await page.locator('.result-card').first().click();
 await dialog.getByRole('spinbutton',{name:'Row 1 value'}).fill('43');await expect(dialog.getByRole('button',{name:'JSON',exact:true})).toBeDisabled();
 await dialog.getByRole('button',{name:'Save review',exact:true}).click();await expect(dialog.getByText('Review saved. You can return to it anytime.')).toBeVisible();
 await dialog.getByRole('button',{name:'Close dialog'}).click();await expect(page.locator('.result-card').first().locator('.result-review-status')).toHaveText('Needs review');await page.reload();await page.getByRole('button',{name:'Review & export',exact:false}).click();await expect(page.locator('.record-row')).toHaveCount(1);await expect(page.locator('.record-row')).toContainText('Needs review');expect(errors).toEqual([]);
});
test('public pages, responsiveness and API authentication',async({page,request},testInfo)=>{
 await page.goto('/');await expect(page.locator('.result-card')).toHaveCount(9);
 await page.screenshot({path:testInfo.outputPath('search.png'),fullPage:true});
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.getByRole('button',{name:'Sources',exact:true}).click();await expect(page.getByRole('heading',{name:'SharePoint',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Connect SharePoint'})).toBeDisabled();
 await expect(page.getByRole('heading',{name:'Google Drive',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Connect Google Drive'})).toBeDisabled();
 await expect(page.getByRole('button',{name:'Connect Google Drive'})).toHaveClass(/secondary/);
 await expect(page.getByRole('button',{name:'Connect SharePoint'})).toHaveClass(/secondary/);
 await expect(page.getByRole('heading',{name:'Dropbox',exact:true})).toBeVisible();
 await expect(page.getByRole('region',{name:'Dropbox source'}).getByText('Coming soon',{exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Connect Dropbox',exact:true})).toBeDisabled();
 await expect(page.getByRole('heading',{name:'OneDrive',exact:true})).toBeVisible();
 await expect(page.getByRole('button',{name:'Connect OneDrive',exact:true})).toBeDisabled();
 const cards=await page.locator('.source-cards>.source-panel').evaluateAll(elements=>elements.map(element=>{const rect=element.getBoundingClientRect();return {top:rect.top,width:rect.width,client:element.clientWidth,content:element.scrollWidth};}));
 expect(cards).toHaveLength(5);expect(new Set(cards.map(card=>Math.round(card.top))).size).toBe(1);
 for(const card of cards)expect(card.content).toBeLessThanOrEqual(card.client);
 await expect.poll(()=>page.locator('.source-brand img').evaluateAll(images=>images.every(image=>image.complete&&image.naturalWidth>0))).toBe(true);
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth)).toBe(true);
 await page.screenshot({path:testInfo.outputPath('sources.png'),fullPage:true});
 await page.getByRole('button',{name:'Choose files'}).click();const auth=page.getByRole('dialog',{name:'Your private workspace'});await expect(auth).toBeVisible();
 for(const mode of ['signin','signup']){
  if(mode==='signup')await auth.getByRole('button',{name:'New here? Create an account',exact:true}).click();
  const footer=await auth.locator('.auth-footer').evaluate(element=>{const button=element.querySelector('button').getBoundingClientRect(),note=element.querySelector('small').getBoundingClientRect();return {gap:note.top-button.bottom};});
  expect(footer.gap).toBeGreaterThanOrEqual(10);
  await page.screenshot({path:testInfo.outputPath(`auth-${mode}.png`),fullPage:true});
 }
 await page.keyboard.press('Escape');
 const response=await request.get('/api/records');expect(response.status()).toBe(401);expect((await response.json()).error).toContain('Bearer');
 expect((await request.get('/api/health')).ok()).toBe(true);
 const oneDrive=await request.post('/api/onedrive',{data:{action:'connect'}});expect(oneDrive.status()).toBe(401);
});

test('configured OneDrive connection requires a Retrieve sign-in',async({page})=>{
 await page.route('**/api/health',route=>route.fulfill({json:{onedrive_configured:true}}));
 await page.goto('/?tab=sources');
 const button=page.getByRole('button',{name:'Connect OneDrive',exact:true});await expect(button).toBeEnabled();await expect(button).toHaveClass(/primary/);
 expect(await button.evaluate(element=>getComputedStyle(element).backgroundColor)).toBe(await page.getByRole('button',{name:'Choose files'}).evaluate(element=>getComputedStyle(element).backgroundColor));
 await button.click();
 await expect(page.getByRole('dialog',{name:'Your private workspace'})).toBeVisible();
});
