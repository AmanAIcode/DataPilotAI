import {useState} from "react"
type Grid={name:string;columns:string[];rows:string[][]}
type Edit={row:number;column:string;before:string;after:string}
export function CleanTools({sheet,locked,preview}:{sheet:Grid;locked:boolean;preview:(name:string,next:Grid,edits:Edit[])=>void}){
 const [trim,setTrim]=useState(true)
 const [empty,setEmpty]=useState(true)
 const [repeat,setRepeat]=useState(false)
 const [fill,setFill]=useState("skip")
 const [marker,setMarker]=useState(false)
 const [notice,setNotice]=useState("")
 function clean(){
  const edits:Edit[]=[]
  const seen=new Set<string>()
  const normalized=sheet.rows.map(r=>r.map(v=>{
   const text=trim?v.trim():v
   return marker&&/^(n\/a|null|na)$/i.test(text.trim())?"":text
  }))
  const kept=normalized.map((r,i)=>({r,i})).filter(({r,i})=>{
   const key=JSON.stringify(r)
   const reason=empty&&r.every(v=>!v.trim())?"Empty row":repeat&&seen.has(key)?"Repeated row":""
   if(!reason){seen.add(key);return true}
   edits.push({row:i+1,column:"Entire row",before:reason,after:"Remove"})
   return false
  })
  if(!kept.length){setNotice("This would remove every row. Choose fewer options.");return}
  const replacements=sheet.columns.map((name,j)=>{
    if(fill==="skip"||/(^id$|_id$|phone|code|postal|zip|year|pin)/i.test(name))return ""
    const values=kept.map(({r})=>r[j]).filter(v=>v.trim())
    if(!values.length||!values.every(v=>/^-?(0|[1-9]\d*)(\.\d+)?$/.test(v)&&v.length<=15))return ""
    const nums=values.map(Number).sort((a,b)=>a-b),n=nums.length
    const result=fill==="mean"?nums.reduce((a,b)=>a+b,0)/n:(nums[Math.floor(n/2)]+nums[Math.floor((n-1)/2)])/2
    return String(Number(result.toFixed(6)))
  })
  const rows=kept.map(({r,i})=>r.map((v,j)=>{
   const value=v.trim()?v:replacements[j]||v
   if(value!==sheet.rows[i][j])edits.push({row:i+1,column:sheet.columns[j],before:sheet.rows[i][j],after:value})
   return value
  }))
  if(!edits.length){setNotice("No changes match these settings.");return}
  setNotice("")
  preview("clean data",{...sheet,rows},edits)
 }
 return <div className="clean-tools">
 <h3>Review a cleanup plan</h3>
 <label><input type="checkbox" checked={trim} onChange={e=>setTrim(e.target.checked)}/> Trim surrounding spaces</label>
 <label><input type="checkbox" checked={marker} onChange={e=>setMarker(e.target.checked)}/> Treat NA, N/A and NULL as blanks</label>
 <label><input type="checkbox" checked={empty} onChange={e=>setEmpty(e.target.checked)}/> Remove empty rows</label>
 <label><input type="checkbox" checked={repeat} onChange={e=>setRepeat(e.target.checked)}/> Remove repeated rows after trimming</label>
 <label>Numeric blanks <select value={fill} onChange={e=>setFill(e.target.value)}><option value="skip">Keep empty</option><option value="median">Fill with median</option><option value="mean">Fill with mean</option></select></label>
 <p>Fill values are estimates rounded to six decimals. Check identifiers and repeated transactions before applying.</p>
 <button className="ss-action" disabled={locked} onClick={clean}>Preview cleanup</button>
 {notice&&<p role="status">{notice}</p>}
 </div>
}
export function EditList({edits}:{edits:Edit[]}){
 return <details open><summary>{edits.length} proposed changes · first 30 shown</summary>
 <div className="lab-scroll"><table><thead><tr><th>Row</th><th>Column</th><th>Before</th><th>After</th></tr></thead>
 <tbody>{edits.slice(0,30).map((e,i)=><tr key={i}><td>{e.row}</td><td>{e.column}</td><td>{JSON.stringify(e.before)}</td><td>{JSON.stringify(e.after)}</td></tr>)}</tbody></table></div></details>
}
