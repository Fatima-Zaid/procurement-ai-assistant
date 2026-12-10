import logging
import time

from google.genai import errors as genai_errors
from pymongo.errors import PyMongoError

from app.agent import run_agent
from app.gemini_client import AIUnavailableError

logger = logging.getLogger(__name__)

NO_ANSWER = (
    "I cannot answer that from this dataset. It holds California purchase orders "
    "from fiscal years 2012-2013 to 2014-2015. Try asking about spending, orders, "
    "departments, suppliers or items in that period."
)

UNSAFE = "I could not build a safe query for that question. Try asking it another way."

BAD_QUERY = "I could not build a working query for that question. Please rephrase it."


def build_result(answer, pipeline, rows, error, started):
    return {
        "answer": answer,
        "pipeline": pipeline,
        "rows": rows,
        "error": error,
        "elapsed_seconds": round(time.perf_counter() - started, 2),
    }


def ask(question):
    started = time.perf_counter()
    question = question.strip()

    if not question:
        return build_result("Please type a question.", None, [], None, started)

    try:
        state = run_agent(question)
    except AIUnavailableError as exc:
        logger.exception("All Gemini models failed")
        cause = exc.__cause__
        if isinstance(cause, genai_errors.APIError) and cause.code == 429:
            message = "Too many requests to the AI service. Wait a moment and try again."
        else:
            message = "The AI service is busy or too slow. Please try again."
        return build_result(message, None, [], "ai_error", started)
    except PyMongoError:
        logger.exception("MongoDB error")
        return build_result(
            "The database took too long or had a problem. Try a narrower question.",
            None,
            [],
            "database_error",
            started,
        )
    except Exception:
        logger.exception("Unexpected error")
        return build_result(
            "Something went wrong. Please try again.",
            None,
            [],
            "unexpected_error",
            started,
        )

    status = state["status"]
    pipeline = state["pipeline"]

    if status == "no_answer":
        return build_result(NO_ANSWER, [], [], "no_answer", started)
    if status == "unsafe_pipeline":
        return build_result(UNSAFE, pipeline, [], "unsafe_pipeline", started)
    if status == "bad_pipeline":
        return build_result(BAD_QUERY, pipeline, [], "bad_pipeline", started)

    answer = state["answer"] or "I got data but could not write an answer. Please try again."
    return build_result(answer, pipeline, state["rows"], None, started)