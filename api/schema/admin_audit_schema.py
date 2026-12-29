from datetime import datetime
from typing import Any, Generic, Literal, Self, TypeVar

from pydantic import AwareDatetime, BaseModel, Field, model_validator

from api.models.enums.docs import ClearanceLevel, ProposalStatus
from api.schema.document_schema import RecordsActor


class AuditDateRange(BaseModel):
    from_date: AwareDatetime | None = None
    to_date: AwareDatetime | None = None

    @model_validator(mode="after")
    def validate_range(self) -> Self:
        if self.from_date and self.to_date and self.from_date >= self.to_date:
            raise ValueError("from_date must precede to_date")
        return self


class AuditPageParams(AuditDateRange):
    page: int = Field(default=1, ge=1, le=10_000)
    page_size: int = Field(default=50, ge=1, le=100)

    @property
    def offset(self) -> int:
        return (self.page - 1) * self.page_size


T = TypeVar("T")


class AuditPage(BaseModel, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int


class IngestionFilters(AuditPageParams):
    clearance_level: ClearanceLevel | None = None
    processing_status: Literal["queued", "processing", "indexed", "failed", "unknown"] | None = None
    office: str | None = Field(default=None, min_length=1, max_length=255)


class DecisionFilters(AuditPageParams):
    status: ProposalStatus | None = None
    clearance_level: ClearanceLevel | None = None
    office: str | None = Field(default=None, min_length=1, max_length=255)


class EventFilters(AuditDateRange):
    search: str | None = Field(default=None, min_length=1, max_length=255)
    action: str | None = Field(default=None, min_length=1, max_length=255)
    access_granted: bool | None = None
    user_id: int | None = Field(default=None, gt=0, le=2_147_483_647)
    document_id: int | None = Field(default=None, gt=0, le=2_147_483_647)
    clearance_level: ClearanceLevel | None = None


class EventPageFilters(EventFilters, AuditPageParams):
    pass


class ExportFilters(EventFilters):
    format: Literal["csv", "json"] = "csv"


class AuditActor(RecordsActor):
    full_name: str


class AuditLogEntry(BaseModel):
    id: int
    action: str
    access_granted: bool
    actor: AuditActor
    document_id: int | None
    document_title: str | None
    document_version_id: int | None
    clearance_level: ClearanceLevel | None
    query_text: str | None
    ip_address: str | None
    user_agent: str | None
    details: dict[str, Any] | None
    created_at: datetime
