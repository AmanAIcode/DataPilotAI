"""Bounded provider fallback; never log prompts, credentials or results."""
import logging
import os
import time
from fastapi import HTTPException
from config import AI_ORDER, AI_TIMEOUT

logger = logging.getLogger("uvicorn.error")
PROVIDERS = {
    "groq": ("GROQ_API_KEY", "GROQ_MODEL", "openai/gpt-oss-120b", "https://api.groq.com/openai/v1"),
    "abacus": ("ABACUS_API_KEY", "ABACUS_MODEL", "", "https://routellm.abacus.ai/v1"),
    "gemini": ("GEMINI_API_KEY", "GEMINI_MODEL", "gemini-3.5-flash", None),
}

def configured_providers():
    for provider in dict.fromkeys(AI_ORDER):
        if provider not in PROVIDERS:
            continue
        key_var, model_var, default_model, default_url = PROVIDERS[provider]
        key = os.getenv(key_var)
        model = os.getenv(model_var, default_model)
        if not key or not model:
            continue
        yield provider, key, model, default_url


def complete(prompt: str) -> str:
    attempted = False
    for provider, key, model, default_url in configured_providers():
        attempted = True
        start = time.monotonic()
        try:
            if provider == "gemini":
                from google import genai
                from google.genai import types
                with genai.Client(api_key=key, http_options=types.HttpOptions(timeout=AI_TIMEOUT * 1000, retry_options=types.HttpRetryOptions(attempts=1))) as client:
                    response = client.models.generate_content(model=model, contents=prompt)
                    answer = response.text
            else:
                from openai import OpenAI
                url = os.getenv(provider.upper() + "_BASE_URL", default_url)
                with OpenAI(api_key=key, base_url=url, timeout=AI_TIMEOUT, max_retries=0) as client:
                    response = client.chat.completions.create(model=model, messages=[{"role": "user", "content": prompt}])
                    answer = response.choices[0].message.content
            if not answer or not answer.strip():
                raise ValueError("Empty model response")
            logger.info("ai provider=%s outcome=success elapsed_ms=%d", provider, (time.monotonic()-start)*1000)
            return answer.strip()
        except Exception as exc:
            status = getattr(exc, "status_code", getattr(exc, "code", None))
            logger.warning("ai provider=%s outcome=failed status=%s elapsed_ms=%d", provider, status, (time.monotonic()-start)*1000)
    raise HTTPException(status_code=503, detail="AI providers unavailable after limited retries. Check backend provider status; retry shortly for temporary failures. Local forecasting remains available." if attempted else "No AI provider configured.")
