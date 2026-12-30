import {AlternativeLogin,PasskeySettings} from "./Identity";
import "./identity.css";
import {lazy,Suspense,useState,useEffect} from "react";
export type User={id:number;email:string;name:string;workspace:string;business_access?:boolean;external_sources?:boolean;role:"viewer"|"analyst"|"admin"};
import {Landing, LoginDialog} from "./Landing";
import {API,apiFetch} from "./api";
const key="datapilot-token"
const remembered="datapilot-remembered"
function restoreSession(){
 if(sessionStorage.getItem(key))return true
 try{
   const stored=JSON.parse(localStorage.getItem(remembered)??"null")
   if(stored?.expires>Date.now()&&typeof stored.token==="string"){
     sessionStorage.setItem(key,stored.token)
     return true
   }
   localStorage.removeItem(remembered)
 }catch{return false}
 return false
}
function forgetSession(){
 const old=sessionStorage.getItem(key)
 sessionStorage.removeItem(key)
 try{
   if(JSON.parse(localStorage.getItem(remembered)??"null")?.token===old)localStorage.removeItem(remembered)
 }catch{return}
}
export function AuthGate({api,children}:{api:string;children:(user:User,logout:()=>void,update:(u:User)=>void)=>React.ReactNode}){
 const [user,setUser]=useState<User|null>(null),[loading,setLoading]=useState(restoreSession),[signup,setSignup]=useState(false),[error,setError]=useState(""),[busy,setBusy]=useState(false);
 const [remember,setRemember]=useState(false)
 const [show,setShow]=useState(false);
 const [registration,setRegistration]=useState<boolean|null>(null);
 useEffect(()=>{
   const controller=new AbortController();
   const signal=controller.signal;
   // Wake the free service while visitors enter credentials. Only restore existing sessions.
   fetch(api+"/health",{signal}).then(async r=>{
     if (!r.ok) throw Error();
     const status=await r.json();
     setRegistration(status.signup_enabled !== false);
   }).catch(()=>{if(!signal.aborted)setRegistration(null)});
   if(sessionStorage.getItem("datapilot-token")){
     apiFetch(api+"/auth/me",{signal}).then(async r=>{
       if(r.ok)setUser(await r.json());
       else if(r.status===401)forgetSession();
       else throw Error();
     }).catch(()=>{if(!signal.aborted){setError("Backend unavailable. Please retry.");setShow(true)}})
       .finally(()=>{if(!signal.aborted)setLoading(false)});
   }
   return ()=>controller.abort();
 },[api]);
 async function finishLogin(token:string){
   if(token.startsWith("otp:")){
     const code=prompt("Enter a fresh 6-digit authenticator code. A recovery key will turn off two-step verification.")?.trim()
     if(!code)throw Error("Verification cancelled.")
     const response=await fetch(api+"/auth/second-factor",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({challenge:token.slice(4),code})})
     if(!response.ok)throw Error("Verification failed. Sign in again with a fresh code.")
     token=(await response.json()).token
   }
   const me=await fetch(api+"/auth/me",{headers:{Authorization:"Bearer "+token}})
   if(!me.ok)throw Error("Session unavailable. Try again.")
   const account=await me.json()
   sessionStorage.setItem("datapilot-token",token)
   try{
     if(remember)localStorage.setItem(remembered,JSON.stringify({token,expires:Date.now()+12*3600000}))
     else localStorage.removeItem(remembered)
   }catch{ /* Private browsing may restrict persistent storage. */ }
   setUser(account)
 }
 async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError("");const data=Object.fromEntries(new FormData(e.currentTarget));try{const r=await apiFetch(api+"/auth/"+(signup && registration!==false?"signup":"login"),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});const result=await r.json();if(!r.ok)throw Error(typeof result.detail==="string"?result.detail:"Check your details");await finishLogin(result.token)}catch(e){setError(e instanceof Error?e.message:"Request failed")}finally{setBusy(false)}}
 async function logout(){try{const r=await apiFetch(api+"/auth/logout",{method:"POST"});if(!r.ok&&r.status!==401)throw Error();}catch{alert("Server logout failed. Try again.");return;}forgetSession();setShow(false);setRemember(false);setUser(null)}
 if(loading)return <div className="auth-screen">Loading workspace…</div>;
 if(user)return children(user,()=>void logout(),setUser);
 const creating=signup && registration!==false;
 return <>
   <Landing closed={registration===false} open={create=>{setSignup(create);setError("");setShow(true)}}/>
   {show&&<LoginDialog close={()=>setShow(false)} busy={busy}>
     <form onSubmit={submit}>
       <h1 id="login-title">{creating?"Create your account":"Welcome back"}</h1>
       <p>{creating?"Start exploring your data with DataPilot AI.":"Sign in to your DataPilot AI workspace."}</p>
       <label style={{display:"flex",alignItems:"center",gap:8}}><input type="checkbox" style={{width:18,height:18}} checked={remember} onChange={e=>setRemember(e.target.checked)}/>Keep me signed in on this private device for up to 12 hours</label>
       <AlternativeLogin api={api} creating={creating} busy={busy} setBusy={setBusy} fail={setError} done={finishLogin}/>
       {creating&&<label>Name<input name="name" required maxLength={80} autoComplete="name"/></label>}
       <label>Email<input name="email" type="email" autoComplete="email" required/></label>
       <label>Password<input name="password" type="password" minLength={10} maxLength={128} required autoComplete={creating?"new-password":"current-password"} placeholder={creating?"At least 10 characters":""}/></label>
       {error&&<p role="alert">{error}</p>}
       <button className="dp-main" disabled={busy}>{busy?"Please wait…":creating?"Create account":"Sign in"}</button>
       {registration===false ? <p>Registration is closed. Sign in with an existing account.</p> :
        <button type="button" disabled={busy} className="dp-switch" onClick={()=>{setSignup(!signup);setError("")}}>{creating?"Already have an account? Sign in":"Create an account"}</button>}
       {registration===null&&<p role="status">Connecting to DataPilot AI… The first request may take a minute.</p>}
     </form>
   </LoginDialog>}
 </>
}
export function ProfileSettings({api,user,update}:{api:string;user:User;update:(u:User)=>void}){
 const [status,setStatus]=useState("");
 async function save(e:React.FormEvent<HTMLFormElement>){e.preventDefault();try{const r=await apiFetch(api+"/auth/profile",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.fromEntries(new FormData(e.currentTarget)))});if(!r.ok)throw Error();update(await r.json());setStatus("Saved")}catch{setStatus("Save failed")}}
 return <><form className="auth-card" onSubmit={save}><label>Name<input name="name" defaultValue={user.name} required maxLength={80}/></label><label>Workspace<input name="workspace" defaultValue={user.workspace} required maxLength={80}/></label><p>{user.email}</p><button className="primary-button">Save preferences</button><p role="status">{status}</p></form><PasskeySettings api={api}/></>
}

const Workspace = lazy(() => import('./App'));

export function App(){
  return (
    <AuthGate api={API}>
      {(user, logout, update) => (
        <Suspense fallback={<div className="auth-screen">Loading workspace…</div>}>
          <Workspace key={user.id} user={user} logout={logout} update={update} />
        </Suspense>
      )}
    </AuthGate>
  );
}
