from datetime import datetime, timedelta
from typing import Annotated, Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Response, status
from pydantic import BaseModel, Field
from sqlalchemy import ColumnElement, DateTime, Select, delete, func, literal, select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import raiseload, selectinload

from api.models.bookmark import DocumentBookMark
from api.models.conversations import ChatMessages, ChatMessageSources, Conversation
from api.models.document import DocumentModel, DocumentVersion
from api.models.users import Users
from api.schema.document_schema import RecArcDirSchema
from core.dependencies import get_db
from core.security import get_current_active_user
from tools.access.permissions import clearance_filter, get_user_clearance_levels


router = APIRouter(prefix="/dashboard", tags=["Staff Dashboard"])
app = router

DbSession = Annotated[AsyncSession, Depends(get_db)]
ActiveUser = Annotated[Users, Depends(get_current_active_user)]
PageLimit = Annotated[int, Query(ge=1, le=100)]
MAX_DATABASE_ID = 2_147_483_647
UploadStatus = Literal["queued", "processing", "indexed", "failed", "unknown"]
MANILA = ZoneInfo("Asia/Manila")
PROCESSING_STAGES = frozenset(
    {"extracting", "classifying", "chunking", "chunked", "embedding"}
)


class AnalyticsResponse(BaseModel):
    archived_documents: int
    ai_inquiries_resolved: int
    recent_uploads: int


class UploadResponse(BaseModel):
    document_id: int
    version_id: int
    file_name: str
    status: UploadStatus


class CitationResponse(BaseModel):
    id: int
    conversation_id: int
    message_id: int
    document_id: int
    version_id: int
    title: str
    page_number: int | None
    created_at: datetime


class BookmarkCreate(BaseModel):
    document_id: int = Field(strict=True, gt=0, le=MAX_DATABASE_ID)


class BookmarkResponse(BaseModel):
    document_id: int
    created_at: datetime


class BookmarkListItem(BookmarkResponse):
    title: str
    department_order: str


def _visible_documents(user: Users) -> ColumnElement[bool]:
    levels = [level.lower() for level in get_user_clearance_levels(user)]
    return DocumentModel.is_deleted.is_(False) & clearance_filter(levels)


def _owned_citations(query: Select, user: Users) -> Select:
    return (
        query.select_from(ChatMessageSources)
        .join(ChatMessages, ChatMessages.id == ChatMessageSources.message_id)
        .join(Conversation, Conversation.id == ChatMessages.conversation_id)
        .join(
            DocumentVersion,
            DocumentVersion.id == ChatMessageSources.document_version_id,
        )
        .join(DocumentModel, DocumentModel.id == DocumentVersion.document_id)
        .where(
            Conversation.user_id == user.id,
            ChatMessages.sender_type == "assistant",
            _visible_documents(user),
        )
    )


def _normalize_upload_status(raw_status: str) -> UploadStatus:
    if raw_status == "failed" or raw_status.startswith("failed:"):
        return "failed"
    if raw_status == "uploaded":
        return "queued"
    if raw_status == "indexed":
        return "indexed"
    if raw_status in PROCESSING_STAGES:
        return "processing"
    return "unknown"


@router.get("/analytics")
async def analytics_counts(
    db: DbSession,
    current_user: ActiveUser,
) -> AnalyticsResponse:
    cutoff = (datetime.now(MANILA) - timedelta(days=7)).replace(tzinfo=None)
    document_counts = select(
        func.count(DocumentModel.id),
        func.count(DocumentModel.id).filter(DocumentModel.created_at >= cutoff),
    ).where(_visible_documents(current_user))
    total_docs, recent_docs = (await db.execute(document_counts)).one()

    inquiry_count = await db.scalar(
        _owned_citations(
            select(func.count(ChatMessageSources.message_id.distinct())),
            current_user,
        )
    )
    return AnalyticsResponse(
        archived_documents=total_docs,
        ai_inquiries_resolved=inquiry_count or 0,
        recent_uploads=recent_docs,
    )


@router.get("/list_archived_dir", response_model=list[RecArcDirSchema], deprecated=True)
@router.get("/recent-documents", response_model=list[RecArcDirSchema])
async def get_recent_documents(
    db: DbSession,
    current_user: ActiveUser,
    limit: PageLimit = 10,
) -> list[RecArcDirSchema]:
    query = (
        select(DocumentModel)
        .options(raiseload("*"), selectinload(DocumentModel.category))
        .where(_visible_documents(current_user))
        .order_by(DocumentModel.created_at.desc(), DocumentModel.id.desc())
        .limit(limit)
    )
    documents = (await db.scalars(query)).all()
    return [
        RecArcDirSchema.model_validate(document, from_attributes=True)
        for document in documents
    ]


@router.get("/my-uploads")
async def get_my_uploads(
    db: DbSession,
    current_user: ActiveUser,
    limit: PageLimit = 10,
) -> list[UploadResponse]:
    query = (
        select(
            DocumentVersion.document_id,
            DocumentVersion.id,
            DocumentVersion.file_name,
            DocumentVersion.status,
        )
        .join(DocumentModel, DocumentModel.id == DocumentVersion.document_id)
        .where(
            DocumentVersion.uploaded_by_id == current_user.id,
            _visible_documents(current_user),
        )
        .order_by(DocumentVersion.id.desc())
        .limit(limit)
    )
    rows = (await db.execute(query)).all()
    return [
        UploadResponse(
            document_id=document_id,
            version_id=version_id,
            file_name=file_name,
            status=_normalize_upload_status(raw_status),
        )
        for document_id, version_id, file_name, raw_status in rows
    ]


@router.get("/recent-citations")
async def get_recent_citations(
    db: DbSession,
    current_user: ActiveUser,
    limit: PageLimit = 10,
) -> list[CitationResponse]:
    utc_created_at = func.timezone(
        "UTC", ChatMessageSources.created_at, type_=DateTime(timezone=True)
    ).label("created_at")
    citation_columns = select(
        ChatMessageSources.id,
        Conversation.id.label("conversation_id"),
        ChatMessageSources.message_id,
        DocumentModel.id.label("document_id"),
        DocumentVersion.id.label("version_id"),
        DocumentModel.title,
        ChatMessageSources.page_number,
        utc_created_at,
    )
    query = (
        _owned_citations(citation_columns, current_user)
        .order_by(ChatMessageSources.created_at.desc(), ChatMessageSources.id.desc())
        .limit(limit)
    )

    return [
        CitationResponse.model_validate(row)
        for row in (await db.execute(query)).mappings()
    ]


@router.get("/bookmarks")
async def get_bookmarks(
    db: DbSession,
    current_user: ActiveUser,
    limit: PageLimit = 25,
    offset: Annotated[int, Query(ge=0, le=MAX_DATABASE_ID)] = 0,
) -> list[BookmarkListItem]:
    query = (
        select(
            DocumentBookMark.document_id,
            DocumentBookMark.created_at,
            DocumentModel.title,
            DocumentModel.department_order,
        )
        .join(DocumentModel, DocumentModel.id == DocumentBookMark.document_id)
        .where(
            DocumentBookMark.user_id == current_user.id,
            _visible_documents(current_user),
        )
        .order_by(
            DocumentBookMark.created_at.desc(), DocumentBookMark.document_id.desc()
        )
        .offset(offset)
        .limit(limit)
    )
    return [
        BookmarkListItem.model_validate(row)
        for row in (await db.execute(query)).mappings()
    ]


@router.post("/bookmarks")
async def create_bookmark(
    payload: BookmarkCreate,
    db: DbSession,
    current_user: ActiveUser,
) -> BookmarkResponse:
    visible_target = select(literal(current_user.id), DocumentModel.id).where(
        DocumentModel.id == payload.document_id,
        _visible_documents(current_user),
    )
    statement = insert(DocumentBookMark).from_select(
        ["user_id", "document_id"], visible_target
    )
    # Returning the conflicting row preserves its original timestamp on retries.
    statement = statement.on_conflict_do_update(
        index_elements=[DocumentBookMark.user_id, DocumentBookMark.document_id],
        set_={"document_id": statement.excluded.document_id},
    ).returning(DocumentBookMark.document_id, DocumentBookMark.created_at)

    row = (await db.execute(statement)).mappings().one_or_none()
    if row is None:
        raise HTTPException(status_code=404, detail="Document not found")

    bookmark = BookmarkResponse.model_validate(row)
    await db.commit()
    return bookmark


@router.delete("/bookmarks/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_bookmark(
    document_id: Annotated[int, Path(gt=0, le=MAX_DATABASE_ID)],
    db: DbSession,
    current_user: ActiveUser,
) -> Response:
    # An owner can remove a bookmark after losing access to its document.
    await db.execute(
        delete(DocumentBookMark).where(
            DocumentBookMark.user_id == current_user.id,
            DocumentBookMark.document_id == document_id,
        )
    )
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
