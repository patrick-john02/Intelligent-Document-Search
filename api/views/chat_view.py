
import asyncio
import logging
from collections import defaultdict
from collections.abc import Sequence

import anyio
import json

from datetime import datetime, timezone
from typing import Annotated

from langchain_core.messages import HumanMessage, ToolMessage, AIMessage
from langchain_core.callbacks import get_usage_metadata_callback
from langgraph.errors import GraphRecursionError

from tools.access.permissions import (
    current_access_principal, current_allowed_clearance, current_target_doc_ids,
    principal_for, readable_documents_filter,
)
from tools.mcp_client import current_mcp_subject
from api.models.document import DocumentModel, DocumentVersion

from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field, FiniteFloat, ValidationError
from fastapi import(
    status, HTTPException, APIRouter, Depends, Path, Query
)
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func, or_


from api.models.conversations import(
    Conversation, ChatMessages, ChatMessageSources,
    GeneratedReports,
)
from api.schema.chat_schema import (
    ConversationsResponse, ChatMessagesResponse, ChatCitationResponse,
    PaginatedChatMessagesResponse,
    ChatSchema, ConvSchema, MentionableDocumentOut, ChatRating,
    ReportResponseSchema, ReportCreateSchema,
)
from api.models.enums.conv import TaskType

from api.models.users import Users
from core.configurations import app_settings
from core.dependencies import get_db, SessionLocal
from core.security import get_current_active_user


#imports from agents
from agents.graph import app as agent_app

logger=logging.getLogger(__name__)

router = APIRouter(prefix="/chat", tags=["Chat App"])


RESTRICTED_TITLE = "Restricted conversation"
RESTRICTED_MESSAGE = "This message is restricted following a security update."
RESTRICTED_REPORT_TITLE = "Restricted report"
RESTRICTED_CONVERSATION_DETAIL = (
    "This conversation is restricted following a security update. Start a new conversation to continue."
)


def is_legacy_conversation(conversation_id: int) -> bool:
    boundary = app_settings.CHAT_LEGACY_MAX_CONVERSATION_ID
    return boundary is None or conversation_id <= boundary


def _require_writable_conversation(conversation_id: int) -> None:
    if is_legacy_conversation(conversation_id):
        raise HTTPException(status_code=409, detail=RESTRICTED_CONVERSATION_DETAIL)


def _restricted_messages(messages: Sequence[ChatMessages]) -> list[ChatMessagesResponse]:
    return [
        ChatMessagesResponse(
            id=message.id, sender_type=message.sender_type, content=RESTRICTED_MESSAGE,
            task_type=message.task_type, created_at=message.created_at,
        )
        for message in messages
    ]


@router.get("/mentionable-documents", status_code=status.HTTP_200_OK, response_model=list[MentionableDocumentOut])
async def mentionable_documents(
    q: str | None = Query(default=None, max_length=100, description="Search in title, file name, department, type"),
    limit: int = Query(default=8, ge=1, le=20),
    db: AsyncSession = Depends(get_db),
    current_user: Users = Depends(get_current_active_user),
):
    """Documents the user can target with "@" in chat.

    Same authorization rule as the attachment check in _prepare_turn. Only current, indexed versions:
    the agents can't read a document that hasn't finished processing.
    """

    query = (
        select(DocumentModel, DocumentVersion)
        .join(DocumentVersion, DocumentVersion.document_id == DocumentModel.id)
        .where(
            readable_documents_filter(current_user),
            DocumentVersion.is_current.is_(True),
            DocumentVersion.status == "indexed",
        )
    )

    term = (q or "").strip()
    if term:
        # escape LIKE wildcards so "%" or "_" in the search (common in file names) match literally
        safe = term.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        like = f"%{safe}%"
        query = query.where(or_(
            DocumentModel.title.ilike(like, escape="\\"),
            DocumentModel.department_order.ilike(like, escape="\\"),
            DocumentVersion.file_name.ilike(like, escape="\\"),
            DocumentVersion.doc_type.ilike(like, escape="\\"),
        ))

    query = query.order_by(
        func.coalesce(DocumentModel.updated_at, DocumentModel.created_at).desc()
    ).limit(limit)

    rows = (await db.execute(query)).all()
    return [
        MentionableDocumentOut(
            id=doc.id,
            version_id=version.id,
            title=doc.title,
            file_name=version.file_name,
            doc_type=version.doc_type,
            series_year=doc.series_years.year if doc.series_years else None,
            shelf_location=doc.physical_shelf_location,
            clearance=getattr(doc.clearance_level, "value", str(doc.clearance_level)),
        )
        for doc, version in rows
    ]


@router.get("/list", status_code=status.HTTP_200_OK, response_model=list[ConversationsResponse])
async def conversation_lists(
    db:AsyncSession=Depends(get_db),
    current_user: Users=Depends(get_current_active_user)
):

    query = select(Conversation).where(
        Conversation.user_id == current_user.id,
    ).order_by(Conversation.created_at.desc(), Conversation.id.desc())

    result = await db.execute(query)
    responses = []
    for conversation in result.scalars():
        response = ConversationsResponse.model_validate(conversation)
        if is_legacy_conversation(conversation.id):
            response.title = RESTRICTED_TITLE
            response.is_restricted = True
        responses.append(response)
    return responses



async def _require_conversation_owner(
    db: AsyncSession, conversation_id: int, user_id: int
) -> None:
    query = select(Conversation.id).where(
        Conversation.id == conversation_id,
        Conversation.user_id == user_id,
    )
    if await db.scalar(query) is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found",
        )


async def _messages_with_citations(
    db: AsyncSession,
    messages: Sequence[ChatMessages],
    current_user: Users,
) -> list[ChatMessagesResponse]:
    message_ids = [message.id for message in messages if message.sender_type == "assistant"]
    citations: dict[int, list[ChatCitationResponse]] = defaultdict(list)
    if message_ids:
        query = (
            select(
                ChatMessageSources.message_id,
                ChatMessageSources.id,
                DocumentModel.id.label("document_id"),
                DocumentVersion.id.label("version_id"),
                DocumentModel.title,
                ChatMessageSources.page_number,
            )
            .select_from(ChatMessageSources)
            .join(DocumentVersion, DocumentVersion.id == ChatMessageSources.document_version_id)
            .join(DocumentModel, DocumentModel.id == DocumentVersion.document_id)
            .where(
                ChatMessageSources.message_id.in_(message_ids),
                readable_documents_filter(current_user),
            )
            .order_by(ChatMessageSources.id)
        )
        for row in (await db.execute(query)).mappings():
            citations[row["message_id"]].append(ChatCitationResponse.model_validate(row))

    responses = []
    for message in messages:
        response = ChatMessagesResponse.model_validate(message)
        response.citations = citations.get(message.id, [])
        responses.append(response)
    return responses


@router.get("/{conversation_id}/chats-lists", status_code=status.HTTP_200_OK, response_model=list[ChatMessagesResponse])
async def view_chats(
    conversation_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: Users = Depends(get_current_active_user),
):
    await _require_conversation_owner(db, conversation_id, current_user.id)
    query = (
        select(ChatMessages)
        .where(ChatMessages.conversation_id == conversation_id)
        .order_by(ChatMessages.created_at.asc(), ChatMessages.id.asc())
    )
    messages = (await db.scalars(query)).all()
    if is_legacy_conversation(conversation_id):
        return _restricted_messages(messages)
    return await _messages_with_citations(db, messages, current_user)


@router.get("/{conversation_id}/messages", response_model=PaginatedChatMessagesResponse)
async def list_conversation_messages(
    conversation_id: int = Path(ge=-2_147_483_648, le=2_147_483_647),
    limit: int = Query(default=30, ge=1, le=100),
    before_id: int | None = Query(default=None, gt=0, le=2_147_483_647),
    db: AsyncSession = Depends(get_db),
    current_user: Users = Depends(get_current_active_user),
) -> PaginatedChatMessagesResponse:
    """Get the latest messages, or an older page before the given message ID."""
    await _require_conversation_owner(db, conversation_id, current_user.id)

    query = select(ChatMessages).where(ChatMessages.conversation_id == conversation_id)
    if before_id is not None:
        query = query.where(ChatMessages.id < before_id)

    # Fetch one extra row to detect an older page without a count query.
    rows = (await db.scalars(query.order_by(ChatMessages.id.desc()).limit(limit + 1))).all()
    has_more = len(rows) > limit
    page = rows[:limit]
    legacy = is_legacy_conversation(conversation_id)
    items = (
        _restricted_messages(page[::-1])
        if legacy
        else await _messages_with_citations(db, page[::-1], current_user)
    )
    return PaginatedChatMessagesResponse(
        items=items,
        has_more=has_more,
        is_restricted=legacy,
        next_cursor=page[-1].id if has_more else None,
    )


# ---------- Non-streaming (kept for tests / fallback) ----------
# @router.post("/talk", status_code=status.HTTP_201_CREATED)
# async def talk_to_ai(
#     payload: ChatSchema,
#     db:AsyncSession=Depends(get_db),
#     current_user:Users=Depends(get_current_active_user)
# ):
#     #validate attachments BEFORE creating anything
#     allowed_levels = [lvl.lower() for lvl in get_user_clearance_levels(current_user)]
#     attachment_ids = list(dict.fromkeys(payload.attachment_ids or [])) # dedupe, keep order

#     if attachment_ids:
#         found = (await db.execute(
#             select(DocumentModel.id).where(
#                 DocumentModel.id.in_(attachment_ids),
#                 DocumentModel.is_deleted.is_(False),
#                 clearance_filter(allowed_levels),
#             )
#         )).scalars().all()

#         if len(found) !=len(attachment_ids):
#             raise HTTPException(
#                 status_code=status.HTTP_404_NOT_FOUND,
#                 detail= "One or more attachments were not found."
#             )

#     if payload.conversation_id:
#         conv_query = select(Conversation).where(
#             Conversation.id == payload.conversation_id,
#             Conversation.user_id == current_user.id,
#         )
#         conv_result = await db.execute(conv_query)
#         conversation = conv_result.scalar_one_or_none()

        
#         if not conversation:
#             raise HTTPException(
#                 status_code=status.HTTP_404_NOT_FOUND,
#                 detail = "Conversation not found"
#             )
            
#     else:
#         conv_title = payload.title if payload.title else(payload.content[:30] + "...")
#         conversation = Conversation(
#             title=conv_title,
#             user_id=current_user.id,
#             created_at=datetime.now(timezone.utc).replace(tzinfo=None)
#         )
#         db.add(conversation)
#         await db.commit()
#         await db.refresh(conversation)
        
#     user_message = ChatMessages(
#         conversation_id = conversation.id,
#         sender_type="user",
#         content=payload.content,
#         tokens_used=0,
#         task_type = TaskType.EXTRACTION,
#         created_at=datetime.now(timezone.utc).replace(tzinfo=None)
        
#     )
    
#     db.add(user_message)
#     await db.commit()
#     await db.refresh(user_message)
    
#     initial_state = {
#         "messages": [HumanMessage(content=payload.content)],
#         # "question": payload.content,
#         "attachment_ids": attachment_ids, # validated list, not payload.attachment_ids
#         "user_id" : current_user.id,
#         "user_profile":{
#             "name": f"{current_user.first_name} {current_user.last_name}".strip(),
#             "position": current_user.position,
#             "office": current_user.office,
#         }
#     }
#     config = {
#         "configurable": {"thread_id":str(conversation.id)},
#         "recursion_limit": 20 #guardrail : stops execution after 20 steps maximum
#     }

#     # token = current_allowed_clearance.set(get_user_clearance_levels(current_user))
#     token = current_allowed_clearance.set(allowed_levels)

#     sources: list[dict] = []
#     try:
#         agent_output = await agent_app.ainvoke(initial_state, config=config)
#         msgs = agent_output.get("messages", [])
#         ai_content = (msgs[-1].text if msgs else "") or "No response generated."

#         # sources from THIS turn only (tool results after the last human message)
#         last_human = max((i for i, m in enumerate(msgs) if isinstance(m, HumanMessage)), default=-1)
#         for m in msgs[last_human + 1:]:
#             if isinstance(m, ToolMessage) and isinstance(m.artifact, list):
#                 sources.extend(m.artifact)

#     except GraphRecursionError:
#         ai_content = "Sorry, that request needed too many steps. Please make it more specific."

#     except Exception:
#         logger.exception("[Chat] Agent failed (conversation_id=%s)", conversation.id)
#         ai_content = "Sorry, I couldn't process that request right now. Please try again in a moment."

#     finally:
#         current_allowed_clearance.reset(token)

    
#     assistant_message = ChatMessages(
#         conversation_id = conversation.id,
#         sender_type="assistant",
#         content=ai_content,
#         tokens_used=0,
#         task_type = TaskType.SUMMARIZATION,
#         created_at=datetime.now(timezone.utc).replace(tzinfo=None),
#     )
#     db.add(assistant_message)
#     await db.commit()
#     await db.refresh(assistant_message)
    
    
#     return{
#         "message": "Chat Created Successfully", 
#         "conversation_id": conversation.id,
#         "chat": ChatMessagesResponse.model_validate(user_message),
#         "assistant_message": ChatMessagesResponse.model_validate(assistant_message),
#         "sources": _authorized_source_artifacts(sources, assistant_message.citations),
#     }








AGENT_TIMEOUT_SECONDS = 120   # an answer that takes longer is stopped with a clear message (never hangs forever)

STATUS_LABELS = {
    "ask_researcher": "Searching the archive...",
    "ask_doc_analyst": "Analyzing the document...",
    "ask_records": "Checking archive records...",
    "ask_reporter": "Preparing the report...",
}

#Add up all tokens used in one request (supervisor + every specialist + tool LLM calls).
#Purpose: fill `ChatMessages.tokens_used` instead of always saving 0. and report token efficiency in your thesis evaluation.
def _total_tokens(usage_cb)->int:
    if not usage_cb:
        return 0
    try:
        return sum(int(u.get("total_tokens", 0)) for u in usage_cb.usage_metadata.values())
    except Exception:
        return 0   # never let bookkeeping break saving the reply


#Tokens per model name, e.g. {"gemini-...": 4100, "openai/gpt-oss-...": 2300}.
#Purpose: see supervisor (Gemini) vs specialists (Groq) cost separately.
def _tokens_by_model(usage_cb)->dict[str, int]:
    if not usage_cb:
        return {}
    try:
        return {model: int(u.get("total_tokens", 0)) for model, u in usage_cb.usage_metadata.items()}
    except Exception:
        return {}


def _log_turn_tokens(conversation_id: int, usage_cb, finalized: bool) -> None:
    logger.info("[Chat] tokens conv=%s total=%s by_model=%s finalized=%s",
                conversation_id, _total_tokens(usage_cb), _tokens_by_model(usage_cb), finalized)


#True when the reply was a specialist's answer forwarded by the `finalize` node (no extra supervisor call).
def _is_finalized(msg) -> bool:
    return isinstance(msg, AIMessage) and bool(msg.response_metadata.get("finalized"))

#Collect the cited sources from THIS turn only (tool results after the last human message).
#Purpose: return the documents the answer was based on, as structured data.
def _turn_sources(msgs)->list[dict]:
    last_human = max((i for i, m in enumerate(msgs) if isinstance(m, HumanMessage)), default=-1)
    sources:list[dict]=[]
    for m in msgs[last_human + 1:]:
        if isinstance(m, ToolMessage) and isinstance(m.artifact, list):
            sources.extend(m.artifact)
    return sources


#Format one Server-Sent Event: `event: <name>` + `data: <json>` + blank line.
#Purpose: a single place to build stream messages (meta, status, reset, token, done).
def _sse(event:str, data:dict)->str:
    return f"event:{event}\ndata:{json.dumps(data,default=str)}\n\n"

#Everything that must happen BEFORE the agent runs, shared by /talk and /talk/stream.
async def _prepare_turn(payload:ChatSchema, db:AsyncSession, current_user:Users):
    principal = principal_for(current_user)
    attachment_ids = list(dict.fromkeys(payload.attachment_ids or []))

    if payload.conversation_id is not None:
        conversation = (await db.execute(
            select(Conversation).where(
                Conversation.id == payload.conversation_id,
                Conversation.user_id == current_user.id,
            )
        )).scalar_one_or_none()
        if not conversation:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Conversation not found"
            )
        _require_writable_conversation(conversation.id)

    if attachment_ids:
        found=(await db.execute(
            select(DocumentModel.id).where(
                DocumentModel.id.in_(attachment_ids),
                readable_documents_filter(current_user),
            )
        )).scalars().all()
        if len(found) != len(attachment_ids):
               raise HTTPException(
                   status_code=status.HTTP_404_NOT_FOUND,
                   detail="One or more attachments were not found."
               )

    if payload.conversation_id is None:
        conversation = Conversation(
            title=payload.title or (payload.content[:30] + "..."),
            user_id=current_user.id,
            created_at=datetime.now(timezone.utc).replace(tzinfo=None),
        )
        db.add(conversation)
        await db.flush()
        if app_settings.CHAT_LEGACY_MAX_CONVERSATION_ID is not None:
            _require_writable_conversation(conversation.id)
        await db.commit()
        await db.refresh(conversation)

    user_message = ChatMessages(
        conversation_id=conversation.id,
        sender_type="user",
        content=payload.content,
        tokens_used=0,
        task_type=TaskType.EXTRACTION,
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(user_message)
    await db.commit()
    await db.refresh(user_message)


    initial_state={
        "messages": [HumanMessage(content=payload.content)],
        "attachment_ids": attachment_ids,
        "target_ids": attachment_ids,
        "user_id": current_user.id,
        "user_profile": {
            "name": f"{current_user.first_name or ''} {current_user.last_name or ''}".strip(),
            "position": current_user.position,
            "office": current_user.office,
        },
    }
    config = {
        "configurable": {"thread_id": str(conversation.id)},
        "recursion_limit": 20, #guardrail: max 20 graph steps per request
    }

    return conversation, user_message, initial_state, config, principal

SourceId = Annotated[int, Field(gt=0, le=2_147_483_647)]
SourcePage = Annotated[int, Field(ge=0, le=2_147_483_647)]


class _CitationArtifact(BaseModel):
    document_id: SourceId
    document_version_id: SourceId | None = None
    page_number: SourcePage | None = None
    score: FiniteFloat | None = None


def _authorized_source_artifacts(
    sources: list[dict], citations: list[ChatCitationResponse],
) -> list[dict]:
    visible_versions = {(citation.document_id, citation.version_id) for citation in citations}
    visible_documents = {citation.document_id for citation in citations}
    result = []
    for source in sources:
        try:
            reference = _CitationArtifact.model_validate(source)
        except ValidationError:
            continue
        if reference.document_version_id is None:
            allowed = reference.document_id in visible_documents
        else:
            allowed = (reference.document_id, reference.document_version_id) in visible_versions
        if allowed:
            result.append(source)
    return result


async def _add_message_citations(
    db: AsyncSession,
    message: ChatMessages,
    sources: list[dict],
    current_user: Users,
) -> None:
    candidates: list[_CitationArtifact] = []
    for source in sources:
        try:
            candidates.append(_CitationArtifact.model_validate(source))
        except ValidationError:
            continue
    if not candidates:
        return

    version_ids = {
        source.document_version_id
        for source in candidates
        if source.document_version_id is not None
    }
    document_ids = {
        source.document_id for source in candidates if source.document_version_id is None
    }
    query = (
        select(
            DocumentVersion.id, DocumentVersion.document_id, DocumentVersion.is_current
        )
        .join(DocumentModel, DocumentModel.id == DocumentVersion.document_id)
        .where(
            readable_documents_filter(current_user),
            or_(
                DocumentVersion.id.in_(version_ids),
                DocumentVersion.document_id.in_(document_ids)
                & DocumentVersion.is_current.is_(True),
            ),
        )
        .order_by(DocumentVersion.id.desc())
    )
    version_owners: dict[int, int] = {}
    current_versions: dict[int, int] = {}
    for version_id, document_id, is_current in (await db.execute(query)).all():
        version_owners[version_id] = document_id
        if is_current:
            current_versions.setdefault(document_id, version_id)

    seen: set[tuple[int, int | None]] = set()
    for source in candidates:
        version_id = source.document_version_id
        if version_id is None:
            version_id = current_versions.get(source.document_id)
        if version_id is None or version_owners.get(version_id) != source.document_id:
            continue

        key = (version_id, source.page_number)
        if key in seen:
            continue
        seen.add(key)

        # Tool artifacts may use vector-store chunk IDs. The relational version
        # ID remains valid after reindexing replaces the document's chunks.
        db.add(
            ChatMessageSources(
                message_id=message.id,
                document_version_id=version_id,
                page_number=source.page_number,
                relevance_score=source.score,
                cited_text_snippet="",
                bounding_box={},
                created_at=message.created_at,
            )
        )


async def _save_assistant_message(
    db: AsyncSession,
    conversation_id: int,
    content: str,
    tokens_used: int,
    *,
    citation_sources: list[dict],
    current_user: Users,
) -> ChatMessagesResponse:
    msg = ChatMessages(
        conversation_id=conversation_id,
        sender_type="assistant",
        content=content,
        tokens_used=tokens_used,
        task_type=TaskType.SUMMARIZATION,
        created_at=datetime.now(timezone.utc).replace(tzinfo=None),
    )
    db.add(msg)
    await db.flush()
    if citation_sources:
        await _add_message_citations(db, msg, citation_sources, current_user)
        await db.flush()
        response, = await _messages_with_citations(db, [msg], current_user)
    else:
        response = ChatMessagesResponse.model_validate(msg)
    await db.commit()
    return response




@router.post("/talk", status_code=status.HTTP_201_CREATED)
async def talk_to_ai(
    payload: ChatSchema,
    db: AsyncSession = Depends(get_db),
    current_user: Users = Depends(get_current_active_user),
):
    conversation, user_message, initial_state, config, principal = await _prepare_turn(payload, db, current_user)

    access_token = current_access_principal.set(principal)
    token = current_allowed_clearance.set(list(principal.levels))
    subject_token = current_mcp_subject.set(str(initial_state["user_id"]))
    target_token = current_target_doc_ids.set(initial_state["target_ids"] or None)   # @-targets enforced in tools
    sources: list[dict] = []
    citation_sources: list[dict] = []
    usage_cb = None
    finalized = False
    try:
        assert tuple(current_allowed_clearance.get() or ()) == principal.levels
        async with asyncio.timeout(AGENT_TIMEOUT_SECONDS):
            with get_usage_metadata_callback() as usage_cb:   # counts supervisor + specialists
                agent_output = await agent_app.ainvoke(initial_state, config=config)
        msgs = agent_output.get("messages", [])
        ai_content = (msgs[-1].text if msgs else "") or "No response generated."
        sources = _turn_sources(msgs)
        finalized = bool(msgs) and _is_finalized(msgs[-1])
        if (
            msgs
            and isinstance(msgs[-1], AIMessage)
            and not msgs[-1].tool_calls
            and msgs[-1].text.strip()
        ):
            citation_sources = sources
    except TimeoutError:
        logger.warning("[Chat] Agent timed out (conversation_id=%s)", conversation.id)
        ai_content = "Sorry, that took too long. Please try a more specific question."
    except GraphRecursionError:
        ai_content = "Sorry, that request needed too many steps. Please make it more specific."
    except Exception:
        logger.exception("[Chat] Agent failed (conversation_id=%s)", conversation.id)
        ai_content = "Sorry, I couldn't process that request right now. Please try again in a moment."
    finally:
        current_mcp_subject.reset(subject_token)
        current_target_doc_ids.reset(target_token)
        current_allowed_clearance.reset(token)
        current_access_principal.reset(access_token)

    tokens_used = _total_tokens(usage_cb)
    _log_turn_tokens(conversation.id, usage_cb, finalized)
    assistant_message = await _save_assistant_message(
        db,
        conversation.id,
        ai_content,
        tokens_used,
        citation_sources=citation_sources,
        current_user=current_user,
    )

    return {
        "message": "Chat Created Successfully",
        "conversation_id": conversation.id,
        "chat": ChatMessagesResponse.model_validate(user_message),
        "assistant_message": assistant_message,
        "sources": _authorized_source_artifacts(sources, assistant_message.citations),
        "tokens_used": tokens_used,
    }


# ---------- Streaming (SSE) ----------
@router.post("/talk/stream")
async def talk_to_ai_stream(
    payload: ChatSchema,
    db: AsyncSession = Depends(get_db),
    current_user: Users = Depends(get_current_active_user),
):
    # validation + saving the user message happen BEFORE streaming,
    # so a bad attachment/conversation is still a normal 404
    conversation, user_message, initial_state, config, principal = await _prepare_turn(payload, db, current_user)
    conversation_id = conversation.id
    user_message_out = ChatMessagesResponse.model_validate(user_message).model_dump(mode="json")

    async def event_stream():
        access_token = current_access_principal.set(principal)
        token = current_allowed_clearance.set(list(principal.levels))
        subject_token = current_mcp_subject.set(str(initial_state["user_id"]))
        target_token = current_target_doc_ids.set(initial_state["target_ids"] or None)   # @-targets enforced in tools
        final_text, streamed_text, sources, usage_cb = "", "", [], None
        citation_sources: list[dict] = []
        finalized = False
        ai_content: str | None = None        # stays None if the stream is interrupted
        assistant_message = None
        tokens_used = 0

        try:
            assert tuple(current_allowed_clearance.get() or ()) == principal.levels
            yield _sse("meta", {"conversation_id": conversation_id, "chat": user_message_out})

            try:
                async with asyncio.timeout(AGENT_TIMEOUT_SECONDS):   # never hang forever
                    with get_usage_metadata_callback() as usage_cb:
                        async for mode, chunk in agent_app.astream(
                            initial_state, config=config, stream_mode=["messages", "updates"]
                        ):
                            if mode == "messages":
                                msg_chunk, meta = chunk
                                # only the supervisor's own words; sub-agent tokens are skipped
                                if meta.get("langgraph_node") == "agent_node" and msg_chunk.text:
                                    streamed_text += msg_chunk.text
                                    yield _sse("token", {"text": msg_chunk.text})

                            elif mode == "updates":
                                for node, update in chunk.items():
                                    for m in (update or {}).get("messages", []):
                                        if node == "agent_node" and isinstance(m, AIMessage):
                                            if m.tool_calls:
                                                streamed_text = ""   # supervisor is delegating: drop partial text
                                                yield _sse("reset", {})
                                                for tc in m.tool_calls:
                                                    yield _sse("status", {"text": STATUS_LABELS.get(tc["name"], "Working…")})
                                            else:
                                                final_text = m.text
                                        elif node == "tools" and isinstance(m, ToolMessage) and isinstance(m.artifact, list):
                                            sources.extend(m.artifact)
                                        elif node == "finalize" and isinstance(m, AIMessage):
                                            # specialist's answer forwarded as-is (no supervisor tokens to stream)
                                            final_text, finalized = m.text, True
                                            yield _sse("token", {"text": m.text})

                ai_content = final_text or streamed_text or "No response generated."
                if final_text.strip():
                    citation_sources = sources
            except TimeoutError:
                logger.warning("[Chat/stream] Agent timed out (conversation_id=%s)", conversation_id)
                ai_content = "Sorry, that took too long. Please try a more specific question."
            except GraphRecursionError:
                ai_content = "Sorry, that request needed too many steps. Please make it more specific."
            except Exception:
                logger.exception("[Chat/stream] Agent failed (conversation_id=%s)", conversation_id)
                ai_content = "Sorry, I couldn't process that request right now. Please try again in a moment."

        finally:
            # Runs on success, error AND interruption (client closed the page / pressed Stop).
            try:
                current_mcp_subject.reset(subject_token)
                current_target_doc_ids.reset(target_token)
                current_allowed_clearance.reset(token)
                current_access_principal.reset(access_token)
            except ValueError:
                pass  # generator closed from another context (client disconnected)

            if ai_content is None:   # interrupted: keep whatever was produced
                partial = final_text or streamed_text
                ai_content = (partial + "\n\n" if partial else "") + "_(This answer was interrupted before it finished.)_"

            # ALWAYS save the reply. Shielded: if the client disconnected, this task is being
            # cancelled, and without the shield the save itself would be cancelled too.
            with anyio.CancelScope(shield=True):
                try:
                    tokens_used = _total_tokens(usage_cb)
                    _log_turn_tokens(conversation_id, usage_cb, finalized)
                    async with SessionLocal() as session:   # fresh session (request session may be closed)
                        assistant_message = await _save_assistant_message(
                            session,
                            conversation_id,
                            ai_content,
                            tokens_used,
                            citation_sources=citation_sources,
                            current_user=current_user,
                        )
                except Exception:
                    logger.exception("[Chat/stream] Could not save the reply (conversation_id=%s)", conversation_id)

        # only reached when the stream was NOT interrupted
        if assistant_message is not None:
            yield _sse("done", {
                "assistant_message": assistant_message.model_dump(mode="json"),
                "content": ai_content,
                "sources": _authorized_source_artifacts(sources, assistant_message.citations),
                "tokens_used": tokens_used,
            })
        else:
            yield _sse("error", {"message": "The answer could not be saved. Please try again."})

    return StreamingResponse(
        event_stream(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"},  # no buffering behind nginx
    )




    
#TODO: Rename a conversation title
@router.patch("/{id}", status_code=status.HTTP_200_OK, response_model=ConversationsResponse)
async def update_conversation(
    id:int,
    payload: ConvSchema,
    db:AsyncSession=Depends(get_db),
    current_user:Users=Depends(get_current_active_user)
):
    query = select(Conversation).where(
        Conversation.id == id,
        Conversation.user_id == current_user.id
    )
    
    result = await db.execute(query)
    update_conv = result.scalar_one_or_none()
    
    if not update_conv:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not Found"
        )
        
    _require_writable_conversation(update_conv.id)
    update_conv.title = payload.title

    await db.commit()
    await db.refresh(update_conv)
    
    return update_conv
    


#TODO: Delete a conversation
@router.delete("/delete/{id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_conversation(
    id: int,
    db:AsyncSession=Depends(get_db),
    current_user:Users=Depends(get_current_active_user)
):
    query = select(Conversation).where(
        Conversation.id == id,
        Conversation.user_id == current_user.id
        
    )
    
    result = await db.execute(query)
    delete_conv = result.scalar_one_or_none()
    
    if not delete_conv:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation Not Found"
        )
        
    _require_writable_conversation(delete_conv.id)
    await db.delete(delete_conv)
    await db.commit()
    
    return None


#TODO: message feedback endpoint
@router.patch("/messages/{id}/feedback", status_code=status.HTTP_200_OK, response_model=ChatMessagesResponse)
async def users_feedback(
    id:int,
    payload: ChatRating,
    db:AsyncSession=Depends(get_db),
    current_user:Users=Depends(get_current_active_user)
):
    
    query = (
        select(ChatMessages)
        .join(Conversation, ChatMessages.conversation_id == Conversation.id)
        .where(
            ChatMessages.id == id,
            Conversation.user_id == current_user.id,
        )

    )

    result = await db.execute(query)
    feedback = result.scalar_one_or_none()
    
    if not feedback:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail ="Message not found bor access denied"
        )

    _require_writable_conversation(feedback.conversation_id)
    if payload.user_rating is not None:
        feedback.user_rating = payload.user_rating
    if payload.is_helpful is not None:
        feedback.is_helpful = payload.is_helpful

    await db.commit()
    await db.refresh(feedback)
        
    return feedback

#TODO: gerated reports endpoints
@router.post("/{conversation_id}/reports", status_code=status.HTTP_201_CREATED, response_model=ReportResponseSchema)
async def create_generated_report(
    conversation_id: int,
    payload: ReportCreateSchema,
    db:AsyncSession=Depends(get_db),
    current_user:Users=Depends(get_current_active_user)
):
    conv_query = select(Conversation).where(
        Conversation.id == conversation_id,
        Conversation.user_id == current_user.id,
    )
    
    conv_result = await db.execute(conv_query)
    conversation = conv_result.scalar_one_or_none()
    
    
    if not conversation:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found"
        )
    _require_writable_conversation(conversation.id)
    new_report = GeneratedReports(
        title=payload.title,
        report_type=payload.report_type,
        report_content=payload.report_content,
        conversation_id=conversation.id,
        created_by_id=current_user.id
    )
    
    db.add(new_report)
    await db.commit()
    await db.refresh(new_report)
    
    return new_report


@router.get("/{conversation_id}/reports", status_code=status.HTTP_200_OK, response_model=list[ReportResponseSchema])
async def generated_reports(
    conversation_id: int,
    db:AsyncSession=Depends(get_db),
    current_user:Users=Depends(get_current_active_user)
):
    
    conv_query = select(Conversation).where(
        Conversation.id == conversation_id,
        Conversation.user_id == current_user.id,
        
    )
    
    conv_result = await db.execute(conv_query)
    if not conv_result.scalar_one_or_none():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found"
        )
        
    query = select(GeneratedReports).where(
        GeneratedReports.conversation_id==conversation_id,
        GeneratedReports.created_by_id==current_user.id,
    ).order_by(GeneratedReports.id.desc())
    
    result = await db.execute(query)
    reports = result.scalars().all()
    if not is_legacy_conversation(conversation_id):
        return reports

    return [
        ReportResponseSchema.model_validate(report).model_copy(update={
            "title": RESTRICTED_REPORT_TITLE,
            "report_content": RESTRICTED_MESSAGE,
        })
        for report in reports
    ]
