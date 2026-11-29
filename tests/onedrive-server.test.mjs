import test from 'node:test';
import assert from 'node:assert/strict';
import {createOneDriveHandler,ONEDRIVE_MAX_BYTES,boundedBytes} from '../lib/onedrive-server.mjs';
const env={COMPOSIO_API_KEY:'synthetic-secret',COMPOSIO_ONEDRIVE_AUTH_CONFIG_ID:'ac_test',RETRIEVE_APP_URL:'https://retrieve.example'};
const account={id:'ca_test',user_id:'retrieve:user-A',toolkit:{slug:'one_drive'},auth_config:{id:'ac_test'},status:'ACTIVE'};
const meta={id:'file!1',name:'Study.pdf',size:4,eTag:'version-1',file:{},webUrl:'https://onedrive.live.com/example'};
function fixture({user={id:'user-A'},connection=account,changed=false,big=false,keyError=false,existing=false}={}){
 const calls=[];
 const fetchImpl=async(url,options={})=>{
  calls.push({url,options});
  if(url==='https://download.example/file'){assert.equal(options.headers,undefined,'download must never receive Composio credentials');return new Response(new Uint8Array([1,2,3,4]));}
  assert(url.startsWith('https://backend.composio.dev/api/v3.1/'));
  assert.equal(options.headers['x-api-key'],env.COMPOSIO_API_KEY);
  if(keyError)return Response.json({error:{slug:'APIKey_InsufficientPermissions',message:env.COMPOSIO_API_KEY}},{status:403});
  if(url.includes('/connected_accounts?'))return Response.json({items:existing?[connection]:[]});
  if(url.endsWith('/connected_accounts/ca_test'))return Response.json(connection);
  if(url.endsWith('/connected_accounts/link')){const b=JSON.parse(options.body);assert.equal(b.user_id,'retrieve:user-A');assert.equal(b.auth_config_id,'ac_test');assert.equal(b.callback_url,'https://retrieve.example/?tab=sources&onedrive=connected');return Response.json({redirect_url:'https://connect.composio.dev/example'});}
  const body=JSON.parse(options.body);assert.equal(body.method,'GET');assert.equal(body.user_id,'retrieve:user-A');
  assert.equal(body.connected_account_id,'ca_test');
  const endpoint=body.endpoint;
  if(endpoint==="https://graph.microsoft.com/v1.0/me/drive?$select=id,owner")return Response.json({status:200,data:{id:'drive-A',owner:{user:{displayName:'Synthetic owner'}}}});
  if(endpoint.endsWith('/content'))return Response.json({status:200,binary_data:{url:'https://download.example/file',size:4}});
  if(endpoint.endsWith('?$select=id,size,eTag'))return Response.json({status:200,data:{...meta,eTag:changed?'version-2':'version-1'}});
  if(endpoint.includes('/children?'))return Response.json({status:200,data:{value:[{...meta,file:{mimeType:'application/pdf'}},{id:'folder',name:'Folder',folder:{}}]}});
  return Response.json({status:200,data:{...meta,size:big?ONEDRIVE_MAX_BYTES+1:4}});
 };
 return {calls,handle:createOneDriveHandler({env,authenticate:async()=>user,fetchImpl})};
}
function request(action,fields={}){return new Request('https://retrieve.example/api/onedrive',{method:'POST',body:JSON.stringify({action,accountId:'ca_test',...fields})});}
test('unauthenticated requests cannot contact Composio',async()=>{const f=fixture({user:null}),r=await f.handle(request('list'));assert.equal(r.status,401);assert.equal(f.calls.length,0);});
test('connection link uses the verified Retrieve user and configured callback',async()=>{const f=fixture(),r=await f.handle(request('connect',{user_id:'attacker',callback_url:'https://attacker.example'}));assert.equal(r.status,200);assert.equal((await r.json()).url,'https://connect.composio.dev/example');});
test('reopening the picker reuses the current user connection without creating another grant',async()=>{const f=fixture({existing:true}),r=await f.handle(request('connect'));assert.equal(r.status,200);const data=await r.json();assert.equal(data.connection.accountId,'ca_test');assert.equal(data.connection.userId,'user-A');assert.equal(data.connection.driveId,'drive-A');assert(!f.calls.some(c=>c.url.endsWith('/link')));});

test('connection status is scoped to the authenticated owner and never creates a grant or reads drive files',async()=>{
 for(const [connection,expected] of [[account,true],[{...account,user_id:'retrieve:user-B'},false],[{...account,status:'EXPIRED'},false],[{...account,is_disabled:true},false],[{...account,toolkit:{slug:'outlook'}},false],[{...account,auth_config:{id:'ac_foreign'}},false],[{...account,experimental:{account_type:'SHARED'}},false]]){
  const f=fixture({existing:true,connection}),r=await f.handle(request('status',{user_id:'user-B'}));
  assert.equal(r.status,200);assert.deepEqual(await r.json(),{connected:expected});assert.equal(f.calls.length,1);
  const url=new URL(f.calls[0].url);assert.equal(url.searchParams.get('user_ids'),'retrieve:user-A');assert.match(r.headers.get('cache-control'),/no-store/);
 }
 const none=fixture();assert.deepEqual(await (await none.handle(request('status'))).json(),{connected:false});assert.equal(none.calls.length,1);
 const signedOut=fixture({user:null});assert.equal((await signedOut.handle(request('status'))).status,401);assert.equal(signedOut.calls.length,0);
});
test('foreign, shared, wrong-toolkit and wrong-config connections are denied before file access',async()=>{
 for(const overrides of [{user_id:'retrieve:user-B'},{toolkit:{slug:'outlook'}},{auth_config:{id:'ac_foreign'}},{experimental:{account_type:'SHARED'}}]){
  const f=fixture({connection:{...account,...overrides}}),r=await f.handle(request('download',{itemId:'file!1',eTag:'version-1'}));assert.equal(r.status,403);assert.equal(f.calls.length,1);
 }
});
test('expired connection cannot fetch files',async()=>{const f=fixture({connection:{...account,status:'EXPIRED'}});assert.equal((await f.handle(request('metadata',{itemId:'file!1'}))).status,409);assert.equal(f.calls.length,1);});
test('folder listing returns safe fields and no temporary download URLs',async()=>{const f=fixture(),r=await f.handle(request('list',{folderId:'root'}));assert.equal(r.status,200);const data=await r.json();assert.equal(data.items[0].supported,true);assert.equal(data.items[1].folder,true);assert(!JSON.stringify(data).includes('synthetic-secret'));});
test('download uses Composio binary fallback and verifies bytes and version',async()=>{const f=fixture(),r=await f.handle(request('download',{itemId:'file!1',eTag:'version-1'}));assert.equal(r.status,200);assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],[1,2,3,4]);assert.match(r.headers.get('cache-control'),/no-store/);assert.equal(f.calls.length,5);});
test('version change and oversized source fail instead of importing ambiguous data',async()=>{
 const changed=fixture({changed:true}),r=await changed.handle(request('download',{itemId:'file!1',eTag:'version-1'}));assert.equal(r.status,409);
 const big=fixture({big:true}),large=await big.handle(request('download',{itemId:'file!1',eTag:'version-1'}));assert.equal(large.status,413);assert.equal(big.calls.length,2);
});
test('untrusted item paths cannot become arbitrary Graph endpoints',async()=>{const f=fixture();assert.equal((await f.handle(request('metadata',{itemId:'../../me/messages'}))).status,400);assert.equal(f.calls.length,1);});
test('Composio permission errors produce a useful message without exposing credentials',async()=>{const f=fixture({keyError:true}),r=await f.handle(request('metadata',{itemId:'file!1'}));assert.equal(r.status,502);const data=await r.text();assert.match(data,/key needs/);assert(!data.includes(env.COMPOSIO_API_KEY));});
test('stream limit is enforced even when Content-Length is absent',async()=>{await assert.rejects(boundedBytes(new Response(new Uint8Array(5)),4),/exceeds/);});
