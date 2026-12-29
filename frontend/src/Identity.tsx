import { useEffect, useRef, useState } from "react"
import { Fingerprint, LoaderCircle } from "lucide-react"
import { apiFetch } from "./api"

type Google = {
  initialize: (options: {client_id:string;nonce:string;callback:(result:{credential:string})=>void})=>void
  renderButton: (element:HTMLElement, options:Record<string,string>)=>void
}
declare global { interface Window { google?: { accounts:{id:Google} } } }

async function post(api:string, path:string, data:unknown) {
  const response=await apiFetch(api+"/auth/"+path,{
    method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)
  })
  const payload=await response.json()
  if(!response.ok)throw Error(payload.detail || "Please try again.")
  return payload
}

export function AlternativeLogin({api,done,fail,busy,setBusy,creating}:{
  api:string;done:(token:string)=>Promise<void>;fail:(message:string)=>void
  busy:boolean;setBusy:(busy:boolean)=>void;creating:boolean
}){
  const target=useRef<HTMLDivElement>(null)
  const [googleReady,setReady]=useState(false)
  const [attempt,retry]=useState(0)
  const onToken=useRef(done)
  useEffect(()=>{onToken.current=done},[done])
  useEffect(()=>{
    let live=true
    let submitted=false
    async function setup(){
      const res=await fetch(api+"/auth/options",{cache:"no-store"})
      if(!live)return
      if(!res.ok)throw Error()
      const {google,nonce}=await res.json()
      if(!google || !live)return
      if(!window.google){
        await new Promise<void>((resolve,reject)=>{
          const script=document.createElement("script")
          script.src="https://accounts.google.com/gsi/client"
          script.onload=()=>resolve()
          script.onerror=reject
          document.head.append(script)
        })
      }
      if(!live || !window.google || !target.current)return
      const id=window.google.accounts.id
      id.initialize({client_id:google,nonce,callback:async({credential})=>{
        if(!live || submitted)return
        submitted=true
        setBusy(true)
        fail("")
        try{await onToken.current((await post(api,"google",{credential})).token)}
        catch(e){
          if(!live)return
          fail(e instanceof Error?e.message:"Google sign-in failed.")
          // Even a rejected account may have consumed the one-time challenge.
          setReady(false)
          retry(previous=>previous+1)
        }
        finally{setBusy(false)}
      }})
      id.renderButton(target.current,{theme:"filled_black",size:"large",text:"continue_with",shape:"pill"})
      setReady(true)
    }
    void setup().catch(()=>{if(live)fail("Google is unavailable. Please use another sign-in method.")})
    return ()=>{live=false}
  },[api,fail,setBusy,attempt])
  async function login(){
    setBusy(true)
    fail("")
    try{
      const {startAuthentication}=await import("@simplewebauthn/browser")
      const optionsJSON=await post(api,"passkey/start",{})
      const credential=await startAuthentication({optionsJSON})
      await done((await post(api,"passkey/login",{credential,challenge:optionsJSON.challenge})).token)
    } catch(e){
      fail(e instanceof DOMException?"Passkey sign-in canceled. You can also use your password.":e instanceof Error?e.message:"Passkey unavailable.")
    } finally {setBusy(false)}
  }
  const passkey=!creating && !!window.PublicKeyCredential
  return <div className="auth-options">
    <div key={attempt} ref={target} inert={busy}/>
    {passkey&&<button type="button" disabled={busy} onClick={login}><Fingerprint size={19}/>Sign in with a passkey</button>}
    {(googleReady||passkey)&&<span>or use email</span>}
  </div>
}

export function PasskeySettings({api}:{api:string}){
  const [busy,setBusy]=useState(false)
  const [status,setStatus]=useState("")
  if(!window.PublicKeyCredential)return null
  async function enroll(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault()
    const form=e.currentTarget
    setBusy(true)
    setStatus("")
    try{
      const {startRegistration}=await import("@simplewebauthn/browser")
      const optionsJSON=await post(api,"passkey/enroll",{password:new FormData(form).get("password")})
      form.reset()
      const credential=await startRegistration({optionsJSON})
      await post(api,"passkey/save",{credential,challenge:optionsJSON.challenge})
      setStatus("Passkey saved. You can use it the next time you sign in.")
    }catch(e){setStatus(e instanceof DOMException?"Passkey setup canceled.":e instanceof Error?e.message:"Passkey setup failed.")}
    finally{setBusy(false)}
  }
  return <form onSubmit={enroll} className="auth-card passkey-settings">
    <h2><Fingerprint size={22}/> Passkey</h2>
    <p>For password accounts, set up your device to sign in with a face scan, fingerprint or PIN. Saving a new passkey replaces the previous one.</p>
    <label>Current password<input name="password" required type="password" autoComplete="current-password"/></label>
    <button className="primary-button" disabled={busy}>{busy&&<LoaderCircle className="spinning" size={16}/>}Set up passkey</button>
    <div role="status">{status}</div>
  </form>
}
