import {useState} from "react"
import {API,apiFetch} from "./api"
const sqlStart="SELECT region, SUM(sales) AS total_sales\nFROM orders\nGROUP BY region\nORDER BY total_sales DESC"
function calculate(formula:string,grid:string[][]){
 if(!formula.startsWith("="))throw Error("Begin with =")
 const code=formula.slice(1).toUpperCase().replace(/\s|\$/g,"")
 function cell(ref:string){
   const v=grid[Number(ref[1])-1]?.[ref.charCodeAt(0)-65]
   if(v==null)throw Error("Use A1 through G5.")
   return v.trim()
 }
 const fn=code.match(/^(SUM|AVERAGE|MIN|MAX|COUNT|COUNTA|MEDIAN)\(([A-G][1-5]):([A-G][1-5])\)$/)
 if(fn){
   const values:string[]=[]
   for(let i=Number(fn[2][1]);i<=Number(fn[3][1]);i++)
    for(let j=fn[2].charCodeAt(0);j<=fn[3].charCodeAt(0);j++)values.push(cell(String.fromCharCode(j)+i))
   if(!values.length)throw Error("Enter the range top left to bottom right.")
   const nums=values.filter(v=>v!==""&&Number.isFinite(Number(v))).map(Number).sort((a,b)=>a-b)
   const total=nums.reduce((a,b)=>a+b,0)
   switch(fn[1]){
    case "COUNT":return nums.length
    case "COUNTA":return values.filter(Boolean).length
    case "SUM":return total
   }
   if(!nums.length)throw Error("Choose a numeric range.")
   if(fn[1]==="MIN")return nums[0]
   if(fn[1]==="MAX")return nums[nums.length-1]
   if(fn[1]==="MEDIAN")return (nums[Math.floor(nums.length/2)]+nums[Math.floor((nums.length-1)/2)])/2
   return total/nums.length
 }
 const tokens=code.match(/[A-G][1-5]|\d+(?:\.\d+)?|[-+*/()]/g)??[]
 if(!tokens.length||tokens.join("")!==code)throw Error("Use a supported function or arithmetic expression.")
 let pos=0
 function atom():number{
   const v=tokens[pos++]
   if(!v)throw Error("Missing a value.")
   if(v==="-")return -atom()
   if(v==="("){const result=expression();if(tokens[pos++]!==")")throw Error("Close the parentheses.");return result}
   const n=Number(/^[A-G]/.test(v)?cell(v):v)
   if(!Number.isFinite(n))throw Error("Use numeric cells.")
   return n
 }
 function term(){
   let n=atom()
   while(tokens[pos]==="*"||tokens[pos]==="/"){const op=tokens[pos++],b=atom();n=op==="*"?n*b:n/b}
   return n
 }
 function expression(){
   let n=term()
   while(tokens[pos]==="+"||tokens[pos]==="-"){const op=tokens[pos++],b=term();n=op==="+"?n+b:n-b}
   return n
 }
 const result=expression()
 if(pos!==tokens.length||!Number.isFinite(result))throw Error("Check the operators and avoid division by zero.")
 return result
}
export function Lab({sample,subject,example}:{sample:string[][];subject:string;example:string}){
 const sql=subject==="SQL"
 const [grid,setGrid]=useState(sample)
 const [code,setCode]=useState(sql?sqlStart:"=SUM(E2:E5)")
 const [output,setOutput]=useState<string[][]>([])
 const [status,setStatus]=useState("")
 const [busy,setBusy]=useState(false)
 function reset(v:string){setCode(v);setStatus("");setOutput([])}
 async function run(){
   reset(code)
   setBusy(true)
   try{
     if(!sql){setStatus("Result · "+Number(calculate(code,grid).toPrecision(12)));return}
     const r=await apiFetch(API+"/sources/learn/practice",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({query:code})})
     const data=await r.json()
     if(!r.ok)throw Error(typeof data.detail==="string"?data.detail:"Check the query.")
     setOutput([data.columns,...data.rows]);setStatus(data.more?"First 50 rows":data.rows.length+" rows")
   }catch(e){setStatus(e instanceof Error?e.message:"Try again.")}
   finally{setBusy(false)}
 }
 return <section className="practice-lab">
  <h3>{sql?"SQL playground":"Formula playground"}</h3>
  <p>{sql?"Run read-only SELECT queries on the four sample orders in isolated SQLite. Some PostgreSQL syntax is unsupported.":"Edit sample values and calculate a result. Try arithmetic with cell references or SUM, MIN, MAX, MEDIAN, COUNT, COUNTA and AVERAGE over a range."}</p>
  <div className="lab-scroll"><table><tbody>{grid.map((row,i)=><tr key={i}><th>{i+1}</th>{row.map((v,j)=>{
    const letter=String.fromCharCode(65+j)
    return i===0?<th key={j}>{sql?"":letter+" · "}{v}</th>:<td key={j}>{sql?v:<input aria-label={letter+(i+1)} maxLength={60} value={v} onChange={e=>{setGrid(grid.map((r,k)=>k===i?r.map((x,n)=>n===j?e.target.value:x):r));reset(code)}}/>}</td>
  })}</tr>)}</tbody></table></div>
  <textarea aria-label={sql?"Practice SQL":"Practice formula"} disabled={busy} rows={sql?5:2} maxLength={sql?3000:250} value={code} onChange={e=>reset(e.target.value)}/>
  <div className="lc-actions">
   <button disabled={busy} className="lc-primary" onClick={()=>void run()}>{busy?"Running…":sql?"Run query":"Calculate"}</button>
   {(sql?/^(SELECT|WITH)/.test(example):example.startsWith("="))&&<button disabled={busy} onClick={()=>reset(example)}>Try lesson example</button>}
   <button disabled={busy} onClick={()=>{reset(sql?sqlStart:"=SUM(E2:E5)");setGrid(sample)}}>Reset</button>
  </div>
  <p role="status">{status}</p>
  <div className="lab-scroll"><table><tbody>{output.map((r,i)=><tr key={i}>{r.map((v,j)=>i?<td key={j}>{v}</td>:<th key={j}>{v}</th>)}</tr>)}</tbody></table></div>
 </section>
}
