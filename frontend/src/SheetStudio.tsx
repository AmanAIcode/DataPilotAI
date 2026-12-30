import {CleanTools,EditList} from "./CleanTools"
import {useEffect,useState} from "react"
import {ArrowRight, Download, Undo2, Redo2, Plus, Trash2, Sparkles} from "lucide-react"
import {VoiceInput} from "./AgentTools"
import {API,apiFetch} from "./api"
import "./sheet.css"

type Change={row:number;column:string;before:string;after:string}
type Sheet={name:string;columns:string[];rows:string[][]}
type FileOption={id:string;name:string}
const blank=():Sheet=>({name:"My sheet",columns:["Product","Units","Price"],rows:[["","",""]]})
const examples=[
 "Create a sample sales table with 5 rows and Product, Units and Price columns.",
 "नाम, शहर और उम्र के तीन कॉलम बनाओ।",
 "Units aur Price multiply karke Total column banao."
]
const base=API+"/sources/studio/"
async function call(path:string,body?:unknown){
 const r=await apiFetch(base+path,body?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})
 if(!r.ok){
   const detail=(await r.json().catch(()=>({}))).detail
   throw Error(typeof detail==="string"?detail:"Could not complete this request. Try again.")
 }
 return r
}
function download(file:Blob,name:string){
 const url=URL.createObjectURL(file)
 const a=document.createElement("a")
 a.href=url;a.download=name;a.click()
 setTimeout(()=>URL.revokeObjectURL(url),30000)
}
function csvCell(text:string){
 const value=/^[\s]*[=+@-]/.test(text)&&!/^[-+]?[0-9]+(\.\d+)?$/.test(text)?"'"+text:text
 return '"'+value.replaceAll('"','""')+'"'
}
function letter(i:number){return (i>=26?"A":"")+String.fromCharCode(65+i%26)}

export function SheetStudio({active,external,onOpen}:{active:boolean;external:boolean;onOpen:(id:string)=>void}){
 const [sheet,setSheet]=useState<Sheet>(blank)
 const [past,setPast]=useState<Sheet[]>([])
 const [future,setFuture]=useState<Sheet[]>([])
 const [proposal,setProposal]=useState<{action:string;sheet:Sheet;edits?:Change[]}|null>(null)
 const [text,setText]=useState("")
 const [status,setStatus]=useState("")
 const [busy,setBusy]=useState(false)
 const [files,setFiles]=useState<FileOption[]>([])
 const [source,setSource]=useState("")
 const [page,setPage]=useState(0)
 const [table,setTable]=useState("sales_data")
 const [saved,setSaved]=useState("")
 const [revision,setRevision]=useState(0)
 const [dirty,setDirty]=useState(false)
 const [showProposed,setShowProposed]=useState(true)
 const [column,setColumn]=useState(0)
 const [fill,setFill]=useState("")
 const [pg,setPg]=useState(false)
 const [lookupError,setLookupError]=useState(false)
 const displayed=proposal&&showProposed?proposal.sheet:sheet
 const locked=busy||!!proposal
 const pages=Math.max(1,Math.ceil(displayed.rows.length/30))
 const start=Math.min(page,pages-1)*30
 const invalid=!sheet.name.trim()||sheet.columns.some(k=>!k.trim()||k!==k.trim())||
   new Set(sheet.columns.map(k=>k.toLowerCase())).size!==sheet.columns.length
 const noData=invalid||!sheet.rows.some(r=>r.some(v=>v!==""))
 useEffect(()=>{
   if(!active)return
   const ctrl=new AbortController()
   apiFetch(API+"/intelligence/datasets",{signal:ctrl.signal}).then(async r=>{
     if(!r.ok)throw Error()
     const items:FileOption[]=await r.json()
     if(!ctrl.signal.aborted){setFiles(items.filter(x=>x.id!=="demo"));setLookupError(false)}
   }).catch(()=>{if(!ctrl.signal.aborted)setLookupError(true)})
   return ()=>ctrl.abort()
 },[active,revision])
 useEffect(()=>{
   if(!dirty)return
   const warn=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=true}
   window.addEventListener("beforeunload",warn)
   return ()=>window.removeEventListener("beforeunload",warn)
 },[dirty])
 function change(next:Sheet,history=true){
   if(history){setPast(p=>[...p.slice(-19),sheet]);setFuture([])}
   setSheet(next);setDirty(true);setSaved("");setStatus("");setProposal(null);setPg(false)
 }
 function updateCell(i:number,j:number,value:string){
   const rows=sheet.rows.slice()
   rows[i]=rows[i].slice();rows[i][j]=value;change({...sheet,rows})
 }
 function propose(action:string,next:Sheet,edits?:Change[]){
   if(next.columns.length>50||next.rows.length>5000||next.columns.length*next.rows.length>50000)throw Error("Use up to 50 columns, 5,000 rows and 50,000 cells.")
   setProposal({action,sheet:next,edits});requestAnimationFrame(()=>document.querySelector(".ss-review")?.scrollIntoView({block:"center"}));setPage(action==="append"?Math.floor(sheet.rows.length/30):0);setShowProposed(true)
 }
 async function run(task:()=>Promise<void>){
   setBusy(true);setStatus("")
   try{await task()}catch(e){setStatus(e instanceof Error?e.message:"Please retry.")}
   finally{setBusy(false)}
 }
 const [formula,setFormula]=useState("=B1*C1")
 const [resultName,setResultName]=useState("Total")
 function open(merge:boolean|"join"){
   void run(async()=>{
     const other:Sheet=await (await call("open/"+encodeURIComponent(source))).json()
     if(!merge){propose("open a copy",other);return}
     if(merge==="join"){
       const key=sheet.columns[column],index=other.columns.indexOf(key)
       if(index<0)throw Error("Choose a key with the same header in both tables.")
       const lookup=new Map(other.rows.map(r=>[r[index],r]))
       if(lookup.size!==other.rows.length||lookup.has(""))throw Error("The saved table needs unique, nonempty keys.")
       const extras=other.columns.filter(k=>k!==key)
       if(!extras.length||extras.some(k=>sheet.columns.some(h=>h.toLowerCase()===k.toLowerCase())))throw Error("Rename overlapping columns other than the key.")
       const rows=sheet.rows.map(row=>[...row,...extras.map(k=>lookup.get(row[column])?.[other.columns.indexOf(k)]??"")])
       propose("left join by "+key,{...sheet,columns:[...sheet.columns,...extras],rows});return
     }
     if(sheet.columns.length!==other.columns.length||sheet.columns.some(k=>!other.columns.includes(k)))throw Error("To append rows, match the names of all columns first.")
     propose("append",{...sheet,rows:sheet.rows.concat(other.rows.map(r=>sheet.columns.map(k=>r[other.columns.indexOf(k)])))})
   })
 }
 async function send(form:HTMLFormElement){
   const fields=Object.fromEntries(new FormData(form))
   if(!confirm("Create datapilot_exports."+table+" on "+fields.host+" in "+fields.database+" with "+sheet.rows.length+" rows?"))return
   const target={...fields,name:"One-time export",engine:"postgres",port:5432}
   form.reset()
   await call("postgres",{target,sheet,table,confirm:"datapilot_exports."+table})
   setPg(false);setStatus("New table created in datapilot_exports.")
 }
 if(!active)return null
 return <div className="page-content sheet-studio">
   <div className="eyebrow">DATA EDITOR</div>
   <h1>Create a sheet</h1>
   <p>Start with a blank grid, edit a saved copy or describe the data you need.</p>
   <div className="ss-tools">
     <button disabled={locked} onClick={()=>propose("new sheet",blank())}>New sheet</button>
     <select aria-label="Saved dataset" disabled={locked} value={source} onChange={e=>setSource(e.target.value)}>
       <option value="">Saved datasets</option>{files.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
     </select>
     <button disabled={locked||!source} onClick={()=>open(false)}>Open copy</button>
     <button disabled={locked||!source} onClick={()=>open(true)}>Append rows</button>
   </div>
   {lookupError&&<p role="alert">Could not load saved sheets. <button onClick={()=>setRevision(v=>v+1)}>Retry</button></p>}
   <section className="ss-prompt">
     <strong><Sparkles size={17}/> Describe a change</strong>
     <textarea aria-label="Sheet instruction" maxLength={1600} disabled={locked} placeholder="Make a table with name, city and phone number…" value={text} onChange={e=>setText(e.target.value)}/>
     <div className="ss-tools">{!locked&&<VoiceInput onBegin={()=>setStatus("")} onPreview={setText}/>}
       <button className="ss-action" disabled={locked||!text.trim()||invalid} onClick={()=>void run(async()=>{
         const data=await (await call("preview",{instruction:text,sheet})).json()
         propose(data.action,data.sheet)
       })}>Preview change <ArrowRight size={16}/></button>
     </div>
     <p>Speak or type in Hindi, English or Hinglish. Choose Hindi or English for mixed speech. Check the transcript first. AI receives the instruction and headers. Keep passwords out of prompts.</p>
     <div className="ss-tools">{examples.map((v,i)=><button key={i} disabled={locked} onClick={()=>setText(v)}>{["Sample sales","हिंदी उदाहरण","Hinglish formula"][i]}</button>)}</div>
   </section>
   {proposal&&<div className="ss-review" role="status"><strong>Preview · {proposal.action}</strong>{proposal.edits&&<EditList edits={proposal.edits}/>}
     <p>{sheet.rows.length} rows × {sheet.columns.length} columns → {proposal.sheet.rows.length} rows × {proposal.sheet.columns.length} columns</p>
     <div className="ss-tools"><button onClick={()=>setShowProposed(!showProposed)}>{showProposed?"Show original":"Show proposed"}</button>
       <button className="ss-action" onClick={()=>{change(proposal.sheet);setColumn(0);setText("")}}>Apply to draft</button>
       <button onClick={()=>setProposal(null)}>Cancel</button></div>
   </div>}
   {busy&&<p role="status">Working…</p>}
   {status&&<p className="ss-note" role="status">{status}</p>}
   <section className="ss-grid">
     <div className="ss-tools">
       <input aria-label="Sheet name" disabled={locked} value={displayed.name} maxLength={80} onChange={e=>change({...sheet,name:e.target.value})}/>
       <small>{displayed.rows.length} rows · {displayed.columns.length} columns {dirty?"· Unsaved":""}</small>
       <button disabled={locked||!past.length} onClick={()=>{setFuture([sheet,...future]);change(past[past.length-1],false);setPast(past.slice(0,-1))}}><Undo2 size={15}/> Undo</button>
       <button disabled={locked||!future.length} onClick={()=>{setPast([...past,sheet]);change(future[0],false);setFuture(future.slice(1))}}><Redo2 size={15}/> Redo</button>
     </div>
     <div className="ss-scroll"><table><thead><tr><th>#</th>{displayed.columns.map((key,j)=><th key={j}>{letter(j)}
       <input aria-label={"Header "+letter(j)} disabled={locked} maxLength={100} value={key} onChange={e=>change({...sheet,columns:sheet.columns.map((k,n)=>n===j?e.target.value:k)})}/>
       <button aria-label={"Remove column "+letter(j)} disabled={locked||sheet.columns.length===1} onClick={()=>propose("remove column",{...sheet,columns:sheet.columns.filter((_,n)=>n!==j),rows:sheet.rows.map(r=>r.filter((_,n)=>n!==j))})}><Trash2 size={13}/></button>
     </th>)}</tr></thead><tbody>
       {displayed.rows.slice(start,start+30).map((row,i)=><tr key={start+i}><td>{start+i+1}
         <button aria-label={"Remove row "+(start+i+1)} disabled={locked} onClick={()=>propose("remove row",{...sheet,rows:sheet.rows.filter((_,n)=>n!==start+i)})}><Trash2 size={13}/></button></td>
         {row.map((v,j)=><td key={j}><input disabled={locked} maxLength={4000} aria-label={letter(j)+(start+i+1)} value={v} onChange={e=>updateCell(start+i,j,e.target.value)}
           onPaste={e=>{
             const raw=e.clipboardData.getData("text/plain")
             if(!raw.includes("\t")&&!raw.includes("\n"))return
             e.preventDefault()
             const cells=raw.replace(/\r/g,"").replace(/\n$/,"").split("\n").map(line=>line.split("\t"))
             if(cells.length>5000||cells.some(r=>r.length+j>sheet.columns.length||r.some(v=>v.length>4000))){setStatus("Add enough columns first, or paste a smaller range.");return}
             const rows=sheet.rows.map(r=>r.slice())
             cells.forEach((r,n)=>{rows[start+i+n]??=sheet.columns.map(()=>"");r.forEach((v,m)=>rows[start+i+n][j+m]=v)})
             void run(async()=>propose("paste range",{...sheet,rows}))
           }}/></td>)}</tr>)}
     </tbody></table></div>
     <div className="ss-tools">
       <button disabled={locked||sheet.rows.length>=5000||(sheet.rows.length+1)*sheet.columns.length>50000} onClick={()=>{setPage(Math.floor(sheet.rows.length/30));change({...sheet,rows:[...sheet.rows,sheet.columns.map(()=>"")]})}}><Plus size={15}/> Row</button>
       <button disabled={locked||sheet.columns.length>=50||(sheet.columns.length+1)*sheet.rows.length>50000} onClick={()=>change({...sheet,columns:[...sheet.columns,"Column "+(sheet.columns.length+1)],rows:sheet.rows.map(r=>[...r,""])})}><Plus size={15}/> Column</button>
       {pages>1&&<><button disabled={!start} onClick={()=>setPage(start/30-1)}>Previous</button>{start/30+1} / {pages}<button disabled={start/30+1>=pages} onClick={()=>setPage(start/30+1)}>Next</button></>}
     </div>
     {invalid&&<p>Give your sheet and each column a name. Remove duplicate headers and extra spaces.</p>}
   </section>
   <details><summary>Formulas and joins</summary>
    <p>Use row 1 for the first data row. Example =B1*C1 fills down into a new column. Supports +, −, *, / and parentheses. Results are saved as values.</p>
    <div className="ss-tools"><input aria-label="Formula column name" maxLength={100} value={resultName} onChange={e=>setResultName(e.target.value)}/>
    <input aria-label="Fill formula" maxLength={150} value={formula} onChange={e=>setFormula(e.target.value)}/>
    <button disabled={locked} onClick={()=>void run(async()=>{
     const name=resultName.trim()
     if(!name||sheet.columns.some(k=>k.toLowerCase()===name.toLowerCase()))throw Error("Use a new column name.")
     const {calculate}=await import("./formula")
     const rows=sheet.rows.map((row,i)=>{
       try{return [...row,String(calculate(formula,row))]}catch(e){throw Error("Row "+(i+1)+" · "+(e instanceof Error?e.message:"Invalid formula"),{cause:e})}
     })
     propose("fill formula",{...sheet,columns:[...sheet.columns,name],rows})
    })}>Preview formula</button></div>
    <p>Choose a saved dataset above. Keep every draft row and add columns where the key matches exactly.</p>
    <div className="ss-tools"><select aria-label="Join key" value={column} onChange={e=>setColumn(+e.target.value)}>{sheet.columns.map((k,i)=><option key={i} value={i}>{k}</option>)}</select>
    <button disabled={locked||!source} onClick={()=>open("join")}>Preview join</button></div>
   </details>
   <details><summary>Clean and transform</summary><CleanTools sheet={sheet} locked={locked} preview={propose}/>
     <div className="ss-tools">
       <button disabled={locked} onClick={()=>propose("remove duplicates",{...sheet,rows:Array.from(new Map(sheet.rows.map(r=>[JSON.stringify(r),r])).values())})}>Remove duplicates</button>
       <select aria-label="Fill column" value={column} onChange={e=>setColumn(Number(e.target.value))}>{sheet.columns.map((k,i)=><option value={i} key={i}>{k}</option>)}</select>
       <input aria-label="Missing value" placeholder="Replace blanks with…" value={fill} onChange={e=>setFill(e.target.value)} maxLength={4000}/>
       <button disabled={locked||!fill||column>=sheet.columns.length} onClick={()=>propose("fill blanks",{...sheet,rows:sheet.rows.map(r=>r.map((v,j)=>column===j&&!v?fill:v))})}>Fill blanks</button>
     </div>
   </details>
   <section><strong>Save or export</strong><p>Save a separate version in your workspace. Older copies stay available. Blank cells become null. Numeric columns are inferred. Review identifiers before exporting.</p>
     <div className="ss-tools">
       <button className="ss-action" disabled={locked||noData} onClick={()=>void run(async()=>{
         const data=await (await call("save",sheet)).json()
         setSaved(data.id);setDirty(false);setStatus("Saved a new dataset. Open it to ask questions.");setRevision(v=>v+1)
       })}>Save a copy</button>
       {saved&&<button disabled={locked} onClick={()=>onOpen("file:"+saved)}>Analyze saved copy →</button>}
       <button disabled={locked||invalid} onClick={()=>void run(async()=>download(await (await call("excel",sheet)).blob(),sheet.name+".xlsx"))}><Download size={15}/> Excel</button>
       <button disabled={locked||invalid} onClick={()=>download(new Blob(["\uFEFF"+[sheet.columns,...sheet.rows].map(r=>r.map(csvCell).join(",")).join("\r\n")],{type:"text/csv"}),sheet.name+".csv")}>CSV</button>
       <button disabled={locked||invalid} onClick={()=>setPg(!pg)}>PostgreSQL</button>
     </div>
     {pg&&<div className="ss-pg">
       <label>New table in datapilot_exports<input value={table} onChange={e=>setTable(e.target.value)} maxLength={63}/></label>
       <button disabled={locked||invalid||!/^[a-z][a-z0-9_]{0,62}$/.test(table)} onClick={()=>void run(async()=>download(await (await call("sql",{sheet,table})).blob(),table+".sql"))}>Download PostgreSQL script</button>
       <p>Use lowercase letters, digits and underscores. Start with a letter. Review the script before running it in your PostgreSQL client.</p>
       {external&&<details><summary>Send directly to PostgreSQL</summary>
         <p>Use a separate export role with USAGE and CREATE in the datapilot_exports schema. Neon, Azure PostgreSQL or Supabase session pooler · port 5432 · verified TLS. Credentials are sent once to DataPilot and are not saved. Existing tables cannot be overwritten.</p>
         <form autoComplete="off" onSubmit={e=>{e.preventDefault();const form=e.currentTarget;void run(()=>send(form))}}>
           {["host","database","username","password"].map(key=><label key={key}>{key}<input type={key==="password"?"password":"text"} required name={key} autoComplete="off"/></label>)}
           <button disabled={locked||invalid||noData||!/^[a-z][a-z0-9_]{0,62}$/.test(table)}>Create new table…</button>
         </form></details>}
     </div>}
     {status&&<p role="status">{status}</p>}
   </section>
 </div>
}
