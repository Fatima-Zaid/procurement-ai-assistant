import logging
import time

from google.genai import errors as genai_errors
from pymongo.errors import PyMongoError

from app.answer_generator import generate_answer
from app.config import QUERY_TIMEOUT_MS
from app.database import purchases
from app.gemini_client import AIUnavailableError
from app.query_generator import generate_pipeline
from app.safety import EmptyPipelineError, UnsafePipelineError, validate_pipeline

logger = logging.getLogger(__name__)

NO_ANSWER = (
    "I cannot answer that from this dataset. It holds California purchase orders "
    "from fiscal years 2012-2013 to 2014-2015. Try asking about spending, orders, "
    "departments, suppliers or items in that period."
)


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
    pipeline = None
    rows = []

    if not question:
        return build_result("Please type a question.", None, [], None, started)

    try:
        pipeline = generate_pipeline(question)
        safe_pipeline = validate_pipeline(pipeline)
        rows = list(
            purchases.aggregate(
                safe_pipeline,
                maxTimeMS=QUERY_TIMEOUT_MS,
                allowDiskUse=True,
            )
        )
        answer = generate_answer(question, rows)
        if not answer:
            answer = "I got data but could not write an answer. Please try again."
        return build_result(answer, pipeline, rows, None, started)
    except EmptyPipelineError:
        return build_result(NO_ANSWER, [], [], "no_answer", started)
    except UnsafePipelineError:
        return build_result(
            "I could not build a safe query for that question. Try asking it another way.",
            pipeline,
            [],
            "unsafe_pipeline",
            started,
        )
    except AIUnavailableError as exc:
        logger.exception("All Gemini models failed")
        cause = exc.__cause__
        if isinstance(cause, genai_errors.APIError) and cause.code == 429:
            message = "Too many requests to the AI service. Wait a moment and try again."
        else:
            message = "The AI service is busy or too slow. Please try again."
        return build_result(message, pipeline, rows, "ai_error", started)
    except PyMongoError:
        logger.exception("MongoDB error")
        return build_result(
            "The database took too long or had a problem. Try a narrower question.",
            pipeline,
            [],
            "database_error",
            started,
        )
    except ValueError:
        logger.exception("Bad pipeline from model")
        return build_result(
            "I could not understand the query the AI wrote. Please rephrase your question.",
            pipeline,
            [],
            "bad_pipeline",
            started,
        )
    except Exception:
        logger.exception("Unexpected error")
        return build_result(
            "Something went wrong. Please try again.",
            pipeline,
            rows,
            "unexpected_error",
            started,
        )