from bson import json_util
from google.genai import types

from app.config import GEMINI_MODEL
from app.gemini_client import client
from app.prompts import SYSTEM_PROMPT


def generate_pipeline(question):
    response = client.models.generate_content(
        model=GEMINI_MODEL,
        contents=question,
        config=types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT,
            response_mime_type="application/json",
            temperature=0,
        ),
    )
    pipeline = json_util.loads(response.text)
    if not isinstance(pipeline, list):
        raise ValueError("Model did not return a pipeline list")
    return pipeline