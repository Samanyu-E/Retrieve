"use client";
import {useEffect,useState} from 'react';
import {googleConfigured,loadGoogleLibraries} from '../lib/google';
export default function GoogleDrivePanel({busy,onChoose,onReconnect}){
 const configured=googleConfigured(),[ready,setReady]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let cancelled=false;if(configured)loadGoogleLibraries().then(()=>{if(!cancelled)setReady(true);}).catch(e=>{if(!cancelled)setError(e.message);});return()=>{cancelled=true;};},[configured]);
 return <section className="source-panel" aria-label="Google Drive source"><div className="source-brand drive-logo" aria-hidden="true"><svg width="34" height="30" viewBox="0 0 34 30"><path fill="#0F9D58" d="M11 1h11L11 20H0z"/><path fill="#F4B400" d="m22 1 12 20h-11L11 1z"/><path fill="#4285F4" d="M0 20h34l-5 9H5z"/></svg></div><h2>Google Drive</h2><span className={`badge ${!configured?'neutral':ready&&!error?'green':'amber'}`}>{error?'Connection unavailable':!configured?'Coming soon':!ready?'Loading...':'Ready to connect'}</span>{error&&<p className="error" role="alert">{error}</p>}{configured&&<button className="text-button" disabled={busy||!ready} onClick={onReconnect}>Switch account</button>}<button className={`button ${configured&&ready&&!error?'primary':'secondary'}`} disabled={busy||!configured||!ready||Boolean(error)} onClick={onChoose}>Connect Google Drive</button></section>;
}
