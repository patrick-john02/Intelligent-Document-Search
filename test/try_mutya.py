import asyncio
import sys
from langchain_core.messages import HumanMessage
from test.access_helpers import as_test_user
from agents.records_agent.graph import records_app


async def exercise():
    for q in [
        "How many documents were archived from 2026-11-01 to 2026-11-30, grouped by category?",
        "Where is DV-2024-00128 filed?",
        "List leave documents archived from 2026-07-01 to 2026-09-30 by Accounting division.",
    ]:
        result = await records_app.ainvoke({"messages": [HumanMessage(content=q)]})
        print(f"\nQ: {q}\nA: {result['messages'][-1].text}")


async def main(user_id: int):
    async with as_test_user(user_id):
        await exercise()


if __name__ == "__main__":
    asyncio.run(main(int(sys.argv[1])))



#uv run python -m test.try_mutya
