from datetime import date, datetime, timedelta
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, StringConstraints

from api.models.enums.docs import ClearanceLevel
from api.models.office_settings import DEFAULT_BRAND_TITLE, DEFAULT_INTAKE_CLEARANCE, OfficeSettings
from api.schema.document_schema import MANILA

DateFormat = Literal["YYYY-MM-DD", "MM/DD/YYYY", "DD/MM/YYYY"]
ModelProvider = Literal["ollama", "cloudflare"]
ToolSource = Literal["local", "mcp"]
_DATE_PATTERNS: dict[DateFormat, str] = {
    "YYYY-MM-DD": "%Y-%m-%d",
    "MM/DD/YYYY": "%m/%d/%Y",
    "DD/MM/YYYY": "%d/%m/%Y",
}


class OfficeBranding(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    organization_name: Annotated[str, StringConstraints(strip_whitespace=True, max_length=255, pattern=r"^[^\x00]*$")] = ""
    system_brand_title: Annotated[
        str, StringConstraints(strip_whitespace=True, min_length=1, max_length=120, pattern=r"^[^\x00]*$"),
    ] = DEFAULT_BRAND_TITLE
    date_format: DateFormat = "YYYY-MM-DD"


class OfficeSettingsPatch(OfficeBranding):
    model_config = ConfigDict(extra="forbid")

    department_code: Annotated[str, StringConstraints(strip_whitespace=True, max_length=64, pattern=r"^[^\x00]*$")] = ""
    default_intake_clearance: ClearanceLevel = DEFAULT_INTAKE_CLEARANCE
    fiscal_year_start_month: int = Field(default=1, ge=1, le=12, strict=True)


class OfficeFiscalYear(BaseModel):
    start_date: date
    end_date: date
    start_label: str
    end_label: str


def fiscal_year_for(today: date, start_month: int, date_format: DateFormat) -> OfficeFiscalYear:
    year = today.year - (today.month < start_month)
    start = date(year, start_month, 1)
    end = date(year + 1, start_month, 1) - timedelta(days=1)
    pattern = _DATE_PATTERNS[date_format]
    return OfficeFiscalYear(
        start_date=start, end_date=end, start_label=start.strftime(pattern), end_label=end.strftime(pattern),
    )


class OfficeSettingsResponse(OfficeSettingsPatch):
    updated_at: datetime | None
    updated_by_id: int | None
    fiscal_year: OfficeFiscalYear

    @classmethod
    def from_record(cls, record: OfficeSettings) -> "OfficeSettingsResponse":
        profile = OfficeSettingsPatch.model_validate(record)
        return cls(
            **profile.model_dump(),
            updated_at=record.updated_at,
            updated_by_id=record.updated_by_id,
            fiscal_year=fiscal_year_for(
                datetime.now(MANILA).date(), profile.fiscal_year_start_month, profile.date_format,
            ),
        )


class SessionRuntime(BaseModel):
    access_token_expires_minutes: int
    idle_timeout_minutes: int


class AiPipelineRuntime(BaseModel):
    chat_model: str
    supervisor_model: str
    vision_model: str
    embedding_provider: ModelProvider
    embedding_model: str
    reranker_enabled: bool
    reranker_provider: ModelProvider
    reranker_model: str
    tools_source: ToolSource
    researcher_tools_source: ToolSource
    doc_analysis_tools_source: ToolSource
    duplicates_source: ToolSource


class RuntimeSettingsResponse(BaseModel):
    max_upload_bytes: int
    allowed_upload_extensions: list[str]
    reporting_timezone: str
    session: SessionRuntime
    clearance_levels: list[ClearanceLevel]
    ai_pipeline: AiPipelineRuntime
