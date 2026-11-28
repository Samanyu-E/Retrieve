import {id,LIMITS} from './model.mjs';
import {GOOGLE_SCOPE,GOOGLE_PICKER_TYPES,googleDownloadPlan,googleSelection,googleVersion} from './google-model.mjs';
import {requireClient,saveDocument} from './supabase.js';
import {parseFile} from './parsers.js';

const CLIENT=process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID||'';
const KEY=process.env.NEXT_PUBLIC_GOOGLE_API_KEY||'';
const PROJECT=process.env.NEXT_PUBLIC_GOOGLE_PROJECT_NUMBER||'';
let session=null,libraries=null,authorizationEpoch=0;
export function googleConfigured(){return Boolean(CLIENT&&KEY&&PROJECT);}
export function googleSession(){return session?.expiresAt>Date.now()+60000?session:null;}
export function disconnectGoogle(){session=null;authorizationEpoch++;}
function loadScript(src){return new Promise((resolve,reject)=>{const script=document.createElement('script');script.src=src;script.async=true;const timeout=setTimeout(()=>reject(new Error('Google could not load. Check your connection or browser content blocker.')),30000);script.onload=()=>{clearTimeout(timeout);resolve();};script.onerror=()=>{clearTimeout(timeout);script.remove();reject(new Error('Google sign-in could not load.'));};document.head.appendChild(script);});}
export function loadGoogleLibraries(){
 if(!googleConfigured())return Promise.reject(new Error('Google Drive setup is pending. A Google OAuth client, Picker key, and project number are required.'));
 if(!libraries)libraries=(async()=>{await Promise.all([window.google?.accounts?.oauth2?Promise.resolve():loadScript('https://accounts.google.com/gsi/client'),window.gapi?Promise.resolve():loadScript('https://apis.google.com/js/api.js')]);if(!window.google?.picker)await new Promise((resolve,reject)=>window.gapi.load('picker',{callback:resolve,onerror:()=>reject(new Error('Google Picker could not load.')),timeout:20000,ontimeout:()=>reject(new Error('Google Picker timed out.'))}));})().catch(e=>{libraries=null;throw e;});
 return libraries;
}
export async function connectGoogle(){
 const epoch=++authorizationEpoch;session=null;
 await loadGoogleLibraries();
 const token=await new Promise((resolve,reject)=>{const client=window.google.accounts.oauth2.initTokenClient({client_id:CLIENT,scope:GOOGLE_SCOPE,include_granted_scopes:false,callback:r=>{if(r.error)return reject(new Error(r.error_description||r.error));if(!r.access_token||!window.google.accounts.oauth2.hasGrantedAllScopes(r,GOOGLE_SCOPE))return reject(new Error('Allow access to the files you choose to continue.'));resolve(r);},error_callback:r=>reject(new Error(r.type==='popup_closed'?'Google sign-in was closed.':'Allow the Google sign-in popup, then try again.'))});client.requestAccessToken({prompt:'select_account'});});
 if(epoch!==authorizationEpoch)throw new Error('Google sign-in was cancelled because your session changed.');
 const next={accessToken:token.access_token,expiresAt:Date.now()+Number(token.expires_in)*1000,account:null};session=next;
 const about=await googleRequest('/about?fields=user(displayName,emailAddress,permissionId)');
 if(epoch!==authorizationEpoch||session!==next)throw new Error('Your Google session changed. Connect again.');
 if(!about.user?.permissionId){disconnectGoogle();throw new Error('Google did not return an account identifier.');}
 session.account=about.user;return session;
}
export async function googleRequest(path,{resourceKey,itemId,binary=false}={}){
 const current=googleSession();if(!current)throw new Error('Reconnect Google Drive to continue. Access tokens stay in this page and expire automatically.');
 if(!path.startsWith('/')||path.startsWith('//'))throw new Error('Unexpected Google Drive endpoint.');
 const headers={Authorization:`Bearer ${current.accessToken}`};if(resourceKey&&itemId)headers['X-Goog-Drive-Resource-Keys']=`${itemId}/${resourceKey}`;
 const response=await fetch('https://www.googleapis.com/drive/v3'+path,{headers});
 if(googleSession()!==current)throw new Error('Your Google session changed. Start the request again.');
 if(response.status===401){disconnectGoogle();throw new Error('Google access expired. Reconnect and try again.');}
 if(!response.ok){const body=await response.json().catch(()=>({}));throw new Error(body.error?.message||`Google Drive request failed (${response.status}).`);}
 if(!binary)return response.json();
 if(Number(response.headers.get('content-length'))>LIMITS.bytes){await response.body?.cancel();throw new Error('The downloaded file exceeds 25 MB.');}
 const reader=response.body?.getReader();if(!reader){const blob=await response.blob();if(blob.size>LIMITS.bytes)throw new Error('The downloaded file exceeds 25 MB.');return blob;}
 const chunks=[];let length=0;try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>LIMITS.bytes){await reader.cancel();throw new Error('The downloaded file exceeds 25 MB.');}chunks.push(value);}}finally{reader.releaseLock();}
 return new Blob(chunks,{type:response.headers.get('content-type')||'application/octet-stream'});
}
export async function chooseGoogleFiles(){
 await loadGoogleLibraries();if(!googleSession())await connectGoogle();
 return new Promise((resolve,reject)=>{let picker;try{const view=new window.google.picker.DocsView().setIncludeFolders(false).setMimeTypes([...new Set(GOOGLE_PICKER_TYPES)].join(','));picker=new window.google.picker.PickerBuilder().setTitle('Choose files for Retrieve').setDeveloperKey(KEY).setAppId(PROJECT).setOAuthToken(googleSession().accessToken).setOrigin(location.origin).enableFeature(window.google.picker.Feature.MULTISELECT_ENABLED).addView(view).setCallback(data=>{if(data.action===window.google.picker.Action.PICKED){picker.setVisible(false);try{resolve(googleSelection(data.docs||[]));}catch(e){reject(e);}}else if(data.action===window.google.picker.Action.CANCEL){picker.setVisible(false);resolve([]);}}).build();picker.setVisible(true);}catch(e){reject(e);}});
}
export async function addGoogleSelection(items){
 const selected=googleSelection(items),current=googleSession();if(!current?.account)throw new Error('Reconnect Google Drive before choosing files.');
 const source={id:id(),provider:'google',label:`Google Drive · ${current.account.emailAddress||current.account.displayName||'Selected files'}`,drive_id:current.account.permissionId,folder_id:'selected-files',cursor:JSON.stringify({items:selected,versions:{}}),status:'ready'};
 const {data,error}=await requireClient().from('source_connections').insert(source).select().single();if(error)throw error;return data;
}
export async function syncGoogleSource(source,{progress=()=>{},ocr=false}={}){
 const current=googleSession();if(!current?.account)throw new Error('Reconnect Google Drive to refresh these files.');
 if(current.account.permissionId!==source.drive_id)throw new Error('This selection belongs to a different Google account. Reconnect using the account shown in its label.');
 const cursor=JSON.parse(source.cursor||'{}'),items=googleSelection(cursor.items||[]),versions={...(cursor.versions||{})},report={added:0,unchanged:0,historical:0,failed:[]};
 const c=requireClient(),{data:{user},error:authError}=await c.auth.getUser();if(authError||!user)throw new Error('Sign in to Retrieve before importing Google Drive files.');
 for(const item of items){try{
  const itemPath='/files/'+encodeURIComponent(item.id),opts={resourceKey:item.resourceKey,itemId:item.id},meta=await googleRequest(itemPath+'?fields=id,name,mimeType,size,version,modifiedTime,webViewLink,trashed,capabilities(canDownload)',opts),plan=googleDownloadPlan(meta);
  // A file deleted from Retrieve must be reimportable even if Drive has not changed.
  const sourceId='google:'+item.id,{data:indexed,error:ie}=await c.from('documents').select('id').eq('source','google').eq('source_item_id',sourceId).eq('source_etag',String(meta.version)).limit(1);if(ie)throw ie;
  if(versions[item.id]===String(meta.version)&&indexed?.length){report.unchanged++;continue;}
  progress(`Reading ${meta.name} from Google Drive…`);
  const path=plan.export?itemPath+'/export?mimeType='+encodeURIComponent(plan.mime):itemPath+'?alt=media';
  const blob=await googleRequest(path,{...opts,binary:true});
  const after=await googleRequest(itemPath+'?fields=version',opts);if(String(after.version)!==String(meta.version))throw new Error('This file changed during download. Refresh again to capture a consistent version.');
  const file=new File([blob],plan.filename,{type:plan.mime}),doc=await parseFile(file,{ocr,progress,source:'google',sourceUrl:meta.webViewLink||`https://drive.google.com/file/d/${item.id}/view`,sourceItemId:sourceId,sourceEtag:String(meta.version),version:googleVersion(meta)});
  const {data:{user:latest}}=await c.auth.getUser();if(latest?.id!==user.id)throw new Error('Your Retrieve account changed. Start the import again.');
  const result=await saveDocument(doc,file);if(result.duplicate)report.unchanged++;else report.added++;versions[item.id]=String(meta.version);
 }catch(e){report.failed.push(`${item.id}: ${e.message}`);}}
 const {error}=await c.from('source_connections').update({cursor:JSON.stringify({...cursor,versions}),last_sync_at:new Date().toISOString(),status:report.failed.length?'attention':'ready'}).eq('id',source.id);if(error)throw error;
 return report;
}
