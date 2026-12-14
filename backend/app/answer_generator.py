import json

from google.genai import types

from app.gemini_client import generate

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
10. If the result has year and quarter but no fiscal_quarter, it is a calendar quarter. Write "calendar quarter Q<N> of <year>". Never call it fiscal."""


def generate_answer(question, rows):
    payload = json.dumps(rows, default=str)
    response = generate(
        f"Question: {question}\n\nResult:\n{payload}",
        types.GenerateContentConfig(
            system_instruction=ANSWER_PROMPT,
            temperature=0,
        ),
    )
    return (response.text or "").strip()