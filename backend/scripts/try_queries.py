from datetime import datetime
from pprint import pprint

from app.database import purchases


def run(title, pipeline):
    print(title)
    pprint(list(purchases.aggregate(pipeline)))
    print()


run(
    "Line items created in Jan 2014",
    [
        {
            "$match": {
                "creation_date": {
                    "$gte": datetime(2014, 1, 1),
                    "$lt": datetime(2014, 2, 1),
                }
            }
        },
        {"$count": "total"},
    ],
)

run(
    "Top 5 departments by spend",
    [
        {"$group": {"_id": "$department_name", "total_spend": {"$sum": "$total_price"}}},
        {"$sort": {"total_spend": -1}},
        {"$limit": 5},
    ],
)

run(
    "Top 5 quarters by spend",
    [
        {
            "$group": {
                "_id": {
                    "year": {"$year": "$creation_date"},
                    "quarter": {"$ceil": {"$divide": [{"$month": "$creation_date"}, 3]}},
                },
                "total_spend": {"$sum": "$total_price"},
            }
        },
        {"$sort": {"total_spend": -1}},
        {"$limit": 5},
    ],
)