"""Phase 1: call the Anthropic Messages API directly and inspect the raw response.

Usage (from this folder):
    export ANTHROPIC_API_KEY=...          # never commit this
    export ANTHROPIC_MODEL=...            # a model ID from Anthropic's model list
    uv run python scripts/first_call.py "Explain tokens in one paragraph"

Without an API key this script exits with a clear message instead of failing with a stack trace.
"""

import json
import os
import sys

import httpx

API_URL = "https://api.anthropic.com/v1/messages"
API_VERSION = "2023-06-01"


def main() -> int:
    api_key = os.environ.get("ANTHROPIC_API_KEY", "")
    model = os.environ.get("ANTHROPIC_MODEL", "")
    prompt = " ".join(sys.argv[1:]) or "In two sentences, what is a token in an LLM?"

    if not api_key or not model:
        print("Set ANTHROPIC_API_KEY and ANTHROPIC_MODEL first. See the README.", file=sys.stderr)
        return 1

    body = {
        "model": model,
        "max_tokens": 300,
        "system": "You are a concise, helpful assistant.",
        "messages": [{"role": "user", "content": prompt}],
    }
    headers = {
        "x-api-key": api_key,
        "anthropic-version": API_VERSION,
        "content-type": "application/json",
    }

    response = httpx.post(API_URL, headers=headers, json=body, timeout=60)
    if response.status_code != 200:
        print(f"HTTP {response.status_code}: {response.text}", file=sys.stderr)
        return 1

    data = response.json()

    # The reply is a list of content blocks. Text blocks have type "text".
    text = "".join(block["text"] for block in data["content"] if block["type"] == "text")
    print(text)

    # Usage is how you learn about cost. Log it from day one.
    usage = data["usage"]
    print("\n--- raw usage ---")
    print(json.dumps(usage, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
