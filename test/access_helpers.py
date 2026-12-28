from contextlib import asynccontextmanager

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from api.models.users import SystemRole, Users
from core.dependencies import SessionLocal
from tools.access.permissions import current_access_principal, current_allowed_clearance, principal_for


@asynccontextmanager
async def as_test_user(user_id: int):
    """Run a manual test with the configured database user's current access."""
    async with SessionLocal() as session:
        user = await session.scalar(
            select(Users)
            .where(Users.id == user_id, Users.is_active.is_(True))
            .options(selectinload(Users.system_role).selectinload(SystemRole.role_permissions))
        )
        if user is None:
            raise ValueError("An active test user is required")
        principal = principal_for(user)

    access_token = current_access_principal.set(principal)
    levels_token = current_allowed_clearance.set(list(principal.levels))
    try:
        yield principal
    finally:
        current_allowed_clearance.reset(levels_token)
        current_access_principal.reset(access_token)
