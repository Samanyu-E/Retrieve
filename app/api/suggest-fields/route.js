import {createClient} from '@supabase/supabase-js';
import {DEMO_DOCUMENTS} from '../../../lib/demo.mjs';
import {createSuggestionsHandler,suggestionConfig} from '../../../lib/suggestions-server.mjs';
export const dynamic='force-dynamic';
export const maxDuration=60;
function client(request){
  const token=request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if(!token||!url||!key)return null;
  return createClient(url,key,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false}});
}
export async function GET(){return Response.json(suggestionConfig(),{headers:{'Cache-Control':'no-store'}});}
export const POST=createSuggestionsHandler({
  authenticate:async request=>{const c=client(request);if(!c)return null;const token=request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];const {data,error}=await c.auth.getUser(token);return error?null:data.user;},
  loadSource:async(user,body,request)=>{
    if(body.documentId.startsWith('demo-doc-')){const doc=DEMO_DOCUMENTS.find(d=>d.id===body.documentId),section=doc?.sections.find(s=>s.id===body.sectionId);return section?{doc,section}:null;}
    if(![body.documentId,body.sectionId].every(id=>/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)))return null;
    const c=client(request);
    const [d,s]=await Promise.all([
      c.from('documents').select('id,owner_id,version,fingerprint,source_status').eq('id',body.documentId).eq('owner_id',user.id).maybeSingle(),
      c.from('document_sections').select('id,payload').eq('id',body.sectionId).eq('document_id',body.documentId).eq('owner_id',user.id).maybeSingle(),
    ]);
    if(d.error||s.error)throw new Error('Source lookup failed');if(!d.data||!s.data)return null;
    return {doc:{id:d.data.id,ownerId:d.data.owner_id,version:d.data.version,fingerprint:d.data.fingerprint,sourceStatus:d.data.source_status},section:{...s.data.payload,id:s.data.id}};
  },
  reserve:async(_user,request)=>{const {data,error}=await client(request).rpc('reserve_ai_suggestion');if(error)throw new Error('AI budget check failed');return data===true;},
});
