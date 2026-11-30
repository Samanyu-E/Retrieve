// Server-only Composio transport. Never import this module into a client component.
export const ONEDRIVE_MAX_BYTES = 4 * 1024 * 1024;
const BASE = 'https://backend.composio.dev/api/v3.1';
const GRAPH = 'https://graph.microsoft.com/v1.0';
const NO_STORE = {'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const EXTENSIONS = /\.(docx|pptx|pdf|xlsx|csv|png|jpe?g|webp)$/i;
class SourceError extends Error { constructor(message,status=400){super(message);this.status=status;} }
function identifier(value,prefix){if(typeof value!=='string'||value.length>250||!(prefix?new RegExp(`^${prefix}_[A-Za-z0-9_-]+$`):/^[A-Za-z0-9!._~-]+$/).test(value))throw new SourceError('Invalid source identifier.');return value;}
function json(data,status=200){return Response.json(data,{status,headers:NO_STORE});}
export function assertOneDriveAccount(account,userId,configId){
 if(account.user_id!==`retrieve:${userId}`||account.auth_config?.id!==configId||account.toolkit?.slug!=='one_drive'||account.experimental?.account_type==='SHARED')throw new SourceError('This OneDrive connection does not belong to your Retrieve account.',403);
 if(account.status!=='ACTIVE'||account.is_disabled||account.auth_config?.is_disabled)throw new SourceError('Reconnect OneDrive to continue.',409);
}
function metadata(item){
 if(!item.file||item.folder||item.remoteItem||!EXTENSIONS.test(item.name||''))throw new SourceError('Choose a Word, PowerPoint, PDF, Excel, CSV, or image file stored in this OneDrive.');
 if(!Number.isSafeInteger(item.size)||item.size<0||item.size>ONEDRIVE_MAX_BYTES)throw new SourceError('OneDrive pilot imports support files up to 4 MB.',413);
 if(!item.eTag)throw new SourceError('OneDrive did not return a file version.',502);
 return {id:item.id,name:item.name,size:item.size,eTag:item.eTag,webUrl:item.webUrl||'',modified:item.lastModifiedDateTime||''};
}
export async function boundedBytes(response,max=ONEDRIVE_MAX_BYTES){
 if(Number(response.headers.get('content-length'))>max){await response.body?.cancel();throw new SourceError('Downloaded file exceeds the 4 MB limit.',413);}
 if(!response.body)throw new SourceError('No file content was returned.',502);
 const reader=response.body.getReader(),chunks=[];let length=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>max){await reader.cancel();throw new SourceError('Downloaded file exceeds the 4 MB limit.',413);}chunks.push(value);}}finally{reader.releaseLock();}
 const bytes=new Uint8Array(length);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}return bytes;
}
function httpsUrl(value){let u;try{u=new URL(value);}catch{throw new SourceError('The provider did not return a download link.',502);}if(u.protocol!=='https:'||u.username||u.password)throw new SourceError('Unexpected provider link.',502);return u;}
export function createOneDriveHandler({authenticate,env=process.env,fetchImpl=fetch}){
 async function composio(path,body){
  const response=await fetchImpl(BASE+path,{method:body?'POST':'GET',headers:{'x-api-key':env.COMPOSIO_API_KEY,...(body?{'Content-Type':'application/json'}:{})},body:body?JSON.stringify(body):undefined,cache:'no-store',signal:AbortSignal.timeout(45000)});
  const data=await response.json().catch(()=>({}));
  if(!response.ok){const code=data.error?.slug;throw new SourceError(code==='APIKey_InsufficientPermissions'?'The OneDrive connector key needs Connected accounts read/write and Proxy execute write access.':response.status===429?'Composio usage or rate limit reached. Try later.':response.status===401?'The OneDrive connector key is invalid.':'Composio could not complete the request. Check its execution log.',response.status===429?429:502);}
  return data;
 }
 async function graph(user,accountId,path,{content=false}={}){
  const result=await composio('/tools/execute/proxy',{connected_account_id:accountId,user_id:`retrieve:${user.id}`,endpoint:GRAPH+path,method:'GET'});
  if(result.status!==200&&!(content&&result.status===302))throw new SourceError(result.status===404?'File no longer exists or is not accessible.':result.status===403?'OneDrive denied access to this item. Reconnect or choose another file.':'OneDrive could not read this item.',result.status===404?404:502);
  return content?result:result.data;
 }
 async function describeConnection(user,accountId){
  const drive=await graph(user,accountId,'/me/drive?$select=id,owner');
  if(!drive.id)throw new SourceError('OneDrive did not return a drive identifier.',502);
  return {accountId,userId:user.id,driveId:drive.id,label:'OneDrive'+(drive.owner?.user?.displayName?' · '+String(drive.owner.user.displayName).slice(0,100):'')};
 }
 return async function handle(request){
  try{
   const user=await authenticate(request);if(!user)throw new SourceError('Sign in to Retrieve to use OneDrive.',401);
   if(!env.COMPOSIO_API_KEY||!env.COMPOSIO_ONEDRIVE_AUTH_CONFIG_ID)return json({error:'OneDrive setup is pending. Configure the server-side Composio key and OneDrive auth config.'},503);
   if(Number(request.headers.get('content-length'))>8192)throw new SourceError('Request too large.',413);
   const raw=await request.text();if(raw.length>8192)throw new SourceError('Request too large.',413);
   let body;try{body=JSON.parse(raw);}catch{throw new SourceError('Invalid request.');}
   const {action}=body;
   if(action==='connect'||action==='status'){
    const filters=new URLSearchParams({user_ids:`retrieve:${user.id}`,auth_config_ids:env.COMPOSIO_ONEDRIVE_AUTH_CONFIG_ID,toolkit_slugs:'one_drive',statuses:'ACTIVE',limit:'10'});
    const existing=await composio('/connected_accounts?'+filters);
    const candidate=(existing.items||[]).find(a=>a.user_id===`retrieve:${user.id}`&&a.auth_config?.id===env.COMPOSIO_ONEDRIVE_AUTH_CONFIG_ID&&a.toolkit?.slug==='one_drive'&&a.status==='ACTIVE'&&!a.is_disabled&&!a.auth_config?.is_disabled&&a.experimental?.account_type!=='SHARED');
    // Read connection status without creating a grant or making a Graph proxy call.
    if(action==='status')return json({connected:Boolean(candidate)});
    if(candidate){assertOneDriveAccount(candidate,user.id,env.COMPOSIO_ONEDRIVE_AUTH_CONFIG_ID);return json({connection:await describeConnection(user,identifier(candidate.id,'ca'))});}
    const origin=httpsUrl(env.RETRIEVE_APP_URL||'https://retrieve-samanyu-e.vercel.app').origin;
    const link=await composio('/connected_accounts/link',{auth_config_id:env.COMPOSIO_ONEDRIVE_AUTH_CONFIG_ID,user_id:`retrieve:${user.id}`,callback_url:origin+'/?tab=sources&onedrive=connected'});
    const redirect=httpsUrl(link.redirect_url);if(redirect.hostname!=='composio.dev'&&!redirect.hostname.endsWith('.composio.dev'))throw new SourceError('Unexpected connection link.',502);
    return json({url:redirect.href});
   }
   if(!['finish','list','metadata','download'].includes(action))throw new SourceError('Unknown OneDrive operation.');
   const accountId=identifier(body.accountId,'ca'),account=await composio('/connected_accounts/'+accountId);
   assertOneDriveAccount(account,user.id,env.COMPOSIO_ONEDRIVE_AUTH_CONFIG_ID);
   if(action==='finish'){
    return json(await describeConnection(user,accountId));
   }
   if(action==='list'){
    const folder=body.folderId==='root'?'root':'items/'+encodeURIComponent(identifier(body.folderId));
    const token=body.cursor;if(token&&(typeof token!=='string'||token.length>4000))throw new SourceError('Invalid folder continuation.');
    const result=await graph(user,accountId,`/me/drive/${folder}/children?$top=50&$select=id,name,size,file,folder,remoteItem`+(token?'&$skiptoken='+encodeURIComponent(token):''));
    const items=(result.value||[]).map(i=>({id:i.id,name:i.name,size:i.size||0,folder:Boolean(i.folder),supported:Boolean(i.file&&!i.remoteItem&&EXTENSIONS.test(i.name||'')&&i.size<=ONEDRIVE_MAX_BYTES)}));
    let cursor=null;if(result['@odata.nextLink']){const next=new URL(result['@odata.nextLink']);cursor=next.searchParams.get('$skiptoken');if(!cursor)throw new SourceError('This folder uses unsupported pagination. Choose a smaller project folder.',422);}
    return json({items,cursor});
   }
   const itemId=encodeURIComponent(identifier(body.itemId)),path='/me/drive/items/'+itemId;
   const before=await graph(user,accountId,path),meta=metadata(before);
   if(action==='metadata')return json(meta);
   if(typeof body.eTag!=='string'||body.eTag!==meta.eTag)throw new SourceError('File changed before download. Refresh and try again.',409);
   let url=before['@microsoft.graph.downloadUrl'];
   if(!url){const content=await graph(user,accountId,path+'/content',{content:true});url=content.binary_data?.url||(content.status===302?(content.headers?.location||content.headers?.Location):null);}
   const downloadUrl=httpsUrl(url);
   // Only provider-issued links reach this fetch; clients cannot supply an endpoint or URL.
   const response=await fetchImpl(downloadUrl.href,{cache:'no-store',signal:AbortSignal.timeout(45000)});
   if(!response.ok)throw new SourceError('File transfer failed. Refresh and retry.',502);
   const bytes=await boundedBytes(response);
   if(bytes.length!==meta.size)throw new SourceError('Downloaded size differs from the source. Retry.',409);
   const after=await graph(user,accountId,path+'?$select=id,size,eTag');
   if(after.eTag!==meta.eTag||after.size!==meta.size)throw new SourceError('File changed during download. Refresh and try again.',409);
   return new Response(bytes,{headers:{...NO_STORE,'Content-Type':'application/octet-stream','Content-Length':String(bytes.length)}});
  }catch(error){
   if(error instanceof SourceError)return json({error:error.message},error.status);
   console.error('OneDrive connector failed',{type:error?.name||'Error'});
   return json({error:'OneDrive request failed or timed out. Try again.'},502);
  }
 };
}
