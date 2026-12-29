from datetime import datetime, timezone

from fastapi import APIRouter, Request
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert
from sqlalchemy.ext.asyncio import AsyncSession

from api.document_audit import add_document_event
from api.models.enums.docs import ClearanceLevel
from api.models.office_settings import OFFICE_SETTINGS_ID, OfficeSettings
from api.schema.office_settings_schema import (
    AiPipelineRuntime, OfficeBranding, OfficeSettingsPatch, OfficeSettingsResponse,
    RuntimeSettingsResponse, SessionRuntime,
)
from api.views.admin.admin_dashboard import ActiveUser, AdminUser, DbSession, MANILA
from core.configurations import app_settings, chat_model, embedding_model, supervisor_model, vision_model
from core.file_storage import ALLOWED_EXTENSIONS
from core.security import access_token_expires_min, idle_timeout_min
from rag.cloudflare_embedding import CloudflareWorkersAIEmbeddings
from rag.cloudflare_reranker import CloudflareReranker
from rag.reranker import reranker

router = APIRouter(prefix="/admin/settings", tags=["Office Settings"])
branding_router = APIRouter(prefix="/settings", tags=["Office Settings"])


@router.get("/runtime")
async def runtime_settings(_: AdminUser) -> RuntimeSettingsResponse:
    cloudflare_reranker = isinstance(reranker, CloudflareReranker)
    return RuntimeSettingsResponse(
        max_upload_bytes=app_settings.MAX_UPLOAD_BYTES,
        allowed_upload_extensions=sorted(ALLOWED_EXTENSIONS),
        reporting_timezone=MANILA.key,
        session=SessionRuntime(
            access_token_expires_minutes=access_token_expires_min,
            idle_timeout_minutes=idle_timeout_min,
        ),
        clearance_levels=list(ClearanceLevel),
        ai_pipeline=AiPipelineRuntime(
            chat_model=chat_model.model_name,
            supervisor_model=supervisor_model.model.removeprefix("models/"),
            vision_model=vision_model.model_name,
            embedding_provider="cloudflare" if isinstance(embedding_model, CloudflareWorkersAIEmbeddings) else "ollama",
            embedding_model=embedding_model.model,
            reranker_enabled=reranker.enabled if cloudflare_reranker else app_settings.RERANKER_ENABLED,
            reranker_provider="cloudflare" if cloudflare_reranker else "ollama",
            reranker_model=reranker.model if cloudflare_reranker else reranker.model_name,
            tools_source=app_settings.TOOLS_SOURCE,
            researcher_tools_source=app_settings.RESEARCHER_TOOLS_SOURCE or app_settings.TOOLS_SOURCE,
            doc_analysis_tools_source=app_settings.DOC_ANALYSIS_TOOLS_SOURCE or app_settings.TOOLS_SOURCE,
            duplicates_source=app_settings.DUPLICATES_SOURCE,
        ),
    )


async def _seed_profile(db: AsyncSession) -> None:
    await db.execute(
        insert(OfficeSettings).values(id=OFFICE_SETTINGS_ID).on_conflict_do_nothing(index_elements=[OfficeSettings.id])
    )


@router.get("")
async def get_office_settings(db: DbSession, _: AdminUser) -> OfficeSettingsResponse:
    record = await db.get(OfficeSettings, OFFICE_SETTINGS_ID)
    if record is not None:
        return OfficeSettingsResponse.from_record(record)

    await _seed_profile(db)
    record = (await db.scalars(select(OfficeSettings).where(OfficeSettings.id == OFFICE_SETTINGS_ID))).one()
    response = OfficeSettingsResponse.from_record(record)
    await db.commit()
    return response


@router.patch("")
async def update_office_settings(
    request: Request, payload: OfficeSettingsPatch, db: DbSession, user: AdminUser,
) -> OfficeSettingsResponse:
    query = select(OfficeSettings).where(OfficeSettings.id == OFFICE_SETTINGS_ID).with_for_update()
    record = await db.scalar(query)
    if record is None:
        await _seed_profile(db)
        record = (await db.scalars(query)).one()

    before = {}
    after = {}
    for field, value in payload.model_dump(mode="json", exclude_unset=True).items():
        current = getattr(record, field)
        if current != value:
            before[field] = current
            after[field] = value
            setattr(record, field, value)

    if after:
        record.updated_at = datetime.now(timezone.utc)
        record.updated_by_id = user.id
        add_document_event(db, request, user, "office_settings_update", details={"before": before, "after": after})

    response = OfficeSettingsResponse.from_record(record)
    await db.commit()
    return response


@branding_router.get("/branding")
async def get_office_branding(db: DbSession, _: ActiveUser) -> OfficeBranding:
    record = await db.get(OfficeSettings, OFFICE_SETTINGS_ID)
    return OfficeBranding.model_validate(record) if record is not None else OfficeBranding()
