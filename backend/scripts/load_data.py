import os
import re
import sys

import pandas as pd
from dotenv import load_dotenv
from pymongo import MongoClient

load_dotenv()

MONGO_URI = os.getenv("MONGO_URI", "mongodb://localhost:27017")
DB_NAME = os.getenv("MONGO_DB_NAME", "procurement")
COLLECTION_NAME = os.getenv("MONGO_COLLECTION", "purchases")
BATCH_SIZE = 10000


def to_snake_case(name):
    return re.sub(r"[^0-9a-zA-Z]+", "_", name.strip()).strip("_").lower()


def main():
    if len(sys.argv) < 2:
        print("Usage: python load_data.py <path-to-csv>")
        sys.exit(1)

    df = pd.read_csv(
        sys.argv[1],
        dtype=str,
        low_memory=False,
        encoding_errors="replace",
    )
    df.columns = [to_snake_case(c) for c in df.columns]

    for col in ["creation_date", "purchase_date"]:
        df[col] = pd.to_datetime(df[col], errors="coerce")

    for col in ["quantity", "unit_price", "total_price"]:
        cleaned = df[col].str.replace(r"[$,]", "", regex=True)
        df[col] = pd.to_numeric(cleaned, errors="coerce")

    df = df.astype(object).where(df.notna(), None)
    records = df.to_dict("records")

    client = MongoClient(MONGO_URI)
    collection = client[DB_NAME][COLLECTION_NAME]
    collection.drop()

    for start in range(0, len(records), BATCH_SIZE):
        collection.insert_many(records[start : start + BATCH_SIZE])
        print(f"Inserted {min(start + BATCH_SIZE, len(records))} / {len(records)}")

    print("Total documents:", collection.count_documents({}))
    print("Columns:", list(df.columns))
    print("Sample document:", collection.find_one({}, {"_id": 0}))
    for col in ["creation_date", "total_price", "quantity"]:
        missing = collection.count_documents({col: None})
        print(f"Missing {col}:", missing)


if __name__ == "__main__":
    main()