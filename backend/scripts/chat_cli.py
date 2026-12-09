from pprint import pprint

from app.assistant import ask

print("Type a question. Type exit to stop.")

while True:
    question = input("\nYou: ").strip()
    if question.lower() in {"exit", "quit"}:
        break
    result = ask(question)
    print("\nBot:", result["answer"])
    print(f"({result['elapsed_seconds']} seconds, error: {result['error']})")
    if result["pipeline"]:
        print("Query used:")
        pprint(result["pipeline"])