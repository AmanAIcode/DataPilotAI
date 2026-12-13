import {useState} from "react";
import {Copy} from "lucide-react";
export function SqlCode({code}:{code:string}){
 const tokens=code.split(/('(?:''|[^'])*'|--[^\n]*|\b(?:SELECT|FROM|WHERE|JOIN|LEFT|RIGHT|INNER|OUTER|ON|GROUP|BY|ORDER|HAVING|LIMIT|OFFSET|WITH|AS|CREATE|OR|REPLACE|FUNCTION|TRIGGER|RETURNS|RETURN|BEGIN|END|IF|THEN|ELSE|RAISE|EXCEPTION|INSERT|UPDATE|DELETE|ALTER|TABLE|DROP|INTO|VALUES|SET|BEFORE|AFTER|FOR|EACH|ROW|EXECUTE|PROCEDURE|LANGUAGE|AND|NOT|NULL|UNION|OVER|PARTITION|CASE|WHEN|SUM|COUNT|AVG|MAX|MIN)\b)/gi);
 return <code>{tokens.map((t,i)=><span key={i} className={i%2===0?"":t.startsWith("'")?"sql-string":t.startsWith("--")?"sql-comment":"sql-keyword"}>{t}</span>)}</code>;
}
function CodePanel({code,language}:{code:string;language:string}){
 const [status,setStatus]=useState("Copy code");
 return <div className="sql-panel"><div className="sql-heading"><strong>{language||"Code"}</strong><button className="secondary-button" onClick={async()=>{try{await navigator.clipboard.writeText(code);setStatus("Copied")}catch{setStatus("Copy unavailable")}}}><Copy size={14}/>{status}</button></div><pre><SqlCode code={code}/></pre></div>;
}
function inline(text:string){return text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((t,i)=>t.startsWith("**")&&t.endsWith("**")?<strong key={i}>{t.slice(2,-2)}</strong>:t.startsWith("`")&&t.endsWith("`")?<code key={i}>{t.slice(1,-1)}</code>:t)}
export function DeveloperResponse({text}:{text:string}){
 const parts=text.split(/(```[^\n]*\n[\s\S]*?```)/g);
 return <div className="developer-response">{parts.map((part,i)=>{if(part.startsWith("```")&&part.endsWith("```")){const end=part.indexOf("\n");return <CodePanel key={i} language={part.slice(3,end).trim()} code={part.slice(end+1,-3).trim()}/>;}return <div key={i}>{part.split("\n").map((line,j)=>{const h=line.match(/^#{1,6}\s+(.+)$/);return h?<h3 key={j}>{inline(h[1])}</h3>:line.trim()?<p key={j}>{inline(line.replace(/^[-*]\s+/,"• "))}</p>:null})}</div>})}</div>;
}
