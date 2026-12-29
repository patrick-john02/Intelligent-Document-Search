from sqlalchemy.orm import Mapped, mapped_column, DeclarativeBase, relationship
from sqlalchemy import (
    String, Integer, DateTime, Date, Boolean, ForeignKey, BigInteger, Text, 
    JSON, Float, Computed, UniqueConstraint, Index, text, true, false, func
)
from sqlalchemy.dialects.postgresql import TSVECTOR
from typing import List, TYPE_CHECKING, Any
from datetime import datetime, date
from sqlalchemy import Enum as DocumentsEnum
from enum import Enum
import uuid


if TYPE_CHECKING:
    from api.models.users import Users
    from api.models.conversations import ChatMessageSources

from api.models.enums.docs import JobStatus, ClearanceLevel, ProposalStatus
from api.models.base import Base

class DocumentStatus(Base):
    __tablename__ = "document_status"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(255))

    documents: Mapped[list["DocumentModel"]] = relationship(back_populates="status")


class DocumentModel(Base):
    __tablename__= "documents"
    __table_args__ = (UniqueConstraint("physical_barcode", name="uq_documents_physical_barcode"),)
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    title: Mapped[str] = mapped_column(String(255))
    department_order: Mapped[str] = mapped_column(String(255))
    series_years: Mapped[date] = mapped_column(Date)
    physical_shelf_location: Mapped[str] = mapped_column(String(255))
    physical_barcode: Mapped[str | None] = mapped_column(String(100))
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    deleted_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", name="fk_documents_deleted_by"))
    deleted_by: Mapped["Users | None"] = relationship(foreign_keys=[deleted_by_id], lazy="selectin")
    

    versions: Mapped[list["DocumentVersion"]] = relationship(back_populates="document", lazy="selectin")

    document_status_id: Mapped[int | None] = mapped_column(ForeignKey("document_status.id"))
    status: Mapped["DocumentStatus"] = relationship(back_populates="documents", lazy="selectin")

    
    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False)

    document_category_id: Mapped[int] = mapped_column(ForeignKey("document_category.id"))
    category: Mapped["DocumentCategory"] = relationship(back_populates="documents", lazy="selectin")
    document_tag_assignments: Mapped[list["DocumentTagAssignments"]] = relationship(back_populates="document", lazy="selectin")


    created_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    created_by: Mapped["Users"] = relationship(back_populates="created_documents", foreign_keys=[created_by_id], lazy="selectin")
    
    audit_logs: Mapped[list["DocumentAuditLogs"]] = relationship(back_populates="document")

    clearance_level: Mapped[ClearanceLevel] = mapped_column(
        DocumentsEnum(
            ClearanceLevel,
            name="document_enum",
            values_callable=lambda items: [item.value for item in items]
        ),
        default = ClearanceLevel.PUBLIC,
        nullable=False
    )

    

    created_at: Mapped[datetime] = mapped_column(DateTime)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime) 

class DocumentVersion(Base):
    __tablename__ = "document_version"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    storage_path: Mapped[str] = mapped_column(String(500))
    file_name: Mapped[str] = mapped_column(String(255))
    file_extension: Mapped[str] = mapped_column(String(255))
    mime_type: Mapped[str] = mapped_column(String(255))
    file_size: Mapped[int] = mapped_column(BigInteger)
    checksum: Mapped[str] = mapped_column(String(64), index=True)
    version_number: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(255))
    uploaded_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )


    is_current: Mapped[bool] = mapped_column(Boolean, default=True)

    ocr_accuracy_score: Mapped[float | None] = mapped_column(Float, nullable=True, default=None)
    is_scanned_pdf: Mapped[bool | None] = mapped_column(Boolean, nullable=True, default=None)

    doc_type: Mapped[str | None] = mapped_column(String(100), nullable=True, index=True)
    classification_status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    classification_confidence: Mapped[float | None] = mapped_column(Float, nullable=True)

    document_id: Mapped[int] = mapped_column(ForeignKey("documents.id"), index=True)
    document: Mapped["DocumentModel"] = relationship(back_populates="versions")

    uploaded_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    uploaded_by: Mapped["Users"] = relationship(back_populates="uploaded_versions", lazy="selectin")

    chunks: Mapped[list["DocumentChunks"]] = relationship(back_populates="document_version")
    parent_chunks: Mapped[list["DocumentParentChunks"]] = relationship(back_populates="document_version")
    cms_sources: Mapped[list["ChatMessageSources"]] = relationship(back_populates="document_version")

    extraction: Mapped["DocumentExtractions | None"] = relationship(back_populates="document_version", uselist=False)
    archive_proposal: Mapped[list["ArchiveProposal"]] = relationship(back_populates="document_version")

    #human verification of extacted text
    needs_text_review: Mapped[bool] = mapped_column(
        Boolean, default=False, server_default=false(), index=True
    )
    text_review_reasons: Mapped[list[str]] = mapped_column(
        JSON, default=list, server_default=text("'[]'")
    )
    text_verified: Mapped[bool]=mapped_column(
        Boolean, default=False, server_default=false()
    )

#Alon Archiving agent proposed archive metadata for one document version.
#purpose: alon never edits a document directly. He writes a proposal here, and a human accpets, edits or rejects it (human-in-the-loop).

class ArchiveProposal(Base):
    __tablename__ = "archive_proposals"
    __table_args__ = (
        #at most ONE pending proposal per version; a rerun supersedes the old one
        Index(
            "uq_archive_proposals_one_pending",
            "document_version_id",
            unique=True,
            postgresql_where=text("status = 'pending'"),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    document_version_id: Mapped[int] = mapped_column(
        ForeignKey("document_version.id", ondelete="CASCADE"), index=True
    )
    document_version: Mapped["DocumentVersion"] = relationship(back_populates="archive_proposal")
    status: Mapped[str] = mapped_column(
        String(20), default=ProposalStatus.PENDING.value,
        server_default=ProposalStatus.PENDING.value, index=True
    )


    #alons structured output (title, doc type + reason, year, key fields,
    #suggested shelf location, duplicate warning, summary, issues). NULL if the run failed.
    proposal: Mapped[dict[str, Any]  | None] = mapped_column(JSON, nullable=True)
    final_values: Mapped[dict[str, Any] | None] = mapped_column(JSON, nullable=True)
    needs_human_review: Mapped[bool] = mapped_column(Boolean, default=True, server_default=true())
    model_name: Mapped[str | None] = mapped_column(String(100),nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)

    #link to the run log (timing, model, errors) in the existing agent_executions table
    agent_execution_id: Mapped[int | None] = mapped_column(
        ForeignKey("agent_executions.id", ondelete="SET NULL"), nullable=True
    )

    #review decision
    reviewed_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    reviewed_by: Mapped["Users | None"] = relationship(foreign_keys=[reviewed_by_id], lazy="selectin")
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    review_note: Mapped[str | None] = mapped_column(Text, nullable=True)  # e.g. reason for rejecting

    created_at: Mapped[datetime] = mapped_column(DateTime)
    updated_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class DocumentClassifications(Base):
    __tablename__ = "document_classifications"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    document_version_id: Mapped[int] = mapped_column(
        ForeignKey("document_version.id", ondelete="CASCADE"), index=True
    )
    source: Mapped[str] = mapped_column(String(30)) # rules | tfidf | embedding | transformer | ensemble | human
    label: Mapped[str] = mapped_column(String(100))
    confidence: Mapped[float] = mapped_column(Float)
    probabilities: Mapped[dict[str, float]] = mapped_column(JSON, default=dict)
    model_version: Mapped[str] = mapped_column(String(100), default="n/a")
    status: Mapped[str | None] = mapped_column(String(30), nullable=True)
    is_final: Mapped[bool] = mapped_column(Boolean, default=False)
    verified_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime)


class DocumentTag(Base):
    __tablename__ = "document_tag"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(255))
    color_code: Mapped[str | None] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime)

    tag_assignments: Mapped[list["DocumentTagAssignments"]] = relationship(back_populates="document_tag")


class DocumentTagAssignments(Base):
    __tablename__ = "document_tag_assignments"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    confidence_score: Mapped[float] = mapped_column(Float)
    created_at: Mapped[datetime] = mapped_column(DateTime)

    document_id: Mapped[int] = mapped_column(ForeignKey("documents.id"))
    document: Mapped["DocumentModel"] = relationship(back_populates="document_tag_assignments")

    document_tag_id: Mapped[int] = mapped_column(ForeignKey("document_tag.id"))
    document_tag: Mapped["DocumentTag"] = relationship(back_populates="tag_assignments", lazy="selectin")



class DocumentCategory(Base):
    __tablename__ = "document_category"
    __table_args__ = (
        Index(
            "uq_document_category_normalized_name",
            text("lower(regexp_replace(name, '^[[:space:]]+|[[:space:]]+$', '', 'g'))"),
            unique=True,
        ).ddl_if(dialect="postgresql"),
    )
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    name: Mapped[str] = mapped_column(String(255))
    
    created_at: Mapped[datetime] = mapped_column(DateTime)
    

    documents: Mapped[list["DocumentModel"]] = relationship(back_populates="category")



class DocumentAuditLogs(Base):
    __tablename__ = "document_audit_logs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    actions: Mapped[str] = mapped_column(String(255))
    query_text: Mapped[str | None] = mapped_column(Text)
    ip_address: Mapped[str | None] = mapped_column(String(255))
    user_agent: Mapped[str | None] = mapped_column(String(255))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    document_version_id: Mapped[int | None] = mapped_column(ForeignKey("document_version.id", name="fk_audit_document_version"))
    clearance_level: Mapped[str | None] = mapped_column(String(32))
    details: Mapped[dict[str, Any] | None] = mapped_column(JSON(none_as_null=True))
    access_granted: Mapped[bool] = mapped_column(Boolean)

    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    users: Mapped["Users"] = relationship(back_populates="d_audit_logs")

    document_id: Mapped[int | None] = mapped_column(ForeignKey("documents.id"))
    document: Mapped["DocumentModel | None"] = relationship(back_populates="audit_logs")

    __table_args__ = (
        Index("ix_document_audit_time", created_at.desc(), id.desc()),
        Index("ix_document_audit_document_time", document_id, created_at.desc()),
        Index("ix_document_audit_user_time", user_id, created_at.desc()),
        Index("ix_document_audit_action_access", actions, access_granted),
    )



class DocumentCustody(Base):
    __tablename__ = "document_custody_logs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    document_id: Mapped[int] = mapped_column(ForeignKey("documents.id"))
    holder_name: Mapped[str] = mapped_column(String(255))
    holder_office: Mapped[str | None] = mapped_column(String(255))
    checked_out_by_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    checked_out_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    due_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    returned_by_id: Mapped[int | None] = mapped_column(ForeignKey("users.id"))
    returned_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    notes: Mapped[str | None] = mapped_column(Text)

    __table_args__ = (
        Index("ix_custody_document_history", "document_id", id.desc()),
        Index(
            "uq_custody_active_document", "document_id", unique=True,
            postgresql_where=returned_at.is_(None), sqlite_where=returned_at.is_(None),
        ),
    )


class DocumentChunks(Base):
    __tablename__ = "document_chunks"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    document_version_id: Mapped[int] = mapped_column(ForeignKey("document_version.id"))
    start_char_idx: Mapped[int] = mapped_column(Integer)

    chunk_index: Mapped[int] = mapped_column(Integer)
    content: Mapped[str] = mapped_column(Text)
    page_number: Mapped[int | None] = mapped_column(Integer)
    token_count: Mapped[int] = mapped_column(Integer)
    parent_chunk_id: Mapped[str | None] = mapped_column(String(100), nullable=True, index=True)
    vector_id: Mapped[int] = mapped_column(Integer)
    chunk_metadata: Mapped[dict[str, object]] = mapped_column("metadata", JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime)
    search_vector: Mapped[Any | None] = mapped_column(
        TSVECTOR,
        Computed("to_tsvector('english', coalesce(content, ''))", persisted=True),
        nullable=True,
    )

    document_version: Mapped["DocumentVersion"] = relationship(back_populates="chunks")
    cms_sources: Mapped[list["ChatMessageSources"]] = relationship(back_populates="chunk")

    __table_args__ = (
        UniqueConstraint("document_version_id", "chunk_index", name="uq_document_chunks_version_chunk_index"),
    )


class DocumentParentChunks(Base):
    """
    Stores full enclosing parent sections (e.g. ~1,000 - 1,500 tokens).
    Provides surrounding context to Document Analysis Agent when precise
    child chunks (~400 tokens) are retrieved.
    """
    __tablename__ = "document_parent_chunks"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    document_version_id: Mapped[int] = mapped_column(ForeignKey("document_version.id"), index=True)
    parent_id: Mapped[str] = mapped_column(String(100), index=True)
    section_title: Mapped[str] = mapped_column(String(500), default="")
    content: Mapped[str] = mapped_column(Text)
    page_number: Mapped[int | None] = mapped_column(Integer, nullable=True)
    token_count: Mapped[int] = mapped_column(Integer, default=0)
    chunk_metadata: Mapped[dict[str, object]] = mapped_column("metadata", JSON, default=dict)
    created_at: Mapped[datetime] = mapped_column(DateTime)

    document_version: Mapped["DocumentVersion"] = relationship(back_populates="parent_chunks")

    __table_args__ = (
        UniqueConstraint("document_version_id", "parent_id", name="uq_document_parent_chunks_version_parent_id"),
    )


class DocumentProcessingJobs(Base):
    __tablename__ = "document_processing_jobs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    current_agent: Mapped[str] = mapped_column(String(100))
    job_status: Mapped[JobStatus] = mapped_column(
        DocumentsEnum(
            JobStatus,
            name = "docs_job_status_enum",
            values_callable= lambda items: [item.value for item in items]
        ),
        default=JobStatus.PENDING,
        nullable=False
    )


#checkpoint : raw extracted text so later stages never re-run OCR
class DocumentExtractions(Base):
    __tablename__ = "document_extractions"
    id: Mapped[int]=mapped_column(Integer,primary_key=True,autoincrement=True)
    document_version_id:Mapped[int] = mapped_column(
        ForeignKey("document_version.id", ondelete="CASCADE"), unique=True, index=True
    )
    extractor: Mapped[str] = mapped_column(String(50))
    full_text: Mapped[str] = mapped_column(Text)
    pages: Mapped[list[dict[str, Any]]] = mapped_column(JSON, default=list)
    page_count: Mapped[int] = mapped_column(Integer, default=0)
    char_count: Mapped[int] = mapped_column(Integer, default=0)
    is_scanned: Mapped[bool] = mapped_column(Boolean, default=False)
    ocr_score: Mapped[float] = mapped_column(Float, nullable=True)
    created_at:Mapped[datetime] = mapped_column(DateTime)

    document_version: Mapped["DocumentVersion"] = relationship(back_populates="extraction")
