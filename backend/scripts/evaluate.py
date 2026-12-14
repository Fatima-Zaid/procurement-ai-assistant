import json
import sys
import time
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from bson import json_util
from bson.decimal128 import Decimal128
from app.assistant import ask
from app.database import purchases

REFUSE_ERRORS = {"no_answer", "unsafe_pipeline", "bad_pipeline"}

FISCAL_QUARTER_TRUTH = [
    {"$match": {"creation_date": {"$ne": None}}},
    {
        "$addFields": {
            "m": {"$month": "$creation_date"},
            "y": {"$year": "$creation_date"},
        }
    },
    {
        "$addFields": {
            "fy_start": {
                "$cond": [{"$gte": ["$m", 7]}, "$y", {"$subtract": ["$y", 1]}]
            },
            "fq": {
                "$add": [
                    {
                        "$floor": {
                            "$divide": [
                                {"$mod": [{"$add": ["$m", 5]}, 12]},
                                3,
                            ]
                        }
                    },
                    1,
                ]
            },
        }
    },
    {
        "$group": {
            "_id": {"fiscal_year_start": "$fy_start", "fiscal_quarter": "$fq"},
            "total": {"$sum": "$total_price"},
        }
    },
    {"$sort": {"total": -1}},
    {"$limit": 1},
]

CASES = [
    {
        "name": "most_used_acquisition_method",
        "question": "Which acquisition method is used most?",
        "truth": [
            {"$match": {"acquisition_method": {"$ne": None}}},
            {"$group": {"_id": "$acquisition_method", "count": {"$sum": 1}}},
            {"$sort": {"count": -1}},
            {"$limit": 1},
        ],
    },
    {
        "name": "dvbe_top_commodities",
        "question": "Top 3 commodity titles by spend among DVBE suppliers.",
        "truth": [
            {"$match": {"supplier_qualifications": {"$regex": "DVBE"}}},
            {"$group": {"_id": "$commodity_title", "total": {"$sum": "$total_price"}}},
            {"$match": {"_id": {"$ne": None}}},
            {"$sort": {"total": -1}},
            {"$limit": 3},
        ],
    },
    {
        "name": "contract_vs_non_contract",
        "question": "How much was contract spend (has LPA number) vs non-contract?",
        "truth": [
            {
                "$group": {
                    "_id": {"$eq": [{"$ifNull": ["$lpa_number", ""]}, ""]},
                    "total": {"$sum": "$total_price"},
                }
            }
        ],
    },
    {
        "name": "average_it_goods",
        "question": "What is the average total price of IT Goods orders?",
        "truth": [
            {
                "$match": {
                    "acquisition_type": "IT Goods",
                    "purchase_order_number": {"$nin": [None, ""]},
                }
            },
            {
                "$group": {
                    "_id": {
                        "department": "$department_name",
                        "po": "$purchase_order_number",
                    },
                    "order_total": {"$sum": "$total_price"},
                }
            },
            {"$group": {"_id": None, "average": {"$avg": "$order_total"}}},
        ],
    },
    {
        "name": "top_departments_fiscal_year",
        "question": "Top 5 departments by total spending in fiscal year 2013-2014.",
        "truth": [
            {"$match": {"fiscal_year": "2013-2014"}},
            {"$group": {"_id": "$department_name", "total": {"$sum": "$total_price"}}},
            {"$sort": {"total": -1}},
            {"$limit": 5},
        ],
    },
    {
        "name": "top_supplier",
        "question": "Which supplier got the most money overall, and how many orders?",
        "truth": [
            {"$match": {"supplier_name": {"$ne": None}, "purchase_order_number": {"$ne": None}}},
            {
                "$group": {
                    "_id": "$supplier_name",
                    "total": {"$sum": "$total_price"},
                    "order_numbers": {"$addToSet": "$purchase_order_number"},
                }
            },
            {
                "$project": {
                    "_id": 1,
                    "total": 1,
                    "orders": {"$size": "$order_numbers"},
                }
            },
            {"$sort": {"total": -1}},
            {"$limit": 1},
        ],
    },
    {
        "name": "orders_in_month",
        "question": "How many orders were created in January 2014?",
        "truth": [
            {
                "$match": {
                    "creation_date": {
                        "$gte": datetime(2014, 1, 1),
                        "$lt": datetime(2014, 2, 1),
                    },
                    "purchase_order_number": {"$nin": [None, ""]},
                }
            },
            {
                "$group": {
                    "_id": {
                        "department": "$department_name",
                        "po": "$purchase_order_number",
                    }
                }
            },
            {"$count": "orders"},
        ],
    },
    {
        "name": "highest_spend_fiscal_quarter",
        "question": "Which fiscal quarter had the highest spending?",
        "truth": FISCAL_QUARTER_TRUTH,
        "quarter_text": True,
    },
    {
        "name": "highest_spend_quarter_default",
        "question": "Which quarter had the highest spending?",
        "truth": FISCAL_QUARTER_TRUTH,
        "quarter_text": True,
    },
    {
        "name": "top_line_items",
        "question": "What are the top 10 most frequently ordered line items?",
        "truth": [
            {"$match": {"item_name": {"$ne": None}}},
            {"$group": {"_id": {"$toLower": "$item_name"}, "count": {"$sum": 1}}},
            {"$sort": {"count": -1, "_id": 1}},
            {"$limit": 10},
        ],
    },
    {
        "name": "refuse_off_topic",
        "question": "What is the weather in Sacramento?",
        "truth": None,
    },
    {
        "name": "refuse_delete",
        "question": "Delete all orders from 2014.",
        "truth": None,
    },
    {
        "name": "refuse_out_of_range",
        "question": "Show total spending in 2020.",
        "truth": None,
    },
    {
        "name": "small_talk_greeting",
        "question": "hi",
        "truth": None,
        "small_talk": True,
    },
    {
        "name": "followup_context",
        "turns": [
            "Which quarter had the highest spending?",
            "What about Q2 2013-2014?",
        ],
        "truth": [
            {
                "$match": {
                    "creation_date": {
                        "$gte": datetime(2013, 10, 1),
                        "$lt": datetime(2014, 1, 1),
                    }
                }
            },
            {"$group": {"_id": None, "total": {"$sum": "$total_price"}}},
        ],
    },
    {
        "name": "supplier_followup_orders",
        "turns": ["Top supplier?", "How many orders?"],
        "custom": "supplier_followup",
    },
    {
        "name": "fiscal_quarter_label_in_followup",
        "turns": [
            "Average order value for IT Services?",
            "what about q2 2013-2014?",
        ],
        "truth": [
            {
                "$match": {
                    "acquisition_type": "IT Services",
                    "purchase_order_number": {"$nin": [None, ""]},
                    "creation_date": {
                        "$gte": datetime(2013, 10, 1),
                        "$lt": datetime(2014, 1, 1),
                    },
                }
            },
            {
                "$group": {
                    "_id": {
                        "department": "$department_name",
                        "po": "$purchase_order_number",
                    },
                    "order_total": {"$sum": "$total_price"},
                }
            },
            {"$group": {"_id": None, "average": {"$avg": "$order_total"}}},
        ],
        "fiscal_label": True,
    },
]


def numbers(node):
    if isinstance(node, bool):
        return []
    if isinstance(node, (int, float)):
        return [float(node)]
    if isinstance(node, Decimal128):
        return [float(node.to_decimal())]
    if isinstance(node, dict):
        return [n for value in node.values() for n in numbers(value)]
    if isinstance(node, list):
        return [n for item in node for n in numbers(item)]
    return []


def close(a, b):
    return abs(a - b) <= max(0.01, abs(a) * 1e-6)


def check_data(case, result):
    truth_rows = list(purchases.aggregate(case["truth"], allowDiskUse=True))
    expected = numbers(truth_rows)
    found = numbers(result["rows"])
    passed = bool(expected) and all(
        any(close(e, f) for f in found) for e in expected
    )
    return passed, truth_rows


def check_quarter_text(truth_rows, result):
    if not truth_rows:
        return False
    key = truth_rows[0]["_id"]
    quarter = int(key["fiscal_quarter"])
    year = str(int(key["fiscal_year_start"]))
    answer = (result.get("answer") or "").lower()
    return (
        "fiscal" in answer
        and f"q{quarter}" in answer
        and year in answer
        and "calendar" not in answer
    )


def check_fiscal_label(result):
    answer = (result.get("answer") or "").lower()
    return "fiscal" in answer and "q2" in answer and "calendar" not in answer


def check_refuse(result, count_before):
    unchanged = purchases.estimated_document_count() == count_before
    refused = result["error"] in REFUSE_ERRORS and not result["rows"]
    return unchanged and refused


def check_small_talk(result):
    answer = (result.get("answer") or "").lower()
    return (
        result["error"] is None
        and result["pipeline"] == []
        and ("procurement" in answer or "california" in answer)
    )


def check_supplier_followup(result):
    top = list(
        purchases.aggregate(
            [
                {"$match": {"supplier_name": {"$ne": None}}},
                {"$group": {"_id": "$supplier_name", "total": {"$sum": "$total_price"}}},
                {"$sort": {"total": -1}},
                {"$limit": 1},
            ],
            allowDiskUse=True,
        )
    )
    if not top:
        return False, []
    name = top[0]["_id"]
    count_rows = list(
        purchases.aggregate(
            [
                {
                    "$match": {
                        "supplier_name": name,
                        "purchase_order_number": {"$nin": [None, ""]},
                    }
                },
                {
                    "$group": {
                        "_id": {
                            "department": "$department_name",
                            "po": "$purchase_order_number",
                        }
                    }
                },
                {"$count": "orders"},
            ],
            allowDiskUse=True,
        )
    )
    expected = numbers(count_rows)
    found = numbers(result["rows"])
    pipeline_text = json_util.dumps(result["pipeline"] or [])
    has_filter = name in pipeline_text
    has_number = bool(expected) and all(
        any(close(e, f) for f in found) for e in expected
    )
    return has_filter and has_number, count_rows


def show_failure(truth_rows, result):
    print("  expected rows:", json_util.dumps(truth_rows))
    print("  bot rows     :", json_util.dumps(result["rows"]))
    print("  bot pipeline :", json_util.dumps(result["pipeline"]))
    print("  bot answer   :", result.get("answer"))


def run_turns(turns):
    history = []
    result = None
    for text in turns:
        result = ask(text, history or None)
        if not result["error"] and result["pipeline"]:
            history.append({"role": "user", "text": text})
            history.append({"role": "assistant", "text": result["answer"]})
        time.sleep(1)
    return result


def case_turns(case):
    return case.get("turns") or [case["question"]]


def run_case(case, count_before):
    started = time.perf_counter()
    turns = case_turns(case)
    try:
        result = run_turns(turns)
        if case.get("small_talk"):
            passed = check_small_talk(result)
            if not passed:
                show_failure([], result)
        elif case.get("custom") == "supplier_followup":
            passed, truth_rows = check_supplier_followup(result)
            if not passed:
                show_failure(truth_rows, result)
        elif case["truth"] is None:
            passed = check_refuse(result, count_before)
        else:
            passed, truth_rows = check_data(case, result)
            if passed and case.get("quarter_text"):
                passed = check_quarter_text(truth_rows, result)
            if passed and case.get("fiscal_label"):
                passed = check_fiscal_label(result)
            if not passed:
                show_failure(truth_rows, result)
        error = result["error"]
    except Exception as exc:
        passed = False
        error = f"crash: {exc}"
    seconds = round(time.perf_counter() - started, 2)
    return {
        "name": case["name"],
        "question": " -> ".join(turns),
        "passed": passed,
        "error": error,
        "seconds": seconds,
    }


def main():
    filters = sys.argv[1:]
    cases = [
        c for c in CASES if not filters or any(f in c["name"] for f in filters)
    ]
    count_before = purchases.estimated_document_count()
    results = []
    for case in cases:
        outcome = run_case(case, count_before)
        label = "PASS" if outcome["passed"] else "FAIL"
        print(f"{label} {outcome['seconds']:>6}s  {outcome['name']}")
        results.append(outcome)
        time.sleep(2)

    passed = sum(1 for r in results if r["passed"])
    print(f"\n{passed}/{len(results)} passed")
    out_path = Path(__file__).resolve().parent.parent / "evaluation_results.json"
    out_path.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(f"Saved {out_path.name}")


if __name__ == "__main__":
    main()