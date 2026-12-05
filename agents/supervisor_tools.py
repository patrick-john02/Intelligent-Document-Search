import logging

from langchain.tools import tool
from langchain_core.messages import HumanMessage, ToolMessage
from langchain_core.runnables import RunnableConfig
from langchain_core.tools import ToolException
from langgraph.errors import GraphRecursionError

from agents.researcher_agent.graph import doc_searching_app, RESEARCHER_TOOL_LIMIT
from agents.doc_analysis_agent.graph import doc_analysis_app, DOC_ANALYSIS_TOOL_LIMIT
from agents.records_agent.graph import records_app, RECORDS_TOOL_LIMIT
from agents.reporting_agent.graph import reporting_app, REPORTING_TOOL_LIMIT

logger = logging.getLogger(__name__)


def _step_limit(tool_limit: int) -> int:
    """Recursion safety net for a specialist. Each tool round is 2 graph steps (model + tools),
    plus the final answer and some slack for blocked calls. The real limit is ToolCallLimitMiddleware."""
    return 2 * tool_limit + 3


FINAL_ARG_DOC = (
    "\n\nSet `final=true` ONLY when this one specialist's answer fully answers the user's question "
    "and needs no combining with other results: the answer is then shown to the user as-is, "
    "so the `task` must also say which language to reply in and any format the user asked for."
)


def _collect_sources(messages) -> list[dict]:
    """Gather structured sources (artifacts) from the sub-agent's tool calls, deduped by document + page."""
    seen, sources = set(), []
    for m in messages:
        if isinstance(m, ToolMessage) and isinstance(m.artifact, list):
            for s in m.artifact:
                key = (s.get("document_id"), s.get("page_number"))
                if s.get("document_id") and key not in seen:
                    seen.add(key)
                    sources.append(s)
    return sources


# run a sub-agent on a single self-contained task; returns (answer text, sources).
# Failures raise ToolException -> the ToolMessage gets status="error", so a failure is never
# forwarded to the user as a final answer (see route_after_tools in agents/nodes.py).
async def _run_specialist(app, task: str, config: RunnableConfig, name: str, step_limit: int) -> tuple[str, list[dict]]:
    try:
        result = await app.ainvoke(
            {"messages": [HumanMessage(content=task)]},
            config={**config, "recursion_limit": step_limit},
        )
    except GraphRecursionError:
        logger.warning("[Supervisor] %s hit step limit. Task: %.200s", name, task)
        raise ToolException(f"The {name} could not finish within its step limit. "
                            "Do not retry the same task; ask the user to narrow the request.")
    except Exception:
        logger.exception("[Supervisor] %s failed. Task: %.200s", name, task)
        raise ToolException(f"The {name} is temporarily unavailable. "
                            "Tell the user the request could not be completed and to try again later.")

    messages = result.get("messages", [])
    answer = (messages[-1].text if messages else "").strip()
    if not answer:
        raise ToolException(f"The {name} returned no answer.")
    # sources travel as the artifact (shown by the UI); the answer text already cites title + ID
    return answer, _collect_sources(messages)


@tool(response_format="content_and_artifact")
async def ask_researcher(task: str, config: RunnableConfig, final: bool = False) -> tuple[str, list[dict]]:
    """Delegate to the Researcher agent. Use it to FIND documents in the archive or ANSWER
    questions from their contents (policies, circulars, vouchers, dates, amounts).
    `task` must be a complete, self-contained instruction: include document names, IDs,
    types or years mentioned earlier in the chat. The researcher cannot see the chat history."""

    return await _run_specialist(doc_searching_app, task, config, "researcher", _step_limit(RESEARCHER_TOOL_LIMIT))


# Keep tool description aligned with SUPERVISOR_SYSTEM_PROMPT so Datu also
# routes targeted-document Q&A and user-correction verification here.
@tool(response_format="content_and_artifact")
async def ask_doc_analyst(task: str, config: RunnableConfig, final: bool = False) -> tuple[str, list[dict]]:
    """Delegate to the Document Analysis agent. Use it to ANALYZE, SUMMARIZE, ANSWER
    specific factual questions about, or VERIFY disputed details in a specific document,
    COMPARE two documents, or CHECK FOR DUPLICATES.
    `task` must name the document IDs or titles involved. If you do not know the IDs yet,
    call ask_researcher first to find them. The analyst cannot see the chat history."""

    return await _run_specialist(doc_analysis_app, task, config, "document analyst", _step_limit(DOC_ANALYSIS_TOOL_LIMIT))


@tool(response_format="content_and_artifact")
async def ask_records(task: str, config: RunnableConfig, final: bool = False) -> tuple[str, list[dict]]:
    """Delegate to Mutya, the Record agent. Use it for METADATA questions: where a document is filed
    (shelf location), HOW MANY documents of a type/period, LISTING documents by type,
    year, date archived, division or uploaded, and version/uploaded history.
    `task` must be self-contained, and relative dates must be converted to exact
    YYYY-MM-DD ranges (e.g. 'Q3 2026' -> 2026-07-01 to 2026-09-30)."""

    return await _run_specialist(records_app, task, config, "records agent", _step_limit(RECORDS_TOOL_LIMIT))


@tool(response_format="content_and_artifact")
async def ask_reporter(task: str, config: RunnableConfig, final: bool = False) -> tuple[str, list[dict]]:
    """Delegate to the Reporting agent. Use it for REPORTS and BACKLOG: daily/weekly/monthly
    archiving summaries, what was archived in a period per category/division/staff, and what
    needs attention (pending reviews, failed archiving, classification review, low OCR,
    missing shelf locations).
    `task` must be self-contained, and relative dates must be converted to exact YYYY-MM-DD ranges (e.g. 'this week' -> 2026-11-16 to 2026-11-22)."""

    return await _run_specialist(reporting_app, task, config, "reporting agent", _step_limit(REPORTING_TOOL_LIMIT))


SUPERVISOR_TOOLS = [ask_researcher, ask_doc_analyst, ask_records, ask_reporter]

for _t in SUPERVISOR_TOOLS:
    _t.description += FINAL_ARG_DOC
    _t.handle_tool_error = True   # ToolException -> ToolMessage(status="error") instead of crashing the graph
