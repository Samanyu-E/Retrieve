// Shared validation and merge rules. No provider credentials belong in this file.
export const SUGGESTION_MODEL = '@cf/meta/llama-3.3-70b-instruct-fp8-fast';
export const SOURCE_LIMIT = 10000;

export function suggestionSource(section, elementId, ocrText = '') {
  const element = section.elements?.find(item => item.id === elementId);
  const input = [
    ['Heading', section.title], ['Selection', element?.title],
    ['Source text', section.text], ['Population', section.context?.population],
    ['Footnotes', section.context?.footnotes],
    ...((element?.rows || []).slice(0, 100).map(row => ['Native row', JSON.stringify({category:row.category,series:row.series,value:row.value,unit:row.unit,population:row.population})])),
    ['Scope', section.context?.scope], ['OCR (unverified)', ocrText],
  ];
  let remaining = SOURCE_LIMIT, truncated = false;
  const blocks = [];
  for (const [kind, raw] of input) {
    const value = typeof raw === 'string' ? raw.trim() : '';
    if (!value) continue;
    if (!remaining) { truncated = true; continue; }
    const text = value.slice(0, remaining);
    if (text.length < value.length) truncated = true;
    blocks.push({id:`s${blocks.length}`,kind,text}); remaining -= text.length;
  }
  return {blocks,truncated};
}

export const SUGGESTION_SCHEMA = {
  type:'object',additionalProperties:false,
  properties:Object.fromEntries(['description','population','footnotes','category'].map(field => [field,{
    type:'array',maxItems:field==='category'?20:field==='footnotes'?8:1,
    items:{type:'object',additionalProperties:false,properties:{value:{type:'string'},evidenceId:{type:'string'},quote:{type:'string'}},required:['value','evidenceId','quote']},
  }])),required:['description','population','footnotes','category'],
};

export function validateSuggestions(output, source) {
  if (!output || typeof output !== 'object' || Array.isArray(output)) throw new Error('AI returned an invalid suggestion format. No fields were changed.');
  const suggestions = []; let omitted = 0;
  for (const field of ['description','population','footnotes','category']) {
    if (!Array.isArray(output[field])) throw new Error('AI returned an invalid suggestion format. No fields were changed.');
    const limit = field==='category'?20:field==='footnotes'?8:1;
    for (const item of output[field].slice(0,limit)) {
      const block = source.blocks.find(b => b.id === item?.evidenceId);
      const value = typeof item?.value === 'string' ? item.value.trim() : '';
      const quote = typeof item?.quote === 'string' ? item.quote.trim() : '';
      // A model citation is accepted only when its exact quote exists in the sent source.
      // Descriptions may paraphrase; categorical/context fields must be literal evidence.
      if (!block || !value || value.length>1000 || quote.length<3 || quote.length>1500 || !block.text.includes(quote) || (field!=='description'&&!quote.includes(value))) { omitted++; continue; }
      if (suggestions.some(s => s.field===field && s.value.toLowerCase()===value.toLowerCase())) continue;
      suggestions.push({id:`suggestion-${suggestions.length}`,field,value,quote,evidenceKind:block.kind});
    }
    omitted += Math.max(0,output[field].length-limit);
  }
  return {suggestions,omitted};
}

export function withSourceFallbacks(checked,source) {
  const footnotes=source.blocks.find(block=>block.kind==='Footnotes')?.text;
  if(footnotes&&footnotes.length>=3&&footnotes.length<=1000){
    // Known native notes are copied in full instead of being reconstructed by AI.
    checked={...checked,suggestions:[...checked.suggestions.filter(s=>s.field!=='footnotes'),{id:'suggestion-source-footnotes',field:'footnotes',value:footnotes,quote:footnotes,evidenceKind:'Footnotes',method:'source_context'}]};
  }
  if(checked.suggestions.some(s=>s.field==='description'))return checked;
  const heading=source.blocks.find(block=>block.kind==='Heading')?.text;
  // Copy a meaningful heading rather than pressure an abstaining model to invent
  // a summary. Generic headings and filenames are not descriptions.
  if(!heading||heading.length<12||heading.length>300||!/[a-z]+\s+[a-z]+/i.test(heading)||/\.(pdf|pptx?|xlsx?|csv|docx|png|jpe?g|webp)$/i.test(heading)||/^(synthetic sample|selected source|untitled|chart\s*\d*|table\s*\d*)$/i.test(heading))return checked;
  return {...checked,suggestions:[...checked.suggestions,{id:'suggestion-heading',field:'description',value:heading,quote:heading,evidenceKind:'Heading',method:'source_heading'}]};
}

export function applySuggestions(record, response, selectedIds) {
  const selected = response.suggestions.filter(s => selectedIds.includes(s.id));
  const next = structuredClone(record), applied = [];
  next.context ||= {}; next.rows ||= [];
  for (const field of ['description','population','footnotes']) {
    if (String(next.context[field] || '').trim()) continue;
    const matches = selected.filter(s => s.field===field);
    if (!matches.length) continue;
    next.context[field] = matches.map(s => s.value).join('\n'); applied.push(...matches);
    if (field==='population') next.rows = next.rows.map(row => row.population?.trim()?row:{...row,population:next.context.population,needsReview:true});
  }
  for (const item of selected.filter(s => s.field==='category')) {
    if (next.rows.length>=1000 || next.rows.some(row => row.category?.trim().toLowerCase()===item.value.toLowerCase())) continue;
    next.rows.push({category:item.value,series:'',value:null,unit:'',population:next.context.population||'',needsReview:true,evidence:response.source.location});
    applied.push(item);
  }
  if (!applied.length) return {record,applied:0};
  next.context.aiSuggestions = {
    provider:'Cloudflare Workers AI',model:response.model,source:response.source,
    generatedAt:response.generatedAt,
    fields:[...(next.context.aiSuggestions?.fields || []),...applied.map(({field,value,quote,evidenceKind,method})=>({field,value,quote,evidenceKind,method:method||'model'}))].slice(-100),
  };
  next.status='needs_review'; next.approvedAt=null;
  return {record:next,applied:applied.length};
}
