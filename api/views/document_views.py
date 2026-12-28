from fastapi import (
    UploadFile, File, Depends, HTTPException, APIRouter, status, Form
)
# from rag.ingestion import process_document_task

from pydantic import BaseModel
from rag.classification.store import confirm_classification
from tools.access.permissions import (
    WRITE_DOCUMENTS, authorize_clearance_change, can_manage_document,
    clearance_filter, get_user_clearance_levels, has_permission, readable_documents_filter,
    user_can_access_clearance, vault_document_filter,
)
from rag.pipeline import reindex_from_checkpoint
from fastapi_pagination import Page, add_pagination, paginate
from sqlalchemy import select, func, update
from rag.pipeline import start_ingestion_pipeline
from sqlalchemy.ext.asyncio import AsyncSession
from fastapi.responses import FileResponse
from sqlalchemy.orm import selectinload
from datetime import datetime, date
from zoneinfo import ZoneInfo
from typing import Annotated
from pathlib import Path


#models
from api.models.document import (
    DocumentModel, DocumentVersion, DocumentTagAssignments, DocumentCategory, DocumentStatus
)
from api.models.enums.docs import ClearanceLevel
from api.models.users import Users
#schema 
from api.schema.document_schema import (
    DocumentSchema, DocumentUpdateSchema,
    DocumentDeleteSchema, DocumentRetrieveSchema,
    DocumentVersionSchema, DocumentUploadResponseSchema,
    
)
# from rag.ingestion import process_uploaded_file
from core.dependencies import Deps


#dependency
from core.configurations import app_settings
from core.dependencies import get_db
from core.file_storage import discard, resolve_extension, sanitize_display_name, save_upload

#security
from core.security import(
    get_current_active_user, get_user_permissions
)

manila_tz = ZoneInfo("Asia/Manila")

# app = FastAPI()
router = APIRouter(prefix='/documents')
add_pagination(router)


class ClassificationConfirm(BaseModel):
    label: str

STORAGE_DIRECTORY = Path(app_settings.DOCUMENT_PATH)


#fetch all documents
@router.get("/all",status_code=status.HTTP_200_OK, response_model=list[DocumentSchema])
async def get_all_documents(
    db: AsyncSession = Depends(get_db),
    current_user: Users = Depends(get_current_active_user),
):
    query = (
        select(DocumentModel)
        .where(readable_documents_filter(current_user))
        .order_by(DocumentModel.created_at.desc())
    )

    result = await db.execute(query.options(
        selectinload(DocumentModel.versions),
        selectinload(DocumentModel.category),
        selectinload(DocumentModel.status),
        selectinload(DocumentModel.created_by),
        selectinload(DocumentModel.document_tag_assignments).selectinload(DocumentTagAssignments.document_tag),
    ))

    return result.scalars().all()

# List soft-deleted documents (the Retention Vault).
# Must be declared before "/{document_id}": FastAPI matches routes in order, and
# "/{document_id}" would otherwise capture "deleted-records" and fail int parsing (422).
@router.get("/deleted-records", status_code=status.HTTP_200_OK, response_model=list[DocumentSchema])
async def get_all_deleted_records(
    db: AsyncSession = Depends(get_db),
    current_user: Users = Depends(get_current_active_user)
):
    permission = get_user_permissions(current_user)

    query = select(DocumentModel).where(
        DocumentModel.is_deleted.is_(True),
        clearance_filter(get_user_clearance_levels(current_user)),
    )

    if not has_permission(permission, WRITE_DOCUMENTS):
        query = query.where(DocumentModel.created_by_id == current_user.id)

    results = await db.execute(query)
    return results.scalars().all()

#fetch speficific owned documents
@router.get("/{document_id}", status_code=status.HTTP_200_OK, response_model=DocumentSchema)
async def get_document(
    document_id: int,
    db:AsyncSession=Depends(get_db),
    current_user: Users = Depends(get_current_active_user),
):
    query = select(DocumentModel).where(
        DocumentModel.id == document_id,
        readable_documents_filter(current_user),
    )

    result = await db.execute(query.options(
        selectinload(DocumentModel.versions),
        selectinload(DocumentModel.category),
        selectinload(DocumentModel.status),
        selectinload(DocumentModel.created_by),
        selectinload(DocumentModel.document_tag_assignments).selectinload(DocumentTagAssignments.document_tag),
    ))

    doc = result.scalar_one_or_none()

    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found or accces denied")
    
    return doc

@router.get("/version/{version_id}/download", status_code=status.HTTP_200_OK)
async def download_document_version(
    version_id: int,
    db:AsyncSession = Depends(get_db),
    current_user: Users = Depends(get_current_active_user)
):
    query = (
        select(DocumentVersion)
        .join(DocumentVersion.document)
        .where(
            DocumentVersion.id == version_id,
            readable_documents_filter(current_user),
        )
    )
    version = (await db.execute(query)).scalar_one_or_none()
    if version is None:
        raise HTTPException(status_code=404, detail="Document version not found")

    file_path= Path(version.storage_path)
    if not file_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Physical file missing on server storage"
        )

    return FileResponse(
        path=str(file_path),
        filename=version.file_name,
        media_type=version.mime_type
    )


#Endpoint for patch
@router.patch ("/{document_id}/update", status_code=status.HTTP_200_OK, response_model=DocumentUpdateSchema)
async def update_document(
    document_id: int,
    payload: DocumentUpdateSchema,
    db:AsyncSession = Depends(get_db),
    current_user: Users = Depends(get_current_active_user)
):

    query = select(DocumentModel).where(
        DocumentModel.id == document_id,
        DocumentModel.is_deleted.is_(False),
    )
    document = (await db.execute(query)).scalar_one_or_none()
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    if not can_manage_document(current_user, document):
        raise HTTPException(status_code=403, detail="You do not have permission to update this document")

    if "clearance_level" in payload.model_fields_set:
        if payload.clearance_level is None:
            raise HTTPException(status_code=422, detail="clearance_level cannot be null")
        authorize_clearance_change(current_user, document, payload.clearance_level)

    changes = payload.model_dump(exclude_unset=True, exclude={"clearance_level"})
    if not changes:
        return document

    for field, model in (
        ("document_category_id", DocumentCategory),
        ("document_status_id", DocumentStatus),
    ):
        if field not in changes:
            continue
        reference_id = changes[field]
        if reference_id is None and field == "document_status_id":
            continue
        if reference_id is None or await db.get(model, reference_id) is None:
            raise HTTPException(status_code=422, detail=f"Invalid {field}")

    for field in ("title", "department_order", "physical_shelf_location"):
        if field in changes and changes[field] is None:
            raise HTTPException(status_code=422, detail=f"{field} cannot be null")

    for field, value in changes.items():
        setattr(document, field, value)
    document.updated_at = datetime.now(manila_tz).replace(tzinfo=None)

    await db.commit()
    await db.refresh(document)
    return document

#Human review endpoint (Alon can call the same function)
@router.patch("/versions/{version_id}/classification")
async def confirm_document_type(
    version_id: int,
    payload: ClassificationConfirm,
    current_user: Users = Depends(get_current_active_user),
    db: AsyncSession = Depends(get_db),
):
    query = (
        select(DocumentModel)
        .join(DocumentModel.versions)
        .where(DocumentVersion.id == version_id, readable_documents_filter(current_user))
    )
    document = (await db.execute(query)).scalar_one_or_none()
    if document is None:
        raise HTTPException(status_code=404, detail="Document version not found")
    if not can_manage_document(current_user, document):
        raise HTTPException(status_code=403, detail="You are not allowed to confirm classification")

    try:
        await confirm_classification(version_id, payload.label, current_user.id)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    reindex_from_checkpoint(version_id)   # chunks get the corrected doc_type, no OCR
    return {"version_id": version_id, "doc_type": payload.label, "status": "verified"}


#delete document
@router.delete("/{document_id}/delete", status_code=status.HTTP_200_OK, response_model=DocumentDeleteSchema)
async def delete_document(
    document_id: int,
    db:AsyncSession=Depends(get_db),
    current_user: Users=Depends(get_current_active_user),
):
    query = select(DocumentModel).where(
        DocumentModel.id == document_id,
        DocumentModel.is_deleted.is_(False),
    )
    doc = (await db.execute(query)).scalar_one_or_none()
    if doc is None:
        raise HTTPException(status_code=404, detail="Document not found or already deleted")
    if not can_manage_document(current_user, doc):
        raise HTTPException(status_code=403, detail="You do not have permission to delete this document")

    doc.is_deleted = True
    doc.updated_at = datetime.now(manila_tz).replace(tzinfo=None)


    await db.commit()


    return {"message": f"Document deleted successfully", "id": document_id}







    

    


#upload a document
@router.post("/upload", status_code=status.HTTP_201_CREATED, response_model=DocumentUploadResponseSchema)
async def created_document_file(
    file: UploadFile = File(...),
    title: str = Form(...),
    department_order: str = Form(...),
    series_years: date = Form(...),
    physical_shelf_locations: str = Form(...),
    document_category_id: int = Form(...),
    clearance_level: ClearanceLevel = Form(default=ClearanceLevel.PUBLIC),
    db:AsyncSession=Depends(get_db),
    current_user: Users = Depends(get_current_active_user),
):
    
    
    filename = sanitize_display_name(file.filename)
    extension = resolve_extension(filename)
    if await db.get(DocumentCategory, document_category_id) is None:
        raise HTTPException(status_code=422, detail="Invalid document_category_id")
    if not user_can_access_clearance(current_user, clearance_level):
        raise HTTPException(status_code=403, detail="Upload clearance exceeds your clearance")

    stored = await save_upload(file, STORAGE_DIRECTORY, extension, app_settings.MAX_UPLOAD_BYTES)
    try:
        document = DocumentModel(
            title=title,
            department_order=department_order,
            series_years=series_years,
            physical_shelf_location=physical_shelf_locations,
            document_category_id=document_category_id,
            clearance_level=clearance_level,
            created_by_id=current_user.id,
            created_at=datetime.now(manila_tz).replace(tzinfo=None),
        )
        db.add(document)
        await db.flush()
        document_id = document.id
        version = DocumentVersion(
            document_id=document_id,
            storage_path=str(stored.path),
            file_name=filename,
            file_extension=extension,
            mime_type=file.content_type or "application/octet-stream",
            file_size=stored.size,
            checksum=stored.checksum,
            version_number=1,
            status="uploaded",
            uploaded_by_id=current_user.id,
        )
        db.add(version)
        await db.flush()
        version_id = version.id
        await db.commit()
    except BaseException:
        try:
            await db.rollback()
        finally:
            await discard(stored.path)
        raise

    start_ingestion_pipeline(document_version_id=version_id, file_name=filename, file_path=str(stored.path))
    return {
        "id": document_id,
        "filename": filename,
        "checksum": stored.checksum,
        "status": "uploaded",
        "version_id": version_id,
    }


@router.post("/{document_id}/new-version", status_code=status.HTTP_201_CREATED, response_model=DocumentVersionSchema)
async def upload_new_version(
    document_id: int,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
    current_user: Users = Depends(get_current_active_user),
):
    query = (
        select(DocumentModel)
        .where(DocumentModel.id == document_id, readable_documents_filter(current_user))
        .with_for_update(of=DocumentModel)
    )
    document = (await db.execute(query)).scalar_one_or_none()
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    if not can_manage_document(current_user, document):
        raise HTTPException(status_code=403, detail="You do not have permission to version this document")

    filename = sanitize_display_name(file.filename)
    extension = resolve_extension(filename)
    latest_version = await db.scalar(
        select(func.max(DocumentVersion.version_number)).where(DocumentVersion.document_id == document_id)
    )
    stored = await save_upload(file, STORAGE_DIRECTORY, extension, app_settings.MAX_UPLOAD_BYTES)
    try:
        await db.execute(
            update(DocumentVersion)
            .where(DocumentVersion.document_id == document_id, DocumentVersion.is_current.is_(True))
            .values(is_current=False)
        )
        document.updated_at = datetime.now(manila_tz).replace(tzinfo=None)
        version = DocumentVersion(
            document_id=document_id,
            storage_path=str(stored.path),
            file_name=filename,
            file_extension=extension,
            mime_type=file.content_type or "application/octet-stream",
            file_size=stored.size,
            checksum=stored.checksum,
            version_number=(latest_version or 0) + 1,
            is_current=True,
            status="uploaded",
            uploaded_by_id=current_user.id,
        )
        db.add(version)
        await db.flush()
        version_id = version.id
        await db.refresh(version, ["uploaded_by"])
        await db.commit()
    except BaseException:
        try:
            await db.rollback()
        finally:
            await discard(stored.path)
        raise

    start_ingestion_pipeline(document_version_id=version_id, file_name=filename, file_path=str(stored.path))
    return version


#RETRIEVE (restore a soft-deleted document)
@router.post("/{document_id}/deleted-records", status_code=status.HTTP_200_OK, response_model=DocumentDeleteSchema)
async def deleted_records_lists(
    document_id: int,
    title: str | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: Users = Depends(get_current_active_user),
):
    query = select(DocumentModel).where(
        DocumentModel.id == document_id,
        vault_document_filter(current_user),
    )
    document = (await db.execute(query)).scalar_one_or_none()
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    if not can_manage_document(current_user, document):
        raise HTTPException(status_code=403, detail="You are not allowed to restore this document")

    document.is_deleted = False
    document.updated_at = datetime.now(manila_tz).replace(tzinfo=None)
    message = f"Document {document.title} retrieved successfully"
    await db.commit()
    return {"message": message, "id": document_id}
