import Icon from "./Icon";
export function MiniChart({preview,title,compact=false}){
  const max=Math.max(...preview.values.filter(v=>v!==null),1);
  return <div className={`source-preview mini-chart ${compact?"compact":""}`}><h4>{title}</h4><div className="chart-population">RESEARCH INSIGHTS · SYNTHETIC EXAMPLE</div>{preview.categories.map((c,i)=><div className="chart-row" key={c}><span className="chart-label">{c}</span><div className="chart-bar-track"><i className="chart-bar" style={{width:`${Math.max((preview.values[i]??max*.23)/max*78,2)}%`,background:preview.color,opacity:preview.values[i]===null ? 0.38 : 1}}/><strong className="chart-value">{preview.values[i]===null?"?":preview.values[i]+"%"}</strong></div></div>)}<div className="chart-footnote">Base: see source population · Multiple responses permitted</div></div>;
}
export default function Preview({section,compact=false}){
  const p=section.preview;
  if(p?.type==="chart")return <MiniChart preview={p} title={section.title} compact={compact}/>;
  if(p?.type==="image")return <div className={`source-preview image-preview ${compact?"compact":""}`}><img src={p.url} alt={`${section.location}: ${section.title}`} loading="lazy"/></div>;
  if(p?.type==="table")return <div className="source-preview table-preview"><table className="preview-table"><tbody>{p.matrix.slice(0,compact?6:16).map((row,i)=><tr key={i}>{row.slice(0,compact?4:10).map((v,j)=>i===0?<th key={j}>{String(v)}</th>:<td key={j}>{String(v)}</td>)}</tr>)}</tbody></table></div>;
  return <div className="text-preview"><Icon name="file" size={30}/><h3>{section.title}</h3><p>{section.text.slice(0,compact?220:1200)}</p></div>;
}
