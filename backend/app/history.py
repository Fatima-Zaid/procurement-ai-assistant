MAX_TURNS = 4
MAX_CHARS = 500

CONTEXT_RULE = (
    "Conversation context. Use it ONLY to resolve references like there, that, "
    "those, them or same quarter, and to keep the named supplier, department or "
    "item the user is still talking about. Drop it when the user changes topic. "
    "Always answer the current question from fresh data. Never copy old numbers."
)


def clean_history(history):
    cleaned = []
    for turn in (history or [])[-MAX_TURNS:]:
        role = turn.get("role")
        text = str(turn.get("text", "")).strip()[:MAX_CHARS]
        if role in ("user", "assistant") and text:
            cleaned.append({"role": role, "text": text})
    return cleaned


def format_history(history):
    lines = []
    for turn in history:
        label = "User" if turn["role"] == "user" else "Assistant"
        lines.append(f"{label}: {turn['text']}")
    return "\n".join(lines)