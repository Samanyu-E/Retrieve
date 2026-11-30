import {isGeneralRecord} from '../lib/model.mjs';

export default function ContextSummary({record,section,dirty}){
  const scope=isGeneralRecord(record)?record.context?.scope:record.context?.population;
  return <>
    <h3>Review context</h3>
    <section className="context-box" aria-label="Review context">
      <span>SCOPE / APPLICABILITY</span><p>{scope?.trim()||'No scope added to this review.'}</p>
      <span>NOTES / EXCEPTIONS</span><p>{record.context?.footnotes?.trim()||'No notes added to this review.'}</p>
      <small>{dirty?'Unsaved changes':record.status==='approved'?'Approved review':'Needs review'}. Applied suggestions and edits appear here.</small>
    </section>
    <details className="source-text">
      <summary>Context detected on import</summary>
      <div className="context-box">
        <span>SCOPE / APPLICABILITY</span><p>{section.context?.scope||section.context?.population||'Not detected during import.'}</p>
        <span>NOTES / EXCEPTIONS</span><p>{section.context?.footnotes||'Not detected during import.'}</p>
      </div>
    </details>
  </>;
}
