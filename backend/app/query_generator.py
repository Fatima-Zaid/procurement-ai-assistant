from bson import json_util
from google import genai
from google.genai import types

from app.config import GEMINI_API_KEY, GEMINI_MODEL
from app.prompts import SYSTEM_PROMPT

client = genai.Client(api_key=GEMINI_API_KEY)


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