import json
from typing import Literal

from bson import json_util
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field

from app.assistant import ask
from app.database import client, purchases

app = FastAPI(title="Procurement AI Assistant")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_methods=["*"],
    allow_headers=["*"],
)


class HistoryTurn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(max_length=4000)


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=500)
    history: list[HistoryTurn] = Field(default_factory=list, max_length=10)


def to_json_safe(data):
    return json.loads(json_util.dumps(data, json_options=json_util.RELAXED_JSON_OPTIONS))


@app.get("/health")
def health():
    client.admin.command("ping")
    return {"status": "ok", "documents": purchases.estimated_document_count()}


@app.post("/chat")
def chat(request: ChatRequest):
    history = [turn.model_dump() for turn in request.history]
    result = ask(request.question, history)
    return JSONResponse(content=to_json_safe(result))