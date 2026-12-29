"""Record authenticated document operations in the caller's transaction."""

from datetime import datetime, timezone
from typing import Any

from fastapi import Request
from sqlalchemy.ext.asyncio import AsyncSession

from api.models.document import DocumentAuditLogs, DocumentModel
from api.models.users import Users


def add_document_event(
    db: AsyncSession,
    request: Request,
    actor: Users,
    action: str,
    *,
    document: DocumentModel | None = None,
    version_id: int | None = None,
    granted: bool = True,
    query_text: str | None = None,
    details: dict[str, Any] | None = None,
) -> DocumentAuditLogs:
    user_agent = request.headers.get("user-agent", "").replace("\x00", "")[:255]
    event = DocumentAuditLogs(
        actions=action,
        user_id=actor.id,
        document_id=document.id if document is not None else None,
        document_version_id=version_id,
        clearance_level=document.clearance_level if document is not None else None,
        query_text=query_text,
        ip_address=request.client.host[:255] if request.client else None,
        user_agent=user_agent or None,
        created_at=datetime.now(timezone.utc),
        access_granted=granted,
        details=details,
    )
    db.add(event)
    return event


async def record_denial(db: AsyncSession, request: Request, actor: Users, action: str) -> None:
    # Unresolved and unauthorized IDs are indistinguishable in the audit feed.
    add_document_event(db, request, actor, action, granted=False)
    await db.commit()
