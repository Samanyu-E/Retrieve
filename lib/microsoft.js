import {id,LIMITS} from "./model.mjs";
import {requireClient,saveDocument} from "./supabase";
import {parseFile} from "./parsers";

const GRAPH="https://graph.microsoft.com/v1.0";
const SESSION="retrieve.microsoft.session.v1";
const CLIENT=process.env.NEXT_PUBLIC_MICROSOFT_CLIENT_ID||"";
export function microsoftConfigured(){return Boolean(CLIENT);}
export function microsoftSession(){if(typeof window==="undefined")return null;try{const value=JSON.parse(sessionStorage.getItem(SESSION)||"null");return value?.expiresAt>Date.now()+60000?value:null;}catch{return null;}}
export function disconnectMicrosoft(){sessionStorage.removeItem(SESSION);}
function base64url(bytes){return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");}
export async function connectMicrosoft(){
  if(!CLIENT)throw new Error("Microsoft app registration is pending. Upload files to use your workspace in the meantime.");
  const verifier=base64url(crypto.getRandomValues(new Uint8Array(48))),state=id(),challenge=base64url(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier)));
  sessionStorage.setItem("retrieve.microsoft.pkce",JSON.stringify({verifier,state,startedAt:Date.now()}));
  const params=new URLSearchParams({client_id:CLIENT,response_type:"code",redirect_uri:location.origin+"/auth/microsoft",response_mode:"query",scope:"openid profile User.Read Files.Read.All",state,code_challenge:challenge,code_challenge_method:"S256",prompt:"select_account"});
  location.assign("https://login.microsoftonline.com/organizations/oauth2/v2.0/authorize?"+params);
}
export async function finishMicrosoft(){
  const params=new URLSearchParams(location.search);if(params.has("error"))throw new Error(params.get("error_description")||params.get("error"));
  const saved=JSON.parse(sessionStorage.getItem("retrieve.microsoft.pkce")||"null");
  if(!saved||params.get("state")!==saved.state||Date.now()-saved.startedAt>600000)throw new Error("The sign-in request expired. Start again from Sources.");
  sessionStorage.removeItem("retrieve.microsoft.pkce");
  const response=await fetch("https://login.microsoftonline.com/organizations/oauth2/v2.0/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:CLIENT,grant_type:"authorization_code",code:params.get("code")||"",redirect_uri:location.origin+"/auth/microsoft",code_verifier:saved.verifier,scope:"openid profile User.Read Files.Read.All"})});
  const data=await response.json();if(!response.ok)throw new Error(data.error_description||"Microsoft sign-in failed.");
  sessionStorage.setItem(SESSION,JSON.stringify({accessToken:data.access_token,expiresAt:Date.now()+data.expires_in*1000}));
}
export async function graph(path){
  const session=microsoftSession();if(!session)throw new Error("Reconnect Microsoft 365 to continue. Access is kept only in this browser session.");
  const url=path.startsWith("https://")?path:GRAPH+path;
  if(new URL(url).origin!==new URL(GRAPH).origin)throw new Error("Unexpected Microsoft API endpoint.");
  const r=await fetch(url,{headers:{Authorization:`Bearer ${session.accessToken}`}});
  if(r.status===401){disconnectMicrosoft();throw new Error("Microsoft access expired. Reconnect from Sources.");}
  if(r.status===429)throw new Error("Microsoft is limiting requests. Wait a moment, then sync again.");
  if(!r.ok){const error=await r.json().catch(()=>({}));throw new Error(error.error?.message||`Microsoft request failed (${r.status}).`);}
  return r.json();
}
export async function microsoftRoot(){const drive=await graph("/me/drive");return {driveId:drive.id,folderId:"root",label:drive.name||"My OneDrive"};}
export async function listMicrosoftFolder(driveId,folderId="root"){
  let next=`/drives/${encodeURIComponent(driveId)}/${folderId==="root"?"root":"items/"+encodeURIComponent(folderId)}/children?$top=100&$select=id,name,folder,file,size,eTag,webUrl,parentReference,lastModifiedDateTime`;
  const all=[];while(next&&all.length<300){const page=await graph(next);all.push(...(page.value||[]));next=page["@odata.nextLink"];}if(next)throw new Error("This folder is too large for the pilot. Choose a smaller project folder.");return all;
}
export async function resolveMicrosoftFolder(url){
  const parsed=new URL(url);if(!/^https:$/.test(parsed.protocol)||!/(^|\.)sharepoint\.com$/i.test(parsed.hostname))throw new Error("Use a Microsoft SharePoint or OneDrive folder sharing link.");
  const encoded="u!"+base64url(new TextEncoder().encode(url));const item=await graph(`/shares/${encoded}/driveItem`);
  if(!item.folder)throw new Error("This link is a file. Select its parent folder or upload the file directly.");
  return {driveId:item.parentReference.driveId,folderId:item.id,label:item.name};
}
export async function addMicrosoftSource(folder){
  const source={id:id(),label:folder.label,drive_id:folder.driveId,folder_id:folder.folderId,status:"ready"};const {data,error}=await requireClient().from("source_connections").insert(source).select().single();if(error)throw error;return data;
}
async function collectFiles(driveId,folderId,progress,depth=0){
  if(depth>8)throw new Error("This folder has more than eight nested levels. Select a smaller project folder.");
  const result=[];for(const item of await listMicrosoftFolder(driveId,folderId)){
    if(item.folder)result.push(...await collectFiles(driveId,item.id,progress,depth+1));
    else if(/\.(docx|pptx|pdf|xlsx|csv|png|jpe?g|webp)$/i.test(item.name))result.push(item);
    if(result.length>LIMITS.files)throw new Error("This folder exceeds the 25-file pilot limit. Choose a smaller folder.");
  }return result;
}
export async function syncMicrosoftSource(source,{progress=()=>{},includeHistory=false,ocr=false}={}){
  const c=requireClient();progress("Checking Microsoft 365 for changes");const files=await collectFiles(source.drive_id,source.folder_id,progress),previous=JSON.parse(source.cursor||"{}"),next={},report={added:0,unchanged:0,removed:0,failed:[],historical:0};
  for(const file of files){
    if(file.size>LIMITS.bytes){report.failed.push(`${file.name}: exceeds 25 MB`);if(previous[file.id])next[file.id]=previous[file.id];continue;}
    if(previous[file.id]===file.eTag){report.unchanged++;next[file.id]=file.eTag;continue;}
    try{
      progress(`Importing ${file.name}`);const metadata=await graph(`/drives/${source.drive_id}/items/${file.id}`),link=metadata["@microsoft.graph.downloadUrl"];
      if(!link)throw new Error("No downloadable content returned.");
      const response=await fetch(link);if(!response.ok)throw new Error("Document download failed.");const blob=await response.blob(),f=new File([blob],file.name,{type:blob.type});
      const doc=await parseFile(f,{progress,ocr,source:"microsoft",sourceUrl:file.webUrl,sourceItemId:file.id,sourceEtag:file.eTag,version:new Date(file.lastModifiedDateTime).toLocaleString()});
      const saved=await saveDocument(doc,f);if(!saved.duplicate)report.added++;
      next[file.id]=file.eTag;
      if(includeHistory){try{
        const history=await graph(`/drives/${source.drive_id}/items/${file.id}/versions`);
        for(const version of (history.value||[]).filter(v=>v.lastModifiedDateTime!==file.lastModifiedDateTime).slice(0,2)){
          const session=microsoftSession(),r=await fetch(`${GRAPH}/drives/${source.drive_id}/items/${file.id}/versions/${encodeURIComponent(version.id)}/content`,{headers:{Authorization:`Bearer ${session.accessToken}`}});
          if(!r.ok)continue;const b=await r.blob();if(b.size>LIMITS.bytes)continue;
          const old=new File([b],file.name,{type:b.type}),parsed=await parseFile(old,{progress,ocr,source:"microsoft",sourceUrl:file.webUrl,sourceItemId:file.id,version:`Version ${version.id} · ${new Date(version.lastModifiedDateTime).toLocaleDateString()}`});
          if(!(await saveDocument(parsed,old)).duplicate)report.historical++;
        }
      }catch(e){report.failed.push(`${file.name} history: ${e.message}`);}}
    }catch(e){report.failed.push(`${file.name}: ${e.message}`);if(previous[file.id])next[file.id]=previous[file.id];}
  }
  const removed=Object.keys(previous).filter(key=>!files.some(f=>f.id===key));
  for(const itemId of removed){const {error}=await c.from("documents").update({source_status:"removed"}).eq("source_item_id",itemId);if(error)report.failed.push(error.message);else report.removed++;}
  const {error}=await c.from("source_connections").update({cursor:JSON.stringify(next),last_sync_at:new Date().toISOString(),status:report.failed.length?"attention":"ready"}).eq("id",source.id);if(error)throw error;
  return report;
}
