from datetime import datetime, timezone
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, Request
from sqlalchemy import Select, and_, case, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import raiseload

from api.document_audit import add_document_event, record_denial
from api.models.document import DocumentCustody, DocumentModel
from api.models.users import Users
from api.schema.locator_schema import CheckoutRequest, CustodyRecord, LocatorDocument
from core.dependencies import get_db
from core.security import get_current_active_user
from tools.access.permissions import can_manage_document, readable_documents_filter

router = APIRouter(prefix="/locator", tags=["Physical Locator"])
DbSession = Annotated[AsyncSession, Depends(get_db)]
ActiveUser = Annotated[Users, Depends(get_current_active_user)]
ResourceId = Annotated[int, Path(gt=0, le=2_147_483_647)]


@router.get("/documents")
async def locator_documents(
    db: DbSession, user: ActiveUser,
    barcode: Annotated[str | None, Query(min_length=1, max_length=100)] = None,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0, le=100_000)] = 0,
) -> list[LocatorDocument]:
    document = DocumentModel
    custody = DocumentCustody
    query = (
        select(
            document.id, document.title, document.department_order, document.physical_shelf_location,
            document.physical_barcode, document.clearance_level,
            case((custody.id.is_not(None), "checked_out"), else_="on_shelf").label("custody_status"),
            custody.holder_name.label("custody_holder"),
        )
        .outerjoin(custody, and_(custody.document_id == document.id, custody.returned_at.is_(None)))
        .where(readable_documents_filter(user))
    )
    if barcode is not None:
        query = query.where(document.physical_barcode == barcode.strip())
    result = await db.execute(query.order_by(document.id).offset(offset).limit(limit))
    return [LocatorDocument.model_validate(row) for row in result.mappings()]


async def _lock_custody_document(
    db: AsyncSession, request: Request, user: Users, document_id: int, action: str,
) -> DocumentModel:
    # Every custody mutation locks the same document row before inspecting the open loan.
    document = await db.scalar(
        select(DocumentModel)
        .where(DocumentModel.id == document_id, readable_documents_filter(user))
        .options(raiseload("*"))
        .with_for_update(of=DocumentModel)
    )
    if document is None:
        await record_denial(db, request, user, action)
        raise HTTPException(status_code=404, detail="Document not found")
    if not can_manage_document(user, document):
        await record_denial(db, request, user, action)
        raise HTTPException(status_code=403, detail="You do not have permission to manage custody")
    return document


def _open_custody(document_id: int) -> Select[tuple[DocumentCustody]]:
    return select(DocumentCustody).where(
        DocumentCustody.document_id == document_id,
        DocumentCustody.returned_at.is_(None),
    )


@router.post("/documents/{document_id}/checkout", status_code=201)
async def checkout_document(
    document_id: ResourceId, payload: CheckoutRequest, request: Request, db: DbSession, user: ActiveUser,
) -> CustodyRecord:
    document = await _lock_custody_document(db, request, user, document_id, "checkout")
    if await db.scalar(_open_custody(document_id)) is not None:
        raise HTTPException(status_code=409, detail="Document is already checked out")
    now = datetime.now(timezone.utc)
    if payload.due_at is not None and payload.due_at <= now:
        raise HTTPException(status_code=422, detail="due_at must be in the future")
    custody = DocumentCustody(
        document_id=document_id, checked_out_by_id=user.id, checked_out_at=now, **payload.model_dump(),
    )
    db.add(custody)
    await db.flush()
    add_document_event(db, request, user, "checkout", document=document, details={"custody_id": custody.id})
    result = CustodyRecord.model_validate(custody)
    await db.commit()
    return result


@router.post("/documents/{document_id}/return")
async def return_document(
    document_id: ResourceId, request: Request, db: DbSession, user: ActiveUser,
) -> CustodyRecord:
    document = await _lock_custody_document(db, request, user, document_id, "return")
    custody = await db.scalar(_open_custody(document_id))
    if custody is None:
        raise HTTPException(status_code=409, detail="Document has no open checkout")
    custody.returned_by_id = user.id
    custody.returned_at = datetime.now(timezone.utc)
    add_document_event(db, request, user, "return", document=document, details={"custody_id": custody.id})
    result = CustodyRecord.model_validate(custody)
    await db.commit()
    return result


@router.get("/documents/{document_id}/custody-history")
async def custody_history(
    document_id: ResourceId, db: DbSession, user: ActiveUser,
    limit: Annotated[int, Query(ge=1, le=100)] = 50,
    offset: Annotated[int, Query(ge=0, le=100_000)] = 0,
) -> list[CustodyRecord]:
    scope = (DocumentModel.id == document_id, readable_documents_filter(user))
    if await db.scalar(select(DocumentModel.id).where(*scope)) is None:
        raise HTTPException(status_code=404, detail="Document not found")
    records = await db.scalars(
        select(DocumentCustody).join(DocumentModel, DocumentModel.id == DocumentCustody.document_id)
        .where(*scope).order_by(DocumentCustody.id.desc()).offset(offset).limit(limit)
    )
    return [CustodyRecord.model_validate(record) for record in records]
