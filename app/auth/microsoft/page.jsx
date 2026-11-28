"use client";
import {useEffect,useRef,useState} from "react";
import {finishMicrosoft} from "../../../lib/microsoft";
export default function MicrosoftCallback(){const started=useRef(false),[error,setError]=useState("");useEffect(()=>{if(started.current)return;started.current=true;finishMicrosoft().then(()=>location.replace("/?screen=sources")).catch(e=>setError(e.message));},[]);return <main className="auth-callback"><div className="logo-mark">r</div><h1>{error?"Microsoft connection needs attention":"Connecting Microsoft 365…"}</h1><p>{error||"Returning you to your research workspace."}</p>{error&&<a className="button primary" href="/?screen=sources">Back to Sources</a>}</main>;}
