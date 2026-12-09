from pprint import pprint

from app.database import purchases
from app.query_generator import generate_pipeline

QUESTIONS = [
    "How many orders were created in March 2014?",
    "Which quarter had the highest spending?",
    "What are the 5 most frequently ordered items?",
]

for question in QUESTIONS:
    print("QUESTION:", question)
    pipeline = generate_pipeline(question)
    print("PIPELINE:")
    pprint(pipeline)
    print("RESULT:")
    pprint(list(purchases.aggregate(pipeline)))
    print()