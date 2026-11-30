export const LIMITS = Object.freeze({ files: 25, bytes: 25 * 1024 * 1024, sections: 100, rows: 1000 });
export const SCHEMA_VERSION = "retrieve.record.v1";
export const GENERAL_SCHEMA_VERSION = "retrieve.record.v2";
export const VALUE_TYPES = Object.freeze(['text','number','date']);
export function isGeneralRecord(record){return record.context?.recordType==='general';}
export function reviewElementId(section,preferredId){return preferredId||section.elements?.find(e=>e.rows?.length)?.id||section.elements?.[0]?.id||'manual';}
export function isISODate(value){
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value)||value.startsWith('0000'))return false;
  const date=new Date(value+'T00:00:00Z');return !Number.isNaN(date.getTime())&&date.toISOString().slice(0,10)===value;
}
export function generalRows(rows,context={},resetReview=false){
  return rows.map(row=>({...row,valueType:row.valueType||(typeof row.value==='number'||row.value===null?'number':'text'),scope:row.scope??row.population??context.scope??context.population??'',needsReview:resetReview||Boolean(row.needsReview)}));
}

export function id() { return crypto.randomUUID(); }
export function normalize(text = "") {
  return String(text).normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9%]+/g, " ").trim();
}
const STOP = new Set("the a an about from of for in on and to with that this it was is me find show chart slide page table old".split(" "));
const ALIASES = { violet: "purple", lavender: "purple", lilac: "purple", percent: "percentage", skip: "avoid", skipping: "avoid", shoppers: "shopping", reasons: "why", barriers: "why" };
export function tokens(text) { return normalize(text).split(/\s+/).filter(x => x && !STOP.has(x)).map(x => ALIASES[x] || x); }

export function searchSections(documents, query = "", filters = {}) {
  const q = [...new Set(tokens(query))];
  const latest = new Map();
  for (const d of documents) {
    const key = d.family || d.name;
    if (!latest.has(key) || d.createdAt > latest.get(key).createdAt) latest.set(key, d);
  }
  return documents.flatMap(doc => {
    if (doc.sourceStatus === "removed") return [];
    if (filters.kind && filters.kind !== "all" && doc.kind !== filters.kind) return [];
    if (filters.source && filters.source !== "all" && doc.source !== filters.source) return [];
    if (filters.latest && latest.get(doc.family || doc.name)?.id !== doc.id) return [];
    return doc.sections.map(section => {
      const text = tokens([doc.name, doc.version, ...(doc.tags || []), section.title, section.text, section.context?.scope, section.context?.population, section.context?.footnotes, ...(section.visualTags || []), ...(section.elements || []).map(e => e.kind)].join(" "));
      const terms = new Set(text);
      const score = q.reduce((s, t) => s + (terms.has(t) ? 4 : text.some(w => w.startsWith(t) || t.startsWith(w)) && t.length > 3 ? 1 : 0), 0);
      // Query coverage, not a probability. Exact terms earn full credit;
      // the existing prefix match earns one quarter of that credit.
      const textMatchPercentage = q.length ? Math.round(100 * score / (4 * q.length)) : null;
      return { doc, section, score, matched: q.filter(t => terms.has(t)).length, textMatchPercentage };
    }).filter(r => !q.length || r.score > 0);
  }).sort((a, b) => b.score - a.score || b.doc.createdAt.localeCompare(a.doc.createdAt));
}

export function numberValue(input) {
  if (input === null || input === undefined || String(input).trim() === "") return null;
  const value = Number(String(input).replace(/,/g, "").replace(/%$/, "").trim());
  return Number.isFinite(value) ? value : null;
}

export function validateRecord(record) {
  const general=isGeneralRecord(record);
  const errors = [];
  if (!record.rows?.length) errors.push("Add at least one field.");
  const seen = new Set();
  for (const [i, row] of (record.rows || []).entries()) {
    const n = i + 1;
    if (!row.category?.trim()) errors.push(`Row ${n}: field name is missing.`);
    if(general){
      if(!VALUE_TYPES.includes(row.valueType))errors.push(`Row ${n}: choose text, number, or date.`);
      else if(row.valueType==='number'&&(typeof row.value!=='number'||!Number.isFinite(row.value)))errors.push(`Row ${n}: a readable numeric value is required.`);
      else if(row.valueType==='text'&&(typeof row.value!=='string'||!row.value.trim()))errors.push(`Row ${n}: text is missing.`);
      else if(row.valueType==='date'&&!isISODate(row.value))errors.push(`Row ${n}: use a valid date in YYYY-MM-DD format.`);
    }else{
      if (numberValue(row.value) === null) errors.push(`Row ${n}: a readable numeric value is required.`);
      if (!row.unit?.trim()) errors.push(`Row ${n}: unit is missing.`);
      if (!row.population?.trim()) errors.push(`Row ${n}: population is missing. Verify the source.`);
    }
    if ((!general||row.valueType==='number')&&/^(percent|percentage|%)$/i.test(row.unit) && (Number(row.value) < 0 || Number(row.value) > 100)) errors.push(`Row ${n}: percentage must be between 0 and 100.`);
    if (row.needsReview) errors.push(`Row ${n}: resolve its review flag.`);
    const key = [row.category,row.series||'',general?row.scope||record.context.scope||'':row.population].map(v=>String(v||'').trim().toLowerCase()).join('|');
    if (seen.has(key)) errors.push(`Row ${n}: duplicate field, series, and scope.`);
    seen.add(key);
  }
  return [...new Set(errors)];
}

export function reviseRecord(record, rows, context = record.context) {
  return { ...record, rows, context, status: "needs_review", revision: (record.revision || 0) + 1, approvedAt: null };
}

export function approvedPayload(record, doc, section) {
  const errors = validateRecord(record);
  if (record.status !== "approved" || errors.length) throw new Error("Only approved, complete records can be exported.");
  return {
    schema: isGeneralRecord(record)?GENERAL_SCHEMA_VERSION:SCHEMA_VERSION, id: record.id, status: "approved", revision: record.revision,
    approved_at: record.approvedAt,
    context: record.context,
    source: { document_id: doc.id, filename: doc.name, version: doc.version, fingerprint: doc.fingerprint || null, kind: doc.source, url: doc.sourceUrl || null, section_id: section.id, location: section.location, note: doc.demo ? "Synthetic demonstration data" : null },
    values: record.rows.map(r => isGeneralRecord(record)?{field:r.category,series:r.series||null,value:r.value,value_type:r.valueType,unit:r.unit||null,scope:r.scope||record.context.scope||null,date_range:r.dateRange||null,evidence:r.evidence||section.location}:{ category: r.category, series: r.series || null, value: numberValue(r.value), unit: r.unit, population: r.population, date_range: r.dateRange || null, evidence: r.evidence || section.location }),
  };
}

export function inferContext(text = "") {
  const lines = text.split(/\n/).map(x => x.trim()).filter(Boolean);
  const population = lines.find(x => /\bonly\b|^base\s*[:=]|^population\s*:|^sample\s*:/i.test(x)) || "";
  const footnotes = lines.filter(x => /^\*|^note\s*:|^base\s*[:=]|\bn\s*=\s*\d|\bonly\b/i.test(x)).join("\n");
  const dateRange = text.match(/\b(?:20\d{2})(?:\s*[–-]\s*20\d{2})?\b/)?.[0] || "";
  const scope=lines.find(x=>/^(scope|applies to|applicability|period|client|matter|project)\s*[:=]/i.test(x))||(/\b(respondents|shoppers|participants|sample|population|base|survey)\b/i.test(population)?population:'');
  return { population, scope, footnotes, dateRange };
}

export function defaultRows(element, section) {
  const context = section.context || inferContext(section.text);
  return (element?.rows || []).slice(0, LIMITS.rows).map(row => ({
    category: String(row.category || ""), series: String(row.series || ""), value: row.valueType==='text'||row.valueType==='date'?row.value:numberValue(row.value), ...(row.valueType?{valueType:row.valueType}:{}), unit: row.unit || "", population: row.population || context.population || "", dateRange: row.dateRange || context.dateRange || "", evidence: row.evidence || section.location,
    needsReview: Boolean(row.needsReview || numberValue(row.value) === null || !row.unit || !(row.population || context.population)),
  }));
}

export function applySourceChanges(existing, incoming, removedIds = []) {
  const removed = new Set(removedIds);
  const byKey = new Map(existing.filter(d => !removed.has(d.sourceItemId)).map(d => [d.fingerprint, d]));
  for (const d of incoming) byKey.set(d.fingerprint, d);
  return [...byKey.values()];
}

export function classifyColor(hex) {
  const h = hex?.replace("#", "");
  if (!/^[a-f0-9]{6}$/i.test(h || "")) return "";
  const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = max - min;
  if (delta < .1) return max > .8 ? "white" : max < .25 ? "black" : "gray";
  let hue = max === r ? ((g - b) / delta) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
  hue = (hue * 60 + 360) % 360;
  return hue < 20 || hue >= 345 ? "red" : hue < 50 ? "orange" : hue < 70 ? "yellow" : hue < 165 ? "green" : hue < 200 ? "teal" : hue < 260 ? "blue" : hue < 305 ? "purple" : "pink";
}
