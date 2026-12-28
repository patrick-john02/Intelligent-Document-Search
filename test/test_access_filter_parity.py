import pytest
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import async_sessionmaker

from api.models.document import DocumentModel
from test.test_document_views import make_user
from test.test_search_api import postgres  # noqa: F401
from tools.access.permissions import principal_document_filter, principal_for, principal_sql_clause


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.mark.security_db
@pytest.mark.anyio
@pytest.mark.parametrize(
    "user,expected",
    [
        (make_user(), {2, 7, 8}),
        (make_user("document:read_public"), {1, 2, 7, 8}),
        (make_user("documents.read_all"), {1, 2, 3, 7, 8}),
        (make_user(superuser=True), {2, 4, 7, 8}),
        (make_user("documents:read_all", superuser=True), {1, 2, 3, 4, 5, 7, 8}),
    ],
)
async def test_sql_and_orm_authorize_same_records(postgres, user, expected):  # noqa: F811
    principal = principal_for(user)
    clause, params = principal_sql_clause(principal)
    sessions = async_sessionmaker(postgres)
    async with sessions() as db:
        orm_ids = (await db.scalars(select(DocumentModel.id).where(principal_document_filter(principal)))).all()
        sql_ids = (await db.scalars(text(f"SELECT d.id FROM documents AS d WHERE {clause}"), params)).all()
    assert set(orm_ids) == set(sql_ids) == expected
