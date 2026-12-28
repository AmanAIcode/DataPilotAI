import {lazy,Suspense,useState,useEffect} from "react";
export type User={id:number;email:string;name:string;workspace:string;business_access?:boolean;external_sources?:boolean;role:"viewer"|"analyst"|"admin"};
import {API,apiFetch} from "./api";
export function AuthGate({api,children}:{api:string;children:(user:User,logout:()=>void,update:(u:User)=>void)=>React.ReactNode}){
 const [user,setUser]=useState<User|null>(null),[loading,setLoading]=useState(()=>!!sessionStorage.getItem("datapilot-token")),[signup,setSignup]=useState(false),[error,setError]=useState(""),[busy,setBusy]=useState(false);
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
       else if(r.status===401)sessionStorage.removeItem("datapilot-token");
       else throw Error();
     }).catch(()=>{if(!signal.aborted)setError("Backend unavailable. Please retry.")})
       .finally(()=>{if(!signal.aborted)setLoading(false)});
   }
   return ()=>controller.abort();
 },[api]);
 async function submit(e:React.FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError("");const data=Object.fromEntries(new FormData(e.currentTarget));try{const r=await apiFetch(api+"/auth/"+(signup?"signup":"login"),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});const result=await r.json();if(!r.ok)throw Error(typeof result.detail==="string"?result.detail:"Check your details");sessionStorage.setItem("datapilot-token",result.token);const me=await apiFetch(api+"/auth/me");if(!me.ok)throw Error("Session unavailable");setUser(await me.json());}catch(e){setError(e instanceof Error?e.message:"Request failed")}finally{setBusy(false)}}
 async function logout(){try{const r=await apiFetch(api+"/auth/logout",{method:"POST"});if(!r.ok&&r.status!==401)throw Error();}catch{alert("Server logout failed. Try again.");return;}sessionStorage.removeItem("datapilot-token");setUser(null)}
 if(loading)return <div className="auth-screen">Loading workspace…</div>;
 if(user)return children(user,()=>void logout(),setUser);
 return <div className="auth-screen"><form className="auth-card" onSubmit={submit}><h1>DataPilot AI</h1><h2>{signup?"Create your account":"Welcome back"}</h2>{signup&&<label>Name<input name="name" required maxLength={80}/></label>}<label>Email<input name="email" type="email" required/></label><label>Password<input name="password" type="password" minLength={10} maxLength={128} required autoComplete={signup?"new-password":"current-password"}/></label>{error&&<p role="alert">{error}</p>}<button className="primary-button" disabled={busy}>{busy?"Please wait…":signup?"Create account":"Sign in"}</button>{registration===false ? <p>Registration is closed. Sign in with an existing account.</p> : registration===null ? <p role="status">Connecting to DataPilot AI… The first request may take a minute.</p> : <button type="button" className="secondary-button" onClick={()=>setSignup(v=>!v)}>{signup?"Already have an account? Sign in":"Create an account"}</button>}</form></div>
}
export function ProfileSettings({api,user,update}:{api:string;user:User;update:(u:User)=>void}){
 const [status,setStatus]=useState("");
 async function save(e:React.FormEvent<HTMLFormElement>){e.preventDefault();try{const r=await apiFetch(api+"/auth/profile",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(Object.fromEntries(new FormData(e.currentTarget)))});if(!r.ok)throw Error();update(await r.json());setStatus("Saved")}catch{setStatus("Save failed")}}
 return <form className="auth-card" onSubmit={save}><label>Name<input name="name" defaultValue={user.name} required maxLength={80}/></label><label>Workspace<input name="workspace" defaultValue={user.workspace} required maxLength={80}/></label><p>{user.email}</p><button className="primary-button">Save preferences</button><p role="status">{status}</p></form>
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
