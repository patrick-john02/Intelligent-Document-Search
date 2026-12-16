from datetime import datetime, date
from typing import Literal, Annotated, Self
from pydantic import (
    BaseModel, ConfigDict, Field, StringConstraints, model_validator
)
from api.models.enums.docs import ClearanceLevel

QueryText=Annotated[str, StringConstraints(strip_whitespace=True, max_length=300)]
Label=Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)
]
SavedName=Annotated[
    str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)
]
PositiveId=Annotated[int, Field(gt=0)]
PageSize=Annotated[int, Field(ge=1, le=50)]
Offset=Annotated[int, Field(ge=0, le=10_000)]

FileType =Literal["pdf", "docx", "xlsx", "other"]
ProcessingStatus = Literal["indexed", "processing", "failed"]
SortMode = Literal["relevance", "newest" , "oldest", "title"]

class SearchFilters(BaseModel):
    model_config=ConfigDict(extra="forbid")

    category_id: PositiveId | None = None
    clearance: ClearanceLevel | None = None
    cabinet: Label | None = None
    file_type: FileType | None = None
    status: ProcessingStatus | None = None
    doc_type: Label | None = None
    tag_id: PositiveId | None = None
    from_date: date | None = None
    to_date: date | None = None

    @model_validator(mode="after")
    def validate_date_range(self)->Self:
        if self.from_date and self.to_date and self.from_date > self.to_date:
            raise ValueError("from_date must be on or before to_date")
        return self


class FacetRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    query: QueryText = ""
    filters: SearchFilters = Field(default_factory=SearchFilters)


class SearchCriteria(FacetRequest):
    mode:Literal["keyword"]="keyword"
    sort: SortMode="relevance"

class SearchRequest(SearchCriteria):
    page_size: PageSize = 10
    offset: Offset = 0

class MatchesRequest(BaseModel):
    model_config=ConfigDict(extra="forbid")

    query: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)
    ]
    version_id: PositiveId
    page_size: PageSize = 10
    offset: Offset = 0


class Passage(BaseModel):
    chunk_id: int
    section_title: str | None = None
    page_number: int | None = None
    excerpt: str


class SearchResult(BaseModel):
    document_id: int
    version_id: int
    version_number: int
    title: str
    order_no: str | None
    series_date: date
    category_id: int
    category: str
    clearance: ClearanceLevel
    cabinet: str
    shelf_location: str | None
    file_name: str
    file_extension: str
    file_size: int
    file_type: FileType
    status: ProcessingStatus
    doc_type: str | None
    match_type: Literal["exact_reference", "metadata", "keyword", "browse"]
    match_count: int
    matches: list[Passage]


class FacetOption(BaseModel):
    value: str
    label: str
    count: int

class FacetResponse(BaseModel):
    total: int
    facets: dict[str, list[FacetOption]]

class SearchResponse(FacetResponse):
    results: list[SearchResult]
    next_offset: int | None
    has_more: bool
    effective_mode: Literal["keyword"] = "keyword"

class MatchesResponse(BaseModel):
    matches: list[Passage]
    next_offset: int | None
    has_more: bool

class SavedSearchCreate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: SavedName
    criteria: SearchCriteria


class SavedSearchUpdate(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: SavedName | None = None
    criteria: SearchCriteria | None = None

    @model_validator(mode="after")
    def validate_changes(self) -> Self:
        changes = self.model_dump(exclude_unset=True)
        if not changes or any(value is None for value in changes.values()):
            raise ValueError("Supply a non-null name, criteria, or both")
        return self


class SavedSearchResponse(SavedSearchCreate):
    model_config = ConfigDict(from_attributes=True, extra="forbid")

    id: int
    created_at: datetime

