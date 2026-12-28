import {useEffect,useState,useCallback} from "react";
import {apiFetch} from "./api";
import type {User} from "./Auth";
type Event={created_at:string;route:string;status:number;elapsed_ms:number};
type Member={id:number;name:string;email:string;role:string};
export function SecurityDashboard({api,user}:{api:string;user:User}){
 const [events,setEvents]=useState<Event[]>([]),[members,setMembers]=useState<Member[]>([]),[mode,setMode]=useState(""),[error,setError]=useState(""),[busy,setBusy]=useState(true);
 const load=useCallback(()=>{
   async function get(path:string){
     const r=await apiFetch(api+path);
     if(!r.ok) throw Error("Request failed: "+r.status);
     return r.json();
   }
   return Promise.all([get("/audit"),get("/security/status"),user.role==="admin"?get("/security/users"):[]])
     .then(([audit,status,users])=>{
       setError("");
       setEvents(audit);
       setMode(status.business_access);
       setMembers(users);
     })
     .catch(e=>setError(String(e)))
     .finally(()=>setBusy(false));
 },[api,user.role]);
 useEffect(()=>{void load()},[load,user.id]);
 async function change(id:number,role:string){if(!confirm("Change role and revoke this account's sessions?"))return;setBusy(true);try{const r=await apiFetch(api+"/security/users/"+id+"/role",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({role})});if(!r.ok)throw Error("Role change failed");await load()}catch(e){setError(String(e));setBusy(false)}}
 return <div className="page-content simple-page"><div className="eyebrow">ENTERPRISE CONTROLS</div><h1>Security &amp; Audit</h1><p className="page-subtitle">Account activity and access controls</p><div className="panel settings-card"><h2>Access policy</h2><p>Account role: <strong>{user.role}</strong></p><p>Business source: {mode||"Loading"}</p><p>Shared demo data is not tenant-isolated. Restricted mode reserves live business access for administrators.</p><button className="secondary-button" disabled={busy} onClick={()=>{setBusy(true);void load()}}>Refresh activity</button>{error&&<p role="alert">{error}</p>}</div>{user.role==="admin"&&<div className="panel settings-card"><h2>Account management</h2>{members.map(m=><div key={m.id} style={{display:"flex",gap:12,alignItems:"center",marginBottom:10}}><span style={{flex:1}}>{m.name} · {m.email}</span>{m.role==="admin"?<strong>Admin</strong>:<select aria-label={"Role for "+m.name} disabled={busy} value={m.role} onChange={e=>void change(m.id,e.target.value)}><option value="viewer">Viewer</option><option value="analyst">Analyst</option></select>}</div>)}</div>}<div className="panel settings-card"><h2>Recent activity ({events.length})</h2><p>Latest 100 recorded actions for your account. No SQL or prompt contents.</p><div style={{overflowX:"auto"}}><table style={{width:"100%",textAlign:"left",borderSpacing:"0 12px"}}><thead><tr><th>Time</th><th>Action</th><th>Status</th><th>Duration</th></tr></thead><tbody>{events.map((e,i)=><tr key={i}><td>{new Date(e.created_at).toLocaleString()}</td><td>{e.route}</td><td style={{color:e.status>=400?"#ef4444":"#22c55e"}}>{e.status}</td><td>{e.elapsed_ms} ms</td></tr>)}</tbody></table>{!events.length&&!busy&&<p>No recorded activity yet.</p>}</div></div></div>
}
