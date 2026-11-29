// Pinned browser runtime and weights. Document images are processed in this worker,
// never sent to Hugging Face or an inference API.
const MODEL='Xenova/clip-vit-base-patch32';
const REVISION='6b7c523703ae26e39be4b03774966f8571c7f523';
let library,vision,text,processor,tokenizer,queue=Promise.resolve();
async function runtime(){
 if(!library)library=import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/transformers.web.min.js').then(m=>{
  m.env.allowLocalModels=false;
  m.env.backends.onnx.wasm.numThreads=1;
  m.env.backends.onnx.wasm.wasmPaths='https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/';
  return m;
 }).catch(e=>{library=null;throw e;});
 return library;
}
function normalize(values){let norm=0;for(const x of values)norm+=x*x;norm=Math.sqrt(norm);if(!norm)throw new Error('The visual model returned an empty vector.');return Array.from(values,x=>Math.round(x/norm*1e6)/1e6);}
async function execute({id,kind,value}){
 try{
  const m=await runtime(),options={revision:REVISION,dtype:'q8',device:'wasm',progress_callback:p=>{if(p.status==='progress')self.postMessage({id,progress:`Downloading visual model · ${Math.round(p.progress||0)}%`});}};
  let vector;
  if(kind==='image'){
   if(typeof value!=='string'||!/^data:image\/(png|jpeg|webp);base64,/.test(value))throw new Error('Only local raster images can be visually indexed.');
   if(!vision)vision=Promise.all([m.AutoProcessor.from_pretrained(MODEL,{revision:REVISION}),m.CLIPVisionModelWithProjection.from_pretrained(MODEL,options)]).catch(e=>{vision=null;throw e;});
   const [p,model]=await vision;processor=p;
   const image=await m.RawImage.read(value),inputs=await processor(image),output=await model(inputs);vector=normalize(output.image_embeds.data);
  }else if(kind==='text'){
   if(typeof value!=='string'||!value.trim())throw new Error('Describe an image first.');
   if(!text)text=Promise.all([m.AutoTokenizer.from_pretrained(MODEL,{revision:REVISION}),m.CLIPTextModelWithProjection.from_pretrained(MODEL,options)]).catch(e=>{text=null;throw e;});
   const [t,model]=await text;tokenizer=t;
   const output=await model(tokenizer(value.slice(0,500),{padding:true,truncation:true}));vector=normalize(output.text_embeds.data);
  }else throw new Error('Unknown visual operation.');
  self.postMessage({id,vector});
 }catch(error){self.postMessage({id,error:'Visual model could not run. Check your connection, allow model downloads, and try a desktop browser.',detail:String(error?.message||error?.name||'Unknown').replace(/data:[^\s]+/g,'[local image omitted]').slice(0,800)});}
}
self.onmessage=event=>{queue=queue.then(()=>execute(event.data));};
