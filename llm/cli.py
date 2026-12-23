"""Percakapan di terminal: python -m llm.cli"""

import json
import uuid

from .chat import ChatError, chat


def main() -> None:
    session_id = uuid.uuid4().hex
    print("Gatewise. Ketik 'keluar' untuk berhenti.")
    while True:
        try:
            message = input("\nAnda: ").strip()
        except (EOFError, KeyboardInterrupt):
            break
        if message.lower() in {"keluar", "exit", "quit"}:
            break
        if not message:
            continue
        try:
            result = chat(session_id, message)
        except ChatError as error:
            print(f"[{error.error_code}] {error.message}")
            continue
        print(f"\nGatewise: {result['answer']}")
        for source in result["sources"]:
            print(f"  [{source['number']}] {source['title']}, {source['section']} {source['url']}")
        print(f"  tool_trace: {json.dumps(result['tool_trace'], ensure_ascii=False)}")


if __name__ == "__main__":
    main()
