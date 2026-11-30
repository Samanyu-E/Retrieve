import {reviewElementId} from '../lib/model.mjs';

export default function ResultReviewBadge({doc,section,elementId,statuses}){
  const key=JSON.stringify([doc.id,section.id,reviewElementId(section,elementId)]);
  const approved=statuses.get(key)==='approved';
  return <span className={`badge result-review-status ${approved?'green':'amber'}`} title="Review status for the content this result opens.">{approved?'Approved':'Needs review'}</span>;
}
