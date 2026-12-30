import {Lab} from "./Lab"
import {useEffect,useRef,useState} from "react"
import {ArrowRight,Bookmark,BookOpen,CheckCircle2,ChevronLeft,ChevronRight,Database,Download,GraduationCap,MessageCircle,Search,Send,Table2} from "lucide-react"
import {API,apiFetch} from "./api"
import {VoiceInput} from "./AgentTools"
import {DeveloperResponse,SqlCode} from "./DeveloperResponse"
import {course} from "./course"
import "./course.css"

type Topic=typeof course[number]
type Pair={question:string;answer:string}
type Profile={last:string;done:string[];stars:string[]}
const keyOf=(t:Topic)=>t.subject+"/"+t.title
const sections=["Lesson","Practice","Ask tutor","Playground"]
const sample=[
 ["id","day","region","item","sales","units","cost"],
 ["1","Monday","East","Tea","80","4","50"],
 ["2","Tuesday","West","Coffee","120","3","90"],
 ["3","Wednesday","East","Coffee","160","4","100"],
 ["4","Thursday","West","Tea","40","2","25"]
]
const csv=sample.map(r=>r.join(",")).join("\r\n")
const setup="CREATE TEMP TABLE orders (id int PRIMARY KEY, day text, region text, item text, sales int, units int, cost int);\nINSERT INTO orders VALUES\n"+
 sample.slice(1).map(row=>"("+row.map(v=>Number.isNaN(Number(v))?"'"+v+"'":v).join(", ")+")").join(",\n")+";"
function read(uid:number):Profile{
 const empty={last:keyOf(course[0]),done:[] as string[],stars:[] as string[]}
 try{
   const saved=JSON.parse(localStorage.getItem("dp-course-"+uid)??"null")
   if(saved&&Array.isArray(saved.done)&&Array.isArray(saved.stars))return saved
   const previous=Number(localStorage.getItem("dp-practice-"+uid))
   const old=["Excel/SUM and AutoSum","Excel/AVERAGE and MEDIAN","Excel/SUMIF and SUMIFS","Excel/Ratios and growth rates"]
   empty.done=old.filter((_,i)=>previous&(1<<i))
 }catch{return empty}
 return empty
}
function Practice({topic,passed,complete,ask}:{topic:Topic;passed:boolean;complete:()=>void;ask:()=>void}){
 const [value,setValue]=useState("")
 const [feedback,setFeedback]=useState("")
 const [hint,setHint]=useState(false)
 const [reveal,setReveal]=useState(false)
 function check(){
   const v=value.trim().toLowerCase(),a=topic.a.toLowerCase()
   const correct=v===a||(!/^0\d/.test(a)&&/^-?\d+(\.\d+)?$/.test(a)&&/^-?\d+(\.\d+)?%?$/.test(v)&&Number(v.replace("%",""))===Number(a))
   setFeedback(correct?"Correct! "+topic.hint:"Try again. "+topic.hint)
   if(correct)complete()
 }
 return <section className="lc-exercise">
   <small>{passed?"✓ Completed":"Check your understanding"}</small>
   <h3>{topic.q}</h3>
   <form onSubmit={e=>{e.preventDefault();check()}}>
     <input aria-label="Your answer" value={value} placeholder="Your answer" maxLength={150} onChange={e=>{setValue(e.target.value);setFeedback("")}}/>
     <button className="lc-primary" disabled={!value.trim()}>Check answer</button>
   </form>
   <p role="status">{feedback}</p>
   <div className="lc-actions">
     <button onClick={()=>setHint(!hint)}>{hint?"Hide hint":"Hint"}</button>
     <button onClick={()=>setReveal(!reveal)}>{reveal?"Hide answer":"Reveal answer"}</button>
     <button onClick={ask}>Ask for help</button>
   </div>
   {hint&&<p>{topic.hint}</p>}
   {reveal&&<p>Answer <strong>{topic.a}</strong> · {topic.hint}</p>}
 </section>
}
export default function CourseRoom({uid}:{uid:number}){
 const [profile,setProfile]=useState(()=>read(uid))
 const [day]=useState(()=>Math.floor(Date.now()/86400000))
 const [sync,setSync]=useState("Loading account progress…")
 const [ready,setReady]=useState(false)
 const initial=useRef(profile)
 const writes=useRef(Promise.resolve())
 const [topic,setTopic]=useState(()=>course.find(t=>keyOf(t)===profile.last)??course[0])
 const [tab,setTab]=useState(0)
 const [query,setQuery]=useState("")
 const [favorites,setFavorites]=useState(false)
 const [lang,setLang]=useState("English")
 const [threads,setThreads]=useState<Record<string,Pair[]>>({})
 const [question,setQuestion]=useState("")
 const [error,setError]=useState("")
 const [pending,setPending]=useState("")
 const [browse,setBrowse]=useState(false)
 const anchor=useRef<HTMLDivElement>(null)
 const result=useRef<HTMLDivElement>(null)
 const subject=topic.subject
 const topics=course.filter(t=>t.subject===subject)
 const idx=topics.indexOf(topic)
 const custom=idx===-1
 const id=keyOf(topic)
 const done=profile.done.includes(id)
 const star=profile.stars.includes(id)
 const pairs=threads[id]??[]
 const match=query.trim().toLowerCase()
 const filtered=topics.filter(t=>(!favorites||profile.stars.includes(keyOf(t)))&&[t.title,t.group,t.body,t.example].some(v=>v.toLowerCase().includes(match)))
 const count=topics.filter(t=>profile.done.includes(keyOf(t))).length
 useEffect(()=>{try{localStorage.setItem("dp-course-"+uid,JSON.stringify(profile))}catch{/* Browser storage is optional. */}},[profile,uid])
 useEffect(()=>{
  let live=true
  apiFetch(API+"/sources/hub/course").then(async r=>{
   if(!r.ok)throw Error()
   const cloud:Profile|null=await r.json()
   if(!live)return
   if(cloud&&Array.isArray(cloud.done)&&Array.isArray(cloud.stars)){
    setProfile(p=>({...p,done:[...new Set([...cloud.done,...p.done])],stars:p===initial.current?cloud.stars:p.stars,last:p===initial.current?cloud.last:p.last}))
    setTopic(t=>t===(course.find(x=>keyOf(x)===initial.current.last)??course[0])?course.find(x=>keyOf(x)===cloud.last)??t:t)
   }
   setReady(true)
  }).catch(()=>{if(live)setSync("Account unavailable · local only")})
  return ()=>{live=false}
 },[uid])
 useEffect(()=>{
  if(!ready)return
  let current=true
  const account=sessionStorage.getItem("datapilot-token")
  writes.current=writes.current.then(async()=>{
   if(sessionStorage.getItem("datapilot-token")!==account)return
   if(current)setSync("Saving progress…")
   const r=await apiFetch(API+"/sources/hub/course",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(profile)})
   if(!r.ok)throw Error()
   if(current)setSync("Saved to your account")
  }).catch(()=>{if(current)setSync("Sync failed · local only")})
  return ()=>{current=false}
 },[profile,ready])
 function choose(t:Topic){
   setTopic(t);setQuestion("");setError("");setBrowse(false)
   const builtIn=course.includes(t)
   setTab(builtIn?0:2)
   if(builtIn)setProfile(p=>({...p,last:keyOf(t)}))
   requestAnimationFrame(()=>anchor.current?.scrollIntoView({block:"start"}))
 }
 function changeSubject(s:string){
   if(s===subject)return
   const list=course.filter(t=>t.subject===s)
   setQuery("");setFavorites(false)
   choose(list.find(t=>!profile.done.includes(keyOf(t)))??list[0])
 }
 function askWith(text:string){setQuestion(text);setTab(2);setError("")}
 async function ask(){
   const q=question.trim()
   if(!q||pending)return
   setPending(id);setError("")
   const lesson=custom?"":JSON.stringify({explanation:topic.body,example:topic.example,exercise:topic.q,sample:csv})
   try{
     const r=await apiFetch(API+"/sources/learn/ask",{method:"POST",headers:{"Content-Type":"application/json"},
       body:JSON.stringify({subject,topic:topic.title,language:lang,lesson,question:q,recent:pairs.slice(-3).map(p=>({...p,answer:p.answer.slice(0,5000)}))})})
     const data=await r.json()
     if(!r.ok||typeof data.answer!=="string")throw Error(r.status===429?"AI limit reached. Lessons and practice still work.":r.status===401?"Please sign in again.":"Tutor unavailable. Try again in a moment.")
     setThreads(prev=>({...prev,[id]:[...(prev[id]??[]),{question:q,answer:data.answer}].slice(-20)}))
     setQuestion("")
     requestAnimationFrame(()=>result.current?.scrollIntoView({block:"start"}))
   }catch(e){setError(e instanceof Error?e.message:"Could not reach the tutor.")}
   finally{setPending("")}
 }
 return <div className="page-content lc">
  <div className="lc-heading">
   <div><div className="eyebrow"><GraduationCap size={16}/> LEARNING MODE</div><h1>Learn by doing</h1></div>
   <div className="lc-subject">{["SQL","Excel"].map(s=><button key={s} disabled={!!pending} aria-pressed={s===subject} onClick={()=>changeSubject(s)}>{s==="SQL"?<Database size={17}/>:<Table2 size={17}/>}{s}</button>)}</div>
  </div>
  <div className="lc-actions">
    <button disabled={!!pending} onClick={()=>{choose(topics[day%topics.length]);setTab(1)}}>Daily challenge</button>
    <button disabled={!!pending} onClick={()=>choose(topics.find(t=>!profile.done.includes(keyOf(t)))??topics[0])}>Next unfinished lesson</button>
    <button disabled={!!pending} onClick={()=>askWith("Interview me on "+topic.title+". Ask one realistic question at a time. Wait for my answer before giving feedback.")}>Interview practice</button>
    <span>{subject} · {count===topics.length?"Course completed":count>=10?"Explorer":count?"First steps":"Start learning"} · {count}/{topics.length}</span>
  </div>
  <div className="lc-layout">
   <aside className={"lc-index"+(browse?" lc-show":"")}>
    <button className="lc-browse" onClick={()=>setBrowse(!browse)} aria-expanded={browse}><BookOpen size={16}/> {browse?"Close topics":"Browse topics"} · {topics.length}</button>
    <div className="lc-progress"><strong>{count} / {topics.length} passed</strong><progress value={count} max={topics.length}/><small>{sync}</small></div>
    <div className="lc-list">
     <label><Search size={16}/><input aria-label="Search topics" maxLength={110} placeholder={subject==="SQL"?"Search joins, CTEs…":"Search pivots, XLOOKUP…"} value={query} onChange={e=>setQuery(e.target.value)}/></label>
     <button className="lc-only" aria-pressed={favorites} onClick={()=>setFavorites(!favorites)}><Bookmark size={14}/> {favorites?"Show all topics":"Bookmarks"}</button>
     {match&&<button disabled={!!pending} className="lc-custom" onClick={()=>{
       const t=topics.find(t=>t.title.toLowerCase()===match)
       choose(t??{...topic,title:query.trim(),group:"Your topic"})
       askWith("Teach me "+query.trim()+" with an example and a practice question.")
     }}>Ask about “{query.trim()}” <ArrowRight size={14}/></button>}
     <div className="lc-scroll">
      {!filtered.length&&<p>{favorites?"No matching bookmarks.":"No built-in lesson. Ask the tutor above."}</p>}
      {filtered.map((t,i)=><div key={keyOf(t)}>
       {filtered[i-1]?.group!==t.group&&<h3>{t.group}</h3>}
       <button disabled={!!pending} aria-current={topic===t?"step":undefined} onClick={()=>choose(t)}>
         {profile.done.includes(keyOf(t))?<CheckCircle2 size={15}/>:<small>{String(topics.indexOf(t)+1).padStart(2,"0")}</small>}
         <span>{t.title}</span>{profile.stars.includes(keyOf(t))&&<Bookmark size={13}/>}
       </button>
      </div>)}
     </div>
    </div>
   </aside>
   <div className="lc-card" ref={anchor}>
    <div className="lc-title"><div><small>{subject} / {topic.group} {custom?"":"· "+(idx+1)+" of "+topics.length}</small><h2>{topic.title}</h2></div>
     {!custom&&<button aria-label="Bookmark topic" aria-pressed={star} onClick={()=>setProfile(p=>({...p,stars:star?p.stars.filter(x=>x!==id):[...p.stars,id]}))}><Bookmark size={18} fill={star?"currentColor":"none"}/></button>}
    </div>
    <div className="lc-tabs">{sections.map((s,i)=><button key={s} disabled={!!pending||(custom&&i!==2)} aria-pressed={tab===i} onClick={()=>setTab(i)}>{i===2&&<MessageCircle size={16}/>}{s}</button>)}</div>
    {!custom&&tab<2&&<details key={subject} className="lc-data"><summary>Practice data · 4 orders</summary>
      <div><table><thead><tr>{sample[0].map((v,i)=><th key={v}>{subject==="Excel"?String.fromCharCode(65+i)+" · ":""}{v}</th>)}</tr></thead>
      <tbody>{sample.slice(1).map(r=><tr key={r[0]}>{r.map((v,i)=><td key={i}>{v}</td>)}</tr>)}</tbody></table></div>
      <a download={subject==="Excel"?"orders.csv":"orders.sql"} href={"data:text/plain;charset=utf-8,"+encodeURIComponent(subject==="Excel"?csv:setup)}><Download size={14}/> {subject==="Excel"?"Download CSV for Excel":"Download PostgreSQL setup"}</a>
    </details>}
    {tab===0&&<section className="lc-body">
     <p>{topic.body}</p>
     <div className="lc-example"><small>{subject==="SQL"?"PostgreSQL":"Microsoft 365"} · Example</small>
      <pre>{subject==="SQL"?<SqlCode code={topic.example}/>:topic.example}</pre>
     </div>
     <p className="lc-caption">{subject==="SQL"?"Examples are for study. Use a disposable practice database for changes.":"Practice data starts at A1. Some tools and formulas require a recent Excel version."}</p>
     <div className="lc-actions"><button className="lc-primary" onClick={()=>setTab(1)}>Try the exercise <ArrowRight size={16}/></button>
      <button onClick={()=>askWith("Explain this example step by step, including the expected result.")}>Explain this example</button></div>
    </section>}
    {tab===3&&<Lab key={id} subject={subject} example={topic.example} sample={sample}/>}
    {tab===1&&<Practice key={id} topic={topic} passed={done} complete={()=>{if(!done)setProfile(p=>({...p,done:[...p.done,id]}))}} ask={()=>askWith("Give me a hint for this exercise without revealing the answer. Explain the reasoning.")}/>}
    {tab===2&&<section className="lc-tutor">
     <div className="lc-actions"><strong>Ask about {topic.title}</strong>
       <select aria-label="Tutor reply language" disabled={!!pending} value={lang} onChange={e=>setLang(e.target.value)}>{["English","Hindi","Hinglish"].map(l=><option key={l}>{l}</option>)}</select>
       {!!pairs.length&&<button disabled={!!pending} onClick={()=>setThreads(prev=>({...prev,[id]:[]}))}>Clear chat</button>}</div>
     {pairs.map((p,i)=><div className="lc-pair" key={i} ref={i===pairs.length-1?result:undefined}>
       <strong>{p.question}</strong><DeveloperResponse text={p.answer}/>
     </div>)}
     {pending&&<p role="status">Preparing your explanation…</p>}
     <div className="lc-actions">{["Explain like I'm new","Show a common mistake","Quiz me"].map(s=><button key={s} disabled={!!pending} onClick={()=>setQuestion(s)}>{s}</button>)}</div>
     <form onSubmit={e=>{e.preventDefault();void ask()}}>
      <textarea aria-label="Question for tutor" maxLength={1500} disabled={!!pending} placeholder={"What would you like to understand about "+topic.title+"?"} value={question} onChange={e=>setQuestion(e.target.value)}/>
      <div className="lc-actions">{!pending&&<VoiceInput onBegin={()=>setError("")} onPreview={setQuestion}/>}
       <button className="lc-primary" disabled={!!pending||!question.trim()}><Send size={15}/> Ask tutor</button></div>
     </form>
     {error&&<p role="alert">{error}</p>}
     <p className="lc-caption">AI uses the lesson, your question and up to three recent exchanges. No workspace files are attached. Avoid private data. AI limits apply. Chats clear when you leave Learning Mode.</p>
    </section>}
    {!custom&&<div className="lc-footer"><button disabled={idx===0||!!pending} onClick={()=>choose(topics[idx-1])}><ChevronLeft size={16}/> Previous</button>
     {done&&<small>✓ Passed</small>}
     <button disabled={idx===topics.length-1||!!pending} onClick={()=>choose(topics[idx+1])}>Next topic <ChevronRight size={16}/></button></div>}
   </div>
  </div>
 </div>
}
