from pydantic import AfterValidator, BaseModel, ConfigDict, Field, StringConstraints
from typing import Annotated, Optional
from datetime import datetime, date
from zoneinfo import ZoneInfo

#import 
from api.models.enums.docs import ClearanceLevel


MANILA = ZoneInfo("Asia/Manila")


def manila_wall_time(value: datetime) -> datetime:
    return value.replace(tzinfo=MANILA) if value.tzinfo is None else value


ManilaDateTime = Annotated[datetime, AfterValidator(manila_wall_time)]
PhysicalBarcode = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class RecordsActor(BaseModel):
    id: int
    username: str
    first_name: str
    last_name: str
    office: str

    model_config = ConfigDict(from_attributes=True)


class CreatedBySchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    username: str
    first_name: str
    middle_name: str
    last_name: str
    position: str
    office: str 
    division: str

class DocumentVersionSchema(BaseModel):
    id: int
    document_id: int
    file_name: str
    file_extension: str
    file_size: int
    version_number: int
    status: str 
    is_current: bool
    uploaded_by: Optional[CreatedBySchema] = None
    
    
    
    
    model_config=ConfigDict(from_attributes=True)
    
    
    

class DocumentStatusSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    name: str
    

class DocumentCategorySchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    name: str
    
    
class DocumentTagSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    name: str
    color_code: str | None

class DocTagAssignmentSchema(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    confidence_score: float
    document_tag: DocumentTagSchema
    

    
    
    

class DocumentSchema(BaseModel):
    id: int
    title: Optional[str]=None
    department_order: Optional[str]=None
    series_years: date
    physical_shelf_location: Optional[str]=None
    versions: list[DocumentVersionSchema]
    status: Optional[DocumentStatusSchema] = None
    is_deleted: bool
    document_tag_assignments: list[DocTagAssignmentSchema]
    category: Optional[DocumentCategorySchema] = None
    created_by: Optional[CreatedBySchema] = None
    clearance_level: ClearanceLevel

    created_at: ManilaDateTime
    updated_at: ManilaDateTime | None = None
    deleted_at: datetime | None = None
    deleted_by_id: int | None = None
    deleted_by: RecordsActor | None = None
    physical_barcode: PhysicalBarcode | None = None
    
    model_config=ConfigDict(from_attributes=True)

class DocumentUploadResponseSchema(BaseModel):
    id: int
    filename:str
    checksum:str
    status: str = "uploaded"
    version_id: Optional[int] = None



#update
class DocumentUpdateSchema(BaseModel):
    title: Optional[str] = None
    department_order: Optional[str] = None
    physical_shelf_location: Optional[str] = Field(default=None, max_length=255)
    physical_barcode: PhysicalBarcode | None = None
    document_status_id: Optional[int] = None
    document_category_id: Optional[int]=None
    clearance_level: Optional[ClearanceLevel] = None

    model_config = ConfigDict(from_attributes=True)


#delete part as a soft delete
class DocumentDeleteSchema(BaseModel):
    message:str
    id:int


#for retrieving the deleted document
class DocumentRetrieveSchema(BaseModel):
    is_deleted: bool
    updated_at: datetime
    

#list of categories
class CategorySchema(BaseModel):
    id: int
    name: str
    created_at: datetime
    
    model_config = ConfigDict(from_attributes=True)
    
    
    

#DASHBOARD RECENT ARCHIVED DIRECTIVES
class RecArcDirSchema(BaseModel):
    id: Optional[int] = None
    title: Optional[str] = None
    department_order: Optional[str] = None
    series_years: Optional[date] = None
    physical_shelf_location: Optional[str] = None
    category: Optional[DocumentCategorySchema] = None

    model_config = ConfigDict(from_attributes=True)


# class VerAiCiteSchema(BaseModel):