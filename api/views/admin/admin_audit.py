import csv
import json
from collections.abc import AsyncIterator
from io import StringIO
from typing import Annotated, Literal

from fastapi import APIRouter, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import RowMapping, Select, and_, case, func, or_, select
from sqlalchemy.ext.asyncio import AsyncMappingResult

from api.document_audit import add_document_event
from api.models.document import DocumentAuditLogs, DocumentModel
from api.models.users import Users
from api.schema.admin_audit_schema import (
    AuditActor, AuditLogEntry, AuditPage, EventFilters, EventPageFilters, ExportFilters, IngestionFilters,
)
from api.schema.admin_dashboard_schema import RecentIngestion
from api.views.admin.admin_dashboard import AdminUser, DbSession, ingestion_query
from tools.access.permissions import (
    get_user_clearance_levels, readable_documents_filter, vault_document_filter,
)

router = APIRouter(prefix="/admin/audit", tags=["Admin Audit"])


@router.get("/ingestions")
async def audit_ingestions(
    db: DbSession, user: AdminUser, filters: Annotated[IngestionFilters, Query()],
) -> AuditPage[RecentIngestion]:
    rows = ingestion_query(user).subquery()
    query = select(rows)
    for column, value in (
        (rows.c.clearance_level, filters.clearance_level),
        (rows.c.processing_status, filters.processing_status),
        (rows.c.uploader_office, filters.office),
    ):
        if value is not None:
            query = query.where(column == value)
    if filters.from_date is not None:
        query = query.where(rows.c.uploaded_at >= filters.from_date)
    if filters.to_date is not None:
        query = query.where(rows.c.uploaded_at < filters.to_date)

    total = await db.scalar(select(func.count()).select_from(query.subquery()))
    result = await db.execute(
        query.order_by(rows.c.uploaded_at.desc().nulls_last(), rows.c.version_id.desc())
        .offset(filters.offset)
        .limit(filters.page_size)
    )
    return AuditPage[RecentIngestion](
        items=[RecentIngestion.model_validate(row) for row in result.mappings()],
        total=total or 0, page=filters.page, page_size=filters.page_size,
    )


def _events(user: Users, filters: EventFilters) -> Select:
    event = DocumentAuditLogs
    # Current access and clearance at event time both gate document-linked history.
    document_scope = and_(
        DocumentModel.id.is_not(None),
        or_(readable_documents_filter(user), vault_document_filter(user)),
        event.clearance_level.in_(get_user_clearance_levels(user)),
    )
    # Search terms can contain sensitive data even without a document ID.
    query_text = case((event.user_id == user.id, event.query_text))
    query = (
        select(
            event.id, event.actions.label("action"), event.access_granted,
            event.user_id, Users.username, Users.first_name, Users.last_name, Users.office,
            event.document_id, DocumentModel.title.label("document_title"),
            event.document_version_id, event.clearance_level, query_text.label("query_text"),
            event.ip_address, event.user_agent, event.details, event.created_at,
        )
        .select_from(event)
        .join(Users, Users.id == event.user_id)
        .outerjoin(DocumentModel, DocumentModel.id == event.document_id)
        .where(or_(document_scope, event.document_id.is_(None)))
    )
    for column, value in (
        (event.actions, filters.action),
        (event.access_granted, filters.access_granted),
        (event.user_id, filters.user_id),
        (event.document_id, filters.document_id),
        (event.clearance_level, filters.clearance_level),
    ):
        if value is not None:
            query = query.where(column == value)
    if filters.from_date is not None:
        query = query.where(event.created_at >= filters.from_date)
    if filters.to_date is not None:
        query = query.where(event.created_at < filters.to_date)
    if filters.search is not None:
        query = query.where(or_(
            DocumentModel.title.icontains(filters.search, autoescape=True),
            Users.username.icontains(filters.search, autoescape=True),
            query_text.icontains(filters.search, autoescape=True),
            event.actions.icontains(filters.search, autoescape=True),
        ))
    return query.order_by(event.created_at.desc(), event.id.desc())


def _log_entry(row: RowMapping) -> AuditLogEntry:
    actor = AuditActor(
        id=row.user_id, username=row.username, first_name=row.first_name,
        last_name=row.last_name, office=row.office,
        full_name=f"{row.first_name} {row.last_name}".strip(),
    )
    return AuditLogEntry.model_validate({**row, "actor": actor})


@router.get("/logs")
async def audit_logs(
    db: DbSession, user: AdminUser, filters: Annotated[EventPageFilters, Query()],
) -> AuditPage[AuditLogEntry]:
    query = _events(user, filters)
    total = await db.scalar(select(func.count()).select_from(query.order_by(None).subquery()))
    result = await db.execute(query.offset(filters.offset).limit(filters.page_size))
    return AuditPage[AuditLogEntry](
        items=[_log_entry(row) for row in result.mappings()],
        total=total or 0, page=filters.page, page_size=filters.page_size,
    )


def _csv_value(value: object) -> object:
    if isinstance(value, dict):
        return json.dumps(value, ensure_ascii=False)
    if isinstance(value, str) and (
        value.startswith(("\t", "\r", "\n")) or value.lstrip().startswith(("=", "+", "-", "@"))
    ):
        return "'" + value
    return value


async def _export_rows(rows: AsyncMappingResult, export_format: Literal["csv", "json"]) -> AsyncIterator[str]:
    try:
        if export_format == "json":
            yield "["
            separator = ""
            async for row in rows:
                yield separator + _log_entry(row).model_dump_json()
                separator = ","
            yield "]"
        else:
            buffer = StringIO()
            fields = list(AuditLogEntry.model_fields)
            writer = csv.DictWriter(buffer, fieldnames=fields)
            writer.writeheader()
            yield buffer.getvalue()
            async for row in rows:
                buffer.seek(0)
                buffer.truncate(0)
                writer.writerow({
                    key: _csv_value(value)
                    for key, value in _log_entry(row).model_dump(mode="json").items()
                })
                yield buffer.getvalue()
    finally:
        await rows.close()


@router.get("/logs/export")
async def export_audit_logs(
    request: Request, db: DbSession, user: AdminUser,
    filters: Annotated[ExportFilters, Query()],
) -> StreamingResponse:
    query = _events(user, filters)
    export_format = filters.format
    event = add_document_event(db, request, user, "audit_export", details={"format": export_format})
    await db.flush()
    # The export itself is recorded, but isn't included in its own result.
    query = query.where(DocumentAuditLogs.id != event.id)
    await db.commit()
    rows = await db.stream(query.execution_options(yield_per=500))
    return StreamingResponse(
        _export_rows(rows.mappings(), export_format),
        media_type="text/csv" if export_format == "csv" else "application/json",
        headers={
            "Content-Disposition": f'attachment; filename="document-audit.{export_format}"',
            "Cache-Control": "no-store",
        },
    )
