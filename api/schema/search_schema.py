from datetime import datetime, date
from typing import Literal, Annotated, Self
from pydantic import (
    BaseModel, ConfigDict, Field, StringConstraints, field_validator, model_validator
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


def _validate_query_length(query: str) -> str:
    if query and len(query.replace('"', "").strip()) < 2:
        raise ValueError("Search query must be at least 2 characters")
    return query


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

    @field_validator("query")
    @classmethod
    def validate_query(cls, query: str) -> str:
        return _validate_query_length(query)


class SearchCriteria(FacetRequest):
    mode:Literal["keyword"]="keyword"
    sort: SortMode="relevance"
    schema_version: Literal[1] = 1


class SearchFiltersRead(SearchFilters):
    model_config = ConfigDict(extra="ignore")


class SearchCriteriaRead(BaseModel):
    model_config = ConfigDict(extra="ignore")

    query: QueryText = ""
    filters: SearchFiltersRead = Field(default_factory=SearchFiltersRead)
    mode: Literal["keyword"] = "keyword"
    sort: SortMode = "relevance"
    schema_version: Literal[1] = 1


class SearchRequest(SearchCriteria):
    page_size: PageSize = 10
    offset: Offset = 0

class MatchesRequest(BaseModel):
    model_config=ConfigDict(extra="forbid")

    query: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=2, max_length=300)
    ]
    version_id: PositiveId
    page_size: PageSize = 10
    offset: Offset = 0

    @field_validator("query")
    @classmethod
    def validate_query(cls, query: str) -> str:
        return _validate_query_length(query)


class HighlightSpan(BaseModel):
    """Half-open UTF-16 offsets into the final excerpt, for JavaScript string slicing."""

    start: int = Field(ge=0)
    end: int = Field(gt=0)

    @model_validator(mode="after")
    def validate_range(self) -> Self:
        if self.end <= self.start:
            raise ValueError("Highlight end must be greater than its start")
        return self


class Passage(BaseModel):
    chunk_id: int
    section_title: str | None = None
    page_number: int | None = None
    excerpt: str
    highlights: list[HighlightSpan] = Field(default_factory=list)


class SearchTag(BaseModel):
    id: int
    name: str
    color_code: str | None
    confidence: float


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
    ingestion_stage: str
    created_at: datetime
    doc_type: str | None
    match_type: Literal["exact_reference", "metadata", "keyword", "browse"]
    match_count: int
    score: float
    matches: list[Passage]
    tags: list[SearchTag]
    is_scanned: bool = False
    ocr_score: float | None = None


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


class SavedSearchResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: SavedName
    criteria: SearchCriteriaRead
    created_at: datetime

