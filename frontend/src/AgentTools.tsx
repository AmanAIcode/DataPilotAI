import {useEffect,useRef,useState} from "react";
import {Mic} from "lucide-react";
import {ResultTools} from "./WorkspaceTools";
import {SqlCode} from "./DeveloperResponse";
export type AgentStep={title:string;status:string;sql?:string;results:Record<string,unknown>[];truncated?:boolean};
export function AgentEvidence({steps}:{steps:AgentStep[]}){
 return <div className="agent-evidence">{steps.map((s,i)=><section className="panel" key={i}><strong>{i+1}. {s.title} · {s.status}</strong>{s.sql&&<pre><SqlCode code={s.sql}/></pre>}{s.truncated&&<p>Limited to 50 rows.</p>}{s.results.length>0&&<><ResultTools rows={s.results}/><div className="results-table-wrapper"><table><thead><tr>{Object.keys(s.results[0]).map(k=><th key={k}>{k}</th>)}</tr></thead><tbody>{s.results.map((r,j)=><tr key={j}>{Object.keys(s.results[0]).map(k=><td key={k}>{String(r[k]??"")}</td>)}</tr>)}</tbody></table></div></>}</section>)}</div>
}
type Recognition={lang:string;continuous:boolean;interimResults:boolean;onresult:((e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null;onerror:((e:{error:string})=>void)|null;onend:(()=>void)|null;start:()=>void;stop:()=>void;abort:()=>void};
export function VoiceInput({onText}:{onText:(t:string)=>void}){
 const [lang,setLang]=useState("en-IN");const [listening,setListening]=useState(false);const [error,setError]=useState("");const ref=useRef<Recognition|null>(null);
 useEffect(()=>()=>{const r=ref.current;if(r){r.onresult=null;r.onerror=null;r.onend=null;r.abort()}},[]);
 function toggle(){
  if(ref.current){ref.current.stop();return}
  const w=window as unknown as {SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
  const C=w.SpeechRecognition??w.webkitSpeechRecognition;
  if(!C){setError("Voice recognition unavailable in this browser. Try Chrome or Edge.");return}
  const r=new C();ref.current=r;r.lang=lang;r.continuous=false;r.interimResults=false;setError("");
  r.onresult=e=>{onText(Array.from(e.results).map(x=>x[0].transcript).join(" "))};
  r.onerror=e=>{setError("Microphone: "+e.error);setListening(false)};
  r.onend=()=>{ref.current=null;setListening(false)};
  try{r.start();setListening(true)}catch{ref.current=null;setError("Could not start microphone.")}
 }
 return <span className="voice-tools"><select aria-label="Speech language" value={lang} disabled={listening} onChange={e=>setLang(e.target.value)}><option value="en-IN">EN voice</option><option value="hi-IN">HI voice</option></select><button type="button" title={listening?"Stop listening":"Start voice input"} aria-label={listening?"Stop listening":"Start voice input"} aria-pressed={listening} className={listening?"voice-listening":""} onClick={toggle}><Mic size={17}/></button>{listening&&<small role="status">Listening…</small>}{error&&<small role="alert">{error}</small>}</span>
}
