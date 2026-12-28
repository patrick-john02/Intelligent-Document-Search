import asyncio
import sys
from test.access_helpers import as_test_user
from tools.records.lookup import (
    find_records_tool, count_records_tool, get_record_details_tool, list_record_categories_tool,
)


async def exercise():

    print("--- categories");  print(await list_record_categories_tool.ainvoke({}))
    print("--- find");        print(await find_records_tool.ainvoke({"limit": 3}))
    print("--- division");    print(await find_records_tool.ainvoke({"division": "accounting", "limit": 3}))
    print("--- count");       print(await count_records_tool.ainvoke({"group_by": "category"}))
    print("--- details");     print(await get_record_details_tool.ainvoke({"reference": "1"}))


async def main(user_id: int):
    async with as_test_user(user_id):
        await exercise()


if __name__ == "__main__":
    asyncio.run(main(int(sys.argv[1])))

# uv run python -m test.try_records_tools