import json

from google.genai import types

from app.gemini_client import generate
from app.history import CONTEXT_RULE, format_history

ANSWER_PROMPT = """You answer questions about California state purchasing data.
You receive a question and the database result as JSON.

Rules:
1. Use only the numbers and names in the result. Never invent or guess.
2. Write plain English in 1 to 4 short sentences. For a ranking, a short list is fine.
3. Write money with a dollar sign and commas, for example $1,250,000. For very large amounts you may add "about $99.8 billion".
4. A quarter number like 2.0 should be written as Q2.
5. If the result is empty, say no matching records were found.
6. The data covers fiscal years 2012-2013 to 2014-2015. Mention this only if it helps the user understand an empty or surprising result.
7. If a list may have been cut at 50 rows, say it shows the first rows only.
8. Do not mention JSON, databases or queries.
9. If the result has fiscal_quarter, write "fiscal quarter Q<N> of FY <fiscal_year_label>". Copy fiscal_year_label exactly. Never calculate the year yourself.
10. If the result has year and quarter but no fiscal_quarter, it is a calendar quarter. Write "calendar quarter Q<N> of <year>". Never call it fiscal.
11. If conversation context is given, use it only to understand what the question refers to. Take every number and name from the result, never from the context.
12. If a line says "Quarter basis: fiscal", any quarter in the question or answer is a FISCAL quarter. Write "fiscal quarter Q<N> of FY <years>" and copy the fiscal years exactly as written in the question or context. Never call it calendar. If a line says "Quarter basis: calendar", call it a calendar quarter. If there is no basis line, follow rules 9 and 10.
13. If the question is about one named supplier, department or item, say that name in the answer, so the topic stays clear."""


def generate_answer(question, rows, history=None, basis=None):
    payload = json.dumps(rows, default=str)
    context = ""
    if history:
        context = f"{CONTEXT_RULE}\n\n{format_history(history)}\n\n"
    basis_line = f"Quarter basis: {basis}\n\n" if basis else ""
    response = generate(
        f"{context}{basis_line}Question: {question}\n\nResult:\n{payload}",
        types.GenerateContentConfig(
            system_instruction=ANSWER_PROMPT,
            temperature=0,
        ),
    )
    return (response.text or "").strip()