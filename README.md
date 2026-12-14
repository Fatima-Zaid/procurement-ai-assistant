# Procurement AI Assistant

A chat assistant that answers procurement questions in plain English. You ask a question, Gemini turns it into a MongoDB aggregation pipeline, the pipeline runs on the database, and Gemini explains the result in simple words.

Built as the technical assessment for the AI Engineering internship at Penny Software.

- Video walkthrough: `ADD_VIDEO_LINK`
- Repository: `ADD_GITHUB_LINK`

## What it does

- Understands natural-language questions about California state purchase orders
- Generates a read-only MongoDB query for each question
- Runs the query safely and answers using only the returned data
- Shows the generated query and the raw rows behind every answer
- Retries automatically when a generated query fails

Example questions:

- How many orders were created in March 2014?
- Which fiscal quarter had the highest spending?
- What are the top 10 most frequently ordered line items?
- Who are the top 5 suppliers by total spend?
- How much did each department spend on IT goods?
- Delete all orders (refused: the assistant is read-only)

## Architecture

```
React (Vite)  --POST /chat-->  FastAPI
                                  |
                                  v
                          LangGraph agent
                                  |
          +-----------------------+-----------------------+
          |                       |                       |
     write_query              run_query              write_answer
  (Gemini -> pipeline)   (safety check + MongoDB)    (Gemini -> English)
          ^                       |
          +------ retry (up to 3 tries) if the query errors
```

1. `write_query`: Gemini reads the question and the schema rules, and returns a MongoDB aggregation pipeline.
2. `run_query`: the pipeline passes a safety check, then runs on MongoDB with a timeout and row limit.
3. `write_answer`: code adds a fiscal year label to the rows, then Gemini writes the final answer using only the returned rows.
4. If `run_query` fails, the error goes back to `write_query` and the agent tries again, up to 3 times.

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
    main.py              FastAPI app, /health and /chat, CORS
    assistant.py         entry point that runs the agent and handles errors
    agent.py             LangGraph loop (write_query, run_query, write_answer) and fiscal year label
    prompts.py           query-writing rules and schema description
    answer_generator.py  grounded answer rules
    gemini_client.py     Gemini calls with retry and fallback model
    safety.py            read-only guard for generated pipelines
    config.py            environment settings
  scripts/
    load_data.py         CSV to MongoDB loader
    inspect_values.py    inspects field values in the data
    evaluate.py          evaluation against ground-truth queries
    test_safety.py       safety guard tests
  .env.example
  evaluation_results.json
  requirements.txt
frontend/
  src/
    App.jsx              chat interface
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
- **No year math by the LLM.** Code adds the fiscal year label (for example 2014-2015) to the rows, so the LLM only copies it. An earlier version let the LLM calculate the year and it made mistakes.
- **Aggregation pipelines, not free-form code.** The model returns a pipeline only. The app decides how it runs.
- **Safety layer.** Generated pipelines are checked before running. Write operations and unsafe stages are blocked, execution has a timeout, and results are capped at 50 rows.
- **Grounded answers.** The answer step sees only the returned rows and is told not to invent numbers.
- **Model fallback.** If the primary Gemini model fails or is rate-limited, the call retries and then falls back to a second model.
- **Transparency.** The UI can show the generated query and the raw rows, so every answer can be checked.

## Evaluation

```bash
cd backend
python scripts/evaluate.py
python -m scripts.test_safety
```

`evaluate.py` asks the assistant a set of questions and compares the answers with results from hand-written MongoDB queries (ground truth). `test_safety.py` checks that unsafe pipelines are rejected.

Latest result: **13/13 passed**. Full details are in `backend/evaluation_results.json`.

The three query types required by the assessment are covered:

| Required query type | Test id |
| --- | --- |
| Number of orders created in a time period | `orders_in_month` |
| Quarter with the highest spending | `highest_spend_fiscal_quarter` |
| Most frequently ordered line items | `top_line_items` |

The quarter tests (`highest_spend_fiscal_quarter` and `highest_spend_quarter_default`, which asks without the word "fiscal") compare the fiscal year and quarter with the ground truth, not only the money. They also check that the answer text says "fiscal" with the correct quarter and year.

The other tests cover most-used acquisition method, DVBE top commodities, contract vs non-contract spend, average IT goods order, top departments by fiscal year, top supplier, and three refusal cases (off-topic, delete request, out-of-range date).

## Limitations

- Data covers fiscal years 2012-13 to 2014-15 only
- Read-only: the assistant cannot change data
- Results are capped at 50 rows per query
- Stateless: no conversation memory across turns, each question is answered on its own
- Answer quality depends on the LLM. Ambiguous questions may be interpreted differently than intended
- Requires an internet connection and a Gemini API key