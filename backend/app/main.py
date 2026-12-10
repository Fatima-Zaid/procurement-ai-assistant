from bson import ObjectId
from fastapi import FastAPI
from fastapi.encoders import jsonable_encoder
from fastapi.middleware.cors import CORSMiddleware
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


class ChatRequest(BaseModel):
    question: str = Field(min_length=1, max_length=500)


@app.get("/health")
def health():
    client.admin.command("ping")
    return {"status": "ok", "documents": purchases.estimated_document_count()}


@app.post("/chat")
def chat(request: ChatRequest):
    result = ask(request.question)
    return jsonable_encoder(result, custom_encoder={ObjectId: str})