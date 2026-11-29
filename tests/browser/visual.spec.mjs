import {test,expect} from '@playwright/test';
import {cosine} from '../../lib/visual-model.mjs';
test('Images mode explains indexing before model downloads begin',async({page})=>{
 const remote=[];page.on('request',r=>{if(r.url().includes('huggingface')||r.url().includes('jsdelivr'))remote.push(r.url());});
 await page.goto('/');await page.getByRole('button',{name:'Images',exact:true}).click();
 await expect(page.getByText('Import files, then use Sources → Index images for visual search.',{exact:false})).toBeVisible();
 await page.getByRole('textbox',{name:'Search your documents'}).fill('a blue bird logo');
 expect(remote).toEqual([]);
});
test('real browser CLIP embeddings match an image description without an inference service',async({page},testInfo)=>{
 test.skip(testInfo.project.name!=='desktop','One real model download is sufficient for the runtime smoke test.');test.setTimeout(300000);
 await page.goto('/');
 const result=await page.evaluate(async()=>{
  const photo=await fetch('https://huggingface.co/datasets/Xenova/transformers.js-docs/resolve/main/tiger.jpg');if(!photo.ok)throw new Error('Fixture image could not be fetched.');
  const blob=await photo.blob(),image=await new Promise(resolve=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.readAsDataURL(blob);});
  const worker=new Worker('/visual-worker.js',{type:'module'});let sequence=0;
  const embed=(kind,value)=>new Promise((resolve,reject)=>{const id=++sequence;const timer=setTimeout(()=>reject(new Error('Visual worker timed out.')),180000);const listener=event=>{const data=event.data;if(data.id!==id||data.progress)return;clearTimeout(timer);worker.removeEventListener('message',listener);if(data.error)reject(new Error(data.error+' '+(data.detail||'')));else resolve(data.vector);};worker.addEventListener('message',listener);worker.postMessage({id,kind,value});});
  try{return {image:await embed('image',image),correct:await embed('text','a photograph of a tiger'),incorrect:await embed('text','a red sports car on a road')};}finally{worker.terminate();}
 });
 expect(result.image).toHaveLength(512);expect(result.image.every(Number.isFinite)).toBe(true);
 expect(cosine(result.image,result.correct)).toBeGreaterThan(cosine(result.image,result.incorrect)+.05);
});
