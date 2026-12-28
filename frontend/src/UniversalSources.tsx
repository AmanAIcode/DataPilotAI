import {Connect} from "./Connect";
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
 function upload(file:File){
   if(busy)return
   if(!/\.(csv|xlsx|tsv|json|ndjson|jsonl|pdf|txt|md)$/i.test(file.name)){setStatus("Choose CSV, TSV, XLSX, JSON, JSONL, PDF, TXT or MD.");return}
   if(file.size>5*1024*1024){setStatus("Choose a file up to 5 MB.");return}
   void run(async()=>{
     const form=new FormData()
     form.append("file",file)
     const pdf=/\.(pdf|txt|md)$/i.test(file.name)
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
      {external&&<button aria-pressed={choice==="postgres"} disabled={busy} onClick={()=>setChoice("postgres")}><Database/>Connect database</button>}
      {business&&<button disabled={busy} onClick={()=>onOpen("demo")}>Explore sample data<ArrowUpRight/></button>}
    </div>
    {choice==="file"&&<label className="file-drop" data-over={drag}
      onDragOver={e=>{e.preventDefault();setDrag(true)}} onDragLeave={()=>setDrag(false)}
      onDrop={e=>{e.preventDefault();setDrag(false);const files=e.dataTransfer.files;if(files.length===1)upload(files[0]);else setStatus("Drop one file at a time.")}}>
      <CloudUpload size={34}/>
      <strong>Drop a file here or <span>browse files</span></strong>
      <small>CSV · TSV · XLSX · JSON · JSONL · PDF · TXT · MD<br/>5 MB maximum</small>
      <input aria-label="Upload a spreadsheet or document" type="file" accept=".csv,.tsv,.xlsx,.json,.jsonl,.ndjson,.pdf,.txt,.md" disabled={busy} onChange={e=>{const file=e.target.files?.[0];if(file)upload(file);e.target.value=""}}/>
    </label>}
    {choice==="postgres"&&external&&<Connect api={api} onOpen={onOpen} refresh={refresh}/>}
    {choice==="saved"&&<div className="saved-panel">
      <label>Active source<select value={selected} onChange={e=>{setSelected(e.target.value)}}><option value="">Choose a source</option>{sources.map(s=><option key={s.id} value={"postgres:"+s.id}>{s.name} (SQL)</option>)}{files.map(s=><option key={s.id} value={s.id}>{s.name}</option>)}</select></label>{selected.startsWith("postgres:")&&<button disabled={busy} className="secondary-button" onClick={()=>{if(confirm("Remove saved connection?"))void run(async()=>{await call("/sources/delete/"+selected.split(":")[1],{method:"POST"});setSelected("");await refresh()})}}>Remove connection</button>}<button className="primary-button" disabled={busy||!selected} onClick={()=>onOpen(selected)}>Go to AI Workspace</button>
      {!sources.length&&!files.length&&<p>Your saved sources will appear here after your first upload.</p>}
    </div>}
    <p className="privacy"><ShieldCheck size={17}/>Questions, schema details and relevant document excerpts go to the configured AI provider. Only use data you have permission to share.</p>
    {busy&&<p role="status">Working…</p>}{status&&<p role="status">{status}</p>}
 </div>
}
