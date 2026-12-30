import pytest
from fastapi import HTTPException
import pandas as pd
from tutor import practice,PracticeQuery
from intelligence import summarize,clean


def test_summary():
    df=pd.DataFrame({"sales":[1,1,2,4,6,8,9,110],"region":["A","A","B","A",None,"A","B","A"]})
    out=summarize(clean(df,deduplicate=False)[0])
    assert out["duplicates"]==1 and out["missing"]==1 and out["rows"]==8
    assert out["metrics"][0]["examples"]==[8] and out["charts"]


def test_practice():
    assert practice(PracticeQuery(query="select sum(sales) from orders"))["rows"]==[["400"]]
    assert practice(PracticeQuery(query="SELECT region,SUM(sales) FROM orders GROUP BY region ORDER BY region"))["rows"]==[["East","240"],["West","160"]]
    for q in ["DELETE FROM orders","SELECT * FROM app_users","select * from orders; select 1"]:
        with pytest.raises(HTTPException):practice(PracticeQuery(query=q))
