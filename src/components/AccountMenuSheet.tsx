"use client";
import {useEffect,useState,type ReactNode} from "react";
import {createPortal} from "react-dom";
import {Icon} from "@/components/Icon";
export function AccountMenuSheet({open,onClose,children}:{open:boolean;onClose:()=>void;children:ReactNode}){
 const [mounted,setMounted]=useState(false),[mobile,setMobile]=useState(false);
 useEffect(()=>{setMounted(true);const media=window.matchMedia("(max-width:900px)");const update=()=>setMobile(media.matches);update();media.addEventListener("change",update);return()=>media.removeEventListener("change",update);},[]);
 useEffect(()=>{if(!open||!mobile)return;const old=document.body.style.overflow;document.body.style.overflow="hidden";const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape")onClose();};document.addEventListener("keydown",onKey);return()=>{document.body.style.overflow=old;document.removeEventListener("keydown",onKey);};},[open,mobile,onClose]);
 if(!mounted||!mobile||!open)return null;
 return createPortal(<div className="gb-account-sheet-root"><button className="gb-account-sheet-backdrop" aria-label="Tutup menu akun" onClick={onClose}/><section className="gb-account-sheet" role="dialog" aria-modal="true" aria-label="Menu akun"><div className="gb-account-sheet-handle"/><div className="gb-account-sheet-head"><span>MENU AKUN</span><button type="button" className="gb-account-sheet-close" onClick={onClose} aria-label="Tutup"><Icon name="x" size={17}/></button></div>{children}</section></div>,document.body);
}
