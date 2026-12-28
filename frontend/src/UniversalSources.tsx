import {useState,useEffect,useCallback} from "react";
import "./sources.css";
import {CloudUpload, Database, FolderOpen, ArrowUpRight, ShieldCheck, Sparkles} from "lucide-react";
import {apiFetch} from "./api";
type Source={id:string;name:string};
export function UniversalSources({api,onOpen,business,external}:{api:string;business:boolean;external:boolean;onOpen:(source:string)=>void}){
 const [choice,setChoice]=useState<"postgres"|"file"|"saved">("file");
 const [drag,setDrag]=useState(false);
 const [sources,setSources]=useState<Source[]>([]),[files,setFiles]=useState<Source[]>([]),[selected,setSelected]=useState(""),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
 const call=useCallback(async (path:string,init?:RequestInit)=>{const r=await apiFetch(api+path,init);const p=await r.json();if(!r.ok)throw Error(typeof p.detail==="string"?p.detail:"Request failed");return p},[api]);
 const refresh=useCallback(()=>Promise.allSettled([call("/sources/list"),call("/intelligence/datasets"),call("/sources/documents")]).then(results=>{if(results[0].status==="fulfilled")setSources(results[0].value);setFiles(results.slice(1).flatMap((x,i)=>x.status==="fulfilled"?(x.value as Source[]).filter(s=>s.id!=="demo").map(s=>({...s,id:(i===0?"file:":"document:")+s.id})):[]));const errors=results.flatMap((x,i)=>x.status==="rejected"?[["PostgreSQL","Datasets","PDF"][i]+": "+String(x.reason)]:[]);if(errors.length)setStatus(errors.join("; "))}),[call]);
 useEffect(()=>{refresh().catch(e=>setStatus(String(e)))},[refresh]);
 async function run(fn:()=>Promise<void>){setBusy(true);setStatus("");try{await fn()}catch(e){setStatus(String(e))}finally{setBusy(false)}}
 const post=(data:unknown)=>({method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
 function upload(file:File){
   if(busy)return
   if(!/\.(csv|xlsx|pdf)$/i.test(file.name)){setStatus("Choose a CSV, XLSX or PDF file.");return}
   if(file.size>5*1024*1024){setStatus("Choose a file up to 5 MB.");return}
   void run(async()=>{
     const form=new FormData()
     form.append("file",file)
     const pdf=file.name.toLowerCase().endsWith(".pdf")
     const p=await call(pdf?"/sources/documents":"/intelligence/upload",{method:"POST",body:form})
     await refresh()
     const id=(pdf?"document:":"file:")+p.id
     setSelected(id)
     setStatus("Uploaded successfully")
     onOpen(id)
   })
 }
 return <div className="universal-sources studio">
    <div className="eyebrow"><Sparkles size={15}/> DATA WORKSPACE</div>
    <h2>Welcome to DataPilot AI</h2>
    <p>Choose a source to start asking questions about your data.</p>
    <div className="source-start-options">
      <button aria-pressed={choice==="file"} disabled={busy} onClick={()=>setChoice("file")}><CloudUpload/>Upload file</button>
      <button aria-pressed={choice==="saved"} disabled={busy} onClick={()=>setChoice("saved")}><FolderOpen/>Saved data</button>
      {external&&<button aria-pressed={choice==="postgres"} disabled={busy} onClick={()=>setChoice("postgres")}><Database/>PostgreSQL</button>}
      {business&&<button disabled={busy} onClick={()=>onOpen("demo")}>Explore sample data<ArrowUpRight/></button>}
    </div>
    {choice==="file"&&<label className="file-drop" data-over={drag}
      onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)}
      onDrop={e=>{e.preventDefault();setDrag(false);const files=e.dataTransfer.files;if(files.length===1)upload(files[0]);else setStatus("Drop one file at a time.")}}>
      <CloudUpload size={34}/>
      <strong>Drop a file here or <span>browse files</span></strong>
      <small>CSV, XLSX or PDF · 5 MB maximum</small>
      <input aria-label="Upload CSV, XLSX or PDF" type="file" accept=".csv,.xlsx,.pdf" disabled={busy} onChange={e=>{const file=e.target.files?.[0];if(file)upload(file);e.target.value=""}}/>
    </label>}
    {choice==="postgres"&&<form autoComplete="off" onSubmit={e=>{e.preventDefault();const form=e.currentTarget;const data=Object.fromEntries(new FormData(form));const action=(e.nativeEvent as SubmitEvent).submitter?.getAttribute("value")||"test";void run(async()=>{const p=await call("/sources/"+action,post({...data,port:Number(data.port)}));setStatus("Readable tables: "+Object.keys(p.tables).join(", "));if(action==="connect"){form.reset();await refresh();setSelected("postgres:"+p.id);onOpen("postgres:"+p.id)}})}}><div className="source-fields">{[["name","Connection name","My database"],["host","Host","localhost"],["port","Port","5432"],["database","Database",""],["username","Read-only username",""],["password","Password",""]].map(([n,l,d])=><label key={n}>{l}<input name={n} required autoComplete={n==="password"?"new-password":"off"} defaultValue={d} type={n==="password"?"password":"text"}/></label>)}<label>TLS<select name="sslmode" defaultValue="verify-full"><option value="verify-full">Verify full</option><option value="require">Require TLS</option><option value="disable">Local only / disable</option></select></label></div><button className="secondary-button" value="test" disabled={busy}>Test connection</button> <button className="primary-button" value="connect" disabled={busy}>Save connection</button></form>}
    {choice==="saved"&&<div className="saved-panel">
      <label>Active source<select value={selected} onChange={e=>{setSelected(e.target.value)}}><option value="">Choose a source</option>{sources.map(s=><option key={s.id} value={"postgres:"+s.id}>{s.name} (PostgreSQL)</option>)}{files.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>{selected.startsWith("postgres:")&&<button disabled={busy} className="secondary-button" onClick={()=>{if(confirm("Remove saved connection?"))void run(async()=>{await call("/sources/delete/"+selected.split(":")[1],{method:"POST"});setSelected("");await refresh()})}}>Remove connection</button>}<button className="primary-button" disabled={busy||!selected} onClick={()=>onOpen(selected)}>Go to AI Workspace</button>
      {!sources.length&&!files.length&&<p>Your saved sources will appear here after your first upload.</p>}
    </div>}
    <p className="privacy"><ShieldCheck size={17}/>Questions, schema details and relevant PDF excerpts go to the configured AI provider. Only use data you have permission to share.</p>
    {busy&&<p role="status">Working…</p>}{status&&<p role="status">{status}</p>}
 </div>
}
