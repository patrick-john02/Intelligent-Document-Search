from datetime import datetime
from typing import Annotated, Literal

from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints

from api.models.enums.docs import ClearanceLevel


class LocatorDocument(BaseModel):
    id: int
    title: str
    department_order: str
    physical_shelf_location: str
    physical_barcode: str | None
    clearance_level: ClearanceLevel
    custody_status: Literal["on_shelf", "checked_out"]
    custody_holder: str | None


class CheckoutRequest(BaseModel):
    holder_name: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)]
    holder_office: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=255)] | None = None
    due_at: AwareDatetime | None = None
    notes: str | None = Field(default=None, max_length=2000)


class CustodyRecord(BaseModel):
    id: int
    document_id: int
    holder_name: str
    holder_office: str | None
    checked_out_by_id: int
    checked_out_at: datetime
    due_at: datetime | None
    returned_by_id: int | None
    returned_at: datetime | None
    notes: str | None

    model_config = ConfigDict(from_attributes=True)
