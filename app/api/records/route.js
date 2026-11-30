import {createClient} from "@supabase/supabase-js";
import {approvedPayload} from "../../../lib/model.mjs";
import {decodeRecord,decodeDocument} from "../../../lib/supabase";
export const dynamic="force-dynamic";
export async function GET(request){
  const headers={"Cache-Control":"no-store"};const token=request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token)return Response.json({error:"Provide a Supabase user access token as Bearer authorization."},{status:401,headers});
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if(!url||!key)return Response.json({error:"Workspace is not configured."},{status:503,headers});
  const c=createClient(url,key,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:{user},error:ae}=await c.auth.getUser(token);if(ae||!user)return Response.json({error:"Invalid or expired token."},{status:401,headers});
  const recordId=new URL(request.url).searchParams.get("id");if(recordId&&!/^[0-9a-f-]{36}$/i.test(recordId))return Response.json({error:"Invalid record ID."},{status:400,headers});
  let query=c.from("records").select("*").order("updated_at",{ascending:false}).limit(100);query=recordId?query.eq("id",recordId):query.eq("status","approved");
  const {data:records,error}=await query;if(error)return Response.json({error:"Records could not be loaded."},{status:500,headers});
  if(recordId&&!records.length)return Response.json({error:"Record not found in this workspace."},{status:404,headers});
  if(recordId&&records[0].status!=="approved")return Response.json({id:recordId,status:"needs_review",values:null,message:"A person must resolve and approve this record before reuse."},{status:409,headers});
  const ids=[...new Set(records.map(r=>r.document_id))];if(!ids.length)return Response.json({schema:"retrieve.records.v1",records:[]},{headers});
  const [{data:docs,error:de},{data:sections,error:se}]=await Promise.all([c.from("documents").select("*").in("id",ids),c.from("document_sections").select("id,document_id,position,payload").in("document_id",ids)]);
  if(de||se)return Response.json({error:"Source evidence could not be loaded."},{status:500,headers});
  try{const output=records.map(r=>{const doc=docs.find(d=>d.id===r.document_id);if(!doc)throw new Error("Missing evidence");const d=decodeDocument(doc,sections),section=d.sections.find(s=>s.id===r.section_id);if(!section)throw new Error("Missing evidence");return approvedPayload(decodeRecord(r),d,section);});return Response.json(recordId?output[0]:{schema:output.some(r=>r.schema==="retrieve.record.v2")?"retrieve.records.v2":"retrieve.records.v1",records:output},{headers});}catch{return Response.json({status:"needs_review",error:"An approved record has incomplete evidence. Reopen it for review."},{status:409,headers});}
}
