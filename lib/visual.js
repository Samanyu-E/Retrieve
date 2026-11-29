import {VISUAL_MODEL,normalizeVector} from './visual-model.mjs';
import {classifyColor} from './model.mjs';
let worker=null,sequence=0;const pending=new Map();
export function resetVisualWorker(){if(worker)worker.terminate();worker=null;for(const task of pending.values()){clearTimeout(task.timeout);task.reject(new Error('Visual processing cancelled.'));}pending.clear();}
export function visualVector(kind,value,progress=()=>{}){
 if(!worker){worker=new Worker('/visual-worker.js',{type:'module'});worker.onmessage=({data})=>{const task=pending.get(data.id);if(!task)return;if(data.progress){task.progress(data.progress);return;}pending.delete(data.id);clearTimeout(task.timeout);if(data.error)task.reject(new Error(data.error));else{try{task.resolve(normalizeVector(data.vector));}catch(e){task.reject(e);}}};worker.onerror=()=>resetVisualWorker();}
 return new Promise((resolve,reject)=>{const id=++sequence,timeout=setTimeout(()=>{resetVisualWorker();},300000);pending.set(id,{resolve,reject,progress,timeout});worker.postMessage({id,kind,value});});
}
function imageCanvas(url){return new Promise((resolve,reject)=>{const image=new Image();image.onload=()=>{const scale=Math.min(1,1000/image.naturalWidth,1000/image.naturalHeight),canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale));canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);resolve(canvas);};image.onerror=()=>reject(new Error('An image preview could not be read.'));image.src=url;});}
function raster(canvas,crop){
 const out=document.createElement('canvas'),r=crop||{x:0,y:0,w:1,h:1};out.width=Math.max(1,Math.round(canvas.width*r.w));out.height=Math.max(1,Math.round(canvas.height*r.h));const ctx=out.getContext('2d',{willReadFrequently:true});ctx.fillStyle='white';ctx.fillRect(0,0,out.width,out.height);ctx.drawImage(canvas,canvas.width*r.x,canvas.height*r.y,canvas.width*r.w,canvas.height*r.h,0,0,out.width,out.height);
 const sample=document.createElement('canvas');sample.width=40;sample.height=40;const sc=sample.getContext('2d',{willReadFrequently:true});sc.drawImage(out,0,0,40,40);const pixels=sc.getImageData(0,0,40,40).data,counts={};
 for(let i=0;i<pixels.length;i+=4){const color=classifyColor([pixels[i],pixels[i+1],pixels[i+2]].map(v=>v.toString(16).padStart(2,'0')).join(''));if(color&&color!=='white'&&color!=='gray')counts[color]=(counts[color]||0)+1;}
 return {image:out.toDataURL('image/png'),colors:Object.entries(counts).sort((a,b)=>b[1]-a[1]).slice(0,3).map(([c])=>c)};
}
export async function indexVisualDocument(doc,{progress=()=>{},embed=visualVector}={}){
 let indexed=0;const failed=[];
 for(const section of doc.sections){
  if(section.visualIndex?.model===VISUAL_MODEL&&section.visualIndex.items?.length&&!section.visualIndex.partial)continue;
  const candidates=[],embedded=(section.elements||[]).filter(e=>e.kind==='image'&&e.image);
  // Individual assets remain visible to the model even when tiny in the slide.
  for(const e of embedded.slice(0,12))candidates.push({url:e.image,elementId:e.id,bounds:e.bounds});
  if(section.preview?.type==='image'&&(!embedded.length||section.preview.approximate))candidates.push({url:section.preview.url,bounds:null});
  if(embedded.length===1&&!section.preview?.approximate){for(const crop of [{x:0,y:0,w:.5,h:.5},{x:.5,y:0,w:.5,h:.5},{x:0,y:.5,w:.5,h:.5},{x:.5,y:.5,w:.5,h:.5}])candidates.push({url:embedded[0].image,crop,bounds:crop});}
  const items=[];
  for(const candidate of candidates){try{
   progress(`Indexing images · ${section.location} · ${items.length+1}/${candidates.length}`);
   const canvas=await imageCanvas(candidate.url),image=raster(canvas,candidate.crop),vector=await embed('image',image.image,progress);
   items.push({elementId:candidate.elementId||null,bounds:candidate.bounds||null,colors:image.colors,vector});
  }catch(error){failed.push(`${section.location}: ${error.message}`);if(!items.length)return {indexed,failed};break;}}
  if(items.length){section.visualIndex={model:VISUAL_MODEL,items,truncated:embedded.length>12,partial:items.length<candidates.length};indexed++;}
 }
 return {indexed,failed};
}
