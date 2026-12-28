# DataPilot AI
Natural-language PostgreSQL analytics with React and FastAPI.

[Live application](https://data-pilot-ai-gray.vercel.app) · [Deployment and verification](DEPLOYMENT_CLOUD.md)

Production tracks `develop/v2-foundation`. The React workspace supports authenticated queries, SQL review, multi-step analysis, uploaded spreadsheets and PDFs, and forecasting. Access to the shared PostgreSQL database depends on the account role and server policy.

## Local development

Use Python 3.11, Node 24 and PostgreSQL. Configure the databases using the migration order in the deployment guide. Keep secrets in local environment files.

- In `backend`, activate a virtual environment, install `pip install -r requirements-dev.txt`, and configure a local `.env` from `.env.example`. Run `python -m uvicorn main:app --reload`.
- In `frontend`, run `npm ci` and `npm run dev`. The local API defaults to port 8000. Set `VITE_API_BASE_URL` at build time for hosted environments.

## Data handling

Questions, schema metadata and selected document excerpts may go to the AI provider. Uploaded source analysis can include result rows when the user opts in. For the shared database, keep `AI_SEND_RESULT_ROWS=false` unless sharing is approved. Use a dedicated read-only database role with grants limited to approved tables. Keep public demos synthetic.
