from fastapi import(
    APIRouter, Depends, HTTPException, status, Form, Response
)
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from datetime import datetime
from core.dependencies import get_db
from zoneinfo import ZoneInfo

#import
from api.schema.document_schema import(
    CategorySchema, 
)

from api.models.users import Users
from api.models.document import DocumentCategory, DocumentModel
from core.security import(
    get_current_active_user,
    get_user_permissions
)


from tools.access.permissions import MANAGE_CATEGORIES, has_permission


manila_tz = ZoneInfo("Asia/Manila")

router = APIRouter(prefix='/categories', tags=["Category Management"])



def _require_category_write(user: Users) -> None:
    if not has_permission(get_user_permissions(user), MANAGE_CATEGORIES):
        raise HTTPException(status_code=403, detail="You do not have permission to manage categories")


@router.get("/list", status_code=status.HTTP_200_OK, response_model=list[CategorySchema])
async def category_list(
    db:AsyncSession=Depends(get_db), 
    current_user: Users = Depends(get_current_active_user)
):
    
    query = select(DocumentCategory).order_by(DocumentCategory.created_at.desc())
    
    
    results = await db.execute(query)
    return results.scalars().all()


@router.post("/create", status_code=status.HTTP_201_CREATED, response_model=CategorySchema)
async def create_category(
    name: str = Form(...),
    db: AsyncSession = Depends(get_db),
    current_user: Users=Depends(get_current_active_user)
):
    _require_category_write(current_user)
    query = select(DocumentCategory).where(DocumentCategory.name==name)
    
    result = await db.execute(query)
    if result.scalars().first():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Category with this name already exists")
    
    category = DocumentCategory(
        name=name,
        created_at=datetime.now(manila_tz).replace(tzinfo=None)
    )
    
    db.add(category)
    await db.commit()
    await db.refresh(category)
    
    return category

    
@router.patch("/{category_id}/update", status_code=status.HTTP_200_OK, response_model=CategorySchema)
async def update_category(
    category_id: int,
    name: str = Form(...),
    db:AsyncSession=Depends(get_db),
    current_user: Users = Depends(get_current_active_user)
):
    _require_category_write(current_user)
    query = select(DocumentCategory).where(
        DocumentCategory.id == category_id,
    )

    
    result = await db.execute(query)
    update_category = result.scalar_one_or_none()
    
    if not update_category:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category Not Found!")
    
    update_category.name = name
    
    await db.commit()
    await db.refresh(update_category)
    return update_category
    

@router.patch("/{category_id}/delete",status_code=status.HTTP_204_NO_CONTENT)
async def delete_category(
    category_id: int,
    db:AsyncSession=Depends(get_db),
    current_user: Users = Depends(get_current_active_user)
):
    
    _require_category_write(current_user)
    query = select(DocumentCategory).where(
        DocumentCategory.id == category_id
    )
    
    result = await db.execute(query)
    delete_category = result.scalar_one_or_none()
    
    if not delete_category:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Category doesn't exist")
    
    in_use = await db.scalar(select(DocumentModel.id).where(DocumentModel.document_category_id == category_id).limit(1))
    if in_use is not None:
        raise HTTPException(status_code=409, detail="Category is in use")

    await db.delete(delete_category)
    try:
        await db.commit()
    except IntegrityError as exc:
        await db.rollback()
        if getattr(exc.orig, "sqlstate", None) != "23503":
            raise
        raise HTTPException(status_code=409, detail="Category is in use") from exc

    return Response(status_code=204)
