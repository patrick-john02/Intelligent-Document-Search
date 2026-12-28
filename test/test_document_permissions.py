from itertools import permutations
from types import SimpleNamespace

import pytest
from fastapi import HTTPException
from sqlalchemy import false

from api.models.enums.docs import ClearanceLevel
from tools.access import permissions as access


def user(*grants, superuser=False):
    return SimpleNamespace(
        id=1,
        is_superuser=superuser,
        system_role=SimpleNamespace(
            role_permissions=[SimpleNamespace(permission_name=grant) for grant in grants]
        ),
    )


# D25 defect: technical administration must grant no implicit records permissions.
@pytest.mark.parametrize("permission", [
    "documents:read_all", "documents:read_public", "documents:write",
    "categories:write", "clearance:approve", "chat:review",
    "documents.read_all", "document:read_all", "document.write",
])
def test_wildcard_does_not_grant_records_permissions(permission):
    assert not access.has_permission({"*"}, permission)


# Guard: the wildcard retains its technical administration behavior.
def test_wildcard_grants_technical_permission():
    assert access.has_permission({"*"}, "users:manage")


@pytest.mark.parametrize("grant", ["documents:write", "document:write", "documents.write", "document.write"])
def test_write_aliases(grant):
    assert access.has_permission({grant}, "documents:write")


def test_superuser_principal_preserves_ceiling_but_requires_explicit_grants():
    principal = access.principal_for(user(superuser=True))
    assert tuple(principal.levels) == tuple(level.value for level in ClearanceLevel)
    assert not principal.read_all
    assert not principal.read_public
    assert access.principal_for(user("documents:read_all", superuser=True)).read_all


def test_clearance_rank():
    assert [access.clearance_rank(level) for level in ClearanceLevel] == list(range(5))
    with pytest.raises(ValueError):
        access.clearance_rank("invalid")


@pytest.mark.parametrize(("owner", "writer", "level", "allowed"), [
    (1, False, ClearanceLevel.INTERNAL, True),
    (2, True, ClearanceLevel.INTERNAL, True),
    (2, False, ClearanceLevel.INTERNAL, False),
    (1, True, ClearanceLevel.SECRET, False),
])
def test_document_mutation_requires_clearance_and_owner_or_writer(owner, writer, level, allowed):
    viewer = user(*(["document.write"] if writer else []))
    document = SimpleNamespace(created_by_id=owner, clearance_level=level)
    assert access.can_manage_document(viewer, document) is allowed


@pytest.mark.parametrize("viewer", [user(), user("documents:write"), user(superuser=True)])
@pytest.mark.parametrize(("current", "target"), list(permutations(ClearanceLevel, 2)))
def test_clearance_changes_are_frozen(viewer, current, target):
    document = SimpleNamespace(id=4, created_by_id=1, clearance_level=current)
    with pytest.raises(HTTPException) as exc:
        access.authorize_clearance_change(viewer, document, target)
    assert exc.value.status_code == 403
    assert document.clearance_level == current


def test_unchanged_clearance_is_allowed():
    document = SimpleNamespace(id=4, created_by_id=1, clearance_level=ClearanceLevel.INTERNAL)
    assert access.authorize_clearance_change(user(), document, ClearanceLevel.INTERNAL) is None


def test_unset_principal_filter_denies_access():
    assert access.active_document_filter().compare(false())


def test_read_all_filter_retains_clearance_predicate():
    from sqlalchemy import select
    from sqlalchemy.dialects.postgresql import dialect

    principal = access.principal_for(user("documents.read_all"))
    statement = select(access.DocumentModel.id).where(access.principal_document_filter(principal))
    compiled = statement.compile(dialect=dialect())
    assert principal.read_all
    assert "lower(CAST(documents.clearance_level AS VARCHAR)) IN" in str(compiled)
    assert list(compiled.params.values()) == [["public", "internal"]]
    assert "documents.created_by_id" not in str(compiled)
