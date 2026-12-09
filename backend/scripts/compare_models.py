import time

from google import genai
from google.genai import types

from app.config import GEMINI_API_KEY

MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
    "gemini-3.5-flash",
    "gemini-3.6-flash",
    "gemini-3.7-flash",
    "gemini-3.8-flash",
]

client = genai.Client(
    api_key=GEMINI_API_KEY,
    http_options=types.HttpOptions(
        timeout=20000,
        retry_options=types.HttpRetryOptions(attempts=1),
    ),
)

for model in MODELS:
    start = time.perf_counter()
    try:
        response = client.models.generate_content(
            model=model,
            contents="Say hello in one short sentence.",
        )
        seconds = round(time.perf_counter() - start, 2)
        print(f"OK    {model}: {seconds}s -> {response.text.strip()}")
    except Exception as exc:
        seconds = round(time.perf_counter() - start, 2)
        print(f"FAIL  {model}: {seconds}s -> {type(exc).__name__}: {str(exc)[:100]}")