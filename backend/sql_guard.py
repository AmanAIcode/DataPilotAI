"""Conservative SQL subset for the current single-table demo."""
import re
import sqlglot
from sqlglot import exp
from fastapi import HTTPException

ALLOWED_COLUMNS = {"employee_id", "name", "department", "salary", "joining_date"}
ALLOWED_FUNCTIONS = {"COUNT", "SUM", "AVG", "MIN", "MAX", "ROUND", "LOWER", "UPPER", "COALESCE", "ABS", "LENGTH", "EXTRACT", "DATE_TRUNC"}

def reject():
    raise HTTPException(status_code=400, detail="Query is outside the supported read-only SQL subset.")

def validate_sql(sql: str) -> str:
    sql = re.sub(r"^\s*```(?:sql)?\s*|\s*```\s*$", "", sql, flags=re.I).strip()
    try:
        statements = sqlglot.parse(sql, read="postgres")
    except sqlglot.errors.SqlglotError:
        reject()
    if len(statements) != 1 or not isinstance(statements[0], exp.Select):
        reject()
    root = statements[0]
    # Deliberately restrict the initial demo to one physical table and no nested queries.
    if len(list(root.find_all(exp.Select))) != 1 or root.args.get("with_") or root.args.get("into") or root.args.get("locks"):
        reject()
    tables = list(root.find_all(exp.Table))
    if len(tables) != 1:
        reject()
    table = tables[0]
    if table.name != "employees" or table.catalog or table.db not in ("", "public") or not isinstance(table.this, exp.Identifier):
        reject()
    aliases = {x.alias for x in root.expressions if x.alias}
    for col in root.find_all(exp.Column):
        if not col.is_star and col.name not in ALLOWED_COLUMNS | aliases:
            reject()
    for func in root.find_all(exp.Func):
        if isinstance(func, exp.Anonymous) or func.sql_name().upper() not in ALLOWED_FUNCTIONS:
            reject()
    if any(root.find_all(exp.Command, exp.DDL, exp.DML, exp.Subquery, exp.Join, exp.Lateral, exp.TableSample)):
        # Select is a Query, not DML in supported SQLGlot versions.
        reject()
    table.set("db", exp.to_identifier("public"))
    return root.sql(dialect="postgres")
