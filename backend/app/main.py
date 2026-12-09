from bson import ObjectId
from fastapi import FastAPI
from fastapi.encoders import jsonable_encoder
from pydantic import BaseModel, Field

from app.assistant import ask
from app.database import client, purchases

app = FastAPI(title="Procurement AI Assistant")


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