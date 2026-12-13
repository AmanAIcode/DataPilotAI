export function prettyLabel(k:string){return k.replaceAll("_"," ").replace(/^./,c=>c.toUpperCase())}
export function formatCell(k:string,v:unknown,currency="auto"):string{
 if(v==null)return "";
 if(!/^(?:-?\d+(?:\.\d+)?|[-+]?\d+\.\d+[eE][-+]?\d+)$/.test(String(v))||/(^id$|_id$|code|phone|postal)/i.test(k))return String(v);
 const n=Number(v);if(!Number.isFinite(n)||Math.abs(n)>Number.MAX_SAFE_INTEGER)return String(v);
 const explicit=/(^|_)inr($|_)/i.test(k)?"INR":/(^|_)usd($|_)/i.test(k)?"USD":currency;
 const money=/(salary|salaries|budget|revenue|expense|cost|price|profit|amount|spend)/i.test(k)&&!/(count|percent|ratio|rate)/i.test(k);
 return money&&["INR","USD"].includes(explicit)?new Intl.NumberFormat(explicit==="INR"?"en-IN":"en-US",{style:"currency",currency:explicit}).format(n):n.toLocaleString(undefined,{maximumFractionDigits:2});
}
