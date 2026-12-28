from fastapi import (
    UploadFile, File, Depends, HTTPException, APIRouter, status, Form
)
# from rag.ingestion import process_document_task

from pydantic import BaseModel
from rag.classification.store import confirm_classification
from tools.access.permissions import (
    READ_ALL_DOCUMENTS, WRITE_DOCUMENTS, authorize_clearance_change, can_manage_document,
    has_permission, visible_document_filters,
)
from rag.pipeline import reindex_from_checkpoint
from fastapi_pagination import Page, add_pagination, paginate
from sqlalchemy import select, desc, func, update, or_
from fastapi.concurrency import run_in_threadpool
from rag.pipeline import start_ingestion_pipeline
from sqlalchemy.ext.asyncio import AsyncSession
from fastapi.responses import FileResponse
from sqlalchemy.orm import selectinload
from datetime import datetime, date
from dotenv import load_dotenv
from zoneinfo import ZoneInfo
from typing import Annotated
from pathlib import Path
import hashlib
import os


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
from core.dependencies import get_db, get_deps

#security
from core.security import(
    get_current_active_user, get_user_permissions
)

load_dotenv()

document_path = Path(os.getenv("DOCUMENT_PATH", "./documents/"))

manila_tz = ZoneInfo("Asia/Manila")

# app = FastAPI()
router = APIRouter(prefix='/documents')
add_pagination(router)


class ClassificationConfirm(BaseModel):
    label: str

STORAGE_DIRECTORY = Path(os.getenv("DOCUMENT_PATH", "./documents"))
ALLOWED_EXTENSIONS = {
    'pdf', 'doc', 'docx', 'ppt', 'xlsx', 'xls', 'txt', 'csv',
    'png', 'jpg', 'jpeg', 'webp', 'tiff', 'bmp'
}

#fetch all documents
@router.get("/all",status_code=status.HTTP_200_OK, response_model=list[DocumentSchema])
async def get_all_documents(
    document_id: int,
    db:AsyncSession=Depends(get_db),
    current_user: Users = Depends(get_current_active_user),
):
    permission = get_user_permissions(current_user)

    
    document_query = select(DocumentModel).where(
        DocumentModel.id == document_id,
        *visible_document_filters(current_user)
        # DocumentModel.is_deleted.is_(False),
    )

    if has_permission(permission, READ_ALL_DOCUMENTS):
        query = document_query

    elif "documents:read_public" in permission:
        query=document_query.where(
            or_(
                DocumentModel.created_by_id == current_user.id,
                DocumentModel.clearance_level == ClearanceLevel.PUBLIC
            )
        )

    else:
        query = document_query.where(DocumentModel.created_by_id == current_user.id)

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
    permission = get_user_permissions(current_user)

    document_query = select(DocumentModel).where(
        DocumentModel.id == document_id,
        DocumentModel.is_deleted.is_(False), 
    )

    if has_permission(permission, READ_ALL_DOCUMENTS):
        query = document_query

    elif "document:read_public" in permission:
        query=document_query.where(
            or_(
                
                DocumentModel.created_by_id == current_user.id,
                DocumentModel.clearance_level == ClearanceLevel.PUBLIC
            )
        )
    else:

        query = document_query.where(DocumentModel.created_by_id == current_user.id)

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
    permission = get_user_permissions(current_user)

    query = (
        select(DocumentVersion)
        .join(DocumentVersion.document)
        .where(
            DocumentVersion.id ==version_id,
            *visible_document_filters(current_user)
        )
    )
    result = await db.execute(query)
    version = result.scalar_one_or_none()

    if not version or not version.document or version.document.is_deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Document Version not Found"
        )

    document = version.document
    is_admin = has_permission(permission, READ_ALL_DOCUMENTS)
    is_public = "document:read_public" in permission and document.clearance_level == ClearanceLevel.PUBLIC
    is_owner = document.created_by_id == current_user.id

    if not(is_admin or is_public or is_owner):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="You don't have permission to view or download this file"
        )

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
):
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
    # background_tasks: BackgroundTasks,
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
    
    
    filename = file.filename
    extension = filename.lower().split(".")[-1]
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invalid Format {extension} is no allowed only {ALLOWED_EXTENSIONS}"
        )
    
    
    #validate category exists before saving anything
    category = await db.get(DocumentCategory, document_category_id)
    if not category:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid document_category_id {document_category_id}: category does not exist"
        )
    
    #read bytes
    file_bytes = await file.read()
    file_size = len(file_bytes)
    checksum = hashlib.sha256(file_bytes).hexdigest()
    
    #save file through async
    save_path = STORAGE_DIRECTORY / extension / checksum
    save_path.mkdir(parents=True, exist_ok=True)
    final_file_path = save_path / filename
    
    # async with aiofiles.open(final_file_path, "wb") as f:
    #     await f.write(file_bytes)
    
    def write_file():
        with open(final_file_path, "wb") as f:
            f.write(file_bytes)
        
    #metadata of the document
    document = DocumentModel(
        title=title,
        department_order=department_order,
        series_years=series_years,
        physical_shelf_location=physical_shelf_locations,
        document_category_id=document_category_id,
        clearance_level=clearance_level,
        created_by_id=current_user.id,
        created_at=datetime.now(manila_tz).replace(tzinfo=None)
    )
    
    db.add(document)
    await db.flush()
    
    document_version = DocumentVersion(
        document_id=document.id,
        storage_path=str(final_file_path),
        file_name=filename,
        file_extension=extension,
        mime_type=file.content_type,
        file_size=file_size,
        checksum=checksum,
        version_number=1,
        status="uploaded",
        uploaded_by_id=current_user.id,
        
    )
    
    
    
    await run_in_threadpool(write_file)
    db.add(document_version)
    await db.flush()
    version_id = document_version.id
    await db.commit()
    await db.refresh(document)
    
    # background_tasks.add_task(
    #     process_uploaded_file,
    #     document_version.id,
    #     filename,
    #     str(final_file_path),
    # )

    start_ingestion_pipeline(
        document_version_id=version_id, # use document_version.id in upload_new_version
        file_name=filename,
        file_path=str(final_file_path)
    )
    
    
    return{
        "id": document.id,
        "filename": filename,
        "checksum": checksum,
        "status": "uploaded",
        "version_id": version_id,
    }

    
    
    
    
#upload a document version
@router.post("/{document_id}/new-version", status_code=status.HTTP_201_CREATED, response_model=DocumentVersionSchema)
async def upload_new_version(
    document_id: int,
    # background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    db:AsyncSession=Depends(get_db),
    current_user: Users = Depends(get_current_active_user),
    
):
    filename = file.filename
    extension = filename.lower().split(".")[-1]
    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST, detail=f"Invalid Format {extension} is no allowed only {ALLOWED_EXTENSIONS}"
        )
    
    
    #read bytes
    file_bytes = await file.read()
    file_size = len(file_bytes)
    checksum = hashlib.sha256(file_bytes).hexdigest()
    now_utc = datetime.now(manila_tz).replace(tzinfo=None)

    versioning = select(func.max(DocumentVersion.version_number)).where(
        DocumentVersion.document_id == document_id
    )
    
    latest_version = await db.scalar(versioning)
    version_number = (latest_version or 0) + 1 

    
    #save file through async
    save_path = STORAGE_DIRECTORY / extension / checksum
    save_path.mkdir(parents=True, exist_ok=True)
    final_file_path = save_path / f"v{version_number}_{filename}"
    
    
    def write_file():
        with open(final_file_path, "wb") as f:
            f.write(file_bytes)
        
    
    document_version = DocumentVersion(
        document_id=document_id,
        storage_path=str(final_file_path),
        file_name=filename,
        file_extension=extension,
        mime_type=file.content_type,
        file_size=file_size,
        checksum=checksum,
        version_number=version_number,
        status="uploaded",
        uploaded_by_id=current_user.id,
    )

    document = await db.get(DocumentModel, document_id)
    if document:
        document.updated_at = now_utc
    else:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document Not Found!")

    await db.execute(
        update(DocumentVersion)
        .where(DocumentVersion.document_id == document_id)
        .values(is_current=False)
    )
    
    await run_in_threadpool(write_file)
    db.add(document_version)
    db.add(document)
    await db.commit()
    
    # background_tasks.add_task(
    #     process_uploaded_file,
    #     document_version.id,
    #     filename,
    #     str(final_file_path),
    # )

    start_ingestion_pipeline(
        document_version_id=document_version.id,
        file_name=filename,
        file_path=str(final_file_path)
    )
    
    return{
        "id": document_version.id,
        "document": document,
        "filename": filename,
        "checksum": checksum,
        "version_number": version_number
    }



#RETRIEVE (restore a soft-deleted document)
@router.post("/{document_id}/deleted-records", status_code=status.HTTP_200_OK, response_model=DocumentDeleteSchema)
async def deleted_records_lists(
    document_id: int,
    title: str,
    db:AsyncSession=Depends(get_db),
    current_user: Users = Depends(get_current_active_user)
):
    permission=get_user_permissions(current_user)

    query = select(DocumentModel).where(
        DocumentModel.is_deleted.is_(True),
        DocumentModel.id == document_id,
    )

    result = await db.execute(query)
    document = result.scalar_one_or_none()


    if not document:
        raise HTTPException( status_code=status.HTTP_404_NOT_FOUND, detail="Document not Found")

    is_admin = has_permission(permission, WRITE_DOCUMENTS)
    is_owner = document.created_by_id == current_user.id

    if not (is_admin or is_owner):
        # 403, not 401: the user is authenticated but not allowed. A 401 would make the
        # frontend refresh the token and retry for nothing.
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN, detail="You are not allowed to retrieve this document"
        )

    document.is_deleted = False
    document.updated_at = datetime.now(manila_tz)

    await db.commit()
    return {"message": f"Document {title} retrieved successfully", "id": document_id}


