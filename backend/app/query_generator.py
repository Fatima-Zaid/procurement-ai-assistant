from bson import json_util
from google.genai import types

from app.gemini_client import generate
from app.prompts import SYSTEM_PROMPT


def build_contents(question, feedback):
    if not feedback:
        return question
    previous = json_util.dumps(feedback["previous_pipeline"])
    return (
        f"{question}\n\n"
        f"Your previous pipeline was:\n{previous}\n\n"
        f"It failed: {feedback['problem']}\n"
        "Write a corrected pipeline. Return only the JSON list."
    )


def generate_pipeline(question, feedback=None):
    response = generate(
        build_contents(question, feedback),
        types.GenerateContentConfig(
            system_instruction=SYSTEM_PROMPT,
            response_mime_type="application/json",
            temperature=0,
        ),
    )
    pipeline = json_util.loads(response.text)
    if not isinstance(pipeline, list):
        raise ValueError("Model did not return a pipeline list")
    return pipeline