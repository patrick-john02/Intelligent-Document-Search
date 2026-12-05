import logging
import time
from datetime import datetime, timezone, timedelta

from langchain_core.messages import AIMessage, SystemMessage, ToolMessage, HumanMessage, trim_messages
from langchain_core.messages.utils import count_tokens_approximately
from sqlalchemy import select

from api.models.document import DocumentModel, DocumentVersion, DocumentCategory
from core.dependencies import SessionLocal
from tools.access.permissions import clearance_filter, current_allowed_clearance
from core.configurations import supervisor_model
from agents.state import SupervisorState
from agents.supervisor_tools import SUPERVISOR_TOOLS
from agents.context import SUPERVISOR_SYSTEM_PROMPT

logger = logging.getLogger(__name__)

# model_with_tools = supervisor_model.bind_tools(SUPERVISOR_TOOLS, parallel_tool_calls=False)
model_with_tools = supervisor_model.bind_tools(SUPERVISOR_TOOLS)

MANILA = timezone(timedelta(hours=8))
HISTORY_TOKEN_BUDGET = 6000             # tune to the model's context window / Groq TPM limit
OLD_TOOL_RESULT_CHARS = 1500            # specialist results from earlier turns get shortened to this
MAX_SPECIALIST_CALLS = 3                # per user request
CATEGORIES_TTL_SECONDS = 300            # categories rarely change; avoid a DB query on every supervisor call
TARGETS_TTL_SECONDS = 60                # covers the repeated agent_node calls within one turn

_categories_cache: tuple[float, list[str]] | None = None
_targets_cache: dict[tuple, tuple[float, list[tuple[int, str, str]]]] = {}


def _last_human_index(messages) -> int:
    return max((i for i, m in enumerate(messages) if isinstance(m, HumanMessage)), default=-1)


def _shorten_old_tool_results(messages):
    """Shorten ToolMessages from PREVIOUS turns (only in what we send to the model). The current turn stays full."""
    last_human = _last_human_index(messages)
    out = []
    for i, m in enumerate(messages):
        if i < last_human and isinstance(m, ToolMessage) and len(m.text) > OLD_TOOL_RESULT_CHARS:
            m = m.model_copy(update={"content": m.text[:OLD_TOOL_RESULT_CHARS] + "\n[...earlier result shortened]"})
        out.append(m)
    return out


async def _load_targets(attachment_ids: list[int]) -> list[tuple[int, str, str]]:
    """(id, title, file_name) for the documents the user targeted with @, in the order they were added.
    Clearance-filtered (current_allowed_clearance is set per request), so nothing above the user leaks."""
    if not attachment_ids:
        return []

    # cache per (ids, clearance) so the same turn doesn't re-query on every supervisor call
    key = (tuple(attachment_ids), tuple(current_allowed_clearance.get() or []))
    cached = _targets_cache.get(key)
    if cached and time.monotonic() - cached[0] < TARGETS_TTL_SECONDS:
        return cached[1]

    try:
        async with SessionLocal() as session:
            rows = (await session.execute(
                select(DocumentModel.id, DocumentModel.title, DocumentVersion.file_name)
                .join(DocumentVersion, DocumentVersion.document_id == DocumentModel.id)
                .where(
                    DocumentModel.id.in_(attachment_ids),
                    DocumentModel.is_deleted.is_(False),
                    DocumentVersion.is_current.is_(True),
                    clearance_filter(),
                )
            )).all()
    except Exception:
        return [(i, "", "") for i in attachment_ids]   # fall back to IDs only
    by_id = {r.id: (r.id, r.title, r.file_name) for r in rows}
    targets = [by_id[i] for i in attachment_ids if i in by_id]

    now = time.monotonic()
    for k in [k for k, (ts, _) in _targets_cache.items() if now - ts >= TARGETS_TTL_SECONDS]:
        del _targets_cache[k]   # drop expired entries so the cache can't grow forever
    _targets_cache[key] = (now, targets)
    return targets



async def _load_categories()->list[str]:
    """Active document category names so the supervisor recognizes archive terms without @."""
    global _categories_cache
    if _categories_cache and time.monotonic() - _categories_cache[0] < CATEGORIES_TTL_SECONDS:
        return _categories_cache[1]

    try:
        async with SessionLocal() as session:
            rows = (await session.execute(
                select(DocumentCategory.name).order_by(DocumentCategory.name)

            )).scalars().all()
    except Exception:
        return []   # not cached, so the next call retries
    categories = [r for r in rows if r]
    _categories_cache = (time.monotonic(), categories)
    return categories


def _build_prompt(
        state: SupervisorState,
        targets: list[tuple[int, str, str]] | None = None,
        earlier: list[tuple[int, str, str]] | None = None,
        categories: list[str] | None = None,
) -> str:
    
    prompt = SUPERVISOR_SYSTEM_PROMPT

    today = datetime.now(MANILA).strftime("%A, %B %d, %Y")
    prompt += f"\n\nToday is {today} (Philippine time). Resolve 'this year', 'last month', etc. from this date."

    if categories:
        prompt += (
            f"\nArchive document categories include: {', '.join(categories)}. "
            "Questions about these document types or specific orders/memos/vouchers belong to the archive."
        )

    profile = state.get("user_profile") or {}

    if profile.get("name"):
        prompt += (
            f"\nYou are assisting {profile['name']}, "
            f"{profile.get('position') or 'staff'} of {profile.get('office') or 'the office'}."
        )

    if targets:
        listed = "\n".join(
            f"- #{doc_id} \"{title}\" ({file_name})" if title else f"- #{doc_id}"
            for doc_id, title, file_name in targets
        )
        ids = ", ".join(str(t[0]) for t in targets)
        prompt += (
            f"\n\nThe user targeted these documents with @ (oldest first, newest last):\n{listed}\n"
            "When documents are targeted, answer ONLY from them:\n"
            f"- to summarize, analyze, compare or check duplicates, call ask_doc_analyst with these document IDs ({ids});\n"
            f"- to find a specific fact inside them, call ask_researcher and tell it to search ONLY document IDs {ids}.\n"
            "'This file' or 'the attachment' usually means the LAST one. "
            "If the answer is not in the targeted documents, say so instead of using other documents."
        )

    if earlier:
        listed_earlier = "\n".join(
            f"- #{doc_id} \"{title}\" ({file_name})" if title else f"- #{doc_id}"
            for doc_id, title, file_name in earlier
        )
        prompt += (
            f"\n\nDocuments referenced earlier in this conversation (NOT locked to this turn):\n{listed_earlier}\n"
            "Only restrict to them if the user is clearly following up on them ('it', 'that memo'). "
            "If the user asks about a different document or topic, search the full archive."
        )

    return prompt


async def agent_node(state: SupervisorState):
    messages = state.get("messages", [])
    current_target_ids = state.get("target_ids") or []
    all_attachment_ids = state.get("attachment_ids") or []
    earlier_ids = [i for i in all_attachment_ids if i not in current_target_ids]
    targets = await _load_targets(current_target_ids)
    earlier = await _load_targets(earlier_ids)
    categories = await _load_categories()
    prompt = _build_prompt(state, targets, earlier, categories)

    recent = trim_messages(
        _shorten_old_tool_results(messages),
        strategy="last",
        token_counter=count_tokens_approximately,   # real (approximate) tokens, not message count
        max_tokens=HISTORY_TOKEN_BUDGET,
        start_on="human",                           # never start on a dangling tool result
    )

    # Guardrail: cap specialist calls per request, then force a final answer
    calls_this_turn = sum(
        1 for m in messages[_last_human_index(messages) + 1:] if isinstance(m, ToolMessage)
    )
    if calls_this_turn >= MAX_SPECIALIST_CALLS:
        final_prompt = prompt + (
            "\n\nYou have reached the specialist-call limit for this request. "
            "Answer NOW using only the results above, and say clearly what could not be found."
        )
        # plain model, no tools bound -> it cannot call another specialist
        response = await supervisor_model.ainvoke([SystemMessage(content=final_prompt)] + recent)
        return {"messages": [response]}

    response = await model_with_tools.ainvoke([SystemMessage(content=prompt)] + recent)

    # Hard cap in code: one reply can request several (parallel) calls; never run more than the budget.
    remaining = MAX_SPECIALIST_CALLS - calls_this_turn
    if len(response.tool_calls) > remaining:
        logger.info("[Supervisor] trimming %d tool calls to %d (cap %d)",
                    len(response.tool_calls), remaining, MAX_SPECIALIST_CALLS)
        response = response.model_copy(update={"tool_calls": response.tool_calls[:remaining]})

    return {"messages": [response]}


def _last_ai_with_tool_calls(messages) -> int:
    return max((i for i, m in enumerate(messages) if isinstance(m, AIMessage) and m.tool_calls), default=-1)


def route_after_tools(state: SupervisorState) -> str:
    """Skip the supervisor's rephrasing call when ONE specialist was asked for a final answer and succeeded."""
    messages = state.get("messages", [])
    ai_index = _last_ai_with_tool_calls(messages)
    if ai_index < 0:
        return "agent_node"

    tool_calls = messages[ai_index].tool_calls
    results = [m for m in messages[ai_index + 1:] if isinstance(m, ToolMessage)]
    if (
        len(tool_calls) == 1
        and tool_calls[0]["args"].get("final") is True
        and len(results) == 1
        and results[0].status != "error"
        and results[0].text.strip()
    ):
        return "finalize"
    return "agent_node"


async def finalize_node(state: SupervisorState):
    """No LLM call: the specialist's answer becomes the supervisor's reply (AI -> Tool -> AI stays valid)."""
    last_tool = next(m for m in reversed(state["messages"]) if isinstance(m, ToolMessage))
    # response_metadata is never sent back to the model; chat_view uses it to log direct answers
    return {"messages": [AIMessage(content=last_tool.text, response_metadata={"finalized": True})]}

