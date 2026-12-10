import logging
import time

import httpx
from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.config import (
    GEMINI_API_KEY,
    GEMINI_FALLBACK_MODEL,
    GEMINI_MODEL,
    GEMINI_TIMEOUT_MS,
)

logger = logging.getLogger(__name__)

client = genai.Client(
    api_key=GEMINI_API_KEY,
    http_options=types.HttpOptions(timeout=GEMINI_TIMEOUT_MS),
)

RETRY_CODES = {500, 503, 504}
MAX_TRIES = 2
WAIT_SECONDS = 2


class AIUnavailableError(Exception):
    pass


def call_model(model, contents, config):
    for attempt in range(MAX_TRIES):
        try:
            return client.models.generate_content(
                model=model,
                contents=contents,
                config=config,
            )
        except genai_errors.APIError as exc:
            is_last_try = attempt == MAX_TRIES - 1
            if exc.code in RETRY_CODES and not is_last_try:
                logger.warning("Gemini %s on %s, retrying", exc.code, model)
                time.sleep(WAIT_SECONDS)
                continue
            raise


def generate(contents, config=None):
    models = [GEMINI_MODEL]
    if GEMINI_FALLBACK_MODEL and GEMINI_FALLBACK_MODEL != GEMINI_MODEL:
        models.append(GEMINI_FALLBACK_MODEL)

    last_error = None
    for model in models:
        try:
            return call_model(model, contents, config)
        except (httpx.TimeoutException, genai_errors.APIError) as exc:
            logger.warning("Model %s failed: %r", model, exc)
            last_error = exc

    raise AIUnavailableError("All Gemini models failed") from last_error