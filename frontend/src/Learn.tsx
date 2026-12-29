import {useState} from "react"
const lessons=[
 ["Add the sales","What is the total for both days?","SUM adds every value in a column.","=SUM(B2:B3)","SELECT SUM(sales) FROM orders",200],
 ["Find the average","What is the average sales amount?","AVG divides the total by the number of non-empty numeric values.","=AVERAGE(B2:B3)","SELECT AVG(sales) FROM orders",100],
 ["Filter rows","What is the total for Tuesday only?","WHERE keeps only matching rows before SUM runs.","=SUMIF(A2:A3,\"Tuesday\",B2:B3)","SELECT SUM(sales) FROM orders WHERE day = 'Tuesday'",120],
 ["Measure growth","By what percentage did sales grow from Monday to Tuesday? Enter a number without %.","Subtract Monday from Tuesday, divide by Monday and multiply by 100. NULLIF avoids division by zero.","=(B3-B2)/B2*100","WITH totals AS (SELECT SUM(CASE WHEN day='Monday' THEN sales END) AS mon, SUM(CASE WHEN day='Tuesday' THEN sales END) AS tue FROM orders) SELECT 100.0*(tue-mon)/NULLIF(mon,0) FROM totals",50]
] as const
export function Learn({uid}:{uid:number}){
 const key="dp-practice-"+uid
 const [done,setDone]=useState(()=>Number(localStorage.getItem(key))||0)
 const [i,setI]=useState(0)
 const [answer,setAnswer]=useState("")
 const [result,setResult]=useState("")
 const [name,question,hint,excel,sql,value]=lessons[i]
 return <div className="page-content sheet-studio">
   <div className="eyebrow">LEARNING MODE</div><h1>One question, two tools</h1>
   <p>Practice with the same tiny orders table in Excel and SQL. {lessons.filter((_,n)=>done&(1<<n)).length} of {lessons.length} complete on this device.</p>
   <div className="ss-tools">{lessons.map(([label],n)=><button key={n} className={n===i?"ss-action":""} onClick={()=>{setI(n);setResult("");setAnswer("")}}>{done&(1<<n)?"✓ ":""}{label}</button>)}</div>
   <section key={i}><strong>{name}</strong><pre>{"    A · day       B · sales\n2   Monday        80\n3   Tuesday       120"}</pre>
   <p>{question}</p><form className="ss-tools" onSubmit={e=>{
     e.preventDefault()
     if(answer.trim()&&Number(answer)===value){
       setResult("Correct! Try another question.")
       const next=done|(1<<i);setDone(next);localStorage.setItem(key,String(next))
     }else setResult("Try again. "+hint)
   }}><input aria-label="Answer" placeholder="Your answer" value={answer} onChange={e=>setAnswer(e.target.value)} inputMode="decimal"/><button className="ss-action">Check answer</button></form>
   <p role="status">{result}</p><details><summary>Show a hint and compare formulas</summary><p>{hint}</p>Excel<pre>{excel}</pre>SQL<pre>{sql}</pre></details>
   </section></div>
}
