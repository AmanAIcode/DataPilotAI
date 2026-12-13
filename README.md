# DataPilot AI
Natural-language PostgreSQL analytics with React and FastAPI.

## Development foundation
Python 3.11+, Node compatible with the Vite version in package.json, PostgreSQL.
From backend, activate your virtual environment, install `pip install -r requirements-dev.txt`, copy .env.example to .env only if you do not already have one, and configure a dedicated read-only PostgreSQL role with access only to the demo employees table. Keep all keys local. Run `python -m uvicorn main:app --reload` and `python -m pytest` from backend.
From frontend, run `npm ci`, `npm run dev`, `npm run build`.
Existing Gemini configuration remains supported. Groq and Abacus are optional; set their keys and verified model IDs to enable them. Abacus endpoint and model availability must be verified against your account before use. Provider fallback may consume credits from each attempted provider; no automatic retries are configured.
Result rows are not sent to AI by default. Set AI_SEND_RESULT_ROWS=true only for approved non-sensitive demo data. SQL and questions are still sent to the configured provider. The SQL guard intentionally supports a limited single-table subset, not arbitrary SQL or a production security boundary. Do not expose this unauthenticated demo to the public internet.

## Batch 02
Set AI_ALLOWED_TABLES in backend/.env to a comma-separated list of approved public base tables (default employees,departments,projects). Grant SELECT only on approved tables to the dedicated reader. Metadata is cached for 60 seconds; refresh from Data Sources. Metadata names and types are sent to the AI provider. Dashboard query metrics are bounded in-memory session metrics, not persistent history. Analytics shows live schema and query activity, not fabricated business revenue. SQL display excludes the execution row cap; results are capped at 100. Advanced SQL is a conservative subset; recursive CTEs, lateral queries and unapproved functions remain blocked pending testing. Do not expose publicly.
