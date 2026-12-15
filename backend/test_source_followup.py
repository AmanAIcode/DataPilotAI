from sources import filter_followup

def test_department_followup_preserves_average():
    tables={"employees":[{"name":"department","type":"text"},{"name":"salary","type":"numeric"}]}
    context=[{"role":"ai","sql":"SELECT department, AVG(salary) AS average_salary FROM employees GROUP BY department"}]
    sql=filter_followup("Now show only the IT department.",context,tables)
    assert "AVG(" in sql.upper()
    assert "WHERE" in sql.upper()
    assert "'IT'" in sql
    assert filter_followup("Show department budgets",context,tables) is None
