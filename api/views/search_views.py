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
from api.models.enums.docs import ClearanceLevel
from api.models.users import Users
from api.schema.document_schema import DocumentSchema
from core.dependencies import get_db
from core.security import get_current_active_user, get_user_permissions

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
    permission = get_user_permissions(current_user)
    
    query = select(DocumentModel).where(DocumentModel.is_deleted.is_(False))
    
    is_admin = "*" in permission or "documents:read_all" in permission
    is_owner = "documents:read_public" in permission
    
    if not is_admin:
        if is_owner:
            query = query.where(
                or_(
                    DocumentModel.created_by_id == current_user.id,
                    DocumentModel.clearance_level == ClearanceLevel.PUBLIC
                )
            )
        else:
            query = query.where(DocumentModel.created_by_id == current_user.id)
    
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
