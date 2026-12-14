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
MAX_TRIES = 3
WAIT_SECONDS = 2
NETWORK_MODULES = {"httpx", "httpx2", "httpcore", "httpcore2"}


class AIUnavailableError(Exception):
    pass


def is_network_error(exc):
    if isinstance(exc, (httpx.TransportError, OSError, TimeoutError)):
        return True
    return type(exc).__module__.split(".")[0] in NETWORK_MODULES


def is_retryable(exc):
    if isinstance(exc, genai_errors.APIError):
        return exc.code in RETRY_CODES
    return is_network_error(exc)


def call_model(model, contents, config):
    for attempt in range(MAX_TRIES):
        try:
            return client.models.generate_content(
                model=model,
                contents=contents,
                config=config,
            )
        except Exception as exc:
            is_last_try = attempt == MAX_TRIES - 1
            if is_retryable(exc) and not is_last_try:
                logger.warning("Gemini call failed on %s, retrying: %r", model, exc)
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
        except Exception as exc:
            if isinstance(exc, genai_errors.APIError) or is_network_error(exc):
                logger.warning("Model %s failed: %r", model, exc)
                last_error = exc
                continue
            raise

    raise AIUnavailableError("All Gemini models failed") from last_error