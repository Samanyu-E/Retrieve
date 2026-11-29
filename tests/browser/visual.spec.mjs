import {test,expect} from '@playwright/test';
import {cosine,rankVisualSections,VISUAL_MODEL} from '../../lib/visual-model.mjs';
test('Image search switch starts off, keeps text results, and supports keyboard toggling without model downloads',async({page},testInfo)=>{
 const remote=[];page.on('request',r=>{if(r.url().includes('huggingface')||r.url().includes('jsdelivr'))remote.push(r.url());});
 await page.goto('/');const toggle=page.getByRole('switch',{name:'Image search',exact:true});
 await expect(toggle).toHaveAttribute('aria-checked','false');
 const input=page.getByRole('textbox',{name:'Search your documents'});await input.fill('Brand awareness');
 const count=await page.locator('.result-card').count();expect(count).toBeGreaterThan(0);
 await expect(page.locator('.text-match-score')).toHaveCount(count);
 const percentages=await page.locator('.text-match-score').allTextContents();
 for(const text of percentages){expect(text).toMatch(/^\d+% text match$/);expect(Number.parseInt(text)).toBeGreaterThanOrEqual(0);expect(Number.parseInt(text)).toBeLessThanOrEqual(100);}
 await toggle.click();await expect(toggle).toHaveAttribute('aria-checked','true');
 await expect(page.getByText('Import files, then open Sources and select Index images for visual search.',{exact:false})).toBeVisible();
 await expect(page.locator('.result-card')).toHaveCount(count);await expect(input).toHaveValue('Brand awareness');
 expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 await page.screenshot({path:testInfo.outputPath('image-search-on.png'),fullPage:true});
 await toggle.focus();await page.keyboard.press('Space');await expect(toggle).toHaveAttribute('aria-checked','false');
 await expect(page.getByText('Import files, then open Sources and select Index images for visual search.',{exact:false})).toBeHidden();
 await expect(input).toHaveValue('Brand awareness');await expect(page.locator('.result-card')).toHaveCount(count);
 await page.getByRole('button',{name:'list view',exact:true}).click();await expect(page.locator('.text-match-score')).toHaveCount(count);
 await page.getByRole('button',{name:'Clear search',exact:true}).click();await expect(page.locator('.match-score')).toHaveCount(0);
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
  const canvas=document.createElement('canvas');canvas.width=256;canvas.height=256;const ctx=canvas.getContext('2d');ctx.fillStyle='white';ctx.fillRect(0,0,256,256);ctx.fillStyle='#159be7';
  // A synthetic bird silhouette: body, head, upward wing, beak and tail.
  ctx.beginPath();ctx.ellipse(126,151,66,40,-.3,0,Math.PI*2);ctx.fill();ctx.beginPath();ctx.arc(179,110,28,0,Math.PI*2);ctx.fill();
  ctx.beginPath();ctx.moveTo(105,140);ctx.quadraticCurveTo(48,112,54,51);ctx.quadraticCurveTo(108,70,139,123);ctx.fill();
  ctx.beginPath();ctx.moveTo(199,100);ctx.lineTo(233,89);ctx.lineTo(205,119);ctx.fill();ctx.beginPath();ctx.moveTo(80,149);ctx.lineTo(23,126);ctx.lineTo(58,171);ctx.lineTo(27,183);ctx.lineTo(93,182);ctx.fill();
  try{return {image:await embed('image',image),correct:await embed('text','a photograph of a tiger'),incorrect:await embed('text','a red sports car on a road'),logo:await embed('image',canvas.toDataURL('image/png')),logoQuery:await embed('text','a blue bird logo')};}finally{worker.terminate();}
 });
 expect(result.image).toHaveLength(512);expect(result.image.every(Number.isFinite)).toBe(true);
 expect(cosine(result.image,result.correct)).toBeGreaterThan(cosine(result.image,result.incorrect)+.05);
 const docs=[{id:'report',name:'Synthetic.pptx',kind:'pptx',createdAt:'2026-11-28',sections:[{id:'slide-1',text:'',title:'',visualIndex:{model:VISUAL_MODEL,items:[{vector:result.image}]}},{id:'slide-7',text:'',title:'',visualIndex:{model:VISUAL_MODEL,items:[{vector:result.logo,elementId:'bird-logo',bounds:{x:.8,y:0,w:.1,h:.1},colors:['blue']}]}}]}];
 const matches=rankVisualSections(docs,result.logoQuery,{query:'a blue bird logo in the top right corner'});expect(matches[0].section.id).toBe('slide-7');expect(matches[0].elementId).toBe('bird-logo');
 expect(matches[0].visualMatchPercentage).toBe(Math.round(100*cosine(result.logo,result.logoQuery)));
});
