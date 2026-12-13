import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).with_name(".env"))

MAX_ROWS = 100
AI_TIMEOUT = int(os.getenv("AI_TIMEOUT_SECONDS", "60"))
if not 1 <= AI_TIMEOUT <= 180:
    raise ValueError("AI_TIMEOUT_SECONDS must be between 1 and 180")
AI_ORDER = tuple(x.strip().lower() for x in os.getenv("AI_PROVIDER_ORDER", "groq,abacus,gemini").split(",") if x.strip())
CORS_ORIGINS = [x.strip() for x in os.getenv("CORS_ORIGINS", "http://localhost:5173,http://127.0.0.1:5173").split(",") if x.strip()]
