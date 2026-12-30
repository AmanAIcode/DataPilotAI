import {Connect} from "./Connect";
import {useState,useEffect,useCallback} from "react";
import "./sources.css";
import {CloudUpload, Database, FolderOpen, ArrowUpRight, ShieldCheck, Sparkles} from "lucide-react";
import {apiFetch} from "./api";
type Source={folder?:string;favorite?:boolean;archived?:boolean;id:string;name:string;count:number;mode:"analytics"|"developer"|"agent"};
export function UniversalSources({api,onOpen,onRemove,choice,setChoice,locked,business,external}:{api:string;choice:"file"|"saved"|"postgres";setChoice:(value:"file"|"saved"|"postgres")=>void;locked:boolean;business:boolean;external:boolean;onRemove:(source:string)=>void;onOpen:(source:string,mode?:Source["mode"])=>void}){

 const [drag,setDrag]=useState(false);
 const [sources,setSources]=useState<Source[]>([]),[loading,setLoading]=useState(true),[status,setStatus]=useState(""),[busy,setBusy]=useState(false);
 const call=useCallback(async (path:string,init?:RequestInit)=>{const r=await apiFetch(api+path,init);const p=await r.json();if(!r.ok)throw Error(typeof p.detail==="string"?p.detail:"Request failed");return p},[api]);
 useEffect(()=>{
   let live=true
   call("/sources/library").then(items=>{
     if(!live)return
     setSources(items)

   }).catch(()=>{if(live)setStatus("Unable to load saved data. Refresh to retry.")})
     .finally(()=>{if(live)setLoading(false)})
   return ()=>{live=false}
 },[call])
 async function refresh(){setSources(await call("/sources/library"))}
 const [folder,setFolder]=useState(""),[archived,setArchived]=useState(false),[starred,setStarred]=useState(false)
 function organize(item:Source,changes:Partial<Source>){
   void run(async()=>{
    const {folder,favorite,archived}={...item,...changes}
    await call("/sources/hub/organize",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({source:item.id,folder,favorite,archived})})
    await refresh()
   })
 }
 function backup(item:Source){
  void run(async()=>{
   const r=await apiFetch(api+"/sources/hub/backup/"+item.id.replace(":","/"))
   if(!r.ok)throw Error("Download failed")
   const link=document.createElement("a")
   link.href=URL.createObjectURL(await r.blob());link.download=item.name+".json";link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),20000)
  })
 }
 function remove(item:Source){
   const [kind,id]=item.id.split(":")
   const action=kind==="postgres"?"Disconnect":"Remove"
   if(!confirm(action+" “"+item.name+"” and permanently delete its saved questions and results? "+(kind==="postgres"?"This removes saved credentials. Your external database stays untouched.":"Your original file stays on your device.")))return
   void run(async()=>{
     await call("/sources/remove/"+kind+"/"+encodeURIComponent(id),{method:"POST"})
     onRemove(item.id)
     setSources(items=>items.filter(s=>s.id!==item.id))
     setStatus(kind==="postgres"?"Database disconnected.":"Removed from your workspace.")
   })
 }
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
     const id=(pdf?"document:":"file:")+p.id
     setStatus("Uploaded successfully")
     onOpen(id)
   })
 }
 return <div className="universal-sources studio">
    <div className="eyebrow"><Sparkles size={15}/> DATA WORKSPACE</div>
    <h2>My workspace</h2>
    <p>Resume a conversation or add a new data source.</p>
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
    {choice==="saved"&&<div className="saved-panel" style={{display:"block"}}>
      {!!sources.length&&<div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
       <button className="secondary-button" onClick={()=>{setArchived(!archived);setFolder("");setStarred(false)}}>{archived?"Back to saved":"Archive"}</button>
       <button className="secondary-button" onClick={()=>setStarred(!starred)}>{starred?"Show all":"★ Favorites"}</button>
       <select aria-label="Filter folder" value={folder} onChange={e=>setFolder(e.target.value)} style={{maxWidth:"100%",background:"#222535",color:"white",padding:8}}>
        <option value="">All folders</option>{Array.from(new Set(sources.map(s=>s.folder))).filter(Boolean).map(f=><option key={f}>{f}</option>)}
       </select>
      </div>}
      {archived&&<p>Archived items stay in storage and other tools. Restore to put them back on your saved list.</p>}
      {loading?<p role="status">Loading your workspace…</p>:sources.filter(s=>!!s.archived===archived&&(!folder||s.folder===folder)&&(!starred||s.favorite)).map(item=>{
        const db=item.id.startsWith("postgres:")
        return <article key={item.id} style={{width:"100%",display:"flex",alignItems:"center",gap:12,flexWrap:"wrap",padding:"16px 0",borderBottom:"1px solid #36394c"}}>
          <div style={{flex:"1 1 170px",overflowWrap:"anywhere"}}><strong>{item.name}</strong> {item.folder}
          <div style={{color:"#bec5df",fontSize:13,marginTop:6}}>{db?"Database":item.id.startsWith("file:")?"Dataset":"Document"} · {item.count} saved {item.count===1?"question":"questions"}</div></div>
          <button disabled={busy} className="primary-button" onClick={()=>onOpen(item.id,item.mode)}>{item.count?"Resume":"Open"}</button>
          <button disabled={busy} className="secondary-button" aria-label="Favorite" aria-pressed={!!item.favorite} onClick={()=>organize(item,{favorite:!item.favorite})}>{item.favorite?"★":"☆"}</button>
          <button disabled={busy} className="secondary-button" onClick={()=>{const name=prompt("Folder name (blank to clear)",item.folder??"");if(name!==null)organize(item,{folder:name.trim()})}}>Folder</button>
          {!db&&<button disabled={busy} className="secondary-button" onClick={()=>backup(item)}>JSON copy</button>}
          <button disabled={busy} className="secondary-button" onClick={()=>organize(item,{archived:!archived})}>{archived?"Restore":"Archive item"}</button>
          <button disabled={busy||locked} className="secondary-button" onClick={()=>remove(item)}>{db?"Disconnect":"Remove"}</button>
        </article>
      })}
      {!loading&&!sources.length&&!status&&<p>No saved data yet. Upload a file to get started.</p>}
    </div>}
    <p className="privacy"><ShieldCheck size={17}/>Questions, schema details and relevant document excerpts go to the configured AI provider. Only use data you have permission to share.</p>
    {busy&&<p role="status">Working…</p>}{status&&<p role="status">{status}</p>}
 </div>
}
