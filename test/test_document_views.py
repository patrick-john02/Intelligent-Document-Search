from types import SimpleNamespace
from unittest.mock import AsyncMock

import pytest
from fastapi import FastAPI
from httpx import ASGITransport, AsyncClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker

from api.models.document import DocumentAuditLogs, DocumentModel
from api.models.enums.docs import ClearanceLevel
from api.views import category_views, document_views
from test.test_search_api import postgres  # noqa: F401


pytestmark = pytest.mark.anyio
PREFIX = "/api/documents"


@pytest.fixture
def anyio_backend():
    return "asyncio"


def make_user(*grants, user_id=1, superuser=False):
    return SimpleNamespace(
        id=user_id,
        is_superuser=superuser,
        system_role=SimpleNamespace(
            role_permissions=[SimpleNamespace(permission_name=grant) for grant in grants],
        ),
    )


@pytest.fixture
def mutation_client():
    app = FastAPI()
    app.include_router(document_views.router, prefix="/api")

    def client_for(user, document):
        # Exercise routing, validation, policy, and the pre-commit state using a session double.
        db = AsyncMock(spec=AsyncSession)
        db.execute.return_value = SimpleNamespace(scalar_one_or_none=lambda: document)
        db.get.return_value = None
        app.dependency_overrides[document_views.get_db] = lambda: db
        app.dependency_overrides[document_views.get_current_active_user] = lambda: user
        return AsyncClient(transport=ASGITransport(app=app), base_url="http://test"), db

    return client_for


@pytest.fixture
def document():
    return DocumentModel(
        id=2, title="Original", department_order="REF-2", physical_shelf_location="A",
        created_by_id=1, clearance_level=ClearanceLevel.INTERNAL, document_category_id=2,
        is_deleted=False,
    )


@pytest.mark.parametrize("grants,user_id", [((), 1), (("document.write",), 2)])
async def test_authorized_metadata_update(mutation_client, document, grants, user_id):
    client, db = mutation_client(make_user(*grants, user_id=user_id), document)
    async with client:
        response = await client.patch(f"{PREFIX}/2/update", json={"title": "Updated"})
    assert response.status_code == 200
    assert document.title == "Updated"
    assert document.clearance_level == ClearanceLevel.INTERNAL
    db.commit.assert_awaited_once()


async def test_unchanged_clearance_is_no_op(mutation_client, document):
    client, db = mutation_client(make_user(), document)
    async with client:
        response = await client.patch(f"{PREFIX}/2/update", json={"clearance_level": "internal"})
    assert response.status_code == 200
    assert document.updated_at is None
    db.commit.assert_not_awaited()


@pytest.mark.parametrize(
    "payload",
    [
        {"clearance_level": None},
        {"document_category_id": 999},
        {"document_status_id": 999},
        {"document_category_id": None},
    ],
)
async def test_invalid_metadata_is_rejected_before_mutation(mutation_client, document, payload):
    client, db = mutation_client(make_user(), document)
    async with client:
        response = await client.patch(f"{PREFIX}/2/update", json={"title": "Updated", **payload})
    assert response.status_code == 422
    assert document.title == "Original"
    assert document.document_category_id == 2
    assert document.document_status_id is None
    assert document.clearance_level == ClearanceLevel.INTERNAL
    db.commit.assert_not_awaited()


@pytest.mark.parametrize("user", [make_user(), make_user("documents:write", user_id=2), make_user(superuser=True)])
@pytest.mark.parametrize("target", ["public", "confidential"])
async def test_clearance_change_rejects_entire_request(mutation_client, document, user, target, caplog):
    client, db = mutation_client(user, document)
    async with client:
        response = await client.patch(f"{PREFIX}/2/update", json={"title": "Updated", "clearance_level": target})
    assert response.status_code == 403
    assert document.title == "Original"
    assert document.clearance_level == ClearanceLevel.INTERNAL
    assert document.updated_at is None
    db.commit.assert_awaited_once()
    event, = db.add.call_args.args
    assert isinstance(event, DocumentAuditLogs)
    assert event.actions == "clearance_change" and not event.access_granted and event.document_id is None
    record, = [
        record for record in caplog.records
        if record.getMessage() == "Document clearance change refused"
    ]
    assert (record.user_id, record.document_id, record.existing_clearance, record.requested_clearance) == (
        user.id, 2, "internal", target,
    )


@pytest.mark.parametrize("operation", ["update", "delete"])
@pytest.mark.parametrize(
    "user,level",
    [
        (make_user(user_id=2), ClearanceLevel.INTERNAL),
        (make_user(superuser=True, user_id=2), ClearanceLevel.INTERNAL),
        (make_user(), ClearanceLevel.CONFIDENTIAL),
        (make_user("documents:write", user_id=2), ClearanceLevel.CONFIDENTIAL),
        (make_user("document:write", user_id=2), ClearanceLevel.CONFIDENTIAL),
        (make_user("documents.write", user_id=2), ClearanceLevel.CONFIDENTIAL),
        (make_user("document.write", user_id=2), ClearanceLevel.CONFIDENTIAL),
    ],
)
async def test_mutation_requires_clearance_and_ownership_or_grant(mutation_client, document, operation, user, level):
    document.clearance_level = level
    client, db = mutation_client(user, document)
    async with client:
        if operation == "update":
            response = await client.patch(f"{PREFIX}/2/update", json={"title": "Updated"})
        else:
            response = await client.delete(f"{PREFIX}/2/delete")
    assert response.status_code == 403
    assert document.title == "Original"
    assert document.clearance_level == level
    assert not document.is_deleted
    db.commit.assert_awaited_once()
    event, = db.add.call_args.args
    assert isinstance(event, DocumentAuditLogs)
    assert event.actions == operation and not event.access_granted and event.document_id is None


@pytest.fixture
async def document_api(postgres):  # noqa: F811
    app = FastAPI()
    app.include_router(document_views.router, prefix="/api")
    app.include_router(category_views.router, prefix="/api")
    sessions = async_sessionmaker(postgres, expire_on_commit=False)
    user = make_user()

    async def get_db():
        async with sessions() as db:
            yield db

    app.dependency_overrides[document_views.get_db] = get_db
    app.dependency_overrides[document_views.get_current_active_user] = lambda: user
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        yield client, user, sessions


@pytest.mark.parametrize(
    "payload,status",
    [
        ({"title": "Updated"}, 200),
        ({"title": "Updated", "clearance_level": "public"}, 403),
        ({"title": "Updated", "clearance_level": None}, 422),
        ({"title": "Updated", "document_category_id": 999}, 422),
    ],
)
@pytest.mark.security_db
async def test_metadata_persistence(document_api, payload, status):
    client, _, sessions = document_api
    response = await client.patch(f"{PREFIX}/2/update", json=payload)
    assert response.status_code == status
    async with sessions() as db:
        row = (await db.execute(select(DocumentModel).where(DocumentModel.id == 2))).scalar_one()
        assert row.title == ("Updated" if status == 200 else "Archive")
        assert row.clearance_level == ClearanceLevel.INTERNAL
        assert row.document_category_id == 2


@pytest.mark.parametrize(
    "grants,superuser,expected",
    [
        ((), False, {2, 7, 8}),
        (("document:read_public",), False, {1, 2, 7, 8}),
        (("documents:read_all",), False, {1, 2, 3, 7, 8}),
        (("document.read_all",), False, {1, 2, 3, 7, 8}),
        ((), True, {2, 4, 7, 8}),
    ],
)
@pytest.mark.security_db
async def test_document_reads_use_clearance_and_grants(document_api, grants, superuser, expected):
    client, user, _ = document_api
    caller = make_user(*grants, superuser=superuser)
    user.system_role, user.is_superuser = caller.system_role, caller.is_superuser
    response = await client.get(f"{PREFIX}/all")
    assert response.status_code == 200
    assert {item["id"] for item in response.json()} == expected
    for document_id in range(1, 9):
        detail = await client.get(f"{PREFIX}/{document_id}")
        assert detail.status_code == (200 if document_id in expected else 404)


@pytest.mark.parametrize("grant,version_id,expected", [
    (None, 21, 200),
    (None, 11, 404),
    ("document:read_public", 11, 200),
    ("documents:read_all", 41, 404),
    ("documents:read_all", 61, 404),
])
@pytest.mark.security_db
async def test_download_applies_read_policy(document_api, grant, version_id, expected, tmp_path):
    from api.models.document import DocumentVersion

    client, user, sessions = document_api
    user.system_role = make_user(*([grant] if grant else [])).system_role
    file = tmp_path / "document"
    file.write_bytes(b"synthetic document")
    async with sessions() as db:
        version = await db.get(DocumentVersion, version_id)
        version.storage_path = str(file)
        await db.commit()
    response = await client.get(f"{PREFIX}/version/{version_id}/download")
    assert response.status_code == expected
    if expected == 200:
        assert response.content == b"synthetic document"


@pytest.mark.parametrize(
    "grants,listed,restore_status",
    [
        ((), {2, 6}, 404),
        (("documents:read_all",), {2, 6}, 404),
        (("document.write",), {2, 6}, 404),
        (("document.write", "documents:read_all"), {1, 2, 6}, 200),
    ],
)
@pytest.mark.security_db
async def test_vault_listing_matches_restore_scope(document_api, grants, listed, restore_status):
    from sqlalchemy import update

    client, user, sessions = document_api
    user.system_role = make_user(*grants).system_role
    async with sessions() as db:
        await db.execute(update(DocumentModel).where(DocumentModel.id.in_((1, 2, 4))).values(is_deleted=True))
        await db.commit()
    response = await client.get(f"{PREFIX}/deleted-records")
    assert response.status_code == 200
    assert {record["id"] for record in response.json()} == listed
    response = await client.post(f"{PREFIX}/1/deleted-records")
    assert response.status_code == restore_status
    response = await client.post(f"{PREFIX}/4/deleted-records")
    assert response.status_code == 404
    async with sessions() as db:
        record = await db.get(DocumentModel, 1)
        assert record.clearance_level == ClearanceLevel.PUBLIC
        assert record.is_deleted == (restore_status != 200)


@pytest.mark.parametrize("params", [{}, {"title": "ignored"}])
@pytest.mark.security_db
async def test_restore_own_record_ignores_title(document_api, params):
    client, _, sessions = document_api
    response = await client.post(f"{PREFIX}/6/deleted-records", params=params)
    assert response.status_code == 200
    async with sessions() as db:
        record = await db.get(DocumentModel, 6)
        assert not record.is_deleted
        assert record.clearance_level == ClearanceLevel.PUBLIC
        assert record.title == "Archive"
        assert record.updated_at.tzinfo is None


@pytest.mark.parametrize("version_id,grants,expected", [
    (21, (), 200),
    (11, ("document:read_public",), 403),
    (11, ("document:read_public", "document.write"), 200),
    (41, ("documents:read_all", "documents:write"), 404),
    (61, (), 404),
])
@pytest.mark.security_db
async def test_classification_requires_visibility_and_mutation_rights(
    document_api, version_id, grants, expected, monkeypatch,
):
    from unittest.mock import Mock

    client, user, _ = document_api
    user.system_role = make_user(*grants).system_role
    confirm = AsyncMock()
    reindex = Mock()
    monkeypatch.setattr(document_views, "confirm_classification", confirm)
    monkeypatch.setattr(document_views, "reindex_from_checkpoint", reindex)

    response = await client.patch(f"{PREFIX}/versions/{version_id}/classification", json={"label": "Order"})
    assert response.status_code == expected
    if expected == 200:
        confirm.assert_awaited_once_with(version_id, "Order", user.id)
        reindex.assert_called_once_with(version_id)
    else:
        confirm.assert_not_awaited()
        reindex.assert_not_called()


@pytest.mark.parametrize("path,method", [("/create", "POST"), ("/1/update", "PATCH"), ("/1/delete", "PATCH")])
@pytest.mark.security_db
async def test_category_mutations_require_permission(document_api, path, method):
    client, user, _ = document_api
    user.is_superuser = True
    response = await client.request(method, f"/api/categories{path}", data={"name": "Renamed"})
    assert response.status_code == 403


@pytest.mark.security_db
async def test_category_delete_conflict_and_empty_204(document_api):
    client, user, _ = document_api
    user.system_role = make_user("categories:write").system_role
    response = await client.patch("/api/categories/1/delete")
    assert response.status_code == 409
    created = await client.post("/api/categories/create", data={"name": "Unused"})
    assert created.status_code == 201
    response = await client.patch(f"/api/categories/{created.json()['id']}/delete")
    assert response.status_code == 204
    assert response.content == b""


@pytest.mark.security_db
async def test_document_versions_do_not_expose_server_paths(document_api):
    client, _, _ = document_api
    response = await client.get(f"{PREFIX}/2")
    assert response.status_code == 200
    versions = response.json()["versions"]
    assert versions
    assert all("storage_path" not in version for version in versions)


@pytest.mark.security_db
async def test_upload_validates_category_type_and_clearance_before_writing(document_api, tmp_path, monkeypatch):
    from pathlib import Path
    from unittest.mock import Mock

    client, _, sessions = document_api
    dispatch = Mock()
    monkeypatch.setattr(document_views, "start_ingestion_pipeline", dispatch)
    monkeypatch.setattr(document_views, "STORAGE_DIRECTORY", tmp_path)
    metadata = {
        "title": "Synthetic", "department_order": "REF", "series_years": "2024-01-01",
        "physical_shelf_locations": "A", "document_category_id": 1, "clearance_level": "internal",
    }
    for filename, overrides, expected in [
        ("no-type", {}, 415),
        ("record.pdf", {"document_category_id": 999}, 422),
        ("record.pdf", {"clearance_level": "secret"}, 403),
    ]:
        response = await client.post(
            f"{PREFIX}/upload", data=metadata | overrides, files={"file": (filename, b"synthetic")},
        )
        assert response.status_code == expected
        assert not any(path.is_file() for path in tmp_path.rglob("*"))
    dispatch.assert_not_called()
    response = await client.post(
        f"{PREFIX}/upload", data=metadata, files={"file": ("display.pdf", b"synthetic", "application/pdf")},
    )
    assert response.status_code == 201, response.text
    dispatch.assert_called_once()
    async with sessions() as db:
        from api.models.document import DocumentVersion
        data = response.json()
        record = await db.get(DocumentModel, data["id"])
        version = await db.get(DocumentVersion, data["version_id"])
        assert record.clearance_level == ClearanceLevel.INTERNAL
        assert version.file_name == "display.pdf"
        path = Path(version.storage_path)
        assert path.is_relative_to(tmp_path)
        assert path.read_bytes() == b"synthetic"


@pytest.mark.security_db
async def test_new_versions_are_authorized_and_serialized(document_api, tmp_path, monkeypatch):
    import asyncio
    from unittest.mock import Mock
    from api.models.document import DocumentVersion

    client, user, sessions = document_api
    user.system_role = make_user("documents:read_public").system_role
    dispatch = Mock()
    monkeypatch.setattr(document_views, "start_ingestion_pipeline", dispatch)
    monkeypatch.setattr(document_views, "STORAGE_DIRECTORY", tmp_path)

    async def upload(document_id):
        return await client.post(
            f"{PREFIX}/{document_id}/new-version",
            files={"file": ("display.pdf", b"synthetic", "application/pdf")},
        )

    for document_id, expected in [(1, 403), (4, 404), (6, 404)]:
        assert (await upload(document_id)).status_code == expected
    dispatch.assert_not_called()
    assert not any(path.is_file() for path in tmp_path.rglob("*"))

    results = await asyncio.gather(upload(2), upload(2))
    assert [response.status_code for response in results] == [201, 201]
    assert {response.json()["version_number"] for response in results} == {2, 3}
    assert all(response.json()["uploaded_by"]["username"] == "user1" for response in results)
    assert dispatch.call_count == 2
    async with sessions() as db:
        record = await db.get(DocumentModel, 2)
        assert record.clearance_level == ClearanceLevel.INTERNAL
        versions = (await db.scalars(select(DocumentVersion).where(DocumentVersion.document_id == 2))).all()
        assert [version.version_number for version in versions if version.is_current] == [3]


async def test_failed_upload_rolls_back_and_discards_file(mutation_client, document, tmp_path, monkeypatch):
    from unittest.mock import Mock

    dispatch = Mock()
    monkeypatch.setattr(document_views, "start_ingestion_pipeline", dispatch)
    monkeypatch.setattr(document_views, "STORAGE_DIRECTORY", tmp_path)
    client, db = mutation_client(make_user(), document)
    db.get.return_value = SimpleNamespace(id=1)
    db.scalar.return_value = None
    db.flush.side_effect = RuntimeError("synthetic persistence failure")
    async with client:
        with pytest.raises(RuntimeError, match="synthetic persistence failure"):
            await client.post(f"{PREFIX}/upload", data={
                "title": "Synthetic", "department_order": "REF", "series_years": "2024-01-01",
                "physical_shelf_locations": "A", "document_category_id": 1,
            }, files={"file": ("display.pdf", b"synthetic", "application/pdf")})
    db.rollback.assert_awaited_once()
    dispatch.assert_not_called()
    assert not any(path.is_file() for path in tmp_path.rglob("*"))
