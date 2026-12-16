import io, os, tempfile, threading, json
from fastapi import APIRouter, HTTPException, Request, UploadFile, File
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from db import get_readonly_connection
from schema_engine import discover
from sql_guard import validate_sql
from intelligence import Analysis, analyze, load
from openpyxl import Workbook
from reportlab.platypus import SimpleDocTemplate, Paragraph, Spacer, Table, TableStyle
from reportlab.lib.styles import getSampleStyleSheet
from reportlab.lib import colors
from xml.sax.saxutils import escape

router=APIRouter(prefix="/advanced")
class SQLRequest(BaseModel):
    sql:str=Field(min_length=1,max_length=6000)

@router.post("/explain")
def explain(body:SQLRequest):
    import psycopg
    safe=validate_sql(body.sql,discover()["tables"])
    try:
        with get_readonly_connection() as c:
            c.execute("SET LOCAL statement_timeout = '5s'")
            plan=c.execute("EXPLAIN (FORMAT JSON) "+safe).fetchone()[0]
    except psycopg.Error:
        raise HTTPException(400,"PostgreSQL could not plan this query. Check syntax and schema.")
    notes=[]
    def walk(node):
        if node.get("Node Type")=="Seq Scan" and node.get("Filter"):
            notes.append("Review selectivity and existing indexes for "+str(node.get("Relation Name"))+" using filter "+str(node.get("Filter"))+"; sequential scans can be optimal for small tables.")
        if node.get("Node Type")=="Sort":
            notes.append("Review sort keys and estimated rows; an appropriate index may help some workloads.")
        for child in node.get("Plans",[]): walk(child)
    walk(plan[0]["Plan"])
    return {"sql":safe,"plan":plan,"advice":list(dict.fromkeys(notes)) or ["No simple scan/sort advisory triggered."],"limitations":"Estimated plan only; query not executed. No index is created."}

@router.post("/report/{format}")
def report(format:str,body:Analysis,request:Request):
    if format not in ("xlsx","pdf"): raise HTTPException(400,"Unsupported report format")
    result=analyze(load(request.state.user["id"],body.dataset),body)
    sections={"History":result["history"],"Forecast":result["forecast"],"Evaluation":[result["evaluation"]],"Model validation":result["model_scores"],"Anomalies":result["anomalies"],"Clusters":result["clusters"],"Scenario":[result["scenario"]] if result["scenario"] else [],"Recommendations":[{"note":v} for v in result["recommendations"]+[result["limitations"]]]}
    out=io.BytesIO()
    if format=="xlsx":
        wb=Workbook();wb.remove(wb.active)
        for name,rows in sections.items():
            ws=wb.create_sheet(name)
            if rows:
                keys=list(rows[0]);ws.append(keys)
                for row in rows: ws.append([("'"+v if isinstance(v,str) and v.startswith(("=","+","-","@")) else v) for v in [row.get(k) for k in keys]])
                ws.freeze_panes="A2"
        wb.save(out)
        media="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    else:
        styles=getSampleStyleSheet()
        story=[Paragraph("DataPilot AI | Intelligence report",styles["Title"]),Paragraph("Synthetic demonstration" if body.dataset=="demo" else "Uploaded dataset",styles["Normal"])]
        for name,rows in sections.items():
            story.append(Paragraph(name,styles["Heading2"]))
            if not rows: continue
            if name=="Recommendations":
                story.extend(Paragraph(escape(r["note"]),styles["BodyText"]) for r in rows)
                continue
            keys=list(rows[0])
            table=Table([[Paragraph(escape(k.replace("_"," ")),styles["Normal"]) for k in keys]]+[[Paragraph(escape(str(row.get(k,""))),styles["Normal"]) for k in keys] for row in rows],repeatRows=1)
            table.setStyle(TableStyle([("BACKGROUND",(0,0),(-1,0),colors.lightgrey),("VALIGN",(0,0),(-1,-1),"TOP"),("GRID",(0,0),(-1,-1),.25,colors.grey)]))
            story.extend([table,Spacer(1,10)])
        SimpleDocTemplate(out).build(story)
        media="application/pdf"
    out.seek(0)
    return StreamingResponse(out,media_type=media,headers={"Content-Disposition":"attachment; filename=datapilot-report."+format})

_lock=threading.Lock()
_model=None
@router.post("/transcribe")
def transcribe(file:UploadFile=File(...)):
    global _model
    if os.getenv("ENABLE_LOCAL_WHISPER","true").lower()!="true":raise HTTPException(503,"Local transcription disabled on this host. Use browser voice input.")
    raw=file.file.read(10*1024*1024+1)
    if not raw or len(raw)>10*1024*1024: raise HTTPException(400,"Audio limit is 10 MB.")
    if not _lock.acquire(blocking=False): raise HTTPException(429,"Speech engine busy.")
    path=None
    try:
        from faster_whisper import WhisperModel
        if _model is None:
            _model=WhisperModel(os.getenv("WHISPER_MODEL","small"),device="cpu",compute_type="int8")
        with tempfile.NamedTemporaryFile(delete=False,suffix=".webm") as tmp:
            path=tmp.name;tmp.write(raw)
        segments,info=_model.transcribe(path,beam_size=1,best_of=1,vad_filter=True,condition_on_previous_text=False)
        text=" ".join(s.text.strip() for s in segments if s.end<=65)
        return {"text":text[:1000],"language":info.language}
    except Exception:
        raise HTTPException(503,"Local transcription unavailable. Check model download and audio format.")
    finally:
        if path: os.unlink(path)
        _lock.release()
