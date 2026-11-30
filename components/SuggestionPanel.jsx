"use client";
import {useEffect,useRef,useState} from 'react';
import {requestSuggestions} from '../lib/suggestions';
const LABELS={description:'Description (AI draft)',population:'Applicable population',footnotes:'Footnote (source quote)',category:'Category (adds a row with a missing value)',scope:'Scope / applicability',field:'Field (requires verification)'};
export default function SuggestionPanel({doc,section,elementId,reviewType,ocrText,busy,onApply}) {
  const [config,setConfig]=useState(null),[consent,setConsent]=useState(false),[includeOcr,setIncludeOcr]=useState(false);
  const [loading,setLoading]=useState(false),[result,setResult]=useState(null),[selected,setSelected]=useState([]),[error,setError]=useState(''),[notice,setNotice]=useState('');
  const requestRef=useRef(null);
  useEffect(()=>{const controller=new AbortController();fetch('/api/suggest-fields',{cache:'no-store',signal:controller.signal}).then(r=>{if(!r.ok)throw new Error();return r.json();}).then(setConfig).catch(e=>{if(e.name!=='AbortError')setConfig({available:false,message:'AI suggestions are temporarily unavailable.'});});return()=>{controller.abort();requestRef.current?.abort();};},[]);
  const allowed=config?.available&&(config.mode==='enabled'||doc.demo);
  async function suggest(){
    if(!consent||!allowed||loading||busy)return;
    const controller=new AbortController();requestRef.current=controller;setLoading(true);setError('');setNotice('');setResult(null);
    try{const response=await requestSuggestions({doc,section,elementId,reviewType},includeOcr?ocrText.slice(0,6000):'',{signal:controller.signal});if(controller.signal.aborted)return;setResult(response);setSelected(response.suggestions.map(s=>s.id));}
    catch(e){if(!controller.signal.aborted)setError(e.message);}
    finally{if(!controller.signal.aborted)setLoading(false);}
  }
  function apply(){const count=onApply(result,selected);setNotice(count?`${count} suggestions applied to empty fields or new rows. Review and save your changes.`:'Nothing changed. Existing fields and categories were preserved.');setSelected([]);}
  return <section className="ai-suggestions" aria-label="AI field suggestions" aria-busy={loading}>
    <div><h3>Suggest context fields with AI</h3><p>Suggest a description, reusable fields, and supporting context. Verify every draft against the original.</p></div>
    {!config?<p role="status">Checking AI availability...</p>:!allowed?<p className="notice">{config.mode==='sample'?'AI is being tested on sample sources. Private-document suggestions are not enabled yet.':config.message}</p>:<>
      <label className="ai-option"><input type="checkbox" checked={consent} disabled={loading} onChange={e=>setConsent(e.target.checked)}/><span>I can send this selected source text to Cloudflare for AI suggestions. <a href="https://developers.cloudflare.com/workers-ai/platform/data-usage/" target="_blank" rel="noreferrer">Data policy</a></span></label>
      {ocrText&&<label className="ai-option"><input type="checkbox" checked={includeOcr} disabled={loading} onChange={e=>setIncludeOcr(e.target.checked)}/><span>Include the OCR text below (unverified, first 6,000 characters).</span></label>}
    </>}
    <button className="button secondary" disabled={!allowed||!consent||loading||busy} onClick={suggest}>{loading?'Generating suggestions...':'Suggest context fields with AI'}</button>
    {loading&&<button className="text-button" onClick={()=>{requestRef.current?.abort();setLoading(false);setNotice('Stopped waiting. No fields were changed. A started request may still count toward the daily limit.');}}>Cancel suggestions</button>}
    {result&&<div className="ai-results">
      <p className="ai-source">{result.source.location} · {result.source.version}. Verify every suggestion against the original.</p>
      {result.truncated&&<p className="notice">Only the first 10,000 source characters were analyzed. Other context may be missing.</p>}
      {result.omitted>0&&<p className="notice">{result.omitted} unsupported suggestions were omitted because their source evidence could not be verified.</p>}
      {!result.suggestions.length?<p>No supported suggestions found. Continue editing manually.</p>:<>
        {result.suggestions.map(item=><div className="ai-suggestion" key={item.id}>
          <label className="ai-option"><input type="checkbox" aria-label={`Apply ${item.field}: ${item.value}`} checked={selected.includes(item.id)} onChange={e=>setSelected(ids=>e.target.checked?[...ids,item.id]:ids.filter(id=>id!==item.id))}/><span><strong>{item.method==='source_heading'?'Description (copied source heading)':item.method==='source_context'?'Notes (copied source context)':LABELS[item.field]}</strong><span className="ai-value">{item.label&&`${item.label}: `}{String(item.value)}{item.unit&&` ${item.unit}`}</span></span></label>
          <blockquote><small>{item.evidenceKind} · source evidence</small><p>{item.quote}</p></blockquote>
        </div>)}
        <button className="button secondary" disabled={busy||!selected.length} onClick={apply}>Apply selected suggestions</button>
        <p>Only empty context fields and new fields are added. Existing edits are preserved. Every added field requires review.</p>
      </>}
    </div>}
    {error&&<p className="error" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}
  </section>;
}
