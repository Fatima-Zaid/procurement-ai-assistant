from pprint import pprint

from app.safety import EmptyPipelineError, UnsafePipelineError, validate_pipeline

CASES = [
    ("empty pipeline", [], "empty"),
    ("out stage", [{"$match": {}}, {"$out": "stolen"}], "unsafe"),
    ("merge stage", [{"$merge": "stolen"}], "unsafe"),
    ("where operator", [{"$match": {"$where": "sleep(5000)"}}], "unsafe"),
    (
        "function operator",
        [{"$addFields": {"x": {"$function": {"body": "x", "args": [], "lang": "js"}}}}],
        "unsafe",
    ),
    ("two operators in one stage", [{"$match": {}, "$sort": {"a": 1}}], "unsafe"),
    ("not a list", {"$match": {}}, "unsafe"),
    (
        "good pipeline",
        [
            {"$group": {"_id": "$department_name", "n": {"$sum": 1}}},
            {"$sort": {"n": -1}},
        ],
        "ok",
    ),
]


def check(pipeline):
    try:
        validate_pipeline(pipeline)
    except EmptyPipelineError:
        return "empty"
    except UnsafePipelineError:
        return "unsafe"
    return "ok"


for name, pipeline, expected in CASES:
    actual = check(pipeline)
    status = "PASS" if actual == expected else "FAIL"
    print(f"{status}  {name}: expected {expected}, got {actual}")

print()
print("Good pipeline after guard:")
pprint(validate_pipeline(CASES[-1][1]))