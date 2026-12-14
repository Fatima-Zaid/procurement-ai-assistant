import json
import logging
from typing import Optional, TypedDict

from langgraph.graph import END, START, StateGraph
from pymongo.errors import ExecutionTimeout, OperationFailure

from app.answer_generator import generate_answer
from app.config import QUERY_TIMEOUT_MS
from app.database import purchases
from app.query_generator import generate_pipeline
from app.safety import EmptyPipelineError, UnsafePipelineError, validate_pipeline

logger = logging.getLogger(__name__)

MAX_TRIES = 3


class AgentState(TypedDict):
    question: str
    history: list
    pipeline: Optional[list]
    rows: list
    error: Optional[str]
    status: Optional[str]
    answer: str
    tries: int


def fail(message, kind, tries):
    if tries >= MAX_TRIES:
        return {"error": message, "status": kind}
    return {"error": message, "status": None}


def add_fiscal_label(rows):
    labeled = []
    for row in rows:
        new_row = dict(row)
        key = new_row.get("_id")
        if isinstance(key, dict) and "fiscal_year_start" in key:
            start = int(key["fiscal_year_start"])
            new_row["fiscal_year_label"] = f"{start}-{start + 1}"
        labeled.append(new_row)
    return labeled


def quarter_basis(pipeline):
    text = json.dumps(pipeline, default=str)
    if "fy_start" in text or "fiscal_year_start" in text:
        return "fiscal"
    if '"$ceil"' in text and '"$month"' in text:
        return "calendar"
    return None


def write_query(state):
    tries = state["tries"] + 1
    logger.info("Agent attempt %s", tries)
    feedback = None
    if state["error"]:
        feedback = {"previous_pipeline": state["pipeline"], "problem": state["error"]}
    try:
        pipeline = generate_pipeline(state["question"], feedback, state["history"])
    except ValueError as exc:
        return {
            "pipeline": None,
            "error": f"Your reply was not a valid JSON list of stages: {exc}",
            "tries": tries,
        }
    return {"pipeline": pipeline, "error": None, "tries": tries}


def run_query(state):
    pipeline = state["pipeline"]
    tries = state["tries"]
    if pipeline is None:
        return fail(state["error"], "bad_pipeline", tries)
    try:
        safe_pipeline = validate_pipeline(pipeline)
        rows = list(
            purchases.aggregate(
                safe_pipeline,
                maxTimeMS=QUERY_TIMEOUT_MS,
                allowDiskUse=True,
            )
        )
    except EmptyPipelineError:
        return {"status": "no_answer", "error": None, "rows": []}
    except UnsafePipelineError as exc:
        return fail(f"The safety check blocked the pipeline: {exc}", "unsafe_pipeline", tries)
    except ExecutionTimeout:
        raise
    except OperationFailure as exc:
        return fail(f"MongoDB rejected the pipeline: {exc}", "bad_pipeline", tries)
    except ValueError as exc:
        return fail(f"The pipeline is not valid: {exc}", "bad_pipeline", tries)
    return {"rows": rows, "error": None, "status": None}


def write_answer(state):
    answer = generate_answer(
        state["question"],
        add_fiscal_label(state["rows"]),
        state["history"],
        quarter_basis(state["pipeline"]),
    )
    return {"answer": answer}


def route_after_run(state):
    if state["status"]:
        return "stop"
    if state["error"]:
        return "retry"
    return "answer"


graph = StateGraph(AgentState)
graph.add_node("write_query", write_query)
graph.add_node("run_query", run_query)
graph.add_node("write_answer", write_answer)
graph.add_edge(START, "write_query")
graph.add_edge("write_query", "run_query")
graph.add_conditional_edges(
    "run_query",
    route_after_run,
    {"retry": "write_query", "answer": "write_answer", "stop": END},
)
graph.add_edge("write_answer", END)

agent = graph.compile()


def run_agent(question, history=None):
    start_state = {
        "question": question,
        "history": history or [],
        "pipeline": None,
        "rows": [],
        "error": None,
        "status": None,
        "answer": "",
        "tries": 0,
    }
    return agent.invoke(start_state)