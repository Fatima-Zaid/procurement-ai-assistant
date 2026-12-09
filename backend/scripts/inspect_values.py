from pprint import pprint

from app.database import purchases

print("SAMPLE DOCUMENT")
pprint(purchases.find_one({}, {"_id": 0}))

for field in ["fiscal_year", "acquisition_type", "acquisition_method", "calcard"]:
    print()
    print(field.upper())
    pprint(purchases.distinct(field))

print()
print("SUPPLIER_QUALIFICATIONS (top 10)")
pprint(
    list(
        purchases.aggregate(
            [
                {"$group": {"_id": "$supplier_qualifications", "n": {"$sum": 1}}},
                {"$sort": {"n": -1}},
                {"$limit": 10},
            ]
        )
    )
)