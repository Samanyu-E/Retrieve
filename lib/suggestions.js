import {requireClient} from './supabase';
export async function requestSuggestions(selection,ocrText,{signal}={}) {
  const c=requireClient(),{data:{session}}=await c.auth.getSession();
  if(!session)throw new Error('Sign in to Retrieve before requesting AI suggestions.');
  const response=await fetch('/api/suggest-fields',{method:'POST',cache:'no-store',signal,headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},body:JSON.stringify({documentId:selection.doc.id,sectionId:selection.section.id,elementId:selection.elementId,ocrText,reviewType:selection.reviewType,consent:true})});
  const {data:{session:current}}=await c.auth.getSession();
  if(current?.user.id!==session.user.id)throw new Error('Your Retrieve account changed. Start again.');
  const data=await response.json();if(!response.ok)throw new Error(data.error||'Suggestions could not be loaded.');return data;
}
