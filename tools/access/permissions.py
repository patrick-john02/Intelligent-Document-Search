from api.models.users import Users 
from api.models.enums.docs import ClearanceLevel, CLEARANCE_ORDER, get_subordinate_clearance_levels


from contextvars import ContextVar
from dataclasses import dataclass
import logging
from typing import Optional, List
from fastapi import HTTPException
from sqlalchemy import ColumnElement, String, and_, cast, false, func, or_, true
from api.models.document import DocumentModel
from core.security import get_user_permissions

READ_ALL_DOCUMENTS = "documents:read_all"
READ_PUBLIC_DOCUMENTS = "documents:read_public"
WRITE_DOCUMENTS = "documents:write"
MANAGE_CATEGORIES = "categories:write"
RECORDS_NAMESPACES = ("documents:", "document:", "documents.", "document.", "categories:", "clearance:", "chat:")
_PERMISSION_ALIASES = {
    READ_ALL_DOCUMENTS: {"documents.read_all", "document.read_all", "document:read_all"},
    READ_PUBLIC_DOCUMENTS: {"document:read_public", "documents.read_public"},
    WRITE_DOCUMENTS: {"document:write", "documents.write", "document.write"},
}
logger = logging.getLogger(__name__)


ADMIN_ROLE_IDS = frozenset({1, 3})


def is_records_admin(user: Users) -> bool:
    return user.is_superuser or getattr(user, "system_role_id", None) in ADMIN_ROLE_IDS


def has_permission(granted: set[str], permission: str) -> bool:
    return (
        ("*" in granted and not permission.startswith(RECORDS_NAMESPACES))
        or permission in granted
        or not granted.isdisjoint(_PERMISSION_ALIASES.get(permission, ()))
    )


@dataclass(frozen=True)
class AccessPrincipal:
    user_id: int
    levels: tuple[str, ...]
    read_all: bool
    read_public: bool


current_access_principal: ContextVar[AccessPrincipal | None] = ContextVar(
    "current_access_principal", default=None
)


def principal_for(user: Users) -> AccessPrincipal:
    permissions = get_user_permissions(user)
    return AccessPrincipal(
        user_id=user.id,
        levels=tuple(get_user_clearance_levels(user)),
        read_all=has_permission(permissions, READ_ALL_DOCUMENTS),
        read_public=has_permission(permissions, READ_PUBLIC_DOCUMENTS),
    )


def _document_grant(principal: AccessPrincipal) -> ColumnElement[bool]:
    if principal.read_all:
        return true()
    owner = DocumentModel.created_by_id == principal.user_id
    if principal.read_public:
        return or_(owner, DocumentModel.clearance_level == ClearanceLevel.PUBLIC)
    return owner


def principal_document_filter(principal: AccessPrincipal) -> ColumnElement[bool]:
    return and_(
        DocumentModel.is_deleted.is_(False),
        func.lower(cast(DocumentModel.clearance_level, String)).in_(principal.levels),
        _document_grant(principal),
    )


def readable_documents_filter(user: Users) -> ColumnElement[bool]:
    return principal_document_filter(principal_for(user))


def active_document_filter() -> ColumnElement[bool]:
    principal = current_access_principal.get()
    return principal_document_filter(principal) if principal is not None else false()


def principal_sql_clause(principal: AccessPrincipal) -> tuple[str, dict[str, object]]:
    """Return a bound predicate for the retrieval resolver's documents alias, d."""
    return (
        """d.is_deleted IS FALSE AND lower(d.clearance_level::text) = ANY(:access_levels)
        AND (:access_read_all OR d.created_by_id = :access_user_id
             OR (:access_read_public AND lower(d.clearance_level::text) = 'public'))""",
        {
            "access_levels": list(principal.levels),
            "access_read_all": principal.read_all,
            "access_read_public": principal.read_public,
            "access_user_id": principal.user_id,
        },
    )


def vault_document_filter(user: Users) -> ColumnElement[bool]:
    principal = principal_for(user)
    return and_(
        DocumentModel.is_deleted.is_(True),
        func.lower(cast(DocumentModel.clearance_level, String)).in_(principal.levels),
        _document_grant(principal),
    )


def restorable_document_filter(user: Users) -> ColumnElement[bool]:
    ownership = DocumentModel.created_by_id == user.id
    can_write = has_permission(get_user_permissions(user), WRITE_DOCUMENTS)
    return and_(vault_document_filter(user), true() if can_write else ownership)


def clearance_rank(level: ClearanceLevel | str) -> int:
    return CLEARANCE_ORDER[ClearanceLevel(level).value]


def user_can_access_clearance(user: Users, level: ClearanceLevel | str) -> bool:
    return level in get_user_clearance_levels(user)


def can_manage_document(user: Users, document: DocumentModel) -> bool:
    return user_can_access_clearance(user, document.clearance_level) and (
        document.created_by_id == user.id or has_permission(get_user_permissions(user), WRITE_DOCUMENTS)
    )


def authorize_clearance_change(user: Users, document: DocumentModel, target: ClearanceLevel) -> None:
    if document.clearance_level != target:
        logger.warning(
            "Document clearance change refused",
            extra={
                "user_id": user.id,
                "document_id": document.id,
                "existing_clearance": document.clearance_level,
                "requested_clearance": target,
            },
        )
        raise HTTPException(status_code=403, detail="Document clearance changes are currently restricted.")

current_allowed_clearance: ContextVar[Optional[List[str]]] = ContextVar("current_allowed_clearance", default=None)

# Documents the user @-targeted in THIS chat request. When set, content tools may only read these.
# Set per request in chat_view (like clearance); unset (None) everywhere else, e.g. archiving runs.
current_target_doc_ids: ContextVar[Optional[List[int]]] = ContextVar("current_target_doc_ids", default=None)


def active_clearance_levels()->list[str]:
    levels = current_allowed_clearance.get() or [ClearanceLevel.PUBLIC.value]
    return [lvl.lower() for lvl in levels]


def clearance_filter(levels:list[str] | None=None):
    return func.lower(cast(DocumentModel.clearance_level, String)).in_(levels or active_clearance_levels())


def target_filter():
    """SQL condition limiting documents to the @-targeted ones (no-op when nothing is targeted)."""
    targets = current_target_doc_ids.get()
    return DocumentModel.id.in_(targets) if targets else true()


def scope_to_targets(document_ids: Optional[List[int]]) -> Optional[List[int]]:
    """Restrict requested document IDs to the @-targeted ones. Without targets, returns the request unchanged.
    If the agent asked for no IDs, or only non-targeted IDs, the targets are used instead."""
    targets = current_target_doc_ids.get()
    if not targets:
        return document_ids
    if document_ids:
        allowed = [i for i in document_ids if i in targets]
        if allowed:
            return allowed
    return list(targets)



def get_user_clearance_levels(
    user: Users | None
) -> list[str]:
    """
    Resolves the allowed clearance levels for a user based on their clearance level or superuser status.
    Hierarchical: e.g., SECRET -> [PUBLIC, INTERNAL, CONFIDENTIAL, SECRET].
    """
    if not user:
        return [ClearanceLevel.PUBLIC.value]

    if getattr(user, "is_superuser", False):
        return list(CLEARANCE_ORDER.keys())

    clearance = getattr(user, "clearance_level", None)
    if clearance:
        return get_subordinate_clearance_levels(clearance)

    # Standard default for authenticated personnel: PUBLIC and INTERNAL
    return [ClearanceLevel.PUBLIC.value, ClearanceLevel.INTERNAL.value]


def visible_document_filters(user: Users) -> list[ColumnElement[bool]]:
    levels = [level.lower() for level in get_user_clearance_levels(user)]
    return [DocumentModel.is_deleted.is_(False), clearance_filter(levels)]


def archive_review_document_filters(
    user: Users, permissions: set[str]
) -> list[ColumnElement[bool]]:
    filters = visible_document_filters(user)
    if not has_permission(permissions, WRITE_DOCUMENTS):
        filters.append(DocumentModel.created_by_id == user.id)
    return filters


