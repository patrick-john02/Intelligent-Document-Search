from fastapi import (
    UploadFile, File, Depends, HTTPException, APIRouter, status, Form, Request
)
# from rag.ingestion import process_document_task

from pydantic import BaseModel
from rag.classification.store import confirm_classification
from tools.access.permissions import (
    authorize_clearance_change, can_manage_document, readable_documents_filter,
    restorable_document_filter, user_can_access_clearance,
)
from rag.pipeline import reindex_from_checkpoint
from fastapi_pagination import Page, add_pagination, paginate
from sqlalchemy import select, func, update
from sqlalchemy.exc import IntegrityError
from rag.pipeline import start_ingestion_pipeline
from sqlalchemy.ext.asyncio import AsyncSession
from fastapi.responses import FileResponse
from sqlalchemy.orm import Load, selectinload
from datetime import datetime, date, timezone
from zoneinfo import ZoneInfo
from typing import Annotated
from pathlib import Path


from api.document_audit import add_document_event, record_denial

#models
from api.models.document import (
    DocumentCustody, DocumentModel, DocumentVersion, DocumentTagAssignments, DocumentCategory, DocumentStatus
)
from api.models.enums.docs import ClearanceLevel
from api.models.office_settings import DEFAULT_INTAKE_CLEARANCE, OFFICE_SETTINGS_ID, OfficeSettings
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
    get_current_active_user
)

manila_tz = ZoneInfo("Asia/Manila")

# app = FastAPI()
router = APIRouter(prefix='/documents')
add_pagination(router)


class ClassificationConfirm(BaseModel):
    label: str

STORAGE_DIRECTORY = Path(app_settings.DOCUMENT_PATH)


def _document_response_loads() -> tuple[Load, ...]:
    return (
        selectinload(DocumentModel.versions),
        selectinload(DocumentModel.category),
        selectinload(DocumentModel.status),
        selectinload(DocumentModel.created_by),
        selectinload(DocumentModel.deleted_by),
        selectinload(DocumentModel.document_tag_assignments).selectinload(DocumentTagAssignments.document_tag),
    )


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

    result = await db.execute(query.options(*_document_response_loads()))

    return result.scalars().all()

# List soft-deleted documents (the Retention Vault).
# Must be declared before "/{document_id}": FastAPI matches routes in order, and
# "/{document_id}" would otherwise capture "deleted-records" and fail int parsing (422).
@router.get("/deleted-records", status_code=status.HTTP_200_OK, response_model=list[DocumentSchema])
async def get_all_deleted_records(
    db: AsyncSession = Depends(get_db),
    current_user: Users = Depends(get_current_active_user)
):
    query = (
        select(DocumentModel)
        .where(restorable_document_filter(current_user))
        .options(*_document_response_loads())
        .order_by(DocumentModel.deleted_at.desc().nulls_last(), DocumentModel.id.desc())
    )
    results = await db.execute(query)
    return results.scalars().all()

#fetch speficific owned documents
@router.get("/{document_id}", status_code=status.HTTP_200_OK, response_model=DocumentSchema)
async def get_document(
    request: Request,
    document_id: int,
    db:AsyncSession=Depends(get_db),
    current_user: Users = Depends(get_current_active_user),
):
    query = select(DocumentModel).where(
        DocumentModel.id == document_id,
        readable_documents_filter(current_user),
    )

    result = await db.execute(query.options(*_document_response_loads()))

    doc = result.scalar_one_or_none()

    if doc is None:
        await record_denial(db, request, current_user, "view")
        raise HTTPException(status_code=404, detail="Document not found or access denied")

    add_document_event(db, request, current_user, "view", document=doc)
    response = DocumentSchema.model_validate(doc)
    await db.commit()
    return response

@router.get("/version/{version_id}/download", status_code=status.HTTP_200_OK)
async def download_document_version(
    request: Request,
    version_id: int,
    db:AsyncSession = Depends(get_db),
    current_user: Users = Depends(get_current_active_user)
):
    query = (
        select(DocumentVersion, DocumentModel)
        .join(DocumentVersion.document)
        .where(
            DocumentVersion.id == version_id,
            readable_documents_filter(current_user),
        )
    )
    row = (await db.execute(query)).one_or_none()
    if row is None:
        await record_denial(db, request, current_user, "download")
        raise HTTPException(status_code=404, detail="Document version not found")

    version, document = row
    file_path = Path(version.storage_path)
    if not file_path.exists():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Physical file missing on server storage"
        )

    add_document_event(db, request, current_user, "download", document=document, version_id=version.id)
    response = FileResponse(path=str(file_path), filename=version.file_name, media_type=version.mime_type)
    await db.commit()
    return response


#Endpoint for patch
@router.patch ("/{document_id}/update", status_code=status.HTTP_200_OK, response_model=DocumentUpdateSchema)
async def update_document(
    request: Request,
    document_id: int,
    payload: DocumentUpdateSchema,
    db:AsyncSession = Depends(get_db),
    current_user: Users = Depends(get_current_active_user)
):

    query = select(DocumentModel).where(
        DocumentModel.id == document_id,
        DocumentModel.is_deleted.is_(False),
    ).with_for_update(of=DocumentModel)
    document = (await db.execute(query)).scalar_one_or_none()
    if document is None:
        await record_denial(db, request, current_user, "update")
        raise HTTPException(status_code=404, detail="Document not found")
    if not can_manage_document(current_user, document):
        await record_denial(db, request, current_user, "update")
        raise HTTPException(status_code=403, detail="You do not have permission to update this document")

    if "clearance_level" in payload.model_fields_set:
        if payload.clearance_level is None:
            raise HTTPException(status_code=422, detail="clearance_level cannot be null")
        try:
            authorize_clearance_change(current_user, document, payload.clearance_level)
        except HTTPException:
            await record_denial(db, request, current_user, "clearance_change")
            raise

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

    previous_location = document.physical_shelf_location
    for field, value in changes.items():
        setattr(document, field, value)
    document.updated_at = datetime.now(manila_tz).replace(tzinfo=None)

    details = {"fields": sorted(changes)}
    if previous_location != document.physical_shelf_location:
        details.update(old_location=previous_location, new_location=document.physical_shelf_location)
    add_document_event(db, request, current_user, "update", document=document, details=details)
    try:
        await db.commit()
    except IntegrityError as error:
        await db.rollback()
        constraint = getattr(error.orig.__cause__, "constraint_name", None)
        if constraint == "uq_documents_physical_barcode":
            raise HTTPException(status_code=409, detail="Physical barcode is already assigned") from error
        raise
    await db.refresh(document)
    return document

#Human review endpoint (Alon can call the same function)
@router.patch("/versions/{version_id}/classification")
async def confirm_document_type(
    request: Request,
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
        await record_denial(db, request, current_user, "classification")
        raise HTTPException(status_code=404, detail="Document version not found")
    if not can_manage_document(current_user, document):
        await record_denial(db, request, current_user, "classification")
        raise HTTPException(status_code=403, detail="You are not allowed to confirm classification")

    try:
        await confirm_classification(version_id, payload.label, current_user.id)
    except ValueError as e:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(e))

    add_document_event(db, request, current_user, "classification", document=document, version_id=version_id)
    await db.commit()
    reindex_from_checkpoint(version_id)   # chunks get the corrected doc_type, no OCR
    return {"version_id": version_id, "doc_type": payload.label, "status": "verified"}


#delete document
@router.delete("/{document_id}/delete", status_code=status.HTTP_200_OK, response_model=DocumentDeleteSchema)
async def delete_document(
    request: Request,
    document_id: int,
    db:AsyncSession=Depends(get_db),
    current_user: Users=Depends(get_current_active_user),
):
    query = select(DocumentModel).where(
        DocumentModel.id == document_id,
        DocumentModel.is_deleted.is_(False),
    ).with_for_update(of=DocumentModel)
    doc = (await db.execute(query)).scalar_one_or_none()
    if doc is None:
        await record_denial(db, request, current_user, "delete")
        raise HTTPException(status_code=404, detail="Document not found or already deleted")
    if not can_manage_document(current_user, doc):
        await record_denial(db, request, current_user, "delete")
        raise HTTPException(status_code=403, detail="You do not have permission to delete this document")

    open_custody = await db.scalar(select(DocumentCustody.id).where(
        DocumentCustody.document_id == document_id,
        DocumentCustody.returned_at.is_(None),
    ))
    if open_custody is not None:
        raise HTTPException(status_code=409, detail="Return the physical document before deleting it")

    doc.is_deleted = True
    doc.deleted_at = datetime.now(timezone.utc)
    doc.deleted_by_id = current_user.id
    doc.updated_at = doc.deleted_at.astimezone(manila_tz).replace(tzinfo=None)
    add_document_event(db, request, current_user, "delete", document=doc)


    await db.commit()


    return {"message": f"Document deleted successfully", "id": document_id}







    

    


#upload a document
@router.post("/upload", status_code=status.HTTP_201_CREATED, response_model=DocumentUploadResponseSchema)
async def created_document_file(
    request: Request,
    file: UploadFile = File(...),
    title: str = Form(...),
    department_order: str = Form(...),
    series_years: date = Form(...),
    physical_shelf_locations: str = Form(...),
    document_category_id: int = Form(...),
    clearance_level: ClearanceLevel | None = Form(default=None),
    db:AsyncSession=Depends(get_db),
    current_user: Users = Depends(get_current_active_user),
):
    
    
    filename = sanitize_display_name(file.filename)
    extension = resolve_extension(filename)
    if await db.get(DocumentCategory, document_category_id) is None:
        raise HTTPException(status_code=422, detail="Invalid document_category_id")
    if clearance_level is None:
        configured = await db.scalar(
            select(OfficeSettings.default_intake_clearance).where(OfficeSettings.id == OFFICE_SETTINGS_ID)
        )
        clearance_level = ClearanceLevel(configured) if configured is not None else DEFAULT_INTAKE_CLEARANCE
    if not user_can_access_clearance(current_user, clearance_level):
        await record_denial(db, request, current_user, "upload")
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
        add_document_event(db, request, current_user, "upload", document=document, version_id=version_id)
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
    request: Request,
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
        await record_denial(db, request, current_user, "new_version")
        raise HTTPException(status_code=404, detail="Document not found")
    if not can_manage_document(current_user, document):
        await record_denial(db, request, current_user, "new_version")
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
        add_document_event(db, request, current_user, "new_version", document=document, version_id=version_id)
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
    request: Request,
    document_id: int,
    title: str | None = None,
    db: AsyncSession = Depends(get_db),
    current_user: Users = Depends(get_current_active_user),
):
    query = select(DocumentModel).where(
        DocumentModel.id == document_id,
        restorable_document_filter(current_user),
    ).with_for_update(of=DocumentModel)
    document = (await db.execute(query)).scalar_one_or_none()
    if document is None:
        await record_denial(db, request, current_user, "restore")
        raise HTTPException(status_code=404, detail="Document not found")

    document.is_deleted = False
    document.deleted_at = None
    document.deleted_by_id = None
    add_document_event(db, request, current_user, "restore", document=document)
    document.updated_at = datetime.now(manila_tz).replace(tzinfo=None)
    message = f"Document {document.title} retrieved successfully"
    await db.commit()
    return {"message": message, "id": document_id}
