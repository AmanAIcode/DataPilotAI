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
from accounts import connection
from fastapi import Request
from typing import Literal
from psycopg.types.json import Jsonb

Mode = Literal["analytics","developer","agent"]
def save_history(payload, uid, mode):
    try:
        with connection() as c:
            c.execute("INSERT INTO app_history(id,user_id,mode,created,payload) VALUES (%s,%s,%s,%s,%s)",(str(uuid.uuid4()),uid,mode,time.time(),Jsonb(payload)))
        return True
    except psycopg.Error:
        return False

@router.get("/history")
def history(request: Request, mode: Mode="analytics"):
    with connection() as c:
        return [{"id":i,"created":t,"favorite":f,**p} for i,t,p,f in c.execute("SELECT id,created,payload,favorite FROM app_history WHERE user_id=%s AND mode=%s ORDER BY created DESC LIMIT 200",(request.state.user["id"],mode))]

class HistoryAction(BaseModel):
    id: str=""
    action: Literal["favorite","delete","clear"]
    mode: Mode="analytics"

@router.post("/history/action")
def history_action(body: HistoryAction, request: Request):
    uid=request.state.user["id"]
    with connection() as c:
        if body.action=="clear":
            c.execute("DELETE FROM app_history WHERE user_id=%s AND mode=%s",(uid,body.mode))
        elif body.action=="delete":
            c.execute("DELETE FROM app_history WHERE user_id=%s AND mode=%s AND id=%s",(uid,body.mode,body.id))
        else:
            c.execute("UPDATE app_history SET favorite=NOT favorite WHERE user_id=%s AND mode=%s AND id=%s",(uid,body.mode,body.id))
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
    language: Literal["auto","hi","en"]="auto"

@router.post("/developer")
def developer(request: DeveloperRequest, http_request: Request):
    answer=complete("You are a PostgreSQL tutor. Understand Hindi, English and Hinglish. Translate intent internally. Respond in "+request.language+" (auto means user language). Generate, explain or review SQL as requested. Never claim execution or validation. Clearly identify destructive statements and assumptions. Return concise SQL and explanation. Schema metadata: "+json.dumps(discover())+"\nRequest: "+request.question)
    return {"answer":answer,"history_saved":save_history({"your_question":request.question,"answer":answer},http_request.state.user["id"],"developer")}


class ArchiveRequest(BaseModel):
    source: str = Field(min_length=1, max_length=120)
    mode: Mode
    action: Literal["list", "delete", "clear", "clear_account"] = "list"
    entry: str = Field(default="", max_length=100)
    offset: int = Field(default=0, ge=0, le=2147483647)
    search: str = Field(default="", max_length=200)
    favorites: bool = False
    limit: int = Field(default=15, ge=1, le=30)


@router.post("/history/archive")
def archive(body: ArchiveRequest, request: Request):
    uid = request.state.user["id"]
    with connection() as c:
        if body.action == "clear_account":
            c.execute("DELETE FROM source_history WHERE user_id=%s", (uid,))
            c.execute("DELETE FROM app_history WHERE user_id=%s", (uid,))
            return {"ok": True}

        demo = body.source == "demo"
        # Only server-defined identifiers and clauses are composed into SQL.
        table = sql.Identifier("app_history" if demo else "source_history")
        where = sql.SQL("user_id=%s AND mode=%s")
        args = [uid, body.mode]
        if not demo:
            kind, _, ident = body.source.partition(":")
            if kind not in ("file", "document", "postgres") or not ident:
                raise HTTPException(400, "Choose a saved source.")
            where += sql.SQL(" AND kind=%s AND source_id=%s")
            args.extend([kind, ident])

        if body.action in ("clear", "delete"):
            if body.action == "delete":
                if not body.entry:
                    raise HTTPException(400, "Choose a question.")
                where += sql.SQL(" AND id::text=%s")
                args.append(body.entry)
            result = c.execute(sql.SQL("DELETE FROM {} WHERE {}").format(table, where), args)
            if body.action == "delete" and not result.rowcount:
                raise HTTPException(404, "Question not found.")
            return {"ok": True}

        if body.search:
            where += sql.SQL(""" AND strpos(lower(concat_ws(' ',payload->>'your_question',
                payload->>'sql',payload->>'generated_sql',payload->>'answer')),lower(%s))>0""")
            args.append(body.search)
        if demo and body.favorites:
            where += sql.SQL(" AND favorite")
        fields = sql.SQL("created,favorite" if demo else "NULL,false")
        order = sql.SQL("created DESC,id DESC" if demo else "id DESC")
        query = sql.SQL("SELECT id,payload,{} FROM {} WHERE {} ORDER BY {} LIMIT %s OFFSET %s")
        rows = c.execute(query.format(fields,table,where,order),
                         [*args,body.limit+1,body.offset]).fetchall()
        return {"entries":[{**payload,"id":str(i),"created":created,"favorite":favorite}
                           for i,payload,created,favorite in rows[:body.limit]],
                "more":len(rows)>body.limit}
