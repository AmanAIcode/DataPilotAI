import {useEffect,useRef,useState} from "react";
import {Mic,Square,Volume2,VolumeX} from "lucide-react";
import {ResultTools} from "./WorkspaceTools";
import {formatCell,prettyLabel} from "./format";
import {SqlCode} from "./DeveloperResponse";
export type AgentStep={title:string;status:string;sql?:string;results:Record<string,unknown>[];truncated?:boolean};
export function AgentEvidence({steps,currency="auto"}:{steps:AgentStep[];currency?:string}){
 return <div className="agent-evidence">{steps.map((s,i)=><section className="panel" key={i}><strong>{i+1}. {s.title} · {s.status}</strong>{s.sql&&<details><summary>View SQL</summary><button type="button" onClick={()=>void navigator.clipboard.writeText(s.sql??"").catch(()=>alert("Clipboard unavailable"))}>Copy SQL</button><pre><SqlCode code={s.sql}/></pre></details>}{s.truncated&&<p>Limited to 50 rows.</p>}{s.results.length>0&&<><ResultTools rows={s.results} currency={currency}/><div className="results-table-wrapper"><table><thead><tr>{Object.keys(s.results[0]).map(k=><th key={k}>{prettyLabel(k)}</th>)}</tr></thead><tbody>{s.results.map((r,j)=><tr key={j}>{Object.keys(s.results[0]).map(k=><td key={k}>{formatCell(k,r[k],currency)}</td>)}</tr>)}</tbody></table></div></>}</section>)}</div>
}
type Recognition={lang:string;continuous:boolean;interimResults:boolean;onresult:((e:{results:ArrayLike<ArrayLike<{transcript:string}>&{isFinal:boolean}>})=>void)|null;onerror:((e:{error:string})=>void)|null;onend:(()=>void)|null;onstart:(()=>void)|null;start:()=>void;stop:()=>void;abort:()=>void};
export function VoiceInput({onText,onPreview,onActive}:{onText:(t:string)=>void;onPreview:(t:string)=>void;onActive:(v:boolean)=>void}){
 const [lang,setLang]=useState("en-IN"),[listening,setListening]=useState(false),[error,setError]=useState(""),[seconds,setSeconds]=useState(0),[levels,setLevels]=useState<number[]>([]),[sound,setSound]=useState(()=>localStorage.getItem("datapilot-mic-sound")!=="off");
 const ref=useRef<Recognition|null>(null),audio=useRef<AudioContext|null>(null),stream=useRef<MediaStream|null>(null),frame=useRef(0),live=useRef(true),final=useRef(""),callback=useRef(onText);
 useEffect(()=>{callback.current=onText},[onText]);
 function release(){cancelAnimationFrame(frame.current);stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;}
 function tone(hz:number){const c=audio.current;if(!c||!sound)return;try{const o=c.createOscillator(),g=c.createGain();o.frequency.value=hz;g.gain.setValueAtTime(.045,c.currentTime);g.gain.exponentialRampToValueAtTime(.001,c.currentTime+.13);o.connect(g);g.connect(c.destination);o.start();o.stop(c.currentTime+.14)}catch{/* optional sound */}}
 useEffect(()=>{live.current=true;return()=>{live.current=false;const r=ref.current;ref.current=null;if(r){r.onend=null;r.onresult=null;r.onerror=null;r.onstart=null;r.abort()}cancelAnimationFrame(frame.current);stream.current?.getTracks().forEach(t=>t.stop());void audio.current?.close().catch(()=>{})}},[]);
 useEffect(()=>{if(!listening)return;const t=window.setInterval(()=>setSeconds(s=>s+1),1000);return()=>clearInterval(t)},[listening]);
 async function meter(r:Recognition){try{const s=await navigator.mediaDevices.getUserMedia({audio:true});if(!live.current||ref.current!==r){s.getTracks().forEach(t=>t.stop());return}stream.current=s;const c=audio.current;if(!c){release();return}const analyser=c.createAnalyser();analyser.fftSize=256;c.createMediaStreamSource(s).connect(analyser);const data=new Uint8Array(analyser.frequencyBinCount);let last=0;function tick(now:number){if(ref.current!==r)return;if(now-last>65){analyser.getByteFrequencyData(data);setLevels(Array.from({length:18},(_,i)=>Math.max(3,data[i*3]/255*30)));last=now}frame.current=requestAnimationFrame(tick)}frame.current=requestAnimationFrame(tick)}catch{/* recognition can work without meter */}}
 function toggle(){
  if(ref.current){ref.current.stop();return}
  const w=window as unknown as {SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};
  const C=w.SpeechRecognition??w.webkitSpeechRecognition;if(!C){setError("Try Chrome or Edge for voice input.");return}
  try{if(!audio.current||audio.current.state==="closed")audio.current=new AudioContext();void audio.current.resume().catch(()=>{})}catch{/* optional audio */}
  const r=new C();ref.current=r;r.lang=lang;r.continuous=false;r.interimResults=true;final.current="";onPreview("");setError("");setSeconds(0);setLevels([]);
  r.onstart=()=>{setListening(true);onActive(true);tone(740);void meter(r)};
  r.onresult=e=>{const all=Array.from(e.results);final.current=all.filter(x=>x.isFinal).map(x=>x[0].transcript).join(" ");onPreview(all.map(x=>x[0].transcript).join(" "))};
  r.onerror=e=>{setError("Microphone: "+e.error)};
  r.onend=()=>{ref.current=null;release();tone(440);setListening(false);setDraft("");if(final.current.trim())callback.current(final.current.trim());final.current=""};
  try{onActive(true);r.start()}catch{onActive(false);ref.current=null;setError("Could not start microphone.")}
 }
 return <span className="voice-tools"><select aria-label="Speech language" value={lang} disabled={listening} onChange={e=>setLang(e.target.value)}><option value="en-IN">Speak: English</option><option value="hi-IN">Speak: Hindi</option></select><button type="button" aria-label={listening?"Stop listening":"Start voice input"} aria-pressed={listening} className={listening?"voice-listening":""} onClick={toggle}>{listening?<Square size={17}/>:<Mic size={17}/>}</button><button type="button" aria-label="Toggle microphone sounds" aria-pressed={sound} onClick={()=>{setSound(!sound);localStorage.setItem("datapilot-mic-sound",sound?"off":"on")}}>{sound?<Volume2 size={16}/>:<VolumeX size={16}/>}</button>{listening&&<span className="voice-live" role="status"><span className="voice-wave">{Array.from({length:18},(_,i)=><i key={i} style={{height:(levels[i]??3)+"px"}}/>)}</span><small>{Math.floor(seconds/60)}:{String(seconds%60).padStart(2,"0")} · Listening</small></span>}{error&&<small role="alert">{error}</small>}</span>
}
