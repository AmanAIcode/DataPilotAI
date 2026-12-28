"""Account-scoped file analytics and deterministic decision pipeline."""
import csv, io, json, zipfile
from pathlib import Path
import numpy as np
import pandas as pd
from fastapi import APIRouter, HTTPException, Request, UploadFile, File
from pydantic import BaseModel, Field
from psycopg.types.json import Jsonb
from accounts import connection

router = APIRouter(prefix="/intelligence")
MAX_BYTES = 5 * 1024 * 1024
MAX_ROWS = 20000

def demo():
    rng = np.random.default_rng(42)
    t = np.arange(47)
    revenue = np.round(250000 + 4200*t + 25000*np.sin(t*2*np.pi/12) + rng.normal(0,9000,47),2)
    expenses = np.round(revenue*.72 + rng.normal(0,7000,47),2)
    expenses[29] += 95000
    return pd.DataFrame({"month":pd.date_range("2023-01-01",periods=47,freq="MS").strftime("%Y-%m-%d"),"revenue":revenue,"expenses":expenses,"profit":np.round(revenue-expenses,2)})

def clean(df):
    if len(df)>MAX_ROWS or len(df.columns)>50 or not len(df):
        raise HTTPException(400,"Use 1–20,000 rows and at most 50 columns.")
    df.columns = [str(c).strip()[:100] for c in df.columns]
    if any(not c for c in df.columns) or len(set(df.columns))!=len(df.columns):
        raise HTTPException(400,"Column names must be nonempty and unique.")
    df = df.replace([np.inf,-np.inf],np.nan)
    missing = int(df.isna().sum().sum())
    before = len(df)
    df = df.drop_duplicates().dropna(how="all")
    if df.empty:
        raise HTTPException(400,"No usable rows.")
    return df, {"missing_cells_before_cleaning":missing,"removed_rows":before-len(df)}

def records(df):
    return json.loads(df.to_json(orient="records",date_format="iso"))

def profile(df):
    return {"rows":len(df),"columns":[{"name":str(c),"type":str(df[c].dtype),"missing":int(df[c].isna().sum()),"unique":int(df[c].nunique()),"numeric":bool(pd.api.types.is_numeric_dtype(df[c]))} for c in df.columns],"preview":records(df.head(20))}

def load(uid, dataset):
    if dataset=="demo":
        return demo()
    with connection() as c:
        row=c.execute("SELECT rows FROM intelligence_datasets WHERE id::text=%s AND user_id=%s",(dataset,uid)).fetchone()
    if not row:
        raise HTTPException(404,"Dataset not found.")
    return pd.DataFrame(row[0])

@router.get("/datasets")
def datasets(request:Request):
    with connection() as c:
        rows=c.execute("SELECT id::text,name FROM intelligence_datasets WHERE user_id=%s ORDER BY id DESC",(request.state.user["id"],)).fetchall()
    return [{"id":"demo","name":"Synthetic business history (47 months, through Nov 2026)"}]+[{"id":i,"name":n} for i,n in rows]

@router.post("/upload")
def upload(request:Request,file:UploadFile=File(...)):
    raw=file.file.read(MAX_BYTES+1)
    if len(raw)>MAX_BYTES:
        raise HTTPException(413,"File limit is 5 MB.")
    suffix=Path(file.filename or "").suffix.lower()
    try:
        if suffix in (".csv",".tsv"):
            sep="," if suffix==".csv" else "\t"
            reader=csv.reader(io.StringIO(raw.decode("utf-8-sig")),delimiter=sep)
            for i,fields in enumerate(reader):
                if len(fields)>50 or i>MAX_ROWS:
                    raise HTTPException(400,"Use at most 50 columns and 20,000 rows.")
            df=pd.read_csv(io.BytesIO(raw),sep=sep,nrows=MAX_ROWS+1)
        elif suffix in (".json",".jsonl",".ndjson"):
            text=raw.decode("utf-8-sig")
            items=json.loads(text) if suffix==".json" else [json.loads(line) for line in text.splitlines() if line.strip()]
            if not isinstance(items,list) or not 1<=len(items)<=MAX_ROWS:
                raise HTTPException(400,"Use an array of up to 20,000 JSON records.")
            keys=set()
            for item in items:
                if not isinstance(item,dict) or any(isinstance(v,(list,dict)) for v in item.values()):
                    raise HTTPException(400,"Use flat JSON records without nested objects.")
                keys.update(item)
                if len(keys)>50:
                    raise HTTPException(400,"Use at most 50 columns.")
            df=pd.DataFrame(items)
        elif suffix==".xlsx":
            with zipfile.ZipFile(io.BytesIO(raw)) as z:
                if sum(i.file_size for i in z.infolist())>40*1024*1024:
                    raise HTTPException(413,"Expanded workbook too large.")
            df=pd.read_excel(io.BytesIO(raw),nrows=MAX_ROWS+1,engine="openpyxl")
        else:
            raise HTTPException(400,"Choose CSV, TSV, XLSX, JSON or JSONL.")
        df,quality=clean(df)
    except HTTPException:
        raise
    except Exception:
        raise HTTPException(400,"Could not parse file.")
    if df.size>300000 or len(df.to_json(orient="records"))>10*1024*1024:
        raise HTTPException(413,"Table too large after conversion. Reduce its rows or columns.")
    uid=request.state.user["id"]
    with connection() as c:
        c.execute("SELECT pg_advisory_xact_lock(%s)",(uid,))
        if c.execute("SELECT count(*) FROM intelligence_datasets WHERE user_id=%s",(uid,)).fetchone()[0]>=10:
            raise HTTPException(400,"Maximum 10 uploaded datasets per account.")
        ident=c.execute("INSERT INTO intelligence_datasets(user_id,name,rows) VALUES(%s,%s,%s) RETURNING id::text",(uid,Path(file.filename or "dataset").name[:150],Jsonb(records(df)))).fetchone()[0]
    return {"id":ident,"quality":quality,**profile(df)}

@router.get("/profile")
def get_profile(request:Request,dataset:str="demo"):
    return profile(load(request.state.user["id"],dataset))

class Analysis(BaseModel):
    dataset:str="demo"
    date:str="month"
    target:str="revenue"
    expense:str="expenses"
    horizon:int=Field(default=6,ge=1,le=12)
    reduction:float=Field(default=10,ge=0,le=100)

def analyze(df,body):
    from sklearn.linear_model import LinearRegression
    from sklearn.ensemble import IsolationForest
    from sklearn.cluster import KMeans
    if body.date==body.target or body.date not in df or body.target not in df:
        raise HTTPException(400,"Choose distinct date and numeric target columns.")
    dates=pd.to_datetime(df[body.date],errors="coerce",utc=True)
    values=pd.to_numeric(df[body.target],errors="coerce").replace([np.inf,-np.inf],np.nan)
    monthly=pd.DataFrame({"date":dates.dt.tz_convert(None).dt.to_period("M"),"value":values}).dropna().groupby("date")["value"].sum().sort_index()
    if len(monthly)<12 or len(pd.period_range(monthly.index[0],monthly.index[-1],freq="M"))!=len(monthly):
        raise HTTPException(400,"Need at least 12 consecutive months with valid values; missing months are not imputed.")
    y=monthly.to_numpy(dtype=float)
    if not np.isfinite(y).all() or np.max(np.abs(y))>1e15:
        raise HTTPException(400,"Numeric values outside supported range.")
    split=len(y)-max(3,len(y)//5)
    def predict(train, count, kind):
        t=np.arange(len(train))
        future_t=np.arange(len(train),len(train)+count)
        if kind=="Constant baseline":
            return np.repeat(train[-1],count)
        if kind=="Seasonal naive":
            return np.resize(train[-12:],count)
        def features(a):
            return np.column_stack([a,np.sin(a*2*np.pi/12),np.cos(a*2*np.pi/12)]) if kind=="Seasonal regression" else a.reshape(-1,1)
        return LinearRegression().fit(features(t),train).predict(features(future_t))
    kinds=["Constant baseline","Linear regression"]
    if split>=24:
        kinds+=["Seasonal naive","Seasonal regression"]
    # Select using rolling validation inside training, not the final holdout.
    scores={k:float(np.mean([abs(predict(y[:i],1,k)[0]-y[i]) for i in range(max(3,split-6),split)])) for k in kinds}
    selected=min(scores,key=scores.get)
    mae=float(np.mean(np.abs(predict(y[:split],len(y)-split,selected)-y[split:])))
    baseline=float(np.mean(np.abs(y[split:]-y[split-1])))
    future=predict(y,body.horizon,selected)
    # Seasonal residuals when enough history exists.
    t=np.arange(len(y))
    features=np.column_stack([t,np.sin(t*2*np.pi/12),np.cos(t*2*np.pi/12)]) if len(y)>=24 else t.reshape(-1,1)
    residual=y-LinearRegression().fit(features,y).predict(features)
    flags=IsolationForest(contamination=.1,random_state=42).fit_predict(residual.reshape(-1,1))
    history=[{"month":str(m),"actual":round(float(v),2)} for m,v in monthly.items()]
    forecast=[{"month":str(monthly.index[-1]+i+1),"forecast":round(float(v),2)} for i,v in enumerate(future)]
    anomalies=[{"month":str(monthly.index[i]),"actual":round(float(y[i]),2),"residual":round(float(residual[i]),2)} for i in range(len(y)) if flags[i]==-1]
    scenario=None
    if body.expense in df and body.expense not in (body.target,body.date):
        expense=pd.to_numeric(df[body.expense],errors="coerce").replace([np.inf,-np.inf],np.nan)
        valid=dates.notna() & values.notna() & expense.notna()
        if valid.any():
            cost=float(expense[valid].sum())
            if np.isfinite(cost) and 0<=cost<=1e15:
                scenario={"observed_expense":round(cost,2),"hypothetical_savings":round(cost*body.reduction/100,2),"matched_rows":int(valid.sum()),"reduction_percent":body.reduction}
    groups=[]
    numeric=df.select_dtypes(include="number").replace([np.inf,-np.inf],np.nan).dropna()
    if len(numeric)>=10 and 2<=len(numeric.columns)<=20 and np.max(np.abs(numeric.to_numpy()))<=1e15:
        scaled=(numeric-numeric.mean())/numeric.std().replace(0,1)
        if len(scaled.drop_duplicates())>=3:
            labels=KMeans(n_clusters=3,random_state=42,n_init=10).fit_predict(scaled)
            groups=[{"cluster":i,"rows":int((labels==i).sum())} for i in range(3)]
    return {"history":history,"forecast":forecast,"anomalies":anomalies,"evaluation":{"selected_model":selected,"holdout_mae":round(mae,2),"naive_mae":round(baseline,2),"holdout_months":len(y)-split},"model_scores":[{"model":k,"validation_mae":round(v,2)} for k,v in scores.items()],"scenario":scenario,"clusters":groups,"steps":["Data validation: consecutive monthly totals verified","Forecast agent: rolling model selection and separate chronological holdout","Risk agent: Isolation Forest on trend residuals","Decision agent: deterministic evidence rules"],"recommendations":[("Selected model beat the constant baseline on this holdout." if mae<baseline else "Forecast did not beat the constant baseline; avoid relying on it alone."),"Investigate flagged months using transaction-level evidence; anomalies are not proof of fraud.","Scenario savings assume expenses fall with all other factors unchanged; validate operational feasibility."],"limitations":"Model selection uses one-step rolling validation; final holdout is multi-step. no causal claims or calibrated uncertainty. Monthly aggregation uses sum. Clusters are exploratory row groups, not verified customer segments."}

@router.post("/analyze")
def run_analysis(body:Analysis,request:Request):
    return analyze(load(request.state.user["id"],body.dataset),body)
