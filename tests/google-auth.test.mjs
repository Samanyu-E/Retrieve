import test from 'node:test';
import assert from 'node:assert/strict';
process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID='synthetic-client.apps.googleusercontent.com';
process.env.NEXT_PUBLIC_GOOGLE_API_KEY='synthetic-browser-key';
process.env.NEXT_PUBLIC_GOOGLE_PROJECT_NUMBER='123456';
const {connectGoogle,disconnectGoogle,googleSession,googleRequest,chooseGoogleFiles,syncGoogleSource}=await import('../lib/google.js');
const scope='https://www.googleapis.com/auth/drive.file';
function setup(t,{token={access_token:'synthetic-test-token',expires_in:3600},granted=true,defer=false}={}){
 const originalWindow=globalThis.window,originalFetch=globalThis.fetch,originalLocation=globalThis.location,requests=[];let config,requestOptions,pickerConfig={};
 class View{setIncludeFolders(v){pickerConfig.includeFolders=v;return this;}setMimeTypes(v){pickerConfig.types=v;return this;}}
 class Builder{
  setTitle(){return this;}setDeveloperKey(){return this;}setAppId(){return this;}setOAuthToken(){return this;}setOrigin(){return this;}enableFeature(){return this;}addView(){return this;}setCallback(fn){this.callback=fn;return this;}
  build(){const cb=this.callback;return {setVisible(v){if(v)queueMicrotask(()=>cb({action:'picked',docs:[{id:'file_A'},{id:'file_B'}]}));}};}
 }
 globalThis.window={google:{accounts:{oauth2:{initTokenClient(c){config=c;return {requestAccessToken(options){requestOptions=options;if(!defer)queueMicrotask(()=>c.callback(token));}};},hasGrantedAllScopes(_response,requested){assert.equal(requested,scope);return granted;}}},picker:{DocsView:View,PickerBuilder:Builder,Feature:{MULTISELECT_ENABLED:'multi'},Action:{PICKED:'picked',CANCEL:'cancel'}}},gapi:{}};
 globalThis.location={origin:'https://retrieve.example'};
 globalThis.fetch=async(url,options)=>{requests.push({url,options});return Response.json({user:{permissionId:'account-A',emailAddress:'test@example.invalid'}});};
 disconnectGoogle();t.after(()=>{disconnectGoogle();globalThis.window=originalWindow;globalThis.fetch=originalFetch;globalThis.location=originalLocation;});
 return {requests,get config(){return config;},get requestOptions(){return requestOptions;},pickerConfig,respond:()=>config.callback(token)};
}
test('Google authorization requests selected-file scope and binds a Google account',async t=>{
 const mock=setup(t),session=await connectGoogle();assert.equal(mock.config.scope,scope);assert.equal(mock.config.include_granted_scopes,false);assert.equal(mock.requestOptions.prompt,'select_account');assert.equal(session.account.permissionId,'account-A');assert(mock.requests[0].url.startsWith('https://www.googleapis.com/drive/v3/about?'));
});
test('declined Google file access leaves no reusable session',async t=>{
 setup(t,{granted:false});await assert.rejects(connectGoogle(),/Allow access/);assert.equal(googleSession(),null);
});
test('disconnect cancels an outstanding sign-in instead of restoring old credentials',async t=>{
 const mock=setup(t,{defer:true}),pending=connectGoogle();await new Promise(resolve=>setTimeout(resolve,0));disconnectGoogle();mock.respond();await assert.rejects(pending,/cancelled/);assert.equal(googleSession(),null);
});
test('Google Picker returns only explicitly selected files',async t=>{
 const mock=setup(t);await connectGoogle();assert.deepEqual(await chooseGoogleFiles(),[{id:'file_A'},{id:'file_B'}]);assert.equal(mock.pickerConfig.includeFolders,false);assert(mock.pickerConfig.types.includes('application/vnd.google-apps.presentation'));
});
test('Google requests stay on Drive, enforce download limits and clear expired tokens',async t=>{
 setup(t);await connectGoogle();await assert.rejects(googleRequest('https://other.example/steal'),/Unexpected/);
 globalThis.fetch=async()=>new Response('large',{headers:{'Content-Length':'26214401'}});await assert.rejects(googleRequest('/files/a?alt=media',{binary:true}),/exceeds 25 MB/);
 globalThis.fetch=async()=>new Response('',{status:401});await assert.rejects(googleRequest('/files/a'),/expired/);assert.equal(googleSession(),null);
});
test('refresh refuses a different Google account before any workspace writes',async t=>{
 setup(t);await connectGoogle();await assert.rejects(syncGoogleSource({drive_id:'different-account',cursor:'{}'}),/different Google account/);
});
