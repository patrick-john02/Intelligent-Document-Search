from langchain.agents import create_agent
from langchain.agents.middleware import ToolCallLimitMiddleware
from core.configurations import chat_model
from tools.registry import RESEARCH_TOOLS
from agents.researcher_agent.context import RESEARCHER_SYSTEM_PROMPT

# Max tool calls per task. Keep in sync with "Use at most 4 tool calls" in the prompt.
RESEARCHER_TOOL_LIMIT = 4

doc_searching_app = create_agent(
    model = chat_model,
    tools=RESEARCH_TOOLS,
    system_prompt = RESEARCHER_SYSTEM_PROMPT,
    # "continue": extra calls are blocked with a message, so the model answers with what it has
    middleware=[ToolCallLimitMiddleware(run_limit=RESEARCHER_TOOL_LIMIT, exit_behavior="continue")],
    # checkpointer=researcher_memory,
)

