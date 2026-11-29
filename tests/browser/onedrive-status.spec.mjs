import {test,expect} from '@playwright/test';

test('OneDrive stays connected after authorization, picker close and reload',async({page},testInfo)=>{
 test.skip(Boolean(process.env.RETRIEVE_TEST_URL),'Synthetic auth fixtures run only against the isolated CI build.');
 const uid='11111111-1111-4111-8111-111111111111',user={id:uid,email:'analyst@example.test',aud:'authenticated',role:'authenticated',app_metadata:{provider:'email'},user_metadata:{},created_at:'2026-01-01T00:00:00Z'};
 const expires=Math.floor(Date.now()/1000)+3600;
 const token=[{alg:'HS256',typ:'JWT'},{sub:uid,aud:'authenticated',role:'authenticated',exp:expires},'synthetic-signature'].map(v=>typeof v==='string'?v:Buffer.from(JSON.stringify(v)).toString('base64url')).join('.');
 await page.addInitScript(session=>localStorage.setItem('sb-retrieve-browser-tests-auth-token',JSON.stringify(session)),{access_token:token,refresh_token:'synthetic-refresh-token',token_type:'bearer',expires_in:3600,expires_at:expires,user});
 await page.route('https://retrieve-browser-tests.supabase.co/**',route=>{
  const path=new URL(route.request().url()).pathname;
  if(path==='/auth/v1/user')return route.fulfill({json:user});
  if(path==='/auth/v1/logout')return route.fulfill({status:204});
  if(path.startsWith('/rest/v1/'))return route.fulfill({json:[]});
  return route.abort();
 });
 await page.route('**/api/health',route=>route.fulfill({json:{onedrive_configured:true}}));
 let connected=false,statusChecks=0,connectionAttempts=0;
 await page.route('**/api/onedrive',route=>{
  const body=route.request().postDataJSON();
  if(body.action==='status'){statusChecks++;return route.fulfill({json:{connected}});}
  if(body.action==='connect'){connected=true;connectionAttempts++;return route.fulfill({json:{connection:{accountId:'ca_synthetic',userId:uid,driveId:'synthetic-drive',label:'OneDrive'}}});}
  if(body.action==='list')return route.fulfill({json:{items:[],cursor:null}});
  return route.abort();
 });
 await page.goto('/?tab=sources');const card=page.getByRole('region',{name:'OneDrive source'});
 await expect(card.getByText('Ready to connect',{exact:true})).toBeVisible();
 await card.getByRole('button',{name:'Connect OneDrive',exact:true}).click();
 await expect(page.getByRole('dialog',{name:'Choose OneDrive files'})).toBeVisible();
 await page.getByRole('button',{name:'Close dialog',exact:true}).click();
 await expect(card.getByText('Connected',{exact:true})).toBeVisible();
 await expect(card.getByRole('button',{name:'Choose more files'})).toBeEnabled();
 await expect(card.getByRole('button',{name:'Connect OneDrive',exact:true})).toHaveCount(0);
 await page.reload();await expect(card.getByText('Connected',{exact:true})).toBeVisible();
 expect(statusChecks).toBeGreaterThanOrEqual(2);expect(connectionAttempts).toBe(1);
 await card.getByRole('button',{name:'Choose more files'}).click();
 await expect(page.getByRole('dialog',{name:'Choose OneDrive files'})).toBeVisible();
 await page.getByRole('button',{name:'Close dialog',exact:true}).click();
 // The existing mobile layout hides the sidebar account controls.
 // Verify sign-out clearing through the available desktop account button.
 if(testInfo.project.name==='desktop'){
  await page.locator('.account-button').click();
  await expect(card.getByText('Ready to connect',{exact:true})).toBeVisible();
  await expect(card.getByText('Connected',{exact:true})).toHaveCount(0);
 }
});
