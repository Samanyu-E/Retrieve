import {test,expect} from '@playwright/test';
async function signedInSample(page){
 const uid='11111111-1111-4111-8111-111111111111',user={id:uid,email:'analyst@example.test',aud:'authenticated',role:'authenticated',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
 const expires=Math.floor(Date.now()/1000)+3600;
 const token=[{alg:'HS256',typ:'JWT'},{sub:uid,aud:'authenticated',role:'authenticated',exp:expires},'synthetic-signature'].map(v=>typeof v==='string'?v:Buffer.from(JSON.stringify(v)).toString('base64url')).join('.');
 await page.addInitScript(session=>localStorage.setItem('sb-retrieve-browser-tests-auth-token',JSON.stringify(session)),{access_token:token,refresh_token:'synthetic-refresh-token',token_type:'bearer',expires_in:3600,expires_at:expires,user});
 await page.route('https://retrieve-browser-tests.supabase.co/**',route=>new URL(route.request().url()).pathname==='/auth/v1/user'?route.fulfill({json:user}):route.fulfill({json:[]}));
 await page.goto('/');await page.getByRole('button',{name:'View demo',exact:true}).click();
 await page.getByRole('textbox',{name:'Search your documents'}).fill('purple weekend downtown');await page.locator('.result-card').first().click();
 return page.getByRole('dialog',{name:'Source preview & review'});
}
test('AI suggestions require opt-in, preview evidence, preserve edits, and save provenance',async({page},testInfo)=>{
 test.skip(Boolean(process.env.RETRIEVE_TEST_URL),'Synthetic fixtures are isolated from production.');
 const errors=[];page.on('pageerror',e=>errors.push(e.message));let posts=0,payload;
 await page.route('**/api/suggest-fields',route=>{
  if(route.request().method()==='GET')return route.fulfill({json:{available:true,mode:'sample'}});
  posts++;payload=route.request().postDataJSON();
  return route.fulfill({json:{model:'synthetic-test-model',source:{documentId:payload.documentId,sectionId:payload.sectionId,elementId:payload.elementId,location:'Slide 14',version:'Draft 2',fingerprint:'synthetic-downtown'},generatedAt:'2026-11-29T12:00:00Z',omitted:1,truncated:false,suggestions:[
   {id:'desc',field:'description',value:'A draft about downtown shopping barriers.',quote:'Parking difficulty: 42%',evidenceKind:'Source text'},
   {id:'pop',field:'scope',value:'Weekend shoppers only',quote:'Weekend shoppers only',evidenceKind:'Source text'},
   {id:'note',field:'footnotes',value:'Multiple responses permitted.',quote:'Multiple responses permitted.',evidenceKind:'Source text'},
   {id:'field',field:'field',label:'Travel time',value:'Not recorded',valueType:'text',unit:'',quote:'Travel time: Not recorded',evidenceKind:'OCR (unverified)'},
  ]}});
 });
 const dialog=await signedInSample(page),panel=dialog.getByRole('region',{name:'AI field suggestions'});
 const suggest=panel.getByRole('button',{name:'Suggest context fields with AI',exact:true});await expect(suggest).toBeDisabled();expect(posts).toBe(0);
 const description=dialog.getByLabel('Description (AI drafts require review)',{exact:true});
 const context=dialog.getByRole('region',{name:'Review context',exact:true});
 await dialog.getByLabel('Scope / applicability (optional)',{exact:true}).fill('');await dialog.getByLabel('Notes / exceptions (optional)',{exact:true}).fill('');
 await description.fill('My manually written description');await dialog.getByRole('spinbutton',{name:'Row 1 value',exact:true}).fill('43');
 await panel.getByRole('checkbox',{name:/I can send this selected source text/}).check();await suggest.click();
 await expect(panel.getByText('A draft about downtown shopping barriers.',{exact:true})).toBeVisible();
 await expect(panel.getByText('Parking difficulty: 42%',{exact:true})).toBeVisible();
 await expect(panel.getByText(/unsupported suggestions were omitted/)).toBeVisible();
 await expect(context.getByText('No scope added to this review.',{exact:true})).toBeVisible();await expect(context.getByText('No notes added to this review.',{exact:true})).toBeVisible();
 expect(posts).toBe(1);expect(payload.consent).toBe(true);expect(payload.reviewType).toBe('general');expect(payload.documentId).toBe('demo-doc-downtown');expect(payload.ocrText).toBe('');
 await expect(description).toHaveValue('My manually written description');await expect(dialog.getByRole('textbox',{name:'Row 5 field'})).toHaveCount(0);
 await panel.getByRole('button',{name:'Apply selected suggestions'}).click();
 await expect(context.getByText('Weekend shoppers only',{exact:true})).toBeVisible();await expect(context.getByText('Multiple responses permitted.',{exact:true})).toBeVisible();
 await expect(description).toHaveValue('My manually written description');await expect(dialog.getByRole('spinbutton',{name:'Row 1 value',exact:true})).toHaveValue('43');
 await expect(dialog.getByRole('textbox',{name:'Row 5 field'})).toHaveValue('Travel time');await expect(dialog.getByRole('textbox',{name:'Row 5 value'})).toHaveValue('Not recorded');
 await expect(dialog.getByRole('checkbox',{name:'Row 5 verified against original'})).not.toBeChecked();await expect(dialog.getByRole('button',{name:'Approve data'})).toBeDisabled();
 await dialog.getByRole('button',{name:'Save review',exact:true}).click();await expect(dialog.getByText('Review saved. You can return to it anytime.')).toBeVisible();
 const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem('retrieve.demo.reviews'))[0]);
 expect(saved.status).toBe('needs_review');expect(saved.context.description).toBe('My manually written description');expect(saved.context.aiSuggestions.fields.find(s=>s.field==='field').quote).toBe('Travel time: Not recorded');expect(saved.context.aiSuggestions.source.version).toBe('Draft 2');
 await page.screenshot({path:testInfo.outputPath('ai-suggestions.png'),fullPage:true});expect(errors).toEqual([]);
});
test('unconfigured AI stays disabled and authenticated API rejects anonymous requests',async({page,request})=>{
 await page.route('**/api/suggest-fields',route=>route.fulfill({json:{available:false,mode:'off',message:'AI suggestions are awaiting setup and sample testing.'}}));
 await page.goto('/');await page.locator('.result-card').first().click();
 const panel=page.getByRole('region',{name:'AI field suggestions'});await expect(panel.getByRole('button',{name:'Suggest context fields with AI'})).toBeDisabled();await expect(panel.getByText('AI suggestions are awaiting setup and sample testing.')).toBeVisible();
 expect((await request.post('/api/suggest-fields',{data:{consent:true}})).status()).toBe(401);
});
test('AI allowance error leaves the review untouched',async({page})=>{
 test.skip(Boolean(process.env.RETRIEVE_TEST_URL),'Synthetic fixtures are isolated from production.');
 await page.route('**/api/suggest-fields',route=>route.request().method()==='GET'?route.fulfill({json:{available:true,mode:'sample'}}):route.fulfill({status:429,json:{error:'Daily AI pilot limit reached. Try after midnight UTC; manual editing is still available.'}}));
 const dialog=await signedInSample(page),panel=dialog.getByRole('region',{name:'AI field suggestions'});
 await panel.getByRole('checkbox',{name:/I can send this selected source text/}).check();await panel.getByRole('button',{name:'Suggest context fields with AI',exact:true}).click();
 await expect(panel.getByRole('alert')).toContainText('Daily AI pilot limit reached');await expect(dialog.getByRole('spinbutton',{name:'Row 1 value',exact:true})).toHaveValue('42');
 await expect(panel.getByRole('button',{name:'Apply selected suggestions'})).toHaveCount(0);await expect(dialog.getByRole('button',{name:'Save review',exact:true})).toBeEnabled();
});
