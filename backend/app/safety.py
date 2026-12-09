MAX_ROWS = 50

ALLOWED_STAGES = {
    "$match",
    "$group",
    "$sort",
    "$limit",
    "$project",
    "$count",
    "$unwind",
    "$addFields",
}

FORBIDDEN_OPERATORS = {
    "$out",
    "$merge",
    "$function",
    "$accumulator",
    "$where",
    "$lookup",
    "$graphLookup",
    "$unionWith",
    "$facet",
}


class EmptyPipelineError(ValueError):
    pass


class UnsafePipelineError(ValueError):
    pass


def find_forbidden(node):
    if isinstance(node, dict):
        for key, value in node.items():
            if key in FORBIDDEN_OPERATORS:
                return key
            found = find_forbidden(value)
            if found:
                return found
    elif isinstance(node, list):
        for item in node:
            found = find_forbidden(item)
            if found:
                return found
    return None


def validate_pipeline(pipeline):
    if not isinstance(pipeline, list):
        raise UnsafePipelineError("Pipeline must be a list")
    if len(pipeline) == 0:
        raise EmptyPipelineError("Pipeline is empty")
    for stage in pipeline:
        if not isinstance(stage, dict) or len(stage) != 1:
            raise UnsafePipelineError("Each stage must have exactly one operator")
        name = next(iter(stage))
        if name not in ALLOWED_STAGES:
            raise UnsafePipelineError(f"Stage not allowed: {name}")
    forbidden = find_forbidden(pipeline)
    if forbidden:
        raise UnsafePipelineError(f"Operator not allowed: {forbidden}")
    return pipeline + [{"$limit": MAX_ROWS}]