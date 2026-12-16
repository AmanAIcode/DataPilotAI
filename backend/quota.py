import os
from accounts import connection
from fastapi import HTTPException
AI_ROUTES={"/ask","/ask-and-execute","/agent","/developer","/sources/ask"}
def reserve(uid):
    user_limit=int(os.getenv("AI_DAILY_USER_LIMIT","10"))
    global_limit=int(os.getenv("AI_DAILY_GLOBAL_LIMIT","100"))
    if min(user_limit,global_limit)<1:raise HTTPException(503,"AI usage is disabled.")
    with connection() as c:
        c.execute("SELECT pg_advisory_xact_lock(720801)")
        day=c.execute("SELECT (now() AT TIME ZONE 'UTC')::date").fetchone()[0]
        total,personal=c.execute("SELECT COALESCE(sum(requests),0),COALESCE(sum(requests) FILTER (WHERE user_id=%s),0) FROM ai_daily_usage WHERE day=%s",(uid,day)).fetchone()
        if personal>=user_limit or total>=global_limit:raise HTTPException(429,"Daily AI question limit reached. Try again tomorrow (UTC).")
        c.execute("INSERT INTO ai_daily_usage(day,user_id,requests) VALUES(%s,%s,1) ON CONFLICT(day,user_id) DO UPDATE SET requests=ai_daily_usage.requests+1",(day,uid))
