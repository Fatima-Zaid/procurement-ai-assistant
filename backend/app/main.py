from fastapi import FastAPI

from app.database import client, purchases

app = FastAPI(title="Procurement AI Assistant")


@app.get("/health")
def health():
    client.admin.command("ping")
    return {"status": "ok", "documents": purchases.estimated_document_count()}