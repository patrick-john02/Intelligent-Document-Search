from langchain.agents import create_agent
from langchain.agents.middleware import ToolCallLimitMiddleware
from core.configurations import chat_model
from tools.registry import get_tools_for_agents
from agents.reporting_agent.context import REPORTING_SYSTEM_PROMPT

# Max tool calls per task. Keep in sync with "Use at most 4 tool calls" in the prompt.
REPORTING_TOOL_LIMIT = 4

reporting_app=create_agent(
    model=chat_model,
    tools=get_tools_for_agents("reporting"),
    system_prompt=REPORTING_SYSTEM_PROMPT,
    # "continue": extra calls are blocked with a message, so the model answers with what it has
    middleware=[ToolCallLimitMiddleware(run_limit=REPORTING_TOOL_LIMIT, exit_behavior="continue")],
)
