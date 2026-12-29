from copy import deepcopy
from math import isfinite
from typing import Annotated
import re

from fastapi import(
    HTTPException, status, APIRouter, Depends, Query, Request
)
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import func, select
from sqlalchemy.orm import selectinload
from datetime import datetime, date



from api.models.users import Users
from core.dependencies import get_db
from core.security import get_current_active_user, get_user_permissions, get_user
from tools.access.permissions import (
    archive_review_document_filters, is_records_admin, readable_documents_filter,
)
from api.document_audit import add_document_event, record_denial
from api.schema.admin_audit_schema import AuditPage, DecisionFilters
from api.schema.document_schema import MANILA
from api.views.admin.admin_dashboard import AdminUser
from api.models.enums.docs import ProposalStatus
from celery import chain
from rag.classification.labels import DOC_TYPES
from rag.classification.store import confirm_classification
from rag.pipeline import reindex_from_checkpoint, classify_task, archive_review_task

from api.models.document import (
    DocumentVersion, DocumentModel, 
)
from api.models.document import ArchiveProposal as ArchiveProposalRow
from api.schema.archive_review_schema import (
    ArchiveProposalResponse, RejectProposalSchema, AcceptProposalSchema, CurrentValues,
)

router = APIRouter(prefix="/archive", tags=["Archive Reviews"])


def _visible_document(user: Users) -> list:
    return archive_review_document_filters(user, get_user_permissions(user))


async def _get_proposal(
    db:AsyncSession, 
    proposal_id: int, 
    user:Users, 
    for_update:bool=False
)->ArchiveProposalRow:
    query=(
        select(ArchiveProposalRow)
        .join(DocumentVersion, ArchiveProposalRow.document_version_id == DocumentVersion.id)
        .join(DocumentModel, DocumentVersion.document_id == DocumentModel.id)
        .where(ArchiveProposalRow.id == proposal_id, *_visible_document(user))
        .options(selectinload(ArchiveProposalRow.document_version).selectinload(DocumentVersion.document))
    )
    if for_update:
        query = query.with_for_update(of=ArchiveProposalRow) #lock only the proposal row

    proposal = (await db.execute(query)).scalar_one_or_none()
    if proposal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Proposal not found")

    return proposal


def _with_year(existing: date | None, year: int) -> date:
    """series_years is a DATE: change only the year, keep month/day when possible."""
    if existing is None:
        return date(year, 1, 1)
    try:
        return existing.replace(year=year)
    except ValueError:  # Feb 29 -> non-leap year
        return date(year, 1, 1)


_PRIMARY_TEXT_FIELDS = ("title", "summary", "document_type_reason", "department_order", "suggested_new_type")
_MATCH_TYPES = ("EXACT_HASH", "MINHASH_JACCARD", "TOKEN_DISTANCE", "SEMANTIC_SIMILARITY")
_LABEL_PATTERN = "|".join(re.escape(label) for label in DOC_TYPES)
_PROBABILITY_PATTERN = r"(?:0\.[0-9]{2}|1\.00)"
_SAFE_ISSUES = (
    re.compile(r"No extracted text found for this document\."),
    re.compile(rf"Low OCR quality \({_PROBABILITY_PATTERN} < 0\.80\)\."),
    re.compile(r"Check skipped: (?:exact/near-identical duplicate check|semantic duplicate check \(embedding service unavailable\))\."),
    re.compile(rf"Alon proposed '(?:{_LABEL_PATTERN})' while ML classifier predicted "
               rf"'(?:{_LABEL_PATTERN})' \({_PROBABILITY_PATTERN}\)\."),
)


def _duplicate_entries(raw: object) -> list:
    return raw.get("duplicates", []) if isinstance(raw, dict) and isinstance(raw.get("duplicates"), list) else []


def _reference_id(entry: object) -> int | None:
    document_id = entry.get("document_id") if isinstance(entry, dict) else None
    if type(document_id) is int and 0 < document_id <= 2_147_483_647:
        return document_id
    return None


async def _authorized_titles(
    db: AsyncSession, viewer: Users, rows: list[ArchiveProposalRow],
) -> dict[int, str]:
    ids = {
        document_id
        for row in rows
        for entry in _duplicate_entries(row.proposal)
        if (document_id := _reference_id(entry)) is not None
    }
    if not ids:
        return {}
    result = await db.execute(
        select(DocumentModel.id, DocumentModel.title)
        .where(DocumentModel.id.in_(ids), readable_documents_filter(viewer))
    )
    return dict(result.tuples().all())


def _probability(value: object) -> float | None:
    if type(value) not in (int, float) or (type(value) is float and not isfinite(value)):
        return None
    return float(min(1, max(0, value)))


def _sanitize_proposal(
    row: ArchiveProposalRow, authorized_titles: dict[int, str],
) -> tuple[dict | None, bool]:
    raw = deepcopy(row.proposal)
    if not isinstance(raw, dict):
        return None, True

    fast_path = row.model_name == "ml-fast-path"
    safe = {
        field: raw[field] if fast_path and isinstance(raw.get(field), str) else None
        for field in _PRIMARY_TEXT_FIELDS
    }
    year = raw.get("series_year")
    key_fields = raw.get("key_fields")
    safe.update({
        "series_year": year if fast_path and type(year) is int and 1 <= year <= 9999 else None,
        "key_fields": [
            {"name": field["name"], "value": field["value"],
             "page": field["page"] if type(field.get("page")) is int else None}
            for field in key_fields
            if isinstance(field, dict) and isinstance(field.get("name"), str)
            and isinstance(field.get("value"), str)
        ] if fast_path and isinstance(key_fields, list) else [],
        "suggested_shelf_location": None,
        "shelf_location_reason": None,
    })

    label = raw.get("document_type")
    agreement = raw.get("agrees_with_classifier")
    safe["document_type"] = label if label in DOC_TYPES else None
    safe["document_type_confidence"] = _probability(raw.get("document_type_confidence"))
    safe["agrees_with_classifier"] = agreement if type(agreement) is bool else None

    duplicates = []
    for entry in _duplicate_entries(raw):
        document_id = _reference_id(entry)
        if document_id not in authorized_titles:
            continue
        similarity = _probability(entry.get("similarity"))
        match_type = entry.get("match_type")
        if match_type not in _MATCH_TYPES or similarity is None:
            continue
        duplicates.append({
            "document_id": document_id, "title": authorized_titles[document_id],
            "match_type": match_type, "similarity": similarity,
        })
    safe["duplicates"] = duplicates
    issues = raw.get("issues")
    safe["issues"] = [
        issue for issue in issues
        if isinstance(issue, str) and any(pattern.fullmatch(issue) for pattern in _SAFE_ISSUES)
    ] if isinstance(issues, list) else []
    if duplicates:
        safe["issues"].append(f"Possible duplicate(s) detected ({len(duplicates)} match(es)).")
    suppressed = any(
        key != "needs_human_review" and (key not in safe or safe[key] != value)
        for key, value in raw.items()
    )
    needs_review = row.needs_human_review or raw.get("needs_human_review") is True or suppressed
    safe["needs_human_review"] = needs_review
    return safe, needs_review


def _to_response(
    proposal: ArchiveProposalRow, viewer: Users, authorized_titles: dict[int, str],
) -> ArchiveProposalResponse:
    safe, needs_review = _sanitize_proposal(proposal, authorized_titles)
    version = proposal.document_version
    document = version.document
    return ArchiveProposalResponse(
        id=proposal.id,
        document_version_id=version.id,
        document_id=document.id,
        file_name=version.file_name,
        current=CurrentValues(
            title=document.title,
            document_type=version.doc_type,
            series_year=document.series_years.year if document.series_years else None,
            department_order=document.department_order,
            physical_shelf_location=document.physical_shelf_location,
        ),
        status=proposal.status,
        proposal=safe,
        final_values=proposal.final_values,
        needs_human_review=needs_review,
        model_name=proposal.model_name,
        error_message="The archiving run failed." if proposal.error_message is not None else None,
        created_at=proposal.created_at,
        reviewed_by_id=proposal.reviewed_by_id,
        reviewed_at=proposal.reviewed_at,
        reviewed_by=proposal.reviewed_by if is_records_admin(viewer) or proposal.reviewed_by_id == viewer.id else None,
        review_note=proposal.review_note if is_records_admin(viewer) or proposal.reviewed_by_id == viewer.id else None,
    )


# NOTE: fixed paths ("/queue") must come BEFORE "/{proposal_id}",
# otherwise FastAPI reads "queue" as a proposal_id and returns 422.
@router.get("/queue", response_model=list[ArchiveProposalResponse])
async def archive_review_queue(
    status_filter: ProposalStatus =  Query(ProposalStatus.PENDING, alias="status"),
    limit: int=Query(50, ge=1, le=200),
    db:AsyncSession=Depends(get_db),
    current_user: Users=Depends(get_current_active_user)
):
    query=(
        select(ArchiveProposalRow)
        .join(DocumentVersion, ArchiveProposalRow.document_version_id == DocumentVersion.id)
        .join(DocumentModel, DocumentVersion.document_id == DocumentModel.id)
        .where(
            ArchiveProposalRow.status == status_filter.value,
            *_visible_document(current_user),
        )
        .options(
            selectinload(ArchiveProposalRow.document_version)
            .selectinload(DocumentVersion.document)
        )
    )

    if status_filter == ProposalStatus.PENDING:
        query = query.where(DocumentVersion.is_current.is_(True))


    query = query.order_by(
        ArchiveProposalRow.needs_human_review.desc(),
        ArchiveProposalRow.created_at.desc(),
    ).limit(limit)


    rows = (await db.execute(query)).scalars().all()
    titles = await _authorized_titles(db, current_user, list(rows))
    return [_to_response(row, current_user, titles) for row in rows]


@router.get("/decisions", response_model=AuditPage[ArchiveProposalResponse])
async def archive_review_decisions(
    current_user: AdminUser,
    filters: Annotated[DecisionFilters, Query()],
    db: AsyncSession = Depends(get_db),
) -> AuditPage[ArchiveProposalResponse]:
    reviewed = ArchiveProposalRow.reviewed_at
    query = (
        select(ArchiveProposalRow)
        .join(DocumentVersion, ArchiveProposalRow.document_version_id == DocumentVersion.id)
        .join(DocumentModel, DocumentVersion.document_id == DocumentModel.id)
        .where(
            readable_documents_filter(current_user),
            *_visible_document(current_user),
            reviewed.is_not(None),
        )
    )
    if filters.status is not None:
        query = query.where(ArchiveProposalRow.status == filters.status.value)
    if filters.clearance_level is not None:
        query = query.where(DocumentModel.clearance_level == filters.clearance_level)
    if filters.office is not None:
        query = query.where(ArchiveProposalRow.reviewed_by.has(Users.office == filters.office))
    if filters.from_date is not None:
        query = query.where(reviewed >= filters.from_date.astimezone(MANILA).replace(tzinfo=None))
    if filters.to_date is not None:
        query = query.where(reviewed < filters.to_date.astimezone(MANILA).replace(tzinfo=None))

    total = await db.scalar(select(func.count()).select_from(query.subquery()))
    rows = list(await db.scalars(
        query.options(selectinload(ArchiveProposalRow.document_version).selectinload(DocumentVersion.document))
        .order_by(reviewed.desc(), ArchiveProposalRow.id.desc())
        .offset(filters.offset)
        .limit(filters.page_size)
    ))
    titles = await _authorized_titles(db, current_user, rows)
    return AuditPage[ArchiveProposalResponse](
        items=[_to_response(row, current_user, titles) for row in rows],
        total=total or 0, page=filters.page, page_size=filters.page_size,
    )


@router.get("/document-types", response_model=list[str])
async def document_types(current_user: Users = Depends(get_current_active_user)):
    """Allowed document types, for the reviewer's type dropdown (single source of truth: DOC_TYPES)."""
    return DOC_TYPES


@router.get("/version/{version_id}/latest", response_model=ArchiveProposalResponse)
async def latest_proposal_for_version(
    version_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: Users = Depends(get_current_active_user),
):
    """Newest non-superseded proposal for one version (for the document details page)."""
    query = (
        select(ArchiveProposalRow)
        .join(DocumentVersion, ArchiveProposalRow.document_version_id == DocumentVersion.id)
        .join(DocumentModel, DocumentVersion.document_id == DocumentModel.id)
        .where(
            ArchiveProposalRow.document_version_id == version_id,
            ArchiveProposalRow.status != ProposalStatus.SUPERSEDED.value,  # skip replaced runs
            *_visible_document(current_user),
        )
        .options(selectinload(ArchiveProposalRow.document_version).selectinload(DocumentVersion.document))
        .order_by(ArchiveProposalRow.created_at.desc())
        .limit(1)
    )
    proposal = (await db.execute(query)).scalar_one_or_none()
    if proposal is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No proposal for this version yet")
    titles = await _authorized_titles(db, current_user, [proposal])
    return _to_response(proposal, current_user, titles)


@router.post("/version/{version_id}/rerun", status_code=status.HTTP_202_ACCEPTED)
async def rerun_alon(
    version_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: Users = Depends(get_current_active_user),
):
    """Queue Alon again for this version (e.g. after a failed or rate-limited run)."""
    # the user must be allowed to see this version (same visibility rules, starting from the version)
    visible = (await db.execute(
        select(DocumentVersion.id)
        .join(DocumentModel, DocumentVersion.document_id == DocumentModel.id)
        .where(DocumentVersion.id == version_id, *_visible_document(current_user))
    )).scalar_one_or_none()
    if visible is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document version not found")

    # Re-run ML classification (respects human-verified labels) before running Alon
    chain(classify_task.s(version_id), archive_review_task.s()).apply_async()
    return {"version_id": version_id, "queued": True}   # 202 = queued, not finished


@router.get("/{proposal_id}", response_model=ArchiveProposalResponse)
async def archive_review(
    proposal_id: int,
    db:AsyncSession=Depends(get_db),
    current_user: Users=Depends(get_current_active_user)
):
    proposal = await _get_proposal(db, proposal_id, current_user)   # 404 + visibility handled by the helper
    titles = await _authorized_titles(db, current_user, [proposal])
    return _to_response(proposal, current_user, titles)


@router.post("/{proposal_id}/reject")
async def reject_proposal(
    request: Request,
    proposal_id: int,
    payload: RejectProposalSchema,                       
    db: AsyncSession = Depends(get_db),
    current_user: Users = Depends(get_current_active_user),
):
    try:
        proposal = await _get_proposal(db, proposal_id, current_user, for_update=True)
    except HTTPException:
        await record_denial(db, request, current_user, "archive_reject")
        raise

    if proposal.status != ProposalStatus.PENDING.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Proposal is already {proposal.status}",
        )

    now = datetime.now(MANILA).replace(tzinfo=None)
    proposal.status = ProposalStatus.REJECTED.value
    proposal.reviewed_by_id = current_user.id
    proposal.reviewed_at = now
    proposal.review_note = payload.review_note
    proposal.updated_at = now

    add_document_event(
        db, request, current_user, "archive_reject", document=proposal.document_version.document,
        version_id=proposal.document_version_id, details={"proposal_id": proposal.id},
    )
    response = {"proposal_id": proposal.id, "status": proposal.status}
    await db.commit()
    return response


@router.post("/{proposal_id}/accept")
async def accept_proposal(
    request: Request,
    proposal_id: int,
    payload: AcceptProposalSchema,
    db:AsyncSession=Depends(get_db),
    current_user:Users=Depends(get_current_active_user),
):
    try:
        proposal = await _get_proposal(db, proposal_id, current_user, for_update=True)
    except HTTPException:
        await record_denial(db, request, current_user, "archive_accept")
        raise

    if proposal.status != ProposalStatus.PENDING.value:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Proposal is already {proposal.status}",
        )

    version = proposal.document_version
    document = version.document
    old_title, old_type = document.title, version.doc_type   # to know later if we must re-index

    # Alon's values (his JSON uses 'suggested_shelf_location', so map it to our field name)
    titles = await _authorized_titles(db, current_user, [proposal])
    sanitized, _ = _sanitize_proposal(proposal, titles)
    alon_json = sanitized or {}
    alon = {
        "title": alon_json.get("title"),
        "document_type": alon_json.get("document_type"),
        "series_year": alon_json.get("series_year"),
        "department_order": alon_json.get("department_order"),
        "physical_shelf_location": alon_json.get("suggested_shelf_location"),
    }

    # only the fields the reviewer actually sent
    overrides = payload.model_dump(exclude={"review_note"}, exclude_none=True)

    # final value = reviewer override, else Alon's value, else the document's current value
    current_year = document.series_years.year if document.series_years else None
    final = {
        "title": overrides.get("title") or alon["title"] or document.title,
        "document_type": overrides.get("document_type") or alon["document_type"] or version.doc_type,
        "series_year": overrides.get("series_year") or alon["series_year"] or current_year,
        "department_order": overrides.get("department_order") or alon["department_order"] or document.department_order,
        "physical_shelf_location": overrides.get("physical_shelf_location") or alon["physical_shelf_location"]
                                   or document.physical_shelf_location,
    }

    # business rule: the type must be one we know (400 = valid JSON, but not an allowed value)
    if final["document_type"] not in DOC_TYPES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unknown document type '{final['document_type']}'. Allowed: {DOC_TYPES}",
        )

    # apply to the DOCUMENT instance (doc_type is set by confirm_classification below)
    now = datetime.now(MANILA).replace(tzinfo=None)
    document.title = final["title"][:255]
    document.department_order = (final["department_order"] or "")[:255]
    document.physical_shelf_location = (final["physical_shelf_location"] or "")[:255]
    if final["series_year"]:
        document.series_years = _with_year(document.series_years, int(final["series_year"]))
    document.updated_at = now

    # 'edited' if the reviewer changed any of Alon's values (edit-rate metric for the thesis)
    edited = any(alon.get(field) != value for field, value in overrides.items())

    proposal.status = (ProposalStatus.EDITED if edited else ProposalStatus.ACCEPTED).value
    proposal.final_values = final          # what was actually applied
    proposal.reviewed_by_id = current_user.id
    proposal.reviewed_at = now
    proposal.review_note = payload.review_note
    proposal.updated_at = now

    add_document_event(
        db, request, current_user, "archive_edit" if edited else "archive_accept",
        document=document, version_id=version.id, details={"proposal_id": proposal.id},
    )
    proposal_result = {"proposal_id": proposal.id, "status": proposal.status, "final_values": final}
    version_id = version.id
    user_id = current_user.id
    await db.commit()   # saves document + proposal together, releases the lock

    # side effects AFTER commit: they use their own session / Celery, so they must see committed data
    await confirm_classification(version_id, final["document_type"], user_id)   # human-verified type

    reindex = final["document_type"] != old_type or final["title"] != old_title
    if reindex:
        reindex_from_checkpoint(version_id)   # title/type live in chunk metadata -> re-chunk + re-embed

    return {**proposal_result, "reindex_queued": reindex}




# if __name__ == "__main__":
#     import asyncio
#     from core.dependencies import SessionLocal

#     async def main():
#         async with SessionLocal() as db:
#             user = await get_user(db,"admin")
#             print(f"{user.username=}")

#             conditions = _visible_document(user)
#             print(f"{len(conditions)=}")
#             for c in conditions:
#                 print(" -", c)

#             result = await archive_review(proposal_id=1, db=db, current_user=user)
#             print(f"{result=}")

#     asyncio.run(main())
