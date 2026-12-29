import { useEffect, useRef, useState } from 'react'
import {
  ArrowRight, ArrowUpRight, ArrowUp, ChartNoAxesCombined, ChevronDown, CodeXml,
  Database, FileSpreadsheet, FileText, FileUp, Menu, MessageCircle, Pause, Play,
  Sparkles, Table2, X, type LucideIcon,
} from 'lucide-react'
import { Terrain } from './Terrain'
import './landing.css'

const examples = [
  {question:'How has revenue changed?', metric:'Monthly revenue', value:'$128,430', delta:'24.8%',
    data:[62,74,65,82,79,92,88,98,106,93,102.91,128.43],
    answer:'December was the strongest month. Revenue rose by $25,520 from November, after a dip in October.',
    sql:"SELECT month, SUM(revenue) AS revenue\nFROM sales GROUP BY month ORDER BY month;"},
  {question:'How many orders did we get?', metric:'Monthly orders', value:'3,842', delta:'12.6%',
    data:[1980,2090,2500,2400,2900,3200,2850,3120,3650,3070,3412,3842],
    answer:'Customers placed 3,842 orders in December, up 430 from November. September came second with 3,650 orders.',
    sql:"SELECT month, COUNT(*) AS orders\nFROM sales GROUP BY month ORDER BY month;"},
  {question:'Are customers spending more?', metric:'Average order value', value:'$33.43',delta:'10.9%',
    data:[31.31,35.41,26,34.17,27.24,28.75,30.88,31.41,29.04,30.29,30.16,33.43],
    answer:'The average order grew by $3.27 in December. February still had the highest average order at $35.41.',
    sql:"SELECT month, ROUND(AVG(revenue), 2) AS average_order\nFROM sales GROUP BY month ORDER BY month;"},
]
const steps: [LucideIcon,string,string][] = [
  [FileUp,'Bring your data','Connect a read-only PostgreSQL or MySQL database, or upload a spreadsheet or document. You can also explore the sample dataset in Intelligence.'],
  [MessageCircle,'Ask in your own words','Type or dictate a question in English, Hindi or Hinglish. Ask a follow-up to narrow your results.'],
  [ChartNoAxesCombined,'Check the answer','Inspect the generated SQL and results, explore a chart or build a forecast from a time series.'],
]
const questions=[
  ['Can I try it without an account?', 'Yes. The interactive demo on this page uses a sample year of sales. Sign in to analyze your own files and save your query history.'],
  ['Which files can I upload?', 'Upload CSV, TSV, XLSX, flat JSON or JSONL tables, text-based PDFs, TXT or Markdown files up to 5 MB each. Spreadsheets can have up to 20,000 rows. Scanned PDFs need text recognition before upload.'],
  ['Do I need to know SQL?', 'No. Ask a question in plain language. For structured data, you can inspect the generated SQL or choose SQL Developer mode to review a query before running it.'],
  ['What data goes to the AI provider?', 'Your questions, relevant schema information and selected document excerpts may be sent to the configured provider. For file analysis in Agent mode, you can opt in to sharing result rows for additional insights. Only upload data you have permission to share.'],
]
function Brand(){
  return <a className="dp-brand" href="#home"><img src="/pilot.svg" alt=""/>DataPilot<span>AI</span></a>
}
function Demo({active,choose,start}:{active:number;choose:(index:number)=>void;start:()=>void}){
  const [showSQL,setSQL]=useState(false)
  const sample=examples[active]
  const max=Math.max(...sample.data)
  return <section className="dp-demo dp-wrap" id="demo">
    <div>
      <div className="dp-kicker"><Sparkles size={16}/> Interactive demo</div>
      <h2>One dataset. <br/>Three questions.</h2>
      <p>Explore a year of sample sales. Choose a question to see the chart and the SQL behind it.</p>
      <div className="dp-prompts">{examples.map(({question},i)=>
        <button key={question} aria-pressed={active===i} onClick={()=>choose(i)}>{question}<ArrowRight size={17}/></button>)}</div>
      <button className="dp-link" onClick={start}>Analyze your own data <ArrowUpRight size={17}/></button>
    </div>
    <div className="dp-report">
      <header><span><Table2 size={17}/> sales.csv</span><span>Sample data</span></header>
      <div aria-live="polite">
        <div className="dp-stat">{sample.metric}<strong>{sample.value} <small>↗ {sample.delta}</small></strong></div>
        <div className="dp-chart" key={active}>
          {'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ').map((m,i)=>{
            const amount=sample.data[i]
            const label=active===0?'$'+amount+'k':active===1?amount.toLocaleString('en-US'):'$'+amount.toFixed(2)
            return <div key={m} tabIndex={0} aria-label={m+' '+label}><i style={{height:amount/max*100+'%',animationDelay:i*24+'ms'}} data-value={label}/><span>{m}</span></div>
          })}
        </div>
        <div className="dp-answer"><Sparkles size={18}/>{sample.answer}</div>
      </div>
      <button className="dp-code" aria-expanded={showSQL} onClick={()=>setSQL(!showSQL)}><CodeXml size={16}/>{showSQL?'Hide':'View'} SQL<ChevronDown size={14}/></button>
      {showSQL&&<pre>{sample.sql}</pre>}
    </div>
  </section>
}

export function Landing({open,closed}:{open:(signup:boolean)=>void;closed:boolean}){
  const [menu,setMenu]=useState(false)
  const [paused,setPaused]=useState(false)
  const [active,setActive]=useState(0)
  const start=()=>{setMenu(false);open(!closed)}
  const signIn=()=>{setMenu(false);open(false)}
  return <div className="dp" id="home">
    <header className="dp-nav dp-wrap">
      <Brand/>
      <nav id="dp-links" data-open={menu} onClick={()=>setMenu(false)}>
        <a href="#demo">Interactive demo</a><a href="#how">How it works</a><a href="#faq">FAQ</a>
        <button className="dp-mobile-login" onClick={signIn}>Sign in</button>
      </nav>
      <div className="dp-actions">
        <button className="dp-sign" onClick={signIn}>Sign in</button>
        <button className="dp-pill" onClick={start}>Get started <ArrowUpRight size={16}/></button>
        <button className="dp-menu" aria-controls="dp-links" aria-expanded={menu} aria-label="Menu" onClick={()=>setMenu(!menu)}>{menu?<X/>:<Menu/>}</button>
      </div>
    </header>
    <main>
      <section className="dp-hero">
        <div className="dp-wrap">
          <div className="dp-copy">
            <div className="dp-badge"><Sparkles size={15}/>AI-powered data analytics</div>
            <h1>Ask your data.<br/><span>See the story.</span></h1>
            <p>Turn spreadsheets, PDFs and databases into clear answers, interactive charts and forecasts. Just ask in plain language.</p>
            <div className="dp-cta">
              <button className="dp-main" onClick={start}>Start analyzing <ArrowRight size={19}/></button>
              <a href="#demo" onClick={()=>setActive(0)}><Play size={15} fill="currentColor"/>Try demo</a>
            </div>
          </div>
        </div>
        <div className="dp-scene" data-paused={paused}>
          <Terrain paused={paused}/>
          <div className="dp-pins">
            {examples.slice(0,2).map((s,i)=><a key={s.metric} className={'dp-pin pin-'+i} href="#demo" onClick={()=>setActive(i)} aria-label={'Explore sample '+s.metric}>
              <span>{i?'Orders':'Revenue'} <ArrowUpRight size={14}/></span>
              <div><b>{s.value}</b><small>↗ {s.delta}</small></div>
              {i===0?<svg viewBox="0 0 164 38" aria-hidden="true">
                <defs><linearGradient id="glow" x2="0" y2="1"><stop stopColor="#ff8f68" stopOpacity=".5"/><stop offset="1" stopColor="#ff8f68" stopOpacity="0"/></linearGradient></defs>
                <path d="M0 31 12 26 21 28 34 16 46 20 55 17 65 24 79 16 90 18 102 10 116 14 129 6 144 12 162 2V38H0Z" fill="url(#glow)"/>
                <path d="M0 31 12 26 21 28 34 16 46 20 55 17 65 24 79 16 90 18 102 10 116 14 129 6 144 12 162 2" stroke="#ffab83" strokeWidth="2" fill="none" strokeLinejoin="round"/>
              </svg>:<div className="dp-mini">{s.data.map((n,j)=><i key={j} style={{height:((n-1450)/25)+'%'}}/>)}</div>}
              <i className="dp-stem"/>
            </a>)}
          </div>
          <button className="dp-pause" aria-label={paused?'Play animation':'Pause animation'} onClick={()=>setPaused(!paused)}>{paused?<Play size={13}/>:<Pause size={13}/>}</button>
        </div>
      </section>
      <div className="dp-formats"><div className="dp-wrap">
        <span>Works with</span>
        <b><FileSpreadsheet/>Excel</b><b><Table2/>CSV</b><b><FileText/>PDF</b><b><Database/>PostgreSQL</b>
      </div></div>
      <Demo active={active} choose={setActive} start={start}/>
      <section className="dp-how dp-wrap" id="how">
        <div className="dp-kicker">How it works</div>
        <h2>From file to forecast.</h2>
        <div>{steps.map(([Icon,title,copy],i)=><article key={title}><div><Icon size={26}/><span>0{i+1}</span></div><h3>{title}</h3><p>{copy}</p></article>)}</div>
      </section>
      <section className="dp-faq dp-wrap" id="faq">
        <div><div className="dp-kicker">FAQ</div><h2>Good to know.</h2></div>
        <div>{questions.map(([q,a])=><details key={q}><summary>{q}<ChevronDown size={19}/></summary><p>{a}</p></details>)}</div>
      </section>
      <section className="dp-outro"><h2>What will you discover?</h2><button className="dp-main" onClick={start}>Start analyzing <ArrowRight size={18}/></button></section>
    </main>
    <footer className="dp-wrap" style={{flexWrap:"wrap",gap:20}}><Brand/><a href="/privacy.html">Privacy Policy</a><a href="/terms.html">Terms of Service</a><a href="#home">Back to top <ArrowUp size={16}/></a></footer>
  </div>
}

export function LoginDialog({children,close,busy}:{children:React.ReactNode;close:()=>void;busy:boolean}){
  const dialog=useRef<HTMLDialogElement>(null)
  useEffect(()=>{
    const el=dialog.current!
    el.showModal()
    return ()=>el.close()
  },[])
  return <dialog ref={dialog} className="dp-dialog" aria-labelledby="login-title"
    onCancel={e=>{e.preventDefault();if(!busy)close()}}
    onClick={e=>{if(e.target===dialog.current&&!busy) close()}}>
    <div>
      <button className="dp-close" aria-label="Close" onClick={close} disabled={busy}><X size={20}/></button>
      <img src="/pilot.svg" alt="DataPilot AI" width={42}/>
      {children}
    </div>
  </dialog>
}
