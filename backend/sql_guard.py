"""Read-only analytics subset; database privileges remain the security boundary."""
import re
import sqlglot
from sqlglot import exp
from sqlglot.optimizer.qualify import qualify
from sqlglot.optimizer.scope import traverse_scope
from fastapi import HTTPException

ALLOWED_FUNCTIONS = set("""COUNT SUM AVG MIN MAX ROUND LOWER UPPER COALESCE ABS LENGTH EXTRACT DATE_TRUNC
ROW_NUMBER RANK DENSE_RANK NTILE LAG LEAD FIRST_VALUE LAST_VALUE NTH_VALUE
CEIL CEILING FLOOR MOD POWER SQRT CONCAT CONCAT_WS SUBSTRING TRIM REPLACE
NULLIF GREATEST LEAST CAST TRY_CAST CURRENT_DATE CURRENT_TIMESTAMP NOW
DATE_PART AGE STRING_AGG ARRAY_AGG GROUP_CONCAT STDDEV STDDEV_POP STDDEV_SAMP
VARIANCE VAR_POP VAR_SAMP CORR PERCENTILE_CONT PERCENTILE_DISC
CASE IF AND OR NOT IN BETWEEN EXISTS ANY ALL FILTER GROUPING
TO_CHAR TO_DATE SPLIT_PART REGEXP_REPLACE REGEXP_LIKE
JSON_EXTRACT JSON_EXTRACT_SCALAR JSONB_EXTRACT_PATH JSONB_EXTRACT_PATH_TEXT
ARRAY_LENGTH CARDINALITY""".split())

def reject():
    raise HTTPException(status_code=400, detail="Query uses an unsupported or unauthorized SQL construct.")

def validate_sql(sql, tables):
    sql = re.sub(r"^\s*```(?:sql)?\s*|\s*```\s*$", "", sql, flags=re.I).strip()
    try:
        statements = sqlglot.parse(sql, read="postgres")
        if len(statements)!=1 or not isinstance(statements[0], (exp.Select, exp.SetOperation)):
            reject()
        root=statements[0]
        for node in root.walk():
            if isinstance(node,(exp.DDL,exp.DML,exp.Command,exp.Into,exp.Lock,exp.Dot,exp.Lateral)):
                reject()
            if isinstance(node,exp.Func):
                name=node.name.upper() if isinstance(node,exp.Anonymous) else node.sql_name().upper()
                # PostgreSQL DATE_TRUNC is parsed as TimestampTrunc by SQLGlot.
                if isinstance(node, exp.TimestampTrunc):
                    name = "DATE_TRUNC"
                if name not in ALLOWED_FUNCTIONS:
                    reject()
            if isinstance(node,exp.With) and node.args.get("recursive"):
                reject()
        physical=[]
        for scope in traverse_scope(root):
            for _, source in scope.selected_sources.values():
                if isinstance(source,exp.Table):
                    if not isinstance(source.this,exp.Identifier) or source.catalog or source.db not in ("","public") or source.name not in tables:
                        reject()
                    physical.append(source)
                elif not hasattr(source,"expression"):
                    reject()
        if not physical:
            reject()
        for table in physical:
            table.set("db",exp.to_identifier("public"))
        schema={"public":{t:{c["name"]:c["type"] for c in cols} for t,cols in tables.items()}}
        # Validate on a copy to avoid displaying optimizer-generated aliases.
        qualify(root.copy(),dialect="postgres",schema=schema,validate_qualify_columns=True,identify=False)
        return root.sql(dialect="postgres",pretty=True)
    except (sqlglot.errors.SqlglotError, ValueError, TypeError):
        reject()
