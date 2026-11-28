"use client";
import {useEffect,useState} from 'react';
import Icon from './Icon';
import {googleConfigured,loadGoogleLibraries} from '../lib/google';
export default function GoogleDrivePanel({busy,onChoose,onReconnect}){
 const configured=googleConfigured(),[ready,setReady]=useState(false),[error,setError]=useState('');
 useEffect(()=>{let cancelled=false;if(configured)loadGoogleLibraries().then(()=>{if(!cancelled)setReady(true);}).catch(e=>{if(!cancelled)setError(e.message);});return()=>{cancelled=true;};},[configured]);
 return <section className="source-panel"><div className="drive-logo" aria-hidden="true"><svg width="34" height="30" viewBox="0 0 34 30"><path fill="#0F9D58" d="M11 1h11L11 20H0z"/><path fill="#F4B400" d="m22 1 12 20h-11L11 1z"/><path fill="#4285F4" d="M0 20h34l-5 9H5z"/></svg></div><h2>Google Drive</h2><p>Choose specific files from your personal Google Drive. Import private snapshots and refresh them when you need the latest version.</p><span className={`badge ${configured?'green':'amber'}`}>{configured?'Selected-file access':'Google setup needed'}</span><button className="button primary" disabled={busy||!configured||!ready} onClick={onChoose}><Icon name="link" size={16}/>{configured&&!ready&&!error?'Loading Google…':'Choose from Google Drive'}</button>{configured&&<button className="text-button" disabled={busy||!ready} onClick={onReconnect}>Switch Google account</button>}{error&&<p className="error" role="alert">{error}</p>}<small>{configured?'Supports Google Slides, Sheets, Docs, and supported uploaded files. Refresh runs while this page is open.':'Requires a Google Cloud project, OAuth web client ID, Picker API key, and project number. No Microsoft tenant is involved.'}</small></section>;
}
