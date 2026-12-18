from datetime import datetime

from sqlalchemy import DateTime, ForeignKey, Index, String, UniqueConstraint, func
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column

from api.models.base import Base

SAVED_SEARCH_NAME_CONSTRAINT = "uq_saved_search_user_name"


class SavedSearch(Base):
    __tablename__="saved_search"
    __table_args__ = (
        Index("ix_saved_search_user_id_id", "user_id", "id"),
        UniqueConstraint("user_id", "name", name=SAVED_SEARCH_NAME_CONSTRAINT),
    )

    id:Mapped[int]=mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    name: Mapped[str] = mapped_column(String(100))
    criteria: Mapped[dict[str, object]] = mapped_column(JSONB)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
