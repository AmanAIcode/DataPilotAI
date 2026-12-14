import {useEffect,useRef,useState} from "react";
import {apiFetch} from "./Auth";
export function LocalVoice({api,onText}:{api:string;onText:(t:string)=>void}){
 const [status,setStatus]=useState(""),[recording,setRecording]=useState(false),[busy,setBusy]=useState(false);
 const recorder=useRef<MediaRecorder|null>(null),stream=useRef<MediaStream|null>(null),ctx=useRef<AudioContext|null>(null),timer=useRef<ReturnType<typeof setInterval>|null>(null),live=useRef(true);
 function release(){if(timer.current)clearInterval(timer.current);timer.current=null;stream.current?.getTracks().forEach(t=>t.stop());stream.current=null;void ctx.current?.close().catch(()=>{});ctx.current=null}
 useEffect(()=>{live.current=true;return()=>{live.current=false;if(recorder.current?.state==="recording")recorder.current.stop();release()}},[]);
 async function start(){if(busy)return;setBusy(true);setStatus("Opening microphone");try{
 const s=await navigator.mediaDevices.getUserMedia({audio:true});if(!live.current){s.getTracks().forEach(t=>t.stop());return}stream.current=s;
 const m=new MediaRecorder(s);recorder.current=m;const chunks:Blob[]=[];m.ondataavailable=e=>chunks.push(e.data);
 m.onstop=async()=>{release();if(!live.current)return;setRecording(false);setStatus("Transcribing locally");try{const form=new FormData();form.append("file",new Blob(chunks,{type:m.mimeType}),"voice.webm");const res=await apiFetch(api+"/advanced/transcribe",{method:"POST",body:form});const p=await res.json();if(!res.ok)throw Error(p.detail);if(live.current){onText(p.text);setStatus(p.text?"":"No speech recognized")}}catch(e){if(live.current)setStatus(String(e))}finally{if(live.current)setBusy(false)}};
 m.start();setRecording(true);setStatus("Listening locally");let analyser:AnalyserNode|undefined;try{const c=new AudioContext();ctx.current=c;analyser=c.createAnalyser();c.createMediaStreamSource(s).connect(analyser);void c.resume().catch(()=>{})}catch{/* manual stop remains */}
 const data=new Float32Array(analyser?.fftSize??2048);const began=performance.now();let last=began,heard=false,frames=0;
 timer.current=setInterval(()=>{if(m.state!=="recording")return;const now=performance.now();if(analyser&&ctx.current?.state==="running"){analyser.getFloatTimeDomainData(data);const rms=Math.sqrt(data.reduce((a,v)=>a+v*v,0)/data.length);if(rms>.015){frames++;if(frames>=3)heard=true;last=now}else frames=0}if(now-began>=60000||(heard&&now-last>=2000))m.stop()},100);
 }catch(e){release();setBusy(false);setRecording(false);setStatus(String(e))}}
 return <span className="voice-tools"><button type="button" disabled={busy&&!recording} onClick={()=>recording?recorder.current?.stop():void start()}>{recording?"Stop Whisper":"Local Whisper"}</button>{status&&<small role="status">{status}</small>}</span>
}
