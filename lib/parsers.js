import {id,LIMITS,inferContext,classifyColor,numberValue,isISODate} from "./model.mjs";

const NS={a:"http://schemas.openxmlformats.org/drawingml/2006/main",p:"http://schemas.openxmlformats.org/presentationml/2006/main",c:"http://schemas.openxmlformats.org/drawingml/2006/chart",s:"http://schemas.openxmlformats.org/spreadsheetml/2006/main"};
function xml(text){if(/<!DOCTYPE|<!ENTITY/i.test(text))throw new Error("Unsupported XML declarations in document.");return new DOMParser().parseFromString(text,"application/xml");}
function nodes(root,name){if(!root)return [];const result=[],stack=Array.from(root.childNodes||[]).reverse();while(stack.length){const node=stack.pop();if(node.nodeType===1&&(node.localName||node.tagName||"").split(":").pop()===name)result.push(node);stack.push(...Array.from(node.childNodes||[]).reverse());}return result;}
function one(root,name){return nodes(root,name)[0];}
function content(root,name){return one(root,name)?.textContent||"";}
function text(root){return nodes(root,"t").map(t=>t.textContent).join(" ").trim();}
function paragraphs(root){return nodes(root,"p").map(p=>text(p)).filter(Boolean).join("\n");}
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
export function escapeXml(s){return esc(s);}
async function zipXml(zip,path){const f=zip.file(path);return f?xml(await f.async("string")):null;}
function resolvePath(base,target){const parts=base.split("/").slice(0,-1);for(const p of target.split("/")){if(p==="..")parts.pop();else if(p&&p!==".")parts.push(p);}return parts.join("/");}
function relationMap(root){if(!root)return new Map();return new Map(nodes(root,"Relationship").filter(n=>n.getAttribute("TargetMode")!=="External").map(n=>[n.getAttribute("Id"),n.getAttribute("Target")]));}
function pointList(root){return nodes(root,"pt").map(p=>({i:Number(p.getAttribute("idx")),v:content(p,"v")})).sort((a,b)=>a.i-b.i);}

export function chartData(root,location){
  const type=nodes(root,"barChart").length?"bar":nodes(root,"pieChart").length?"pie":nodes(root,"lineChart").length?"line":"chart";
  const rows=[];
  for(const [si,series]of nodes(root,"ser").entries()){
    const cats=pointList(one(series,"cat")||series),vals=pointList(one(series,"val")||one(series,"yVal")||series);
    const values=new Map(vals.map(p=>[p.i,p.v]));
    const format=content(one(series,"val")||series,"formatCode");
    const percent=/%/.test(format), name=content(one(series,"tx")||series,"v")||`Series ${si+1}`;
    for(const p of cats){let value=numberValue(values.get(p.i));if(percent&&value!==null)value=Math.round(value*1000000)/10000;
      rows.push({category:p.v,series:name,value,unit:percent?"percent":"",evidence:location,needsReview:value===null||!percent});}
  }
  const colors=nodes(root,"srgbClr").map(n=>n.getAttribute("val"));
  return {kind:"chart",chartType:type,title:text(one(root,"title")||root)||"Chart",rows,colors,visualTags:[type+" chart",...new Set(colors.map(classifyColor).filter(Boolean))]};
}

function tableData(table,location){
  const matrix=nodes(table,"tr").map(tr=>nodes(tr,"tc").map(tc=>text(tc)));
  return {kind:"table",title:"Table",matrix,rows:matrixToRows(matrix,location)};
}
export function matrixToRows(matrix,location){
  if(matrix.length<2)return [];
  const headers=matrix[0].map(x=>String(x||"")),rows=[];
  for(const row of matrix.slice(1)){
    if(!row[0])continue;
    for(let i=1;i<row.length;i++){
      const raw=String(row[i]??""),value=numberValue(raw);
      if(value===null&&!raw.trim())continue;
      rows.push({category:String(row[0]),series:headers[i]||`Column ${i+1}`,value:value===null?raw:value,valueType:value!==null?'number':isISODate(raw)?'date':'text',unit:value!==null&&(raw.includes("%")||/%|percent/i.test(headers[i]))?"percent":"",evidence:location,needsReview:true});
    }
  }
  return rows;
}
function shapeBounds(root){const xfrm=one(root,"xfrm");const off=xfrm&&one(xfrm,"off"),ext=xfrm&&one(xfrm,"ext");if(!off||!ext)return null;return {x:Number(off.getAttribute("x")),y:Number(off.getAttribute("y")),w:Number(ext.getAttribute("cx")),h:Number(ext.getAttribute("cy"))};}
function svgPreview(shapes,w,h){
  let out=`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="white"/>`;
  for(const s of shapes){const b=s.bounds;if(!b)continue;const scale=w/12192000;
    if(s.fill)out+=`<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" fill="#${esc(s.fill)}"/>`;
    if(s.image)out+=`<image x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" href="${s.image}" preserveAspectRatio="xMidYMid meet"/>`;
    if(s.chart){const rows=s.chart.rows.slice(0,8),max=Math.max(...rows.map(r=>Math.abs(r.value||0)),1),line=b.h/(rows.length+2);rows.forEach((r,i)=>{const y=b.y+line*(i+1);out+=`<text x="${b.x}" y="${y}" font-family="Arial" font-size="${Math.min(150000*scale,line*.35)}" fill="#333">${esc(r.category.slice(0,35))}</text><rect x="${b.x+b.w*.4}" y="${y-line*.36}" width="${(r.value||0)/max*b.w*.47}" height="${line*.4}" fill="#${esc(s.chart.colors[0]||"7754bd")}"/><text x="${b.x+b.w*.91}" y="${y}" font-family="Arial" font-size="${line*.3}">${esc(r.value??"?")}</text>`;});}
    if(s.text){const lines=s.text.split("\n").slice(0,18),size=Math.min(s.fontSize||180000*scale,b.h/Math.max(lines.length,1)*.8);lines.forEach((l,i)=>out+=`<text x="${b.x+40000}" y="${b.y+size*(i+1)*1.18}" font-size="${size}" font-family="Arial" fill="#${esc(s.color||"25243a")}">${esc(l.slice(0,160))}</text>`);}
  }
  out+="</svg>";return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(out);
}

async function parsePptx(bytes,progress){
  const {default:JSZip}=await import("jszip"),zip=await JSZip.loadAsync(bytes);
  const presentation=await zipXml(zip,"ppt/presentation.xml"),rels=relationMap(await zipXml(zip,"ppt/_rels/presentation.xml.rels"));
  const size=one(presentation,"sldSz"),w=Number(size?.getAttribute("cx"))||12192000,h=Number(size?.getAttribute("cy"))||6858000;
  const paths=nodes(presentation,"sldId").map(n=>resolvePath("ppt/presentation.xml",rels.get(n.getAttribute("r:id"))||""));
  if(paths.length>LIMITS.sections)throw new Error(`The pilot supports up to ${LIMITS.sections} slides per file.`);
  const sections=[];
  for(const [i,path]of paths.entries()){
    progress(`Reading slide ${i+1} of ${paths.length}`);
    const root=await zipXml(zip,path);if(!root)continue;
    const relationPath=path.replace(/([^/]+)$/,"_rels/$1.rels"),map=relationMap(await zipXml(zip,relationPath));
    const location=`Slide ${i+1}`,elements=[],shapes=[];
    for(const shape of nodes(root,"sp")){
      const tx=paragraphs(shape),props=one(shape,"spPr"),fill=props&&one(props,"solidFill"),color=fill&&one(fill,"srgbClr");
      const run=one(shape,"rPr");shapes.push({bounds:shapeBounds(shape),text:tx,fill:color?.getAttribute("val"),fontSize:run?.getAttribute("sz")?Number(run.getAttribute("sz"))*127:undefined});
    }
    for(const frame of nodes(root,"graphicFrame")){
      const ch=one(frame,"chart"),table=one(frame,"tbl");
      if(ch){const target=map.get(ch.getAttribute("r:id"));if(target){const chart=chartData(await zipXml(zip,resolvePath(path,target)),location);chart.id=id();elements.push(chart);shapes.push({bounds:shapeBounds(frame),chart});}}
      if(table){const t=tableData(table,location);t.id=id();elements.push(t);shapes.push({bounds:shapeBounds(frame),text:t.matrix.map(row=>row.join("   ")).join("\n")});}
    }
    for(const pic of nodes(root,"pic")){
      const embed=one(pic,"blip")?.getAttribute("r:embed"),target=map.get(embed);
      if(target){const f=zip.file(resolvePath(path,target));if(f){const ext=target.split(".").pop().toLowerCase();if(["png","jpg","jpeg","gif","webp"].includes(ext)){const image=`data:image/${ext==="jpg"?"jpeg":ext};base64,${await f.async("base64")}`,b=shapeBounds(pic);shapes.push({bounds:b,image});elements.push({id:id(),kind:"image",title:"Embedded image",image,rows:[],bounds:b?{x:b.x/w,y:b.y/h,w:b.w/w,h:b.h/h}:null});}}}
    }
    const txt=shapes.filter(s=>s.text).map(s=>s.text).join("\n"),context=inferContext(txt);
    const nativeTitle=nodes(root,"sp").find(s=>["title","ctrTitle"].includes(one(s,"ph")?.getAttribute("type")));
    const title=nativeTitle?text(nativeTitle):txt.split("\n").find(x=>x.length>3)||`Slide ${i+1}`;
    const tags=[...new Set([...elements.flatMap(e=>e.visualTags||[]),...nodes(root,"srgbClr").map(n=>classifyColor(n.getAttribute("val"))).filter(Boolean)])];
    sections.push({id:id(),number:i+1,title,text:[txt,...elements.map(e=>e.rows?.map(r=>`${r.category} ${r.value??"missing"} ${r.unit}`).join("\n"))].join("\n"),location,context,visualTags:tags,elements,preview:{type:"image",url:svgPreview(shapes,w,h),approximate:true}});
  }
  return sections;
}

export function parseCsv(input){
  const rows=[];let row=[],cell="",quoted=false;
  for(let i=0;i<input.length;i++){const c=input[i];if(c==='"'){if(quoted&&input[i+1]==='"'){cell+='"';i++;}else quoted=!quoted;}else if(c===","&&!quoted){row.push(cell);cell="";}else if((c==="\n"||c==="\r")&&!quoted){if(c==="\r"&&input[i+1]==="\n")i++;row.push(cell);if(row.some(x=>x.trim()))rows.push(row);row=[];cell="";}else cell+=c;}
  if(quoted)throw new Error("CSV has an unfinished quoted field.");row.push(cell);if(row.some(x=>x.trim()))rows.push(row);return rows;
}
function sheetSection(matrix,name,index){const limited=matrix.slice(0,1001);const location=`Sheet: ${name} · rows 1–${matrix.length}`;return {id:id(),number:index,title:name,text:limited.map(r=>r.join(" | ")).join("\n"),location,context:inferContext(limited.map(r=>r.join(" ")).join("\n")),visualTags:["table"],elements:[{id:id(),kind:"table",title:name,matrix:limited,rows:matrixToRows(limited,location)}],preview:{type:"table",matrix:limited.slice(0,16)},truncated:matrix.length>1001};}
async function parseXlsx(bytes,progress){
  const {default:JSZip}=await import("jszip"),zip=await JSZip.loadAsync(bytes),workbook=await zipXml(zip,"xl/workbook.xml"),map=relationMap(await zipXml(zip,"xl/_rels/workbook.xml.rels"));
  const strings=await zipXml(zip,"xl/sharedStrings.xml"),shared=strings?nodes(strings,"si").map(s=>text(s)):[];
  const styles=await zipXml(zip,"xl/styles.xml"),formats=new Map(styles?nodes(styles,"numFmt").map(n=>[n.getAttribute("numFmtId"),n.getAttribute("formatCode")]):[]);
  const xfs=styles?Array.from(one(styles,"cellXfs")?.children||[]):[];
  const sections=[];for(const [i,sheet]of nodes(workbook,"sheet").slice(0,100).entries()){
    progress(`Reading sheet ${i+1}`);const target=map.get(sheet.getAttribute("r:id"));if(!target)continue;const root=await zipXml(zip,target.startsWith("/")?target.slice(1):resolvePath("xl/workbook.xml",target));if(!root)continue;
    const matrix=[];for(const row of nodes(root,"row").slice(0,1001)){const cells=[];for(const cell of nodes(row,"c")){
      const letters=cell.getAttribute("r")?.match(/^[A-Z]+/)?.[0]||"A";let ci=0;for(const c of letters)ci=ci*26+c.charCodeAt(0)-64;if(ci>100)continue;
      const type=cell.getAttribute("t");let v=type==="s"?shared[Number(content(cell,"v"))]:type==="inlineStr"?text(cell):content(cell,"v");
      const fmtId=xfs[Number(cell.getAttribute("s")||0)]?.getAttribute("numFmtId"),format=formats.get(fmtId)||(["9","10"].includes(fmtId)?"0%":"");
      if(!type&&/%/.test(format)&&v!=="")v=`${Math.round(Number(v)*1000000)/10000}%`;
      cells[ci-1]=v??"";
    }if(cells.some(v=>v!==""))matrix.push(Array.from({length:cells.length},(_,j)=>cells[j]??""));}
    sections.push(sheetSection(matrix,sheet.getAttribute("name"),i+1));
  }return sections;
}
async function boundedWordXml(zip,path,limit=8*1024*1024){
  const file=zip.file(path);if(!file)return null;
  // Enforce the expanded byte limit while inflating, rather than trusting ZIP metadata.
  const bytes=await new Promise((resolve,reject)=>{
    const chunks=[];let size=0;const stream=file.internalStream('uint8array');
    stream.on('data',chunk=>{size+=chunk.length;if(size>limit){stream.pause();reject(new Error('Word XML exceeds the safe processing limit.'));return;}chunks.push(chunk);});
    stream.on('error',reject);stream.on('end',()=>{const result=new Uint8Array(size);let offset=0;for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length;}resolve(result);});stream.resume();
  });
  const root=xml(new TextDecoder().decode(bytes));if(nodes(root,'parsererror').length)throw new Error('Word document contains invalid XML.');return root;
}
const localName=node=>(node.localName||node.nodeName||'').split(':').pop();
function wordText(root){
  let result='';
  function visit(node){const name=localName(node);if(name==='del'||name==='instrText')return;if(name==='t'){result+=node.textContent;return;}if(name==='tab'){result+='\t';return;}if(name==='br'||name==='cr'){result+='\n';return;}for(const child of Array.from(node.childNodes||[]))visit(child);}
  visit(root);return result.trim();
}
async function parseDocx(bytes,progress){
  const {default:JSZip}=await import('jszip'),zip=await JSZip.loadAsync(bytes);
  progress('Reading Word text and tables');
  const root=await boundedWordXml(zip,'word/document.xml'),body=one(root,'body');if(!body)throw new Error('Word document has no readable body.');
  const footnotes=await boundedWordXml(zip,'word/footnotes.xml',2*1024*1024),endnotes=await boundedWordXml(zip,'word/endnotes.xml',2*1024*1024);
  const noteMap=new Map();for(const [kind,tree] of [['footnote',footnotes],['endnote',endnotes]])for(const note of nodes(tree,kind)){const key=note.getAttribute('w:id')??note.getAttribute('id');if(Number(key)>=0&&!['separator','continuationSeparator'].includes(note.getAttribute('w:type')||note.getAttribute('type')))noteMap.set(`${kind}:${key}`,nodes(note,'p').map(wordText).filter(Boolean).join('\n'));}
  const sections=[];let pending=[],paragraph=0,tableIndex=0,total=0;
  function make(text,location,elements,notes,preview){
    total+=text.length;if(total>250000||sections.length>=LIMITS.sections)throw new Error('Word pilot limit: 100 sections and 250,000 text characters.');
    const context=inferContext(text);context.footnotes=[context.footnotes,...new Set(notes)].filter(Boolean).join('\n');
    sections.push({id:id(),number:sections.length+1,title:text.split('\n').find(t=>t.trim())?.slice(0,120)||location,text,location,context,elements,visualTags:[],preview:{...preview,approximate:true}});
  }
  function notesFor(node){return ['footnote','endnote'].flatMap(kind=>nodes(node,`${kind}Reference`).filter(ref=>{for(let p=ref.parentNode;p&&p!==node;p=p.parentNode)if(localName(p)==='del')return false;return true;}).map(ref=>noteMap.get(`${kind}:${ref.getAttribute('w:id')??ref.getAttribute('id')}`)).filter(Boolean));}
  function flush(){if(!pending.length)return;const location=`Body paragraphs ${pending[0].number}-${pending.at(-1).number}`;make(pending.map(p=>p.text).join('\n'),location,[],pending.flatMap(p=>p.notes),{type:'text'});pending=[];}
  function blocks(parent){
    for(const child of Array.from(parent.children||[])){
      const name=localName(child);
      if(name==='p'){
        paragraph++;const text=wordText(child);if(!text)continue;
        if(pending.length>=20||pending.reduce((n,p)=>n+p.text.length,0)+text.length>5000)flush();
        pending.push({number:paragraph,text,notes:notesFor(child)});
      }else if(name==='tbl'){
        flush();tableIndex++;const trs=nodes(child,'tr');if(trs.length>1001)throw new Error('Word table exceeds 1,000 data rows.');
        const matrix=trs.map(tr=>Array.from(tr.children||[]).filter(c=>localName(c)==='tc').map(tc=>nodes(tc,'p').map(wordText).filter(Boolean).join('\n')));
        if(matrix.some(row=>row.length>100))throw new Error('Word table exceeds 100 columns.');
        const location=`Body table ${tableIndex}`;make(matrix.map(r=>r.join(' | ')).join('\n'),location,[{id:id(),kind:'table',title:`Table ${tableIndex}`,matrix,rows:matrixToRows(matrix,location).slice(0,LIMITS.rows)}],notesFor(child),{type:'table',matrix:matrix.slice(0,16)});paragraph+=nodes(child,'p').length;
      }else if(name!=='del'&&name!=='sectPr')blocks(child);
    }
  }
  blocks(body);flush();return sections;
}
async function parsePdf(bytes,progress,ocr=false){
  const pdfjs=await import("pdfjs-dist");pdfjs.GlobalWorkerOptions.workerSrc="/vendor/pdf.worker.min.mjs";
  // PDF.js owns and may transfer its input buffer. Keep the original bytes
  // available for the source fingerprint after parsing.
  const task=pdfjs.getDocument({data:new Uint8Array(bytes.slice(0)),isEvalSupported:false});
  const sections=[];
  try{const pdf=await task.promise;
  if(pdf.numPages>LIMITS.sections)throw new Error(`The pilot supports ${LIMITS.sections} PDF pages per file.`);
  for(let i=1;i<=pdf.numPages;i++){
    progress(`Reading page ${i} of ${pdf.numPages}`);const page=await pdf.getPage(i),tc=await page.getTextContent();
    let txt=tc.items.map(x=>x.str+(x.hasEOL?"\n":" ")).join("");const viewport=page.getViewport({scale:Math.min(1.2,1000/page.getViewport({scale:1}).width)}),canvas=document.createElement("canvas");canvas.width=viewport.width;canvas.height=viewport.height;
    await page.render({canvasContext:canvas.getContext("2d"),viewport,canvas}).promise;
    const image=canvas.toDataURL("image/jpeg",.72);let ocrUsed=false;
    if(txt.trim().length<20&&ocr){txt=await recognizeImage(image,progress);ocrUsed=true;}
    const location=`Page ${i}`,imageElement={id:id(),kind:"image",title:ocrUsed?"Scanned page · OCR":"Page content",image,rows:[]};
    sections.push({id:id(),number:i,title:txt.split("\n").find(t=>t.trim().length>4)?.trim().slice(0,120)||location,text:txt,location,context:inferContext(txt),visualTags:["report"],elements:[imageElement],preview:{type:"image",url:image},needsOcr:txt.trim().length<20,ocrUsed});
    page.cleanup();
  }}finally{await task.destroy();}return sections;
}
export async function recognizeImage(image,progress=()=>{}){
  progress("Loading local OCR · the language model may take a moment");
  const {createWorker}=await import("tesseract.js");const worker=await createWorker("eng",1,{workerPath:"/vendor/tesseract.worker.min.js",logger:m=>{if(m.status)progress(`${m.status}${m.progress?` · ${Math.round(m.progress*100)}%`:""}`);}});
  try{const {data}=await worker.recognize(image);return data.text;}finally{await worker.terminate();}
}
export async function fingerprint(bytes){const hash=await crypto.subtle.digest("SHA-256",bytes);return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");}
export async function parseFile(file,options={}){
  if(file.size>LIMITS.bytes)throw new Error("Use a file smaller than 25 MB for this pilot.");
  const ext=file.name.split(".").pop().toLowerCase(),progress=options.progress||(()=>{}),bytes=await file.arrayBuffer();let kind=ext,sections;
  if(ext==="pptx")sections=await parsePptx(bytes,progress);
  else if(ext==="docx")sections=await parseDocx(bytes,progress);
  else if(ext==="xlsx")sections=await parseXlsx(bytes,progress);
  else if(ext==="csv")sections=[sheetSection(parseCsv(new TextDecoder().decode(bytes)),file.name,1)];
  else if(ext==="pdf")sections=await parsePdf(bytes,progress,options.ocr);
  else if(["png","jpg","jpeg","webp"].includes(ext)){
    kind="image";const image=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(file);});
    const txt=options.ocr?await recognizeImage(image,progress):"";sections=[{id:id(),number:1,title:file.name,text:txt,location:"Image 1",context:inferContext(txt),visualTags:["image"],elements:[{id:id(),kind:"image",title:"Image",image,rows:[]}],preview:{type:"image",url:image},needsOcr:!txt,ocrUsed:Boolean(txt)}];
  }else throw new Error("Supported files: DOCX, PPTX, PDF, XLSX, CSV, PNG, JPG, and WEBP.");
  if(!sections?.length)throw new Error("No readable sections were found in this file.");
  const family=file.name.replace(/\.[^.]+$/,"").replace(/(?:[ _-]+(?:draft|final|v|version)[ _-]*\d*)$/i,"");
  return {id:id(),name:file.name,family,version:options.version||"Uploaded version",kind,source:options.source||"upload",sourceUrl:options.sourceUrl||"",sourceItemId:options.sourceItemId||null,sourceEtag:options.sourceEtag||null,fingerprint:await fingerprint(bytes),fileSize:file.size,createdAt:new Date().toISOString(),tags:options.tags||[],sections};
}

export async function createExcel(payload){
  const {default:JSZip}=await import("jszip"),zip=new JSZip();
  const general=payload.schema==="retrieve.record.v2";
  const headings=[general?"Field":"Category","Series","Value","Unit",general?"Scope":"Population","Date range","Filename","Version","Location",general?"Notes / exceptions":"Footnotes","Source URL","Status","Approved at","Record ID","Fingerprint","Description","AI suggestion evidence",...(general?["Value type"]:[])];
  const rows=[headings,...payload.values.map(r=>[general?r.field:r.category,r.series||"",r.value,r.unit,general?r.scope:r.population,r.date_range||"",payload.source.filename,payload.source.version,r.evidence,payload.context?.footnotes||"",payload.source.url||"",payload.status,payload.approved_at,payload.id,payload.source.fingerprint||"",payload.context?.description||"",payload.context?.aiSuggestions?JSON.stringify(payload.context.aiSuggestions):"",...(general?[r.value_type]:[])])];
  const col=i=>{let s="";for(i++;i;i=Math.floor((i-1)/26))s=String.fromCharCode(65+(i-1)%26)+s;return s;};
  const sheet=`<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="${NS.s}"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols><col min="1" max="${headings.length}" width="26" customWidth="1"/></cols><sheetData>${rows.map((row,i)=>`<row r="${i+1}">${row.map((v,j)=>typeof v==="number"?`<c r="${col(j)}${i+1}"><v>${v}</v></c>`:`<c r="${col(j)}${i+1}" t="inlineStr"><is><t xml:space="preserve">${esc(v)}</t></is></c>`).join("")}</row>`).join("")}</sheetData><autoFilter ref="A1:${col(headings.length-1)}${rows.length}"/></worksheet>`;
  zip.file("[Content_Types].xml",'<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>');
  zip.file("_rels/.rels",'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  zip.file("xl/workbook.xml",`<?xml version="1.0"?><workbook xmlns="${NS.s}" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Approved data" sheetId="1" r:id="rId1"/></sheets></workbook>`);
  zip.file("xl/_rels/workbook.xml.rels",'<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
  zip.file("xl/worksheets/sheet1.xml",sheet);zip.file("retrieve-provenance.json",JSON.stringify(payload,null,2));return zip.generateAsync({type:"uint8array"});
}
export function download(data,name,type="application/json"){
  const blob=data instanceof Blob?data:new Blob([data],{type}),url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}

