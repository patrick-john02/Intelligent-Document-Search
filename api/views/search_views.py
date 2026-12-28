import logging

from fastapi import status, Depends, HTTPException, APIRouter, Query
from fastapi_pagination import Page, add_pagination, paginate
from sqlalchemy import select, or_, cast, String
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession
from datetime import date, datetime
from zoneinfo import ZoneInfo
from typing import Annotated

from api.models.document import DocumentModel, DocumentVersion
from api.models.users import Users
from api.schema.document_schema import DocumentSchema
from core.dependencies import get_db
from core.security import get_current_active_user
from tools.access.permissions import readable_documents_filter

manila_tz = ZoneInfo("Asia/Manila")
logger = logging.getLogger(__name__)

router = APIRouter(prefix="/documents", tags=["Document Search"])
app = router
add_pagination(router)


@router.get(
    "/search", status_code=status.HTTP_200_OK, response_model=list[DocumentSchema], deprecated=True
)
async def search_document(
    q: Annotated[
        str | None,
        Query(
            title="Query String",
            description="Query String for the items to search in the database",
            min_length=3,
        ),
    ] = None,
    db: AsyncSession = Depends(get_db),
    current_user: Users = Depends(get_current_active_user),
):
    logger.info("legacy /documents/search called", extra={"user_id": current_user.id})
    query = select(DocumentModel).where(readable_documents_filter(current_user))

    if q:
        query = query.where(
            or_(
                DocumentModel.title.ilike(f"%{q}%"),
                DocumentModel.department_order.ilike(f"%{q}%"),
                DocumentModel.physical_shelf_location.ilike(f"%{q}%"),
                DocumentModel.versions.any(DocumentVersion.file_name.ilike(f"%{q}%")),
                cast(DocumentModel.series_years, String).ilike(f"%{q}%")
            )
        )
    
    doc_query = query.options(
        selectinload(DocumentModel.versions),
        selectinload(DocumentModel.created_by),
        selectinload(DocumentModel.category),
    ).order_by(DocumentModel.created_at.desc())
    
    result = await db.execute(doc_query)
    return result.scalars().all()
