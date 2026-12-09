from app.gemini_client import client

for model in client.models.list():
    actions = getattr(model, "supported_actions", None) or []
    if "gemini" in model.name and "generateContent" in actions:
        print(model.name)