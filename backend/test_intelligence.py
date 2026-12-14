import pandas as pd
from intelligence import demo,clean,analyze,Analysis
def test_demo_forecast():
    result=analyze(demo(),Analysis())
    assert len(result["forecast"])==6
    assert result["evaluation"]["holdout_months"]>=3
    assert result["scenario"]["hypothetical_savings"]>0
def test_clean_duplicates():
    df,quality=clean(pd.DataFrame({"x":[1,1,2]}))
    assert len(df)==2 and quality["removed_rows"]==1
