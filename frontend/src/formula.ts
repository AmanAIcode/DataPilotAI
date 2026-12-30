export function calculate(formula:string,row:string[]){
 if(!formula.startsWith("="))throw Error("Begin with =")
 const code=formula.slice(1).toUpperCase().replace(/\s/g,"")
 function cell(ref:string){
  const value=row[(ref.length===3?26:0)+ref.charCodeAt(ref.length-2)-65]
  if(!value?.trim())throw Error("Missing cell "+ref)
  return value
 }
 const tokens=code.match(/(?:A[A-X]|[A-Z])1|\d+(?:\.\d+)?|[-+*/()]/g)??[]
 if(!tokens.length||tokens.join("")!==code)throw Error("Use a supported function or arithmetic expression.")
 let pos=0
 function atom():number{
   const v=tokens[pos++]
   if(!v)throw Error("Missing a value.")
   if(v==="-")return -atom()
   if(v==="("){const result=expression();if(tokens[pos++]!==")")throw Error("Close the parentheses.");return result}
   const n=Number(/^[A-Z]/.test(v)?cell(v):v)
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
