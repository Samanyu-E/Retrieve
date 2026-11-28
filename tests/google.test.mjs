import test from 'node:test';
import assert from 'node:assert/strict';
import {GOOGLE_SCOPE,googleDownloadPlan,googleSelection,googleVersion} from '../lib/google-model.mjs';
test('Google uses per-file access and exports native formats into existing parsers',()=>{
 assert.equal(GOOGLE_SCOPE,'https://www.googleapis.com/auth/drive.file');
 assert.equal(googleDownloadPlan({name:'Study',mimeType:'application/vnd.google-apps.presentation'}).filename,'Study.pptx');
 assert.equal(googleDownloadPlan({name:'Results',mimeType:'application/vnd.google-apps.spreadsheet'}).filename,'Results.xlsx');
 assert.equal(googleDownloadPlan({name:'Report',mimeType:'application/vnd.google-apps.document'}).filename,'Report.pdf');
 const binary=googleDownloadPlan({name:'Draft 2.pptx',mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation',size:1024});assert.equal(binary.export,false);assert.equal(binary.filename,'Draft 2.pptx');
});
test('Google imports reject unavailable, non-downloadable and oversized files',()=>{
 for(const meta of [{name:'test.pdf',trashed:true},{name:'test.pdf',capabilities:{canDownload:false}},{name:'test.pdf',size:26214401},{name:'folder',mimeType:'application/vnd.google-apps.folder'}])assert.throws(()=>googleDownloadPlan(meta));
});
test('Picker selection deduplicates IDs, preserves resource keys and enforces pilot limits',()=>{
 assert.deepEqual(googleSelection([{id:'a',resourceKey:'key'},{id:'b'},{id:'b'}]),[{id:'a',resourceKey:'key'},{id:'b'}]);
 assert.throws(()=>googleSelection([]));assert.throws(()=>googleSelection([{id:'../../unknown'}]));assert.throws(()=>googleSelection(Array.from({length:26},(_,i)=>({id:'file_'+i}))));
});
test('Google snapshot labels carry exact revision identity and timestamp',()=>{const label=googleVersion({version:'113',modifiedTime:'2026-11-28T20:00:00Z'});assert(label.includes('113'));assert(label.includes('2026-11-28T20:00:00Z'));});
