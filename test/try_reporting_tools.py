import asyncio
import sys
from datetime import date
from test.access_helpers import as_test_user
from tools.reporting.reporting_tools import (
    archive_activity_summary_tool, review_queue_status_tool, list_attention_items_tool,
)


async def exercise():
    today = date.today()

    print("--- today");      print(await archive_activity_summary_tool.ainvoke({"date_from": str(today), "date_to": str(today)}))
    print("--- this month"); print(await archive_activity_summary_tool.ainvoke({"date_from": str(today.replace(day=1)), "date_to": str(today)}))
    print("--- backlog");    print(await review_queue_status_tool.ainvoke({}))
    for kind in ["pending_review", "classification_review", "low_ocr", "missing_shelf"]:
        print(f"--- {kind}"); print(await list_attention_items_tool.ainvoke({"kind": kind, "limit": 5}))


async def main(user_id: int):
    async with as_test_user(user_id):
        await exercise()


if __name__ == "__main__":
    asyncio.run(main(int(sys.argv[1])))