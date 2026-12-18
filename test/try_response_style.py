"""Evaluate response formatting against an initialized, synthetic test archive."""

import argparse
import asyncio
import uuid

from langchain_core.callbacks import get_usage_metadata_callback
from langchain_core.messages import AIMessage, HumanMessage

from api.models.enums.docs import CLEARANCE_ORDER
from tools.access.permissions import current_allowed_clearance


CASES = (
    ("Where is document #1 filed?", "1–2 sentences with the shelf location in bold and a citation"),
    ("List the documents uploaded this month.", "Markdown table starting with ID and Title"),
    ("Summarize document #3.", "One-line gist followed by short headed sections with bullets"),
    ("Compare document #1 and #2.", "Comparison table followed by a 1–2 sentence conclusion"),
    ("How many documents were archived this month, per category?", "Bold total, then a breakdown table"),
    ("Give me the weekly archiving report.", "Reporting agent layout with summary and short sections"),
    ("Does the archive explain how to calibrate a lunar toaster?", "One plain sentence reporting no matches"),
    ("Saan naka-file ang dokumento #1?", "1–2 sentences in Filipino or Taglish with a bold location and citation"),
)


async def main() -> None:
    from agents.checkpointer import checkpointer_pool
    from agents.graph import app

    token = current_allowed_clearance.set(list(CLEARANCE_ORDER))
    failures = 0
    try:
        async with checkpointer_pool:
            await checkpointer_pool.wait()
            for number, (question, expected) in enumerate(CASES, start=1):
                config = {"configurable": {"thread_id": f"response-style-{uuid.uuid4()}"}}
                print(f"\n{number}. {question}\nExpected: {expected}", flush=True)
                try:
                    async with asyncio.timeout(120):
                        with get_usage_metadata_callback() as usage:
                            result = await app.ainvoke({"messages": [HumanMessage(content=question)]}, config=config)
                    calls = [
                        call["name"]
                        for message in result["messages"]
                        if isinstance(message, AIMessage)
                        for call in message.tool_calls
                    ]
                    print(f"Datu called: {calls}\nAnswer:\n{result['messages'][-1].text}")
                    print(f"Token usage: {usage.usage_metadata}")
                except Exception as error:
                    failures += 1
                    print(f"Evaluation failed: {type(error).__name__}")
    finally:
        current_allowed_clearance.reset(token)

    print(f"\nReview all {len(CASES) - failures} completed answers for format, language, and citations.")
    if failures:
        raise SystemExit(1)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--synthetic-archive",
        action="store_true",
        help="Confirm the configured archive contains only non-confidential test documents.",
    )
    if not parser.parse_args().synthetic_archive:
        parser.error("This eval uses hosted models. Confirm the test archive with --synthetic-archive.")
    asyncio.run(main())
