from bson import json_util
from google.genai import types

from app.gemini_client import generate
from app.history import CONTEXT_RULE, format_history
from app.prompts import SYSTEM_PROMPT


def build_contents(question, feedback, history=None):
    if not feedback and not history:
        return question
    parts = []
    if history:
        parts.append(f"{CONTEXT_RULE}\n\n{format_history(history)}")
        parts.append(f"Current question: {question}")
    else:
        parts.append(question)
    if feedback:
        previous = json_util.dumps(feedback["previous_pipeline"])
        parts.append(
            f"Your previous pipeline was:\n{previous}\n\n"
            f"It failed: {feedback['problem']}\n"
            "Write a corrected pipeline. Return only the JSON list."
        )
    return "\n\n".join(parts)


def generate_pipeline(question, feedback=None, history=None):
    response = generate(
        build_contents(question, feedback, history),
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