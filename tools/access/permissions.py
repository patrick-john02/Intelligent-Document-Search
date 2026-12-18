from api.models.users import Users 
from api.models.enums.docs import ClearanceLevel, CLEARANCE_ORDER, get_subordinate_clearance_levels


from contextvars import ContextVar
from typing import Optional, List
from sqlalchemy import ColumnElement, String, cast, func, true
from api.models.document import DocumentModel

READ_ALL_DOCUMENTS = "documents:read_all"
READ_PUBLIC_DOCUMENTS = "documents:read_public"
_PERMISSION_ALIASES = {
    READ_ALL_DOCUMENTS: {"documents.read_all", "document.read_all", "document:read_all"},
    READ_PUBLIC_DOCUMENTS: {"document:read_public", "documents.read_public"},
}


def has_permission(granted: set[str], permission: str) -> bool:
    return (
        "*" in granted
        or permission in granted
        or not granted.isdisjoint(_PERMISSION_ALIASES.get(permission, ()))
    )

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
    if not permissions.intersection({"*", "document:write"}):
        filters.append(DocumentModel.created_by_id == user.id)
    return filters


