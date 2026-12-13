import json
import os
import time
import uuid
import sqlite3
from pathlib import Path
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field
from psycopg import sql
import psycopg
from db import get_readonly_connection
from schema_engine import discover
from ai import complete

router = APIRouter()
# Local single-user metadata, separate from read-only business database.
def history_db():
    path = Path(os.getenv("DATAPILOT_HISTORY_PATH", str(Path.home()/".datapilot"/"history.sqlite3")))
    path.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(path, timeout=5)
    conn.execute("CREATE TABLE IF NOT EXISTS history (id TEXT PRIMARY KEY, created REAL, payload TEXT, favorite INTEGER DEFAULT 0)")
    return conn

def save_history(payload):
    try:
        with history_db() as conn:
            conn.execute("INSERT INTO history VALUES (?, ?, ?, 0)", (str(uuid.uuid4()), time.time(), json.dumps(payload, default=str)))
            conn.execute("DELETE FROM history WHERE id IN (SELECT id FROM history ORDER BY created DESC LIMIT -1 OFFSET 200)")
    except (sqlite3.Error, OSError):
        return False
    return True

@router.get("/history")
def history():
    with history_db() as conn:
        return [{"id":i,"created":t,"favorite":bool(f),**json.loads(p)} for i,t,p,f in conn.execute("SELECT id,created,payload,favorite FROM history ORDER BY created DESC")]

class HistoryAction(BaseModel):
    id: str = ""
    action: str

@router.post("/history/action")
def history_action(request: HistoryAction):
    with history_db() as conn:
        if request.action == "favorite":
            conn.execute("UPDATE history SET favorite=1-favorite WHERE id=?", (request.id,))
        elif request.action == "delete":
            conn.execute("DELETE FROM history WHERE id=?", (request.id,))
        elif request.action == "clear":
            conn.execute("DELETE FROM history")
        else:
            raise HTTPException(400,"Unknown history action")
    return {"ok":True}

@router.get("/preview/{table}")
def preview(table: str, offset: int = Query(0,ge=0,le=10000), sort: str = "", descending: bool = False):
    schema = discover()
    if table not in schema["tables"]:
        raise HTTPException(404,"Table not permitted")
    columns = [c["name"] for c in schema["tables"][table]]
    if sort and sort not in columns:
        raise HTTPException(400,"Unknown sort column")
    order = [sort] if sort else [k["column"] for k in schema["keys"] if k["table"]==table and k["kind"]=="p"]
    if not order:
        order = columns[:1]
    statement = sql.SQL("SELECT * FROM {}.{} ORDER BY {} LIMIT 26 OFFSET %s").format(sql.Identifier("public"),sql.Identifier(table),sql.SQL(", ").join(sql.SQL("{} {}").format(sql.Identifier(col),sql.SQL("DESC" if descending else "ASC")) for col in order))
    try:
        with get_readonly_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(statement,(offset,))
                rows=cur.fetchall()
        return {"columns":columns,"results":[dict(zip(columns,[v if v is None or isinstance(v,(str,int,float,bool)) else str(v) for v in row])) for row in rows[:25]],"more":len(rows)>25}
    except psycopg.Error:
        raise HTTPException(400,"Preview unavailable")

class DeveloperRequest(BaseModel):
    question: str = Field(min_length=1,max_length=1000)

@router.post("/developer")
def developer(request: DeveloperRequest):
    answer=complete("You are a PostgreSQL tutor. Generate, explain or review SQL as requested. Never claim execution or validation. Clearly identify destructive statements and assumptions. Return concise SQL and explanation. Schema metadata: "+json.dumps(discover())+"\nRequest: "+request.question)
    return {"answer":answer}
