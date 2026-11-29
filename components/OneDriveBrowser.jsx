"use client";
import {useEffect,useState} from 'react';
import Modal from './Modal';
import Icon from './Icon';
import {oneDriveRequest} from '../lib/onedrive';
export default function OneDriveBrowser({connection,onClose,onImport}){
 const [folder,setFolder]=useState({id:'root',name:'My OneDrive'}),[parents,setParents]=useState([]),[items,setItems]=useState([]),[cursor,setCursor]=useState(null),[selected,setSelected]=useState({}),[loading,setLoading]=useState(true),[importing,setImporting]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let active=true;setLoading(true);setError('');setItems([]);setCursor(null);
  oneDriveRequest('list',{accountId:connection.accountId,folderId:folder.id}).then(data=>{if(active){setItems(data.items);setCursor(data.cursor);}}).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[connection.accountId,folder.id]);
 async function more(){setLoading(true);setError('');try{const data=await oneDriveRequest('list',{accountId:connection.accountId,folderId:folder.id,cursor});setItems(old=>[...old,...data.items]);setCursor(data.cursor);}catch(e){setError(e.message);}finally{setLoading(false);}}
 function toggle(item){setSelected(old=>{const next={...old};if(next[item.id])delete next[item.id];else if(Object.keys(next).length<25)next[item.id]=item;return next;});}
 async function submit(){setImporting(true);setError('');try{await onImport(Object.values(selected));onClose();}catch(e){setError(e.message);setImporting(false);}}
 return <Modal title="Choose OneDrive files" onClose={importing?()=>{}:onClose}><div className="source-browser">
  <p>Select up to 25 PowerPoint, PDF, Excel, CSV, or image files. OneDrive pilot imports support files up to 4 MB. Word documents are not supported yet.</p>
  <div className="folder-heading">{parents.length>0&&<button className="text-button" disabled={loading||importing} onClick={()=>{setFolder(parents[parents.length-1]);setParents(old=>old.slice(0,-1));}}>Back</button>}<strong>{folder.name}</strong><span>{Object.keys(selected).length} selected</span></div>
  {error&&<p className="error" role="alert">{error}</p>}
  <div className="onedrive-file-list">{items.map(item=>item.folder?<button className="onedrive-folder" key={item.id} disabled={loading||importing} onClick={()=>{setParents(old=>[...old,folder]);setFolder(item);}}><Icon name="sources"/><span>{item.name}</span><Icon name="chevron" size={15}/></button>:<label className={`onedrive-file ${item.supported?'':'unavailable'}`} key={item.id}><input type="checkbox" checked={Boolean(selected[item.id])} disabled={!item.supported||importing||(!selected[item.id]&&Object.keys(selected).length>=25)} onChange={()=>toggle(item)}/><span>{item.name}<small>{item.supported?`${Math.ceil(item.size/1024)} KB`:'Unsupported format, shared shortcut, or over 4 MB'}</small></span></label>)}{!loading&&!items.length&&!error&&<p>This folder is empty.</p>}</div>
  {loading&&<p role="status">Loading OneDrive…</p>}{cursor&&<button className="button secondary" disabled={loading||importing} onClick={more}>Load more</button>}
  <button className="button primary full" disabled={loading||importing||!Object.keys(selected).length} onClick={submit}>{importing?'Importing…':`Import ${Object.keys(selected).length} selected files`}</button>
 </div></Modal>;
}
