import { useState } from "react"
import { CheckCircle2, Database, LoaderCircle, LockKeyhole, Server } from "lucide-react"
import { apiFetch } from "./api"
import "./connect.css"

type Engine = "postgres"|"mysql"
const engines = {
  postgres:{label:"PostgreSQL",port:5432,example:"ep-example.eu-central-1.aws.neon.tech",help:"Neon direct endpoints, Azure PostgreSQL and Supabase session poolers. Use the public schema."},
  mysql:{label:"MySQL",port:3306,example:"example.mysql.database.azure.com",help:"Azure Database for MySQL or PlanetScale hosts under connect.psdb.cloud. Requires MySQL 8 compatible grants and timeouts."}
}

export function Connect({api,onOpen,refresh}:{api:string;onOpen:(id:string)=>void;refresh:()=>Promise<void>}){
  const [engine,setEngine]=useState<Engine>("postgres")
  const [verified,setVerified]=useState<string[]>([])
  const [error,setError]=useState("")
  const [pending,setPending]=useState(false)
  const config=engines[engine]
  const reset=()=>{setVerified([]);setError("")}
  async function submit(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault()
    if(pending)return
    const form=e.currentTarget
    const action=(e.nativeEvent as SubmitEvent).submitter?.getAttribute("value")==="save" && verified.length?"connect":"test"
    const body={...Object.fromEntries(new FormData(form)),engine,port:config.port,sslmode:"verify-full"}
    setPending(true)
    setError("")
    try{
      const response=await apiFetch(api+"/sources/"+action,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body)})
      const data=await response.json()
      if(!response.ok)throw Error(data.detail||"Connection failed.")
      if(action==="test")setVerified(Object.keys(data.tables))
      else{
        form.reset()
        reset()
        await refresh()
        onOpen("postgres:"+data.id)
      }
    }catch(e){setError(e instanceof Error?e.message:"Please retry the connection.")}
    finally{setPending(false)}
  }
  return <section className="connect-panel">
    <div className="db-picker">
      {(["postgres","mysql"] as Engine[]).map((key,i)=>
        <button key={key} aria-pressed={engine===key} disabled={pending} onClick={()=>{reset();setEngine(key)}}>
          {i?<Server/>:<Database/>}<span>{engines[key].label}<small>Port {engines[key].port}</small></span>
          {engine===key&&<CheckCircle2 size={18}/>}
        </button>)}
    </div>
    <p>{config.help} Other hosts require administrator approval. Use a public IPv4 endpoint and a dedicated SELECT-only user.</p>
    <form key={engine} autoComplete="off" onChange={reset} onSubmit={submit}>
      <fieldset disabled={pending}>
        <label>Connection name<input name="name" required maxLength={100} placeholder="Sales reports"/></label>
        <label>Database name<input name="database" required maxLength={100} placeholder="analytics"/></label>
        <label>Host<input name="host" required maxLength={253} autoCapitalize="none" spellCheck={false} placeholder={config.example}/></label>
        <label>Read-only username<input name="username" required maxLength={100} autoCapitalize="none" placeholder="datapilot_reader"/></label>
        <label>Database password<input name="password" required maxLength={500} type="password" autoComplete="new-password" placeholder="Enter the reader password"/></label>
      </fieldset>
      <p><LockKeyhole size={16}/>Verified TLS required. Testing reads table metadata. Saving encrypts the credentials for future queries.</p>
      {error&&<p role="alert">{error}</p>}
      {!!verified.length&&<div className="db-verified" role="status"><CheckCircle2 size={18}/>Connected · {verified.length} readable {verified.length===1?"table":"tables"}<small>{verified.slice(0,6).join(", ")}{verified.length>6?"…":""}</small></div>}
      <button disabled={pending} className="secondary-button" value="test">Test connection</button>
      <button disabled={!verified.length||pending} className="primary-button" value="save">Save and open</button>
      {pending&&<LoaderCircle className="spinning" size={20}/>}
    </form>
  </section>
}
