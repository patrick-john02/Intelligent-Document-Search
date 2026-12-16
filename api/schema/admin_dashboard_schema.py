from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel

from api.models.enums.docs import ClearanceLevel, ProposalStatus, UploadStatus


class ReportingPeriod(BaseModel):
    start: datetime
    end: datetime


class PeriodComparison(BaseModel):
    current_period: ReportingPeriod
    previous_period: ReportingPeriod


class CountChange(BaseModel):
    current: int
    previous: int
    change_percent: float | None


class AdminDashboardSummary(BaseModel):
    total_digitalized: int
    active_personnel: int
    monthly_ai_queries: int
    periods: PeriodComparison
    document_records_created: CountChange
    ai_inquiries: CountChange


class ActivityBucket(BaseModel):
    month_start: date
    document_records_created: int = 0
    ai_inquiries: int = 0
    cited_replies: int = 0


class ActivityTrend(BaseModel):
    timezone: str
    as_of: datetime
    buckets: list[ActivityBucket]


class CategoryDistributionItem(BaseModel):
    category_id: int
    label: str
    count: int


class ReviewSummary(BaseModel):
    pending_archive_review: int
    failed_archiving: int
    classification_review: int
    text_review: int
    total_needing_attention: int


class RecentIngestion(BaseModel):
    document_id: int
    version_id: int
    title: str
    reference_number: str
    category: str
    document_type: str | None
    clearance_level: ClearanceLevel
    processing_status: UploadStatus
    archive_review_status: ProposalStatus | None
    uploader_office: str | None
    uploaded_at: datetime | None
    upload_time_source: Literal["version_upload", "document_created"] | None


class ClassificationQuality(BaseModel):
    reviewed_versions: int
    compared_versions: int
    matches: int
    agreement_percent: float | None


class OfficeActivity(BaseModel):
    office: str | None
    active_personnel: int = 0
    uploaded_versions: int = 0


class CategoryInsight(BaseModel):
    category_id: int
    category: str
    cited_replies: CountChange


class AdminInsights(BaseModel):
    periods: PeriodComparison
    minimum_replies_per_period: int
    minimum_change_percent: float
    insights: list[CategoryInsight]
