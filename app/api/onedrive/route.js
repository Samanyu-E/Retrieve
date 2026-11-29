import {createClient} from '@supabase/supabase-js';
import {createOneDriveHandler} from '../../../lib/onedrive-server.mjs';
export const dynamic='force-dynamic';
export const maxDuration=120;
const handler=createOneDriveHandler({authenticate:async request=>{
 const token=request.headers.get('authorization')?.match(/^Bearer\s+(.+)$/i)?.[1];
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
 if(!token||!url||!key)return null;
 const c=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data,error}=await c.auth.getUser(token);return error?null:data.user;
}});
export const POST=handler;
