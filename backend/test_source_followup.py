from sources import filter_followup

def test_department_followup_preserves_average():
    tables={"employees":[{"name":"department","type":"text"},{"name":"salary","type":"numeric"}]}
    context=[{"role":"ai","sql":"SELECT department, AVG(salary) AS average_salary FROM employees GROUP BY department"}]
    sql=filter_followup("Now show only the IT department.",context,tables)
    assert "AVG(" in sql.upper()
    assert "WHERE" in sql.upper()
    assert "'IT'" in sql
    assert filter_followup("Show department budgets",context,tables) is None


def test_monthly_developer_query(monkeypatch):
    import sources
    import pytest
    from fastapi import HTTPException

    tables={"uploaded_data":[{"name":"month","type":"VARCHAR"},{"name":"revenue","type":"BIGINT"}]}
    query="""WITH monthly AS (
        SELECT DATE_TRUNC('month', CAST(month AS DATE)) AS period, SUM(revenue) AS sales
        FROM uploaded_data GROUP BY 1
    ) SELECT period, LAG(sales) OVER (ORDER BY period) AS previous_sales,
        AVG(sales) OVER (ORDER BY period ROWS BETWEEN 2 PRECEDING AND CURRENT ROW) AS rolling
        FROM monthly ORDER BY period"""
    monkeypatch.setattr(sources,"complete",lambda _:query)
    body=sources.Ask(kind="file",source="1",question="monthly trends",mode="developer")
    response=sources.structured(body,tables,lambda _:pytest.fail("unexpected execution"),[])
    assert "DATE_TRUNC" in response["sql"] and "results" not in response
    for invalid in (query+"; DELETE FROM uploaded_data",query.replace("uploaded_data","unknown_table"),
                    query.replace("CAST(month AS DATE)","unknown_function(month)")):
        with pytest.raises(HTTPException) as exc:
            sources.validate_sql(invalid,tables)
        assert exc.value.status_code==400
