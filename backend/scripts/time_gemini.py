import time

from app.config import GEMINI_MODEL
from app.gemini_client import client

start = time.perf_counter()
response = client.models.generate_content(
    model=GEMINI_MODEL,
    contents="Say hello in one short sentence.",
)
elapsed = time.perf_counter() - start

print("Model:", GEMINI_MODEL)
print("Seconds:", round(elapsed, 2))
print("Answer:", response.text)
print("Usage:", response.usage_metadata)