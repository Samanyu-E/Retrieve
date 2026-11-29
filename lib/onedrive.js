import {id,LIMITS} from './model.mjs';
import {requireClient,saveDocument} from './supabase.js';
import {parseFile} from './parsers.js';
export async function oneDriveRequest(action,fields={},binary=false){
 const c=requireClient(),{data:{session}}=await c.auth.getSession();
 if(!session)throw new Error('Sign in to Retrieve before connecting OneDrive.');
 const response=await fetch('/api/onedrive',{method:'POST',headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({action,...fields}),cache:'no-store'});
 const {data:{session:current}}=await c.auth.getSession();
 if(current?.user.id!==session.user.id)throw new Error('Your Retrieve account changed. Start again.');
 if(!response.ok){const data=await response.json().catch(()=>({}));throw new Error(data.error||'OneDrive request failed.');}
 return binary?response.blob():response.json();
}
export async function connectOneDrive(){const result=await oneDriveRequest('connect');if(result.connection)return result.connection;window.location.assign(result.url);return null;}
export async function addOneDriveSelection(connection,items){
 if(!items.length||items.length>LIMITS.files)throw new Error('Select between 1 and 25 files.');
 const c=requireClient(),{data:{user}}=await c.auth.getUser();
 if(!user||connection.userId!==user.id)throw new Error('Your Retrieve account changed. Connect OneDrive again.');
 const source={id:id(),provider:'microsoft',label:connection.label,drive_id:connection.driveId,folder_id:'selected-files',cursor:JSON.stringify({transport:'composio',accountId:connection.accountId,items:items.map(i=>({id:i.id,name:i.name})),versions:{}}),status:'ready'};
 const {data,error}=await c.from('source_connections').insert({...source,owner_id:user.id}).select().single();if(error)throw error;return data;
}
export function isComposioSource(source){try{return JSON.parse(source.cursor||'{}').transport==='composio';}catch{return false;}}
export async function syncOneDriveSource(source,{progress=()=>{},ocr=false}={}){
 const cursor=JSON.parse(source.cursor||'{}'),items=cursor.items||[],versions={...(cursor.versions||{})},report={added:0,unchanged:0,historical:0,failed:[]};
 if(!isComposioSource(source)||!items.length||items.length>LIMITS.files)throw new Error('This OneDrive selection is invalid. Choose files again.');
 const c=requireClient(),{data:{user}}=await c.auth.getUser();if(!user)throw new Error('Sign in to Retrieve.');
 for(const item of items){try{
  progress(`Checking ${item.name} in OneDrive…`);
  const fields={accountId:cursor.accountId,itemId:item.id},meta=await oneDriveRequest('metadata',fields),sourceId=`onedrive:${source.drive_id}:${item.id}`;
  const {data:indexed,error}=await c.from('documents').select('id').eq('source','microsoft').eq('source_item_id',sourceId).eq('source_etag',meta.eTag).limit(1);if(error)throw error;
  if(indexed?.length){report.unchanged++;versions[item.id]=meta.eTag;continue;}
  progress(`Reading ${meta.name} from OneDrive…`);
  const blob=await oneDriveRequest('download',{...fields,eTag:meta.eTag},true),file=new File([blob],meta.name);
  const doc=await parseFile(file,{ocr,progress,source:'microsoft',sourceUrl:meta.webUrl,sourceItemId:sourceId,sourceEtag:meta.eTag,version:`OneDrive · ${meta.modified||'current version'}`});
  doc.family=sourceId;
  const {data:{user:latest}}=await c.auth.getUser();if(latest?.id!==user.id)throw new Error('Your Retrieve account changed. Start again.');
  const result=await saveDocument(doc,file);if(result.duplicate)report.unchanged++;else report.added++;versions[item.id]=meta.eTag;
 }catch(error){report.failed.push(`${item.name}: ${error.message}`);}}
 const {data:{user:latest}}=await c.auth.getUser();if(latest?.id!==user.id)throw new Error('Your Retrieve account changed.');
 const {error}=await c.from('source_connections').update({cursor:JSON.stringify({...cursor,versions}),last_sync_at:new Date().toISOString(),status:report.failed.length?'attention':'ready'}).eq('id',source.id);if(error)throw error;
 return report;
}
