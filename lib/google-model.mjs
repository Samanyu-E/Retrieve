import {LIMITS} from './model.mjs';
export const GOOGLE_SCOPE='https://www.googleapis.com/auth/drive.file';
export const GOOGLE_NATIVE={
 'application/vnd.google-apps.presentation':{extension:'pptx',mime:'application/vnd.openxmlformats-officedocument.presentationml.presentation'},
 'application/vnd.google-apps.spreadsheet':{extension:'xlsx',mime:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'},
 'application/vnd.google-apps.document':{extension:'pdf',mime:'application/pdf'},
};
export const GOOGLE_PICKER_TYPES=[...Object.keys(GOOGLE_NATIVE),...Object.values(GOOGLE_NATIVE).map(x=>x.mime),'application/vnd.openxmlformats-officedocument.wordprocessingml.document','text/csv','image/png','image/jpeg','image/webp'];
export function googleDownloadPlan(meta){
 if(meta.trashed)throw new Error('This file is in Google Drive trash.');
 if(meta.capabilities?.canDownload===false)throw new Error('The owner has disabled downloading this file.');
 if(Number(meta.size)>LIMITS.bytes)throw new Error('This file exceeds the 25 MB pilot limit.');
 const native=Object.hasOwn(GOOGLE_NATIVE,meta.mimeType)?GOOGLE_NATIVE[meta.mimeType]:null;
 if(native)return {filename:meta.name+'.'+native.extension,mime:native.mime,export:true};
 if(!/\.(docx|pptx|xlsx|pdf|csv|png|jpe?g|webp)$/i.test(meta.name))throw new Error('Choose Word, PowerPoint, PDF, Excel, CSV, images, Google Docs, Sheets, or Slides.');
 return {filename:meta.name,mime:meta.mimeType||'application/octet-stream',export:false};
}
export function googleSelection(items){
 const result=[...new Map(items.filter(x=>typeof x.id==='string'&&/^[a-zA-Z0-9_-]{1,200}$/.test(x.id)).map(x=>[x.id,{id:x.id,...(x.resourceKey?{resourceKey:x.resourceKey}:{})}])).values()];
 if(!result.length)throw new Error('Choose at least one supported file.');
 if(result.length>LIMITS.files)throw new Error('Choose up to 25 files for this pilot.');
 return result;
}
export function googleVersion(meta){return `Google version ${meta.version||'unknown'} · ${meta.modifiedTime||'date unavailable'}`;}
