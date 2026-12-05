from langchain.agents import create_agent
from langchain.agents.middleware import ToolCallLimitMiddleware
from core.configurations import chat_model
from tools.registry import get_tools_for_agents
from agents.records_agent.context import RECORDS_SYSTEM_PROMPT

# Max tool calls per task. Keep in sync with "Use at most 4 tool calls" in the prompt.
RECORDS_TOOL_LIMIT = 4

records_app = create_agent(
    model=chat_model,
    tools=get_tools_for_agents("records"),
    system_prompt=RECORDS_SYSTEM_PROMPT,
    # "continue": extra calls are blocked with a message, so the model answers with what it has
    middleware=[ToolCallLimitMiddleware(run_limit=RECORDS_TOOL_LIMIT, exit_behavior="continue")],
)
