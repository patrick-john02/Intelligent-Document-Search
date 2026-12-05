from langgraph.graph import StateGraph, START, END
from langgraph.types import RetryPolicy
from agents.state import SupervisorState
from langgraph.prebuilt import ToolNode, tools_condition

from agents.nodes import agent_node, route_after_tools, finalize_node
from agents.supervisor_tools import SUPERVISOR_TOOLS

#checkpointers and store
from agents.checkpointer import postgres_checkpointer, store

workflow = StateGraph(SupervisorState)

#reasoning Node(LLM thinks, decides tools or answer)
workflow.add_node("agent_node", agent_node, retry_policy=RetryPolicy(max_attempts=3))
workflow.add_node("tools", ToolNode(SUPERVISOR_TOOLS))
#direct answer: forwards a single specialist's final answer without another LLM call
workflow.add_node("finalize", finalize_node)

workflow.add_edge(START, "agent_node")
workflow.add_conditional_edges(
    "agent_node",
    tools_condition,
    {
        "tools": "tools",
        END: END
    }
)
workflow.add_conditional_edges(
    "tools",
    route_after_tools,
    {
        "finalize": "finalize",
        "agent_node": "agent_node",
    }
)
workflow.add_edge("finalize", END)

app=workflow.compile(
    checkpointer=postgres_checkpointer,
    store=store
)
