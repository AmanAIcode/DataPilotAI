from collections import deque
from threading import Lock
from datetime import datetime, timezone

_lock = Lock()
_events = deque(maxlen=1000)
def record(success, elapsed):
    with _lock:
        _events.append({"success":success,"ms":round(elapsed*1000),"time":datetime.now(timezone.utc).isoformat()})
def snapshot():
    with _lock:
        events = list(_events)
    return {"queries":len(events),"successful":sum(e["success"] for e in events),
            "average_ms":round(sum(e["ms"] for e in events)/len(events)) if events else None,
            "recent":events[-20:],"scope":"Last 1000 execution requests in this server process"}
