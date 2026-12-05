from langchain.agents import create_agent
from langchain.agents.middleware import ToolCallLimitMiddleware
# from langgraph.checkpoint.memory import MemorySaver
# from langgraph.store.memory import InMemoryStore
from core.configurations import chat_model
from tools.registry import DOC_ANALYSIS_TOOLS
from agents.doc_analysis_agent.context import DOC_ANALYSIS_SYSTEM_PROMPT

# doc_analysis_memory = MemorySaver()
# doc_analysis_store = InMemoryStore()

# Max tool calls per task. Keep in sync with "Use at most 4 tool calls" in the prompt.
DOC_ANALYSIS_TOOL_LIMIT = 4


doc_analysis_app = create_agent(
    model=chat_model,
    tools=DOC_ANALYSIS_TOOLS,
    system_prompt=DOC_ANALYSIS_SYSTEM_PROMPT,
    # "continue": extra calls are blocked with a message, so the model answers with what it has
    middleware=[ToolCallLimitMiddleware(run_limit=DOC_ANALYSIS_TOOL_LIMIT, exit_behavior="continue")],
    # checkpointer=doc_analysis_memory,
    # store=doc_analysis_store
)
