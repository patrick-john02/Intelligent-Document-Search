"""Integration tests on a disposable, migrated IDS database. See deployment/database/README.md."""

import os

import pytest
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError
from sqlalchemy.ext.asyncio import create_async_engine

pytestmark = [pytest.mark.anyio, pytest.mark.security_db]

# Ordered column names and PostgreSQL type names are the v1 wire contract.
VIEWS = {
    "v1_document_versions": """
        document_id:int4 document_version_id:int4 title:varchar file_name:varchar
        department_order:varchar series_years:date version_number:int4 doc_type:varchar
        classification_status:varchar clearance_level:text is_current:bool is_deleted:bool
        status:varchar needs_text_review:bool text_verified:bool owner_id:int4""",
    "v1_chunks": """
        chunk_row_id:int4 document_id:int4 document_version_id:int4 chunk_id:text
        chunk_index:int4 content:text page_number:int4 token_count:int4 parent_chunk_id:varchar
        search_vector:tsvector section_title:text chunk_type:text metadata:jsonb""",
    "v1_parent_chunks": """
        parent_row_id:int4 document_id:int4 document_version_id:int4 parent_id:varchar
        section_title:varchar content:text page_number:int4 token_count:int4 metadata:jsonb""",
    "v1_chunk_embeddings": """
        embedding_id:varchar collection_id:uuid document_id:int4 document_version_id:int4
        chunk_id:text chunk_index:int4 page_number:int4 parent_chunk_id:varchar
        section_title:text chunk_type:text content:text embedding:vector""",
    "v1_embedding_model": """
        collection_id:uuid collection_name:text provider:text model_id:text model_revision:text
        embedding_dimension:int4 normalization:text query_prefix:text document_prefix:text
        distance_metric:text verified_at:timestamptz""",
    "v1_duplicate_inputs": """
        document_id:int4 document_version_id:int4 title:varchar file_name:varchar
        clearance_level:text is_current:bool has_checksum:bool full_text:text owner_id:int4""",
    "v1_exact_duplicate_pairs": """
        source_version_id:int4 source_document_id:int4 source_clearance:text
        candidate_version_id:int4 candidate_document_id:int4 file_name:varchar title:varchar
        candidate_clearance:text source_owner_id:int4 candidate_owner_id:int4""",
}


@pytest.fixture
def anyio_backend():
    return "asyncio"


@pytest.fixture
async def reader():
    url = os.getenv("TEST_MCP_DATABASE_URL")
    if not url:
        pytest.skip("requires a disposable MCP role connection")
    engine = create_async_engine(url)
    try:
        async with engine.connect() as db:
            assert await db.scalar(text("SELECT current_user")) == "docintel_mcp_ro"
            yield db
    finally:
        await engine.dispose()


async def test_contract_types_and_permissions(reader):
    columns = await reader.execute(text("""
        SELECT table_name, column_name || ':' || udt_name
        FROM information_schema.columns
        WHERE table_schema = 'mcp_contract'
        ORDER BY ordinal_position
    """))
    actual = {}
    for view, column in columns:
        actual.setdefault(view, []).append(column)
    assert actual == {view: schema.split() for view, schema in VIEWS.items()}
    for view in VIEWS:
        await reader.execute(text(f"SELECT * FROM mcp_contract.{view} LIMIT 1"))
    # The reader's restricted search path excludes the pgvector extension.
    await reader.execute(text("""
        SELECT embedding OPERATOR(public.<=>) '[1,0]'::public.vector
        FROM mcp_contract.v1_chunk_embeddings LIMIT 0
    """))

    assert await reader.scalar(text("SHOW default_transaction_read_only")) == "on"
    assert not await reader.scalar(text("""
        SELECT has_schema_privilege('public', 'CREATE')
            OR has_schema_privilege('mcp_contract', 'CREATE')
            OR has_database_privilege(current_database(), 'CREATE')
    """))
    unexpected = await reader.execute(text("""
        SELECT c.relname
        FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
        WHERE n.nspname IN ('public', 'mcp_contract')
          AND c.relkind IN ('r','p','v','m','f')
          AND (has_table_privilege(c.oid, 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
            OR has_any_column_privilege(c.oid, 'INSERT,UPDATE,REFERENCES')
            OR (n.nspname = 'public' AND has_any_column_privilege(c.oid, 'SELECT')))
    """))
    assert unexpected.all() == []


@pytest.mark.parametrize("statement", [
    "SELECT * FROM public.documents LIMIT 0",
    "SELECT * FROM public.users LIMIT 0",
    "SELECT * FROM public.langchain_pg_embedding LIMIT 0",
    "SELECT * FROM mcp_contract.embedding_model_registry LIMIT 0",
    "DELETE FROM public.document_chunks WHERE false",
    "CREATE TABLE mcp_contract.forbidden (id integer)",
])
async def test_reader_denied_even_in_writable_transaction(reader, statement):
    await reader.rollback()
    await reader.execute(text("SET TRANSACTION READ WRITE"))
    with pytest.raises(DBAPIError) as error:
        await reader.execute(text(statement))
    assert error.value.orig.sqlstate == "42501"


async def _seed(db):
    # Fresh Alembic databases support 'internal' but may lack the ORM's 'public' label.
    await db.execute(text("INSERT INTO system_role (id,name) VALUES (1,'test')"))
    await db.execute(text("""
        INSERT INTO users (id,username,password,first_name,middle_name,last_name,email,
            birth_date,position,employee_number,office,division,account_status,
            is_active,is_superuser,system_role_id,created_at)
        VALUES (1,'test','synthetic','Test','','User','test@example.test',current_date,
                'staff','test','test','test','active',true,false,1,now())
    """))
    await db.execute(text("INSERT INTO document_category (id,name,created_at) VALUES (1,'test',now())"))
    await db.execute(text("""
        INSERT INTO documents (id,title,department_order,series_years,physical_shelf_location,
            is_deleted,document_category_id,created_by_id,clearance_level,created_at)
        SELECT i,'Test','REF',current_date,'A',i=6,1,1,'internal',now()
        FROM unnest(ARRAY[1,6,7,8]) AS i
    """))
    await db.execute(text("""
        INSERT INTO document_version (id,document_id,storage_path,file_name,file_extension,
            mime_type,file_size,checksum,version_number,status,is_current,uploaded_by_id)
        SELECT i,i/10,'test','test.pdf','pdf','application/pdf',1,i::text,i%10,
               CASE i WHEN 71 THEN 'embedding' WHEN 81 THEN 'failed' ELSE 'indexed' END,
               i<>11,1
        FROM unnest(ARRAY[11,12,61,71,81]) AS i
    """))
    await db.execute(text("""
        INSERT INTO document_chunks (id,document_version_id,start_char_idx,chunk_index,
            content,token_count,vector_id,metadata,created_at)
        SELECT i*10,i,0,0,'Synthetic penalties',2,i,
               '{"chunk_id":"C001","private":"excluded","section_title":"Rules"}',now()
        FROM unnest(ARRAY[11,12,61,71,81]) AS i
    """))


async def test_synthetic_contract_rows(reader):
    # Opt into the owner fixture only with both test URLs. Roll back all rows.
    url = os.getenv("TEST_DATABASE_URL")
    if not url:
        pytest.skip("requires TEST_DATABASE_URL for disposable PostgreSQL")
    engine = create_async_engine(url)
    try:
        async with engine.connect() as db:
            identity = text("SELECT current_database(), inet_server_addr(), inet_server_port()")
            assert (await db.execute(identity)).one() == (await reader.execute(identity)).one()
            assert not await db.scalar(text("SELECT EXISTS (SELECT FROM public.documents)"))
            await _seed(db)
            # The owner is whoever created the document, not whoever uploaded a version.
            await db.execute(text("""
                INSERT INTO users (id,username,password,first_name,middle_name,last_name,email,
                    birth_date,position,employee_number,office,division,account_status,
                    is_active,is_superuser,system_role_id,created_at)
                SELECT 2,'owner',password,first_name,middle_name,last_name,'owner@example.test',
                    birth_date,position,'owner',office,division,account_status,
                    is_active,is_superuser,system_role_id,created_at FROM users WHERE id=1
            """))
            await db.execute(text("UPDATE documents SET created_by_id=2 WHERE id=1"))
            await db.execute(text("""
                INSERT INTO documents (id,title,department_order,series_years,physical_shelf_location,
                    is_deleted,document_category_id,created_by_id,clearance_level,created_at)
                VALUES (9,'Copy','REF',current_date,'A',false,1,1,'internal',now())
            """))
            await db.execute(text("""
                INSERT INTO document_version (id,document_id,storage_path,file_name,file_extension,
                    mime_type,file_size,checksum,version_number,status,is_current,uploaded_by_id)
                VALUES (91,9,'test','copy.pdf','pdf','application/pdf',1,'12',1,'indexed',true,1)
            """))
            await db.execute(text("""
                INSERT INTO document_parent_chunks
                    (document_version_id,parent_id,section_title,content,token_count,metadata,created_at)
                SELECT id,'P001','Rules','Synthetic section',2,'{"private":"excluded"}',now()
                FROM document_version WHERE id IN (12,61,71)
            """))
            await db.execute(text("""
                INSERT INTO langchain_pg_collection (uuid,name)
                VALUES (gen_random_uuid(),'synthetic'),(gen_random_uuid(),'other')
            """))
            await db.execute(text("""
                INSERT INTO langchain_pg_embedding (id,collection_id,embedding,document,cmetadata)
                SELECT x.id,c.uuid,x.vec::vector,coalesce(x.body,dc.content),
                       jsonb_build_object('document_id',x.doc,'document_version_id',x.ver,'chunk_id','C001')
                FROM (VALUES
                    ('ok',    'synthetic','[1,0]',  NULL,    '1','12'),
                    ('bad',   'synthetic','[1,0]',  NULL,    '1','bad-id'),
                    ('wrong', 'synthetic','[1,0]',  NULL,    '2','12'),
                    ('stale', 'synthetic','[1,0]',  'stale', '1','12'),
                    ('dims',  'synthetic','[1,0,0]',NULL,    '1','12'),
                    ('other', 'other',    '[1,0]',  NULL,    '1','12')
                ) AS x(id,name,vec,body,doc,ver)
                JOIN langchain_pg_collection c ON c.name=x.name
                JOIN document_chunks dc ON dc.id=120
            """))
            assert await db.scalar(text("SELECT count(*) FROM mcp_contract.v1_chunk_embeddings")) == 0
            await db.execute(text("""
                INSERT INTO mcp_contract.embedding_model_registry
                    (collection_id,collection_name,provider,model_id,model_revision,
                     embedding_dimension,normalization,distance_metric,is_active,verified_at)
                SELECT uuid,name,'test','fixture','r1',2,'unit','cosine',true,now()
                FROM langchain_pg_collection WHERE name='synthetic'
            """))
            # See the uncommitted fixtures with the actual reader's privileges.
            await db.execute(text("SET LOCAL ROLE docintel_mcp_ro"))
            assert await db.scalar(text("""
                SELECT clearance_level FROM mcp_contract.v1_document_versions
                WHERE document_version_id=12
            """)) == "internal"
            versions = await db.execute(text("""
                SELECT document_version_id, is_current FROM mcp_contract.v1_document_versions
                WHERE document_version_id IN (11,12,61,71,81) ORDER BY 1
            """))
            assert versions.all() == [(11, False), (12, True)]
            for view in ("v1_document_versions", "v1_duplicate_inputs"):
                owners = await db.execute(text(f"""
                    SELECT document_version_id, owner_id FROM mcp_contract.{view}
                    WHERE document_version_id IN (12,91) ORDER BY 1
                """))
                assert owners.all() == [(12, 2), (91, 1)]
            pairs = await db.execute(text("""
                SELECT source_version_id, source_owner_id, candidate_version_id, candidate_owner_id
                FROM mcp_contract.v1_exact_duplicate_pairs ORDER BY 1
            """))
            assert pairs.all() == [(12, 2, 91, 1), (91, 1, 12, 2)]
            for view in ("v1_chunks", "v1_parent_chunks"):
                rows = await db.execute(text(f"""
                    SELECT document_version_id, metadata FROM mcp_contract.{view}
                    WHERE document_version_id IN (12,61,71,81)
                """))
                assert [(v, "private" in m) for v, m in rows] == [(12, False)]
            assert await db.scalar(text("""
                SELECT count(*) FROM mcp_contract.v1_chunks
                WHERE document_version_id=12 AND search_vector @@ plainto_tsquery('english','penalties')
            """)) == 1
            hits = await db.execute(text("""
                SELECT embedding_id, document_version_id, chunk_id,
                       embedding OPERATOR(public.<=>) '[1,0]'::public.vector
                FROM mcp_contract.v1_chunk_embeddings
            """))
            assert hits.all() == [("ok", 12, "C001", 0.0)]
    finally:
        await engine.dispose()
