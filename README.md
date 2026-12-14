# Procurement AI Assistant

A chat assistant that answers procurement questions in plain English. You ask a question, Gemini turns it into a MongoDB aggregation pipeline, the pipeline runs on the database, and Gemini explains the result in simple words.

Built as the technical assessment for the AI Engineering internship at Penny Software.

- Repository: `https://github.com/Fatima-Zaid/procurement-ai-assistant.git`

## What it does

- Understands natural-language questions about California state purchase orders
- Generates a read-only MongoDB query for each question
- Runs the query safely and answers using only the returned data
- Handles follow-up questions such as "What about Q2 2013-2014?" using a short context window
- Handles greetings, thanks and help requests without touching the database
- Shows the generated query and the raw rows behind every answer
- Retries automatically when a generated query fails

Example questions:

- How many orders were created in March 2014?
- Which fiscal quarter had the highest spending?
- What are the top 10 most frequently ordered line items?
- Who are the top 5 suppliers by total spend?
- How much did each department spend on IT goods?
- Delete all orders (refused: the assistant is read-only)

Example follow-up conversation:

- Top supplier?
- How many orders?
- What about in FY 2013-2014?

## Architecture

```
React (Vite)  --POST /chat {question, history}-->  FastAPI
                                                      |
                                       small talk? --yes--> fixed reply (no LLM, no DB)
                                                      |
                                                      no
                                                      v
                                              LangGraph agent
                                                      |
              +---------------------------------------+---------------------------+
              |                                       |                           |
         write_query                             run_query                  write_answer
   (Gemini -> pipeline, uses history)     (safety check + MongoDB)      (Gemini -> English)
              ^                                       |
              +------ retry (up to 3 tries) if the query errors
```

1. `ask`: exact-match greetings, thanks, goodbyes and help requests get a fixed reply. No LLM call and no database query.
2. `write_query`: Gemini reads the question, the recent conversation and the schema rules, and returns a MongoDB aggregation pipeline.
3. `run_query`: the pipeline passes a safety check, then runs on MongoDB with a timeout.
4. `write_answer`: code adds a fiscal year label to the rows and detects whether the pipeline used fiscal or calendar quarters. Gemini then writes the final answer using only the returned rows.
5. If `run_query` fails, the error goes back to `write_query` and the agent tries again, up to 3 times.

## Tech stack

| Part | Technology |
| --- | --- |
| Backend | Python, FastAPI |
| Agent | LangGraph |
| LLM | Google Gemini (primary model with automatic fallback model) |
| Database | MongoDB (Docker) |
| Frontend | React, Vite |

## Project structure

```
backend/
  app/
    main.py              FastAPI app, /health and /chat, request validation, CORS
    assistant.py         entry point: small talk, runs the agent, handles errors
    agent.py             LangGraph loop (write_query, run_query, write_answer), fiscal year label, quarter basis
    prompts.py           query-writing rules and schema description
    history.py           cleans and formats the short conversation context
    answer_generator.py  grounded answer rules
    gemini_client.py     Gemini calls with retry and fallback model
    safety.py            read-only guard for generated pipelines
    config.py            environment settings
  scripts/
    load_data.py         CSV to MongoDB loader
    inspect_values.py    inspects field values in the data
    evaluate.py          evaluation against ground-truth queries
    test_safety.py       safety guard tests
    chat_cli.py          terminal chat for quick tests
  .env.example
  evaluation_results.json
  requirements.txt
frontend/
  src/
    App.jsx              chat interface, builds the short history sent to the backend
    api.js               backend client
```

## Dataset

[Large Purchases by the State of CA](https://www.kaggle.com/datasets/sohier/large-purchases-by-the-state-of-ca) (Kaggle), from the California Department of General Services. Each row is a purchase order line item. The CSV is not committed to this repo because of its size.

Things worth knowing about the data:

- Fiscal years in the data: 2012-13, 2013-14, 2014-15
- California fiscal year runs July 1 to June 30
- Quarters follow the fiscal year: Q1 = Jul-Sep, Q2 = Oct-Dec, Q3 = Jan-Mar, Q4 = Apr-Jun
- `creation_date` is the main date field. `purchase_date` can be back-dated
- Purchase order numbers are not unique across departments
- `total_price` excludes taxes and shipping

During loading, column names are converted to snake_case, dates are parsed to real dates, and price and quantity are converted from text such as `$1,234.50` to numbers.

## Setup

Requirements: Python 3.10+, Node.js 18+, Docker, a Gemini API key.

### 1. Start MongoDB

```bash
docker run -d --name penny-mongo -p 27017:27017 mongo
```

### 2. Backend

```bash
cd backend
python -m venv .venv
source .venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

On Windows, activate with `.venv\Scripts\activate`.

Open `.env` and set `GEMINI_API_KEY`.

### 3. Load the data

Download the CSV from Kaggle, then:

```bash
python scripts/load_data.py path/to/PURCHASE_ORDER_DATA_EXTRACT_2012-2015.csv
```

### 4. Run the backend

```bash
uvicorn app.main:app --reload --port 8000
```

Check it at `http://localhost:8000/health`.

### 5. Run the frontend

```bash
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173`.

## API

`POST /chat`

```json
{
  "question": "What about Q2 2013-2014?",
  "history": [
    {"role": "user", "text": "Which quarter had the highest spending?"},
    {"role": "assistant", "text": "Fiscal quarter Q3 of FY 2013-2014 had the highest spending."}
  ]
}
```

- `question`: 1 to 500 characters
- `history`: optional, up to 10 items sent, the backend keeps the last 4 and cuts each to 500 characters
- Response: `answer`, `pipeline`, `rows`, `error`, `elapsed_seconds`

## Environment variables

Defined in `backend/.env.example`.

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Authenticates calls to Gemini |
| `GEMINI_MODEL` | Primary Gemini model |
| `GEMINI_FALLBACK_MODEL` | Model used when the primary model fails or is rate-limited |
| `GEMINI_TIMEOUT_MS` | Timeout for each Gemini call, in milliseconds |
| `MONGO_URI` | MongoDB connection string (default `mongodb://localhost:27017`) |
| `MONGO_DB_NAME` | Database name (default `procurement`) |
| `MONGO_COLLECTION` | Collection name (default `purchases`) |

Frontend: `VITE_API_URL` sets the backend address if it is not `http://localhost:8000`.

## Design choices

- **LangGraph for the agent.** The flow is a small graph with a retry loop. Each step does one job, which makes failures easy to find.
- **Fiscal quarters by default.** The data comes from California state departments, which budget on a July-June year. When a question says only "quarter", the assistant uses fiscal quarters (Q1 = Jul-Sep) and says so in the answer, for example "fiscal quarter Q4 of FY 2014-2015". Calendar quarters are used only when the question contains the word "calendar", and the answer then says "calendar quarter".
- **No year math by the LLM.** Code adds the fiscal year label (for example 2014-2015) to the rows, so the LLM only copies it. Code also detects from the pipeline whether fiscal or calendar quarters were used and tells the answer step, so a fiscal result is never described as calendar.
- **Short context for follow-ups, no sessions.** The browser keeps the chat and sends the last 4 messages (2 exchanges) with each request. The server validates and trims them. The context is used only to resolve references and to keep the supplier, department or item being discussed. Every answer is computed from fresh data, never from old numbers. Nothing is stored on the server.
- **Deterministic small talk.** Greetings, thanks, goodbyes and help requests are matched exactly after lowercasing and removing punctuation. They return a fixed reply with no LLM call and no database query, so they are instant and free. A message like "help me find the top supplier" is not matched and goes to the agent.
- **Aggregation pipelines, not free-form code.** The model returns a pipeline only. The app decides how it runs.
- **Safety layer.** Generated pipelines are checked before running. Write operations and unsafe stages are blocked, execution has a timeout, and results are capped at 50 rows.
- **Grounded answers.** The answer step sees only the returned rows and is told not to invent numbers.
- **Model fallback and network retries.** Gemini calls retry on server errors and network timeouts, then fall back to a second model. If everything fails, the user sees a clear "AI service is busy" message.
- **Transparency.** The UI shows the generated query and the raw rows when a query ran, so every answer can be checked.

## Evaluation

```bash
cd backend
python scripts/evaluate.py
python -m scripts.test_safety
```

`evaluate.py` asks the assistant a set of questions and compares the answers with results from hand-written MongoDB queries (ground truth). Follow-up cases run two turns and pass the first answer as history. `test_safety.py` checks that unsafe pipelines are rejected.

Run only some cases with a name filter, for example `python scripts/evaluate.py followup`.

Latest result: **17/17 passed**. Full details are in `backend/evaluation_results.json`.

The three query types required by the assessment are covered:

| Required query type | Test id |
| --- | --- |
| Number of orders created in a time period | `orders_in_month` |
| Quarter with the highest spending | `highest_spend_fiscal_quarter` |
| Most frequently ordered line items | `top_line_items` |

The quarter tests (`highest_spend_fiscal_quarter` and `highest_spend_quarter_default`, which asks without the word "fiscal") compare the fiscal year and quarter with the ground truth, not only the money. They also check that the answer text says "fiscal" with the correct quarter and year.

The other original tests cover most-used acquisition method, DVBE top commodities, contract vs non-contract spend, average IT goods order, top departments by fiscal year, top supplier, and three refusal cases (off-topic, delete request, out-of-range date).

New tests for conversation handling:

| Test id | What it checks |
| --- | --- |
| `small_talk_greeting` | "hi" gets a friendly reply with no pipeline and no error |
| `followup_context` | "Which quarter had the highest spending?" then "What about Q2 2013-2014?" returns the Q2 2013-2014 spend |
| `supplier_followup_orders` | "Top supplier?" then "How many orders?" keeps the supplier filter and returns that supplier's order count |
| `fiscal_quarter_label_in_followup` | "Average order value for IT Services?" then "what about q2 2013-2014?" answers with the correct value and says "fiscal quarter", never "calendar" |

## Limitations

- Data covers fiscal years 2012-13 to 2014-15 only
- Read-only: the assistant cannot change data
- Results are capped at 50 rows per query
- Short context window: last 4 turns passed for follow-up reference resolution; no persistent chat history
- One question per message; compound questions ("Also ...") are refused
- Greetings, thanks and help requests are handled deterministically without a database query. Other off-topic messages get a polite refusal
- Answer quality depends on the LLM. Ambiguous questions may be interpreted differently than intended
- Requires an internet connection and a Gemini API key