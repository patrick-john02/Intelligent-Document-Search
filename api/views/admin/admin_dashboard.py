from datetime import datetime, timezone, tzinfo
from typing import Annotated
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import Date, DateTime, Select, and_, case, func, or_, select, tuple_
from sqlalchemy.ext.asyncio import AsyncSession

from api.models.conversations import ChatMessages, ChatMessageSources
from api.models.document import (
    ArchiveProposal,
    DocumentCategory,
    DocumentClassifications,
    DocumentModel,
    DocumentVersion,
)
from api.models.enums.docs import (
    ClassificationStatus,
    PROCESSING_STAGES,
    ProposalStatus,
)
from api.models.users import Users
from api.schema.admin_dashboard_schema import (
    ActivityBucket,
    ActivityTrend,
    AdminDashboardSummary,
    AdminInsights,
    CategoryDistributionItem,
    CategoryInsight,
    ClassificationQuality,
    CountChange,
    OfficeActivity,
    PeriodComparison,
    RecentIngestion,
    ReportingPeriod,
    ReviewSummary,
)
from core.dependencies import get_db
from core.security import get_current_active_user, get_user_permissions
from tools.access.permissions import (
    archive_review_document_filters,
    is_records_admin, readable_documents_filter,
)


router = APIRouter(prefix="/admin/dashboard", tags=["Admin Dashboard"])
app = router

MANILA = ZoneInfo("Asia/Manila")
MIN_INSIGHT_REPLIES = 5
MIN_INSIGHT_CHANGE = 25.0

DbSession = Annotated[AsyncSession, Depends(get_db)]
ActiveUser = Annotated[Users, Depends(get_current_active_user)]


def _require_admin(current_user: ActiveUser) -> Users:
    if not is_records_admin(current_user):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are not authorized to access this!",
        )
    return current_user


AdminUser = Annotated[Users, Depends(_require_admin)]


def _reporting_now() -> datetime:
    return datetime.now(MANILA)


def _month_start(value: datetime, offset: int = 0) -> datetime:
    year, month_index = divmod(value.year * 12 + value.month - 1 + offset, 12)
    return datetime(year, month_index + 1, 1, tzinfo=MANILA)


def _comparison_periods(now: datetime) -> PeriodComparison:
    this_month = _month_start(now)
    last_month = _month_start(now, -1)
    previous_end = min(last_month + (now - this_month), this_month)
    return PeriodComparison(
        current_period=ReportingPeriod(start=this_month, end=now),
        previous_period=ReportingPeriod(start=last_month, end=previous_end),
    )


def _stored_time(value: datetime, source_timezone: tzinfo) -> datetime:
    return value.astimezone(source_timezone).replace(tzinfo=None)


def _period_condition(column, period: ReportingPeriod, source_timezone: tzinfo):
    return and_(
        column >= _stored_time(period.start, source_timezone),
        column < _stored_time(period.end, source_timezone),
    )


def _period_counts(entity_id, timestamp, periods: PeriodComparison, source_timezone: tzinfo):
    return (
        func.count(entity_id.distinct()).filter(
            _period_condition(timestamp, periods.current_period, source_timezone)
        ),
        func.count(entity_id.distinct()).filter(
            _period_condition(timestamp, periods.previous_period, source_timezone)
        ),
    )


def _change(current: int, previous: int) -> CountChange:
    return CountChange(
        current=current,
        previous=previous,
        change_percent=round((current - previous) * 100 / previous, 2) if previous else None,
    )


def _cited_replies(query: Select, user: Users) -> Select:
    return (
        query.select_from(ChatMessages)
        .join(ChatMessageSources, ChatMessageSources.message_id == ChatMessages.id)
        .join(DocumentVersion, DocumentVersion.id == ChatMessageSources.document_version_id)
        .join(DocumentModel, DocumentModel.id == DocumentVersion.document_id)
        .where(ChatMessages.sender_type == "assistant", readable_documents_filter(user))
    )


@router.get("")
async def admin_dashboard(db: DbSession, user: AdminUser) -> AdminDashboardSummary:
    periods = _comparison_periods(_reporting_now())
    visible = readable_documents_filter(user)
    current_indexed = DocumentModel.versions.any(
        and_(DocumentVersion.is_current.is_(True), DocumentVersion.status == "indexed")
    )
    indexed, current_docs, previous_docs = (
        await db.execute(
            select(
                func.count(DocumentModel.id).filter(current_indexed),
                *_period_counts(DocumentModel.id, DocumentModel.created_at, periods, MANILA),
            ).where(visible)
        )
    ).one()
    active_personnel = await db.scalar(
        select(func.count(Users.id)).where(Users.is_active.is_(True))
    )
    current_ai, previous_ai = (
        await db.execute(
            select(
                *_period_counts(ChatMessages.id, ChatMessages.created_at, periods, timezone.utc)
            ).where(
                ChatMessages.sender_type == "user",
                ChatMessages.created_at >= _stored_time(periods.previous_period.start, timezone.utc),
                ChatMessages.created_at < _stored_time(periods.current_period.end, timezone.utc),
            )
        )
    ).one()
    return AdminDashboardSummary(
        total_digitalized=indexed,
        active_personnel=active_personnel,
        monthly_ai_queries=current_ai,
        periods=periods,
        document_records_created=_change(current_docs, previous_docs),
        ai_inquiries=_change(current_ai, previous_ai),
    )


def _month_bucket(timestamp):
    return func.date(func.date_trunc("month", timestamp), type_=Date)


@router.get("/activity-trend")
async def activity_trend(
    db: DbSession,
    user: AdminUser,
    months: Annotated[int, Query(ge=1, le=24)] = 7,
) -> ActivityTrend:
    now = _reporting_now()
    period = ReportingPeriod(start=_month_start(now, 1 - months), end=now)
    document_month = _month_bucket(DocumentModel.created_at)
    chat_month = _month_bucket(
        func.timezone(MANILA.key, func.timezone("UTC", ChatMessages.created_at))
    )
    chat_window = _period_condition(ChatMessages.created_at, period, timezone.utc)

    documents = dict(
        (await db.execute(
            select(document_month, func.count(DocumentModel.id))
            .where(
                readable_documents_filter(user),
                _period_condition(DocumentModel.created_at, period, MANILA),
            )
            .group_by(document_month)
        )).tuples().all()
    )
    inquiries = dict(
        (await db.execute(
            select(chat_month, func.count(ChatMessages.id))
            .where(ChatMessages.sender_type == "user", chat_window)
            .group_by(chat_month)
        )).tuples().all()
    )
    cited = dict(
        (await db.execute(
            _cited_replies(select(chat_month, func.count(ChatMessages.id.distinct())), user)
            .where(chat_window)
            .group_by(chat_month)
        )).tuples().all()
    )

    starts = (_month_start(now, offset).date() for offset in range(1 - months, 1))
    return ActivityTrend(
        timezone=MANILA.key,
        as_of=now,
        buckets=[
            ActivityBucket(
                month_start=start,
                document_records_created=documents.get(start, 0),
                ai_inquiries=inquiries.get(start, 0),
                cited_replies=cited.get(start, 0),
            )
            for start in starts
        ],
    )


@router.get("/category-distribution")
async def category_distribution(db: DbSession, user: AdminUser) -> list[CategoryDistributionItem]:
    total = func.count(DocumentModel.id)
    rows = await db.execute(
        select(
            DocumentCategory.id.label("category_id"),
            DocumentCategory.name.label("label"),
            total.label("count"),
        )
        .select_from(DocumentModel)
        .join(DocumentCategory, DocumentCategory.id == DocumentModel.document_category_id)
        .where(readable_documents_filter(user))
        .group_by(DocumentCategory.id, DocumentCategory.name)
        .order_by(total.desc(), DocumentCategory.id)
    )
    return [CategoryDistributionItem.model_validate(row) for row in rows.mappings()]


def _latest_proposal_status():
    return (
        select(ArchiveProposal.status)
        .where(
            ArchiveProposal.document_version_id == DocumentVersion.id,
            ArchiveProposal.status != ProposalStatus.SUPERSEDED.value,
        )
        .order_by(ArchiveProposal.created_at.desc(), ArchiveProposal.id.desc())
        .limit(1)
        .correlate(DocumentVersion)
        .scalar_subquery()
    )


@router.get("/review-summary")
async def review_summary(db: DbSession, user: AdminUser) -> ReviewSummary:
    review_scope = [
        readable_documents_filter(user),
        *archive_review_document_filters(user, get_user_permissions(user)),
    ]
    pending = DocumentVersion.archive_proposal.any(
        ArchiveProposal.status == ProposalStatus.PENDING.value
    )
    failed = _latest_proposal_status() == ProposalStatus.FAILED.value
    classification = DocumentVersion.classification_status.in_(
        [ClassificationStatus.NEEDS_REVIEW.value, ClassificationStatus.UNKNOWN.value]
    )
    text_review = and_(
        DocumentVersion.needs_text_review.is_(True), DocumentVersion.text_verified.is_(False)
    )
    total = func.count(DocumentModel.id.distinct())
    row = (await db.execute(
        select(
            total.filter(pending).label("pending_archive_review"),
            total.filter(failed).label("failed_archiving"),
            total.filter(classification).label("classification_review"),
            total.filter(text_review).label("text_review"),
            total.filter(or_(pending, failed, classification, text_review)).label(
                "total_needing_attention"
            ),
        )
        .select_from(DocumentVersion)
        .join(DocumentModel, DocumentModel.id == DocumentVersion.document_id)
        .where(DocumentVersion.is_current.is_(True), *review_scope)
    )).mappings().one()
    return ReviewSummary.model_validate(row)


def ingestion_query(user: Users) -> Select:
    # Version 1 was created alongside the document. Later legacy uploads have
    # no reliable timestamp and sort after dated uploads.
    initial_upload = func.timezone(MANILA.key, DocumentModel.created_at, type_=DateTime(timezone=True))
    upload_time = func.coalesce(
        DocumentVersion.uploaded_at,
        case((DocumentVersion.version_number == 1, initial_upload)),
    )
    raw_status = DocumentVersion.status
    processing_status = case(
        (raw_status == "uploaded", "queued"),
        (raw_status.in_(sorted(PROCESSING_STAGES)), "processing"),
        (raw_status == "indexed", "indexed"),
        (or_(raw_status == "failed", raw_status.startswith("failed:")), "failed"),
        else_="unknown",
    )
    return (
        select(
            DocumentModel.id.label("document_id"),
            DocumentVersion.id.label("version_id"),
            DocumentModel.title,
            DocumentModel.department_order.label("reference_number"),
            DocumentCategory.name.label("category"),
            DocumentVersion.doc_type.label("document_type"),
            DocumentModel.clearance_level,
            processing_status.label("processing_status"),
            _latest_proposal_status().label("archive_review_status"),
            func.nullif(func.trim(Users.office), "").label("uploader_office"),
            upload_time.label("uploaded_at"),
            case(
                (DocumentVersion.uploaded_at.is_not(None), "version_upload"),
                (DocumentVersion.version_number == 1, "document_created"),
            ).label("upload_time_source"),
        )
        .select_from(DocumentVersion)
        .join(DocumentModel, DocumentModel.id == DocumentVersion.document_id)
        .join(DocumentCategory, DocumentCategory.id == DocumentModel.document_category_id)
        .join(Users, Users.id == DocumentVersion.uploaded_by_id)
        .where(readable_documents_filter(user))
    )


@router.get("/recent-ingestions")
async def recent_ingestions(
    db: DbSession,
    user: AdminUser,
    limit: Annotated[int, Query(ge=1, le=100)] = 10,
) -> list[RecentIngestion]:
    rows = ingestion_query(user).subquery()
    result = await db.execute(
        select(rows).order_by(rows.c.uploaded_at.desc().nulls_last(), rows.c.version_id.desc()).limit(limit)
    )
    return [RecentIngestion.model_validate(row) for row in result.mappings()]


@router.get("/classification-quality")
async def classification_quality(db: DbSession, user: AdminUser) -> ClassificationQuality:
    labels = DocumentClassifications
    reviews = (
        select(
            labels.id,
            labels.document_version_id,
            labels.label,
            labels.created_at,
            func.row_number().over(
                partition_by=labels.document_version_id,
                order_by=(labels.created_at.desc(), labels.id.desc()),
            ).label("review_number"),
        )
        .join(DocumentVersion, DocumentVersion.id == labels.document_version_id)
        .join(DocumentModel, DocumentModel.id == DocumentVersion.document_id)
        .where(
            labels.source == "human",
            labels.status == ClassificationStatus.VERIFIED.value,
            readable_documents_filter(user),
        )
        .subquery()
    )
    prior_prediction = (
        select(labels.label)
        .where(
            labels.document_version_id == reviews.c.document_version_id,
            labels.source == "ensemble",
            tuple_(labels.created_at, labels.id) < tuple_(reviews.c.created_at, reviews.c.id),
        )
        .order_by(labels.created_at.desc(), labels.id.desc())
        .limit(1)
        .correlate(reviews)
        .scalar_subquery()
    )
    pairs = (
        select(reviews.c.label, prior_prediction.label("prediction"))
        .where(reviews.c.review_number == 1)
        .subquery()
    )
    reviewed, compared, matches = (await db.execute(
        select(
            func.count(),
            func.count(pairs.c.prediction),
            func.count().filter(pairs.c.label == pairs.c.prediction),
        ).select_from(pairs)
    )).one()
    return ClassificationQuality(
        reviewed_versions=reviewed,
        compared_versions=compared,
        matches=matches,
        agreement_percent=round(matches * 100 / compared, 2) if compared else None,
    )


@router.get("/office-activity")
async def office_activity(db: DbSession, user: AdminUser) -> list[OfficeActivity]:
    office = func.nullif(func.trim(Users.office), "")
    personnel = dict((await db.execute(
        select(office, func.count(Users.id))
        .where(Users.is_active.is_(True))
        .group_by(office)
    )).tuples().all())
    uploads = dict((await db.execute(
        select(office, func.count(DocumentVersion.id))
        .select_from(DocumentVersion)
        .join(Users, Users.id == DocumentVersion.uploaded_by_id)
        .join(DocumentModel, DocumentModel.id == DocumentVersion.document_id)
        .where(readable_documents_filter(user))
        .group_by(office)
    )).tuples().all())

    offices = personnel.keys() | uploads.keys()
    return [
        OfficeActivity(
            office=name,
            active_personnel=personnel.get(name, 0),
            uploaded_versions=uploads.get(name, 0),
        )
        for name in sorted(offices, key=lambda value: (value is None, value or ""))
    ]


@router.get("/insights")
async def insights(
    db: DbSession,
    user: AdminUser,
    limit: Annotated[int, Query(ge=1, le=20)] = 5,
) -> AdminInsights:
    periods = _comparison_periods(_reporting_now())
    current, previous = _period_counts(
        ChatMessages.id, ChatMessages.created_at, periods, timezone.utc
    )
    previous_start = _stored_time(periods.previous_period.start, timezone.utc)
    end = _stored_time(periods.current_period.end, timezone.utc)
    query = (
        _cited_replies(select(DocumentCategory.id, DocumentCategory.name, current, previous), user)
        .join(DocumentCategory, DocumentCategory.id == DocumentModel.document_category_id)
        .where(ChatMessages.created_at >= previous_start, ChatMessages.created_at < end)
        .group_by(DocumentCategory.id, DocumentCategory.name)
        .having(
            current >= MIN_INSIGHT_REPLIES,
            previous >= MIN_INSIGHT_REPLIES,
            current * 100 >= previous * (100 + MIN_INSIGHT_CHANGE),
        )
        .order_by((current - previous).desc(), DocumentCategory.id)
        .limit(limit)
    )
    rows = (await db.execute(query)).all()
    return AdminInsights(
        periods=periods,
        minimum_replies_per_period=MIN_INSIGHT_REPLIES,
        minimum_change_percent=MIN_INSIGHT_CHANGE,
        insights=[
            CategoryInsight(
                category_id=category_id,
                category=category,
                cited_replies=_change(current_count, previous_count),
            )
            for category_id, category, current_count, previous_count in rows
        ],
    )

