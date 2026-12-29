from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, Enum, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from api.models.base import Base
from api.models.enums.docs import ClearanceLevel

OFFICE_SETTINGS_ID = 1
DEFAULT_BRAND_TITLE = "Intelligent Document Search"
DEFAULT_INTAKE_CLEARANCE = ClearanceLevel.PUBLIC


class OfficeSettings(Base):
    __tablename__ = "office_settings"
    __table_args__ = (
        CheckConstraint("id = 1", name="ck_office_settings_singleton"),
        CheckConstraint(
            "date_format IN ('YYYY-MM-DD', 'MM/DD/YYYY', 'DD/MM/YYYY')",
            name="ck_office_settings_date_format",
        ),
        CheckConstraint("fiscal_year_start_month BETWEEN 1 AND 12", name="ck_office_settings_fiscal_month"),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=False)
    organization_name: Mapped[str] = mapped_column(String(255), server_default="")
    department_code: Mapped[str] = mapped_column(String(64), server_default="")
    system_brand_title: Mapped[str] = mapped_column(String(120), server_default=DEFAULT_BRAND_TITLE)
    default_intake_clearance: Mapped[ClearanceLevel] = mapped_column(
        Enum(ClearanceLevel, name="document_enum", values_callable=lambda levels: [level.value for level in levels]),
        server_default=DEFAULT_INTAKE_CLEARANCE.value,
    )
    date_format: Mapped[str] = mapped_column(String(10), server_default="YYYY-MM-DD")
    fiscal_year_start_month: Mapped[int] = mapped_column(Integer, server_default="1")
    updated_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    updated_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
