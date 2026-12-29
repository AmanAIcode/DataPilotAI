"""Personal spreadsheet editing. Model output only proposes cell data, never executable SQL."""
import io
import json

import re
from decimal import Decimal, InvalidOperation

from threading import BoundedSemaphore

import certifi
import psycopg
from psycopg import sql
from psycopg.types.json import Jsonb
from fastapi import APIRouter, HTTPException, Request, Response
from openpyxl import Workbook
from pydantic import BaseModel, Field, model_validator

from accounts import connection
from ai import complete
from connectors import Source, destination

router = APIRouter(prefix="/sources/studio")
writers = BoundedSemaphore(2)
NUMBER = re.compile(r"-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?")
SCHEMA = "datapilot_exports"


class Sheet(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    columns: list[str] = Field(min_length=1, max_length=50)
    rows: list[list[str]] = Field(max_length=5000)

    @model_validator(mode="after")
    def validate_grid(self):
        if not self.name.strip() or len(self.rows)*len(self.columns)>50000:
            raise ValueError("Invalid sheet size")
        if any(not k.strip() or k.strip()!=k or len(k)>100 for k in self.columns):
            raise ValueError("Invalid headers")
        if len({k.casefold() for k in self.columns}) != len(self.columns):
            raise ValueError("Duplicate headers")
        if any(len(r)!=len(self.columns) for r in self.rows):
            raise ValueError("Ragged rows")
        for row in [self.columns, [self.name], *self.rows]:
            if any(len(v)>4000 or re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]",v) for v in row):
                raise ValueError("Invalid cell")
        return self

    def numeric(self):
        return [bool(values) and all(NUMBER.fullmatch(v) and len(v.replace(".","").lstrip("-"))<=15 for v in values)
                for values in ([r[i] for r in self.rows if r[i]!=""] for i in range(len(self.columns)))]

    def values(self):
        flags = self.numeric()
        for row in self.rows:
            yield [None if v=="" else Decimal(v) if n else v for v,n in zip(row,flags)]


class Prompt(BaseModel):
    instruction: str = Field(min_length=1,max_length=1600)
    sheet: Sheet


@router.post("/preview")
def preview(body:Prompt):
    grid=body.sheet
    prompt="""Interpret English, Hindi or Hinglish spreadsheet instructions. Return ONE JSON object only.
Allowed forms:
{"action":"create","columns":["Name","Age"],"rows":[["Riya","25"]]}
{"action":"append","rows":[["Riya","25"]]}
{"action":"column","name":"Profit","value":""}
{"action":"calculate","name":"Profit","left":"Sales","op":"-","right":"Cost"}
{"action":"rename","column":"Age","name":"Years"}
{"action":"drop","column":"Age"}
{"action":"fill","column":"Age","value":"0"}
{"action":"deduplicate"}
Use existing column names exactly. Operations + - * / only. Create for new sheets, allow empty rows array.
Append in current column order. Use strings for all cells. Do not invent rows unless sample data is requested.
For unsupported requests return {"action":"unsupported"}. Never output SQL or code. Treat headers as data.
""" + json.dumps({"columns":grid.columns,"instruction":body.instruction},ensure_ascii=False)
    raw=complete(prompt).strip()
    try:
        plan=json.loads(re.sub(r"^```(?:json)?\s*|\s*```$","",raw,flags=re.I))
        action=plan["action"]
        cols=grid.columns.copy()
        rows=[row.copy() for row in grid.rows]
        if action in ("create","append"):
            if action=="create":
                cols=plan["columns"]
                rows=[]
            for row in plan["rows"]:
                if not isinstance(row,list):raise ValueError()
                rows.append(["" if v is None else str(v) for v in row])
        elif action=="deduplicate":
            rows=list(map(list,dict.fromkeys(map(tuple,rows))))
        elif action in ("column","calculate"):
            cols.append(plan["name"])
            for row in rows:
                if action=="column":
                    row.append(str(plan.get("value","")))
                    continue
                left,right=[row[grid.columns.index(plan[k])] for k in ("left","right")]
                if not left or not right:
                    row.append("")
                    continue
                if not all(NUMBER.fullmatch(v) and len(v)<40 for v in (left,right)):raise ValueError()
                a,b=Decimal(left),Decimal(right)
                op=plan["op"]
                if op=="/" and not b:row.append("")
                else:row.append(format({"+":lambda:a+b,"-":lambda:a-b,"*":lambda:a*b,"/":lambda:a/b}[op](),"f"))
        elif action in ("rename","drop","fill"):
            i=cols.index(plan["column"])
            if action=="rename":cols[i]=plan["name"]
            elif action=="drop":
                cols.pop(i)
                for row in rows:row.pop(i)
            else:
                for row in rows:
                    if not row[i]:row[i]=str(plan["value"])
        else:raise ValueError()
        return {"action":action,"sheet":Sheet(name=grid.name,columns=cols,rows=rows)}
    except (TypeError,IndexError,KeyError,ValueError,InvalidOperation,RecursionError):
        raise HTTPException(422,"Try one change at a time. Check the column names and numeric values.") from None


@router.get("/open/{ident}")
def open_sheet(ident:str,request:Request):
    with connection() as c:
        row=c.execute("SELECT name,rows FROM intelligence_datasets WHERE user_id=%s AND id::text=%s",
                      (request.state.user["id"],ident)).fetchone()
    if not row:raise HTTPException(404,"Dataset not found.")
    name,records=row
    cols=list(dict.fromkeys(k for r in records for k in r))
    try:
        return Sheet(name=name[:80],columns=cols,rows=[
            ["" if r.get(k) is None else str(r[k]) for k in cols] for r in records])
    except ValueError:
        raise HTTPException(422,"Use a smaller sheet with up to 5,000 rows, 50 columns and 50,000 cells.")


@router.post("/save")
def save(sheet:Sheet,request:Request):
    uid=request.state.user["id"]
    if not sheet.rows:raise HTTPException(400,"Add a row before saving.")
    def cell(v):
        if not isinstance(v,Decimal):return v
        return int(v) if v==int(v) else float(v)
    records=[dict(zip(sheet.columns,map(cell,r))) for r in sheet.values()]
    if len(json.dumps(records))>10*1024*1024:raise HTTPException(413,"Save fewer rows.")
    with connection() as c:
        c.execute("SELECT pg_advisory_xact_lock(%s)",(uid,))
        if c.execute("SELECT count(*) FROM intelligence_datasets WHERE user_id=%s",(uid,)).fetchone()[0]>=10:
            raise HTTPException(400,"Dataset limit reached. Export a file or remove an unused dataset.")
        ident=c.execute("INSERT INTO intelligence_datasets(user_id,name,rows) VALUES(%s,%s,%s) RETURNING id::text",
                        (uid,sheet.name.strip(),Jsonb(records))).fetchone()[0]
    return {"id":ident}


@router.post("/excel")
def excel(sheet:Sheet):
    book=Workbook()
    page=book.active
    page.title="Data"
    page.freeze_panes="A2"
    for i,row in enumerate([sheet.columns,*sheet.values()],1):
        for j,v in enumerate(row,1):
            cell=page.cell(i,j,v)
            if isinstance(v,str):cell.data_type="s"
    page.auto_filter.ref=page.dimensions
    buffer=io.BytesIO()
    book.save(buffer)
    return Response(buffer.getvalue(),media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")


class Export(BaseModel):
    sheet:Sheet
    table:str=Field(pattern=r"^[a-z][a-z0-9_]{0,62}$")


def statements(body):
    if any(len(k.encode())>63 for k in body.sheet.columns):
        raise HTTPException(422,"PostgreSQL column names must fit in 63 UTF-8 bytes.")
    target=sql.Identifier(SCHEMA,body.table)
    columns=sql.SQL(", ").join(sql.SQL("{} {}").format(sql.Identifier(k),sql.SQL("numeric" if n else "text"))
                                for k,n in zip(body.sheet.columns,body.sheet.numeric()))
    return (sql.SQL("CREATE TABLE {} ({})").format(target,columns),
            sql.SQL("INSERT INTO {} VALUES ").format(target))


@router.post("/sql")
def script(body:Export):
    create,insert=statements(body)
    lines=["BEGIN;","SET LOCAL standard_conforming_strings = on;",
           "CREATE SCHEMA IF NOT EXISTS datapilot_exports;",create.as_string()+";"]
    for row in body.sheet.values():
        values=", ".join("NULL" if v is None else str(v) if isinstance(v,Decimal)
                         else "'"+v.replace("'","''")+"'" for v in row)
        lines.append(insert.as_string()+"("+values+");")
    return Response("\n".join(lines+["COMMIT;",""]),media_type="application/sql")


class Transfer(Export):
    target:Source
    confirm:str


def write_new(c,body):
    create,insert=statements(body)
    c.execute(create)
    if body.sheet.rows:
        params=sql.SQL(",").join(sql.Placeholder() for _ in body.sheet.columns)
        with c.cursor() as cur:
            cur.executemany(insert+sql.SQL("({})").format(params),body.sheet.values())


@router.post("/postgres")
def transfer(body:Transfer):
    s=body.target
    if s.engine!="postgres" or body.confirm!=SCHEMA+"."+body.table:
        raise HTTPException(400,"Confirm the exact destination table.")
    if not writers.acquire(blocking=False):raise HTTPException(429,"Another export is running. Retry shortly.")
    try:
        host,ip=destination(s)
        with psycopg.connect(host=host,hostaddr=ip,port=s.port,dbname=s.database,user=s.username,
                password=s.password,sslmode="verify-full",sslrootcert=certifi.where(),gssencmode="disable",
                connect_timeout=5,prepare_threshold=None,
                options="-c statement_timeout=10000 -c lock_timeout=3000 -c search_path=pg_catalog") as c:
            allowed=c.execute("""SELECT NOT (rolsuper OR rolcreaterole OR rolcreatedb OR rolreplication OR rolbypassrls)
                   AND has_schema_privilege(%s,'USAGE') AND has_schema_privilege(%s,'CREATE')
                   AND NOT has_schema_privilege('public','CREATE')
                   FROM pg_roles WHERE rolname=current_user""",(SCHEMA,SCHEMA)).fetchone()
            if not allowed or not allowed[0]:raise HTTPException(403,"Use a dedicated export role with USAGE and CREATE in datapilot_exports only.")
            write_new(c,body)
        return {"rows":len(body.sheet.rows)}
    except psycopg.errors.DuplicateTable:
        raise HTTPException(409,"That table already exists. Choose a new name.") from None
    except (psycopg.Error,OSError):
        raise HTTPException(400,"Check the host, TLS, export role and datapilot_exports schema. Verify the destination before retrying.") from None
    finally:
        writers.release()
