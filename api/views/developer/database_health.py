import asyncio
import logging
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.ext.asyncio import AsyncEngine, AsyncSession

from api.document_audit import record_denial
from api.models.users import Users
from api.schema.database_health_schema import DatabaseHealthResponse
from core.database import engine
from core.database_health import PROBE_TIMEOUT, database_health
from core.dependencies import get_db
from core.security import get_current_active_user

router = APIRouter(prefix="/developer/database", tags=["Database Health"])
logger = logging.getLogger(__name__)


def get_diagnostics_engine() -> AsyncEngine:
    return engine


async def _require_super_admin(
    request: Request,
    current_user: Annotated[Users, Depends(get_current_active_user)],
    db: Annotated[AsyncSession, Depends(get_db)],
) -> None:
    if current_user.is_superuser is True:
        return
    try:
        async with asyncio.timeout(PROBE_TIMEOUT):
            await record_denial(db, request, current_user, "database_health")
    except (SQLAlchemyError, TimeoutError, OSError) as exc:
        logger.warning("Could not audit database health denial (%s)", type(exc).__name__)
    raise HTTPException(status_code=403, detail="Super Admin privileges are required")


@router.get("/health", dependencies=[Depends(_require_super_admin)])
async def get_database_health(
    response: Response,
    diagnostics_engine: Annotated[AsyncEngine, Depends(get_diagnostics_engine)],
) -> DatabaseHealthResponse:
    response.headers["Cache-Control"] = "no-store"
    return await database_health(diagnostics_engine)
