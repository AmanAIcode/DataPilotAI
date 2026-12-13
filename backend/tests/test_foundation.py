import pytest
from fastapi import HTTPException
from sql_guard import validate_sql
import ai
import main
TABLES = {'employees': [{'name': c, 'type': 'text' if c in ('name','department') else 'integer'} for c in ('employee_id','name','department','salary','joining_date')]}


@pytest.mark.parametrize("sql", ["SELECT name, salary FROM employees", "SELECT department, COUNT(*) AS total FROM employees GROUP BY department"])
def test_allowed(sql):
    assert "public.employees" in validate_sql(sql, TABLES)

@pytest.mark.parametrize("sql", ["DELETE FROM employees", "SELECT * FROM pg_catalog.pg_user", "SELECT pg_sleep(1) FROM employees", "SELECT * FROM employees; SELECT * FROM employees", "SELECT secret FROM employees"])
def test_rejected(sql):
    with pytest.raises(HTTPException):
        validate_sql(sql, TABLES)

def test_generate_sql_without_api(monkeypatch):
    monkeypatch.setattr(main, "discover", lambda: {"tables": TABLES})
    monkeypatch.setattr(main, "complete", lambda prompt: "SELECT name FROM employees")
    assert "public.employees" in main.generate_sql("Show names")

def test_no_provider(monkeypatch):
    for key, *_ in ai.PROVIDERS.values():
        monkeypatch.delenv(key, raising=False)
    with pytest.raises(HTTPException) as error:
        ai.complete("test")
    assert error.value.status_code == 503

def test_privacy_default(monkeypatch):
    monkeypatch.delenv("AI_SEND_RESULT_ROWS", raising=False)
    monkeypatch.setattr(main, "complete", lambda _: pytest.fail("Rows must not be sent"))
    assert "1" in main.generate_result_explanation("question", "sql", [{"name": "private"}])

@pytest.mark.parametrize("sql", [
    "SELECT name, RANK() OVER (ORDER BY salary DESC) AS ranking FROM employees",
    "SELECT name FROM employees WHERE salary > (SELECT AVG(salary) FROM employees)",
    "WITH ranked AS (SELECT name FROM employees) SELECT name FROM ranked",
    "SELECT name FROM employees UNION SELECT name FROM employees"
])
def test_advanced(sql):
    assert "public.employees" in validate_sql(sql, TABLES)

@pytest.mark.parametrize("sql", [
    "SELECT * FROM employees FOR UPDATE",
    "SELECT * INTO copied FROM employees",
    "SELECT pg_catalog.pg_sleep(1) FROM employees",
    "WITH x AS (DELETE FROM employees RETURNING *) SELECT * FROM x"
])
def test_advanced_rejected(sql):
    with pytest.raises(HTTPException):
        validate_sql(sql, TABLES)
