"use client";
import {useEffect,useRef} from "react";
import Icon from "./Icon";
export default function Modal({title,onClose,children,wide=false}){
  const ref=useRef(null);
  useEffect(()=>{const previous=document.activeElement,element=ref.current;const nodes=()=>Array.from(element.querySelectorAll('button,a[href],input,select,textarea,[tabindex="0"]')).filter(n=>!n.disabled);nodes()[0]?.focus();const key=e=>{if(e.key==="Escape")onClose();if(e.key==="Tab"){const list=nodes();if(!list.length)return;const first=list[0],last=list[list.length-1];if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}}};element.addEventListener("keydown",key);const overflow=document.body.style.overflow;document.body.style.overflow="hidden";return()=>{element.removeEventListener("keydown",key);document.body.style.overflow=overflow;previous?.focus?.();};},[onClose]);
  return <div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget)onClose();}}><section ref={ref} className={`modal ${wide?"wide":""}`} role="dialog" aria-modal="true" aria-label={title}><div className="modal-header"><h2>{title}</h2><button className="icon-button" aria-label="Close dialog" onClick={onClose}><Icon name="close"/></button></div>{children}</section></div>;
}
