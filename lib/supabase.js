import { createClient } from "@supabase/supabase-js";
let client;
export function getSupabase() {
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL, key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if(!url||!key)return null;
  if(!client)client=createClient(url,key);
  return client;
}
export function requireClient(){const c=getSupabase();if(!c)throw new Error("Cloud workspace is not configured. You can still explore the sample workspace.");return c;}
export function decodeDocument(d,sections){return {id:d.id,name:d.name,family:d.family,version:d.version,kind:d.kind,source:d.source,sourceStatus:d.source_status,sourceUrl:d.source_url,sourceItemId:d.source_item_id,sourceEtag:d.source_etag,fingerprint:d.fingerprint,storagePath:d.storage_path,fileSize:d.file_size,tags:d.tags,createdAt:d.created_at,sections:sections.filter(s=>s.document_id===d.id).sort((a,b)=>a.position-b.position).map(s=>({...s.payload,id:s.id}))};}
export function decodeRecord(r){return {id:r.id,documentId:r.document_id,sectionId:r.section_id,elementId:r.element_id,title:r.title,rows:r.rows,context:r.context,status:r.status,revision:r.revision,approvedAt:r.approved_at,updatedAt:r.updated_at};}
export async function loadWorkspace(){
  const c=requireClient();
  const responses=await Promise.all([c.from("documents").select("*").order("created_at",{ascending:false}),c.from("document_sections").select("id,document_id,position,payload").order("position"),c.from("records").select("*").order("updated_at",{ascending:false}),c.from("source_connections").select("*")]);
  for(const r of responses)if(r.error)throw r.error;
  return {documents:responses[0].data.map(d=>decodeDocument(d,responses[1].data)),records:responses[2].data.map(decodeRecord),sources:responses[3].data};
}
export async function saveDocument(doc,file){
  const c=requireClient();const {data:{user}}=await c.auth.getUser();if(!user)throw new Error("Sign in to save documents.");
  const {data:existing,error:ee}=await c.from("documents").select("id,source_item_id").eq("fingerprint",doc.fingerprint).maybeSingle();if(ee)throw ee;if(existing){if(doc.sourceItemId&&existing.source_item_id===doc.sourceItemId){const {error}=await c.from("documents").update({source_status:"available"}).eq("id",existing.id);if(error)throw error;}return {duplicate:true,id:existing.id};}
  const path=`${user.id}/${doc.id}/${doc.name.replace(/[^a-zA-Z0-9._-]/g,"_")}`;
  const {error:ue}=await c.storage.from("retrieve-private").upload(path,file,{contentType:file.type||"application/octet-stream",upsert:false});if(ue)throw ue;
  let inserted=false;
  try{
    const {error}=await c.from("documents").insert({id:doc.id,owner_id:user.id,name:doc.name,family:doc.family,version:doc.version,kind:doc.kind,source:doc.source,source_url:doc.sourceUrl||null,source_item_id:doc.sourceItemId||null,source_etag:doc.sourceEtag||null,fingerprint:doc.fingerprint,storage_path:path,file_size:file.size,tags:doc.tags||[]});if(error)throw error;inserted=true;
    const {error:se}=await c.from("document_sections").insert(doc.sections.map((s,i)=>({id:s.id,owner_id:user.id,document_id:doc.id,position:i+1,title:s.title,location:s.location,search_text:[s.title,s.text,...(s.visualTags||[])].join("\n"),payload:s})));if(se)throw se;
    return {...doc,storagePath:path};
  }catch(error){if(inserted)await c.from("documents").delete().eq("id",doc.id);await c.storage.from("retrieve-private").remove([path]);throw error;}
}
export async function saveRecord(record,isNew=false){
  const c=requireClient(),payload={rows:record.rows,context:record.context,status:record.status};
  const request=isNew?c.from("records").insert({...payload,id:record.id,document_id:record.documentId,section_id:record.sectionId,element_id:record.elementId,title:record.title}):c.from("records").update(payload).eq("id",record.id).eq("revision",record.revision);
  const {data,error}=await request.select().single();if(error)throw new Error(error.code==="PGRST116"?"This record changed in another session. Reload before saving.":error.message);return decodeRecord(data);
}
export async function getOriginal(doc){const {data,error}=await requireClient().storage.from("retrieve-private").download(doc.storagePath);if(error)throw error;return new File([data],doc.name,{type:data.type});}
export async function deleteDocument(doc){const c=requireClient();const {error}=await c.from("documents").delete().eq("id",doc.id);if(error)throw error;if(doc.storagePath){const {error:e}=await c.storage.from("retrieve-private").remove([doc.storagePath]);if(e)throw new Error("Index removed; stored file cleanup failed: "+e.message);}}
export async function saveVisualIndex(doc,ownerId){
 const c=requireClient();
 for(const section of doc.sections.filter(s=>s.visualIndex)){
  const {data:{user}}=await c.auth.getUser();if(user?.id!==ownerId)throw new Error('Your Retrieve account changed. Start visual indexing again.');
  const {data,error}=await c.from('document_sections').update({payload:section}).eq('id',section.id).eq('document_id',doc.id).eq('owner_id',ownerId).select('id');
  if(error)throw error;if(!data?.length)throw new Error('Source section was removed or is no longer accessible.');
 }
}
