export const VISUAL_MODEL='clip-vit-base-patch32:6b7c523:q8:v1';
export function mergeSearchResults(textResults,visualResults){
 const key=r=>JSON.stringify([r.doc.id,r.section.id]),visual=new Map(visualResults.map(r=>[key(r),r])),seen=new Set(textResults.map(key));
 // Keep text ordering, attach an exact image selection when both match,
 // and append image-only results without comparing unrelated score scales.
 return [...textResults.map(r=>{const image=visual.get(key(r));return image?{...r,...image}:r;}),...visualResults.filter(r=>!seen.has(key(r)))];
}
export function normalizeVector(values){
 if(!Array.isArray(values)&&!ArrayBuffer.isView(values))throw new Error('Invalid visual vector.');
 if(values.length!==512||Array.from(values).some(v=>!Number.isFinite(v)))throw new Error('Invalid visual vector.');
 const norm=Math.hypot(...values);if(norm<1e-8)throw new Error('Empty visual vector.');return Array.from(values,v=>v/norm);
}
export function cosine(a,b){if(a?.length!==512||b?.length!==512)return -1;let dot=0,aa=0,bb=0;for(let i=0;i<512;i++){dot+=a[i]*b[i];aa+=a[i]*a[i];bb+=b[i]*b[i];}return aa&&bb?dot/Math.sqrt(aa*bb):-1;}
export function visualPosition(bounds){
 if(!bounds)return '';
 const x=bounds.x+bounds.w/2,y=bounds.y+bounds.h/2;
 return `${y<.34?'top':y>.66?'bottom':'middle'} ${x<.34?'left':x>.66?'right':'center'}`;
}
export function rankVisualSections(documents,queryVector,{kind='all',latest=false,query=''}={}){
 const latestDocs=new Map();for(const d of documents){const key=d.family||d.name;if(!latestDocs.has(key)||d.createdAt>latestDocs.get(key).createdAt)latestDocs.set(key,d);}
 const position=query.toLowerCase().replace(/-/g,' '),colors=['blue','red','green','purple','yellow','orange','black','white','gray','pink','teal'].filter(c=>new RegExp(`\\b${c}\\b`).test(position));
 const results=[];
 for(const doc of documents){
  if(doc.sourceStatus==='removed'||kind!=='all'&&doc.kind!==kind||latest&&latestDocs.get(doc.family||doc.name)?.id!==doc.id)continue;
  for(const section of doc.sections){
   if(section.visualIndex?.model!==VISUAL_MODEL)continue;
   let best=null;
   for(const item of section.visualIndex.items||[]){
    const similarity=cosine(queryVector,item.vector);if(similarity<.16)continue;
    const location=visualPosition(item.bounds),positionBonus=location&&position.includes(location)?.025:0,colorBonus=colors.some(c=>item.colors?.includes(c))?.02:0;
    const score=similarity+positionBonus+colorBonus;
    if(!best||score>best.score)best={score,similarity,elementId:item.elementId||null,visualLocation:location};
   }
   // Display the raw similarity, excluding color/location ranking bonuses.
   if(best)results.push({doc,section,...best,visual:true,visualMatchPercentage:Math.round(100*Math.max(0,Math.min(1,best.similarity)))});
  }
 }
 return results.sort((a,b)=>b.score-a.score);
}
