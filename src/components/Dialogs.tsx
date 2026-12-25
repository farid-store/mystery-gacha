"use client";
import {createContext,useCallback,useContext,useEffect,useRef,useState,type FormEvent,type ReactNode} from "react";
type Options={title?:string;confirmLabel?:string;cancelLabel?:string;defaultValue?:string;placeholder?:string;inputType?:"text"|"number"|"password";required?:boolean;maxLength?:number};
type Request={id:number;kind:"alert"|"confirm"|"prompt";message:string;options:Options;resolve:(value:unknown)=>void};
type Api={alert:(message:string,options?:Options)=>Promise<void>;confirm:(message:string,options?:Options)=>Promise<boolean>;prompt:(message:string,options?:Options)=>Promise<string|null>};
const Context=createContext<Api|null>(null);let sequence=0;
export function useDialogs(){const api=useContext(Context);if(!api)throw new Error("useDialogs harus digunakan di dalam DialogsProvider.");return api;}
export function DialogsProvider({children}:{children:ReactNode}){
 const [active,setActive]=useState<Request|null>(null),[input,setInput]=useState(""),[inputError,setInputError]=useState("");
 const inputRef=useRef<HTMLInputElement>(null);
 const show=useCallback((kind:Request["kind"],message:string,options:Options={})=>new Promise<unknown>(resolve=>{setInput(options.defaultValue??"");setInputError("");setActive({id:++sequence,kind,message,options,resolve});}),[]);
 const alert=useCallback(async(message:string,options?:Options)=>{await show("alert",message,options);},[show]);
 const confirm=useCallback(async(message:string,options?:Options)=>Boolean(await show("confirm",message,options)),[show]);
 const prompt=useCallback(async(message:string,options?:Options)=>(await show("prompt",message,options)) as string|null,[show]);
 const finish=useCallback((value:unknown)=>{if(!active)return;active.resolve(value);setActive(null);setInputError("");},[active]);
 const cancel=()=>finish(active?.kind==="alert"?undefined:active?.kind==="confirm"?false:null);
 const submit=(event:FormEvent)=>{event.preventDefault();if(!active)return;if(active.kind==="prompt"&&active.options.required&&!input.trim()){setInputError("Bagian ini wajib diisi.");return;}finish(active.kind==="prompt"?input:active.kind==="confirm");};
 useEffect(()=>{if(active?.kind==="prompt")inputRef.current?.focus();},[active]);
 useEffect(()=>{if(!active)return;const onKey=(event:KeyboardEvent)=>{if(event.key==="Escape"){event.preventDefault();cancel();}};document.addEventListener("keydown",onKey);return()=>document.removeEventListener("keydown",onKey);},[active]);
 const api:Api={alert,confirm,prompt};
 return <Context.Provider value={api}>{children}{active&&<div className="gb-dialog-layer" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)cancel();}}><form className="gb-dialog" role="dialog" aria-modal="true" aria-labelledby="gb-dialog-title" onSubmit={submit}><div className="gb-dialog-kicker">GOLDEN BREAK CAPITAL</div><h2 id="gb-dialog-title">{active.options.title??(active.kind==="alert"?"Informasi":active.kind==="confirm"?"Konfirmasi tindakan":"Masukkan data")}</h2><p>{active.message}</p>{active.kind==="prompt"&&<><input ref={inputRef} className="gb-dialog-input" type={active.options.inputType??"text"} inputMode={active.options.inputType==="number"?"numeric":undefined} maxLength={active.options.maxLength} placeholder={active.options.placeholder} value={input} onChange={e=>{setInput(e.target.value);setInputError("");}}/><div className="gb-dialog-error" aria-live="polite">{inputError}</div></>}<div className="gb-dialog-actions">{active.kind!=="alert"&&<button type="button" className="btn btn-outline" onClick={cancel}>{active.options.cancelLabel??"Batal"}</button>}<button type="submit" className="btn btn-primary">{active.options.confirmLabel??(active.kind==="alert"?"Mengerti":active.kind==="confirm"?"Lanjutkan":"Simpan")}</button></div></form></div>}</Context.Provider>;
}
