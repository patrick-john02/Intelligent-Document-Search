from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, Form, HTTPException, Request, Response, status
from pydantic import StringConstraints
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from api.document_audit import add_document_event, record_denial
from api.models.document import DocumentCategory, DocumentModel
from api.models.users import Users
from api.schema.document_schema import MANILA, CategorySchema
from core.dependencies import get_db
from core.security import get_current_active_user, get_user_permissions
from tools.access.permissions import MANAGE_CATEGORIES, has_permission


router = APIRouter(prefix="/categories", tags=["Category Management"])
DbSession = Annotated[AsyncSession, Depends(get_db)]
ActiveUser = Annotated[Users, Depends(get_current_active_user)]
CategoryName = Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255, pattern=r"^[^\x00]+$"), Form(),
]


async def _require_category_write(db: AsyncSession, request: Request, user: Users, action: str) -> None:
    if not has_permission(get_user_permissions(user), MANAGE_CATEGORIES):
        await record_denial(db, request, user, action)
        raise HTTPException(status_code=403, detail="You do not have permission to manage categories")


async def _category_for_update(db: AsyncSession, category_id: int) -> DocumentCategory:
    category = await db.get(DocumentCategory, category_id, with_for_update=True)
    if category is None:
        raise HTTPException(status_code=404, detail="Category not found")
    return category


async def _flush_category_name(db: AsyncSession) -> None:
    try:
        await db.flush()
    except IntegrityError as exc:
        await db.rollback()
        constraint = getattr(exc.orig.__cause__, "constraint_name", None)
        if constraint != "uq_document_category_normalized_name":
            raise
        raise HTTPException(status_code=409, detail="Category with this name already exists") from exc


@router.get("/list", response_model=list[CategorySchema])
async def category_list(db: DbSession, _: ActiveUser):
    return (await db.scalars(select(DocumentCategory).order_by(DocumentCategory.created_at.desc()))).all()


@router.post("/create", status_code=status.HTTP_201_CREATED, response_model=CategorySchema)
async def create_category(request: Request, name: CategoryName, db: DbSession, current_user: ActiveUser):
    action = "category_create"
    await _require_category_write(db, request, current_user, action)
    category = DocumentCategory(name=name, created_at=datetime.now(MANILA).replace(tzinfo=None))
    db.add(category)
    await _flush_category_name(db)
    add_document_event(db, request, current_user, action, details={"category_id": category.id, "name": category.name})
    response = CategorySchema.model_validate(category)
    await db.commit()
    return response


@router.patch("/{category_id}/update", response_model=CategorySchema)
async def update_category(
    request: Request, category_id: int, name: CategoryName, db: DbSession, current_user: ActiveUser,
):
    action = "category_update"
    await _require_category_write(db, request, current_user, action)
    category = await _category_for_update(db, category_id)
    previous_name = category.name
    category.name = name
    await _flush_category_name(db)
    add_document_event(
        db, request, current_user, action,
        details={"category_id": category_id, "before": {"name": previous_name}, "after": {"name": name}},
    )
    response = CategorySchema.model_validate(category)
    await db.commit()
    return response


@router.patch("/{category_id}/delete", status_code=status.HTTP_204_NO_CONTENT)
async def delete_category(
    request: Request, category_id: int, db: DbSession, current_user: ActiveUser,
) -> Response:
    action = "category_delete"
    await _require_category_write(db, request, current_user, action)
    category = await _category_for_update(db, category_id)
    in_use = await db.scalar(select(DocumentModel.id).where(DocumentModel.document_category_id == category_id).limit(1))
    if in_use is not None:
        raise HTTPException(status_code=409, detail="Category is in use")

    add_document_event(db, request, current_user, action, details={"category_id": category_id, "name": category.name})
    await db.delete(category)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        if getattr(exc.orig, "sqlstate", None) != "23503":
            raise
        raise HTTPException(status_code=409, detail="Category is in use") from exc

    return Response(status_code=204)
