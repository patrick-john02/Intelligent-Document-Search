# IDS database contract for MCP v1

IDS owns migrations and writes. The MCP login reads seven views in `mcp_contract`.
ADR-0004 supplies the concrete view names for ADR-0002. ADR-0003's caller
identity and clearance checks are separate from database service permissions.

| View | Contract |
| --- | --- |
| `v1_document_versions` | One indexed version of a non-deleted document per row, including historical versions, lowercase clearance, OCR flags and `owner_id` (the user who created the document) |
| `v1_chunks` | Child text, logical chunk ID, position, parent, page, allowlisted metadata and existing lexical search vector |
| `v1_parent_chunks` | Parent text and citation fields keyed by version and parent ID |
| `v1_embedding_model` | At most one verified active registration matching both collection UUID and name |
| `v1_chunk_embeddings` | Matching vectors for canonical IDS chunks in that collection |
| `v1_duplicate_inputs` | Extracted text and checksum presence per indexed version, with its owner |
| `v1_exact_duplicate_pairs` | Version pairs from different documents with the same checksum, with both owners |

The version and logical chunk ID together identify a passage. The vector view
compares JSON identifiers as text against relational keys and returns typed IDS
IDs. This avoids unsafe numeric casts and excludes unmatched rows. It also
excludes stale text and wrong dimensions. No document or vector data is copied.
Use the exact column names, order and PostgreSQL types pinned in
[`test_mcp_contract.py`](../../test/test_mcp_contract.py). Introduce a new view
version for incompatible changes.

## Install on disposable PostgreSQL

Use an empty dedicated PostgreSQL 16 database with pgvector installed in
`public` as in the IDS development image. Run from the IDS root. Explicitly set
`DATABASE_URL` to its SQLAlchemy asyncpg URL. Verify the target before running
commands. For psql, use a separate libpq service or environment variables
pointing to the **same** database. Do not put passwords in source control.

1. As administrator, enable the extension with
   `CREATE EXTENSION IF NOT EXISTS vector;` in the disposable database.
2. On fresh installs, upgrade through the merge of the chat index and saved
   search revisions. Initialize the two externally managed tables using IDS's
   PGVector configuration. This does not ingest or embed documents.

```powershell
uv run alembic upgrade ab32cd620ad7
uv run python -c "import asyncio; from core.dependencies import vector_store; asyncio.run(vector_store.acreate_collection())"
```

3. Run `uv run alembic upgrade head` and `uv run alembic current`.
   On an existing installation with both LangChain tables, skip step 2.
   Review pending revisions first. In particular, `f35b8df6bd19` renames
   duplicate saved searches. B1 ends at `b10df167c531`.
4. A cluster administrator provisions the role once. Run grants as a database
   administrator on each target, including after re-creating the views.

```powershell
psql -X -v ON_ERROR_STOP=1 -f deployment/database/provision_mcp_role.sql
psql -X -v ON_ERROR_STOP=1 -f deployment/database/grant_mcp_access.sql
```

5. After verifying privileges, use interactive psql as the role administrator.
   Set a unique secret with `\password docintel_mcp_ro` and then run
   `ALTER ROLE docintel_mcp_ro LOGIN;`. Keep the login secret separate from IDS.

The role starts with NOLOGIN. A duplicate role name fails provisioning. Check
the existing role and its ownership before reusing it. The grant script checks
for elevated privileges and memberships, resets grants on relations in
`public` and `mcp_contract`, then checks effective access including PUBLIC.
An error rolls back the script. It cannot revoke pre-existing privileges from
other principals. Review PUBLIC grants, other schemas, SECURITY DEFINER
functions, temporary object privileges and access to other databases at the
cluster level before enabling a service login. No shared permissions are changed.
Use a trusted migration owner with access to the IDS tables. Keep default
view-owner permission checks. The reader has no base table grants.

The login defaults to read-only transactions with bounded connections and
timeouts. The grants enforce the restriction even in read-write transactions.
Its search path is `pg_catalog, mcp_contract`. Qualify pgvector types and
operators, e.g. `embedding OPERATOR(public.<=>) $1::public.vector`.
All clearance levels can be present. Every future content query must enforce
verified clearance, ownership or grants (`owner_id`), and target restrictions via the document version, and
explicitly select current versions when history was not requested.

## Verify the collection before activation

Run `scripts/audit_mcp_embeddings.sql` as the IDS owner in a read-only session.
Review dimensions, missing IDs, duplicates, unmatched versions and chunks,
stale text and indexed versions without chunks. These are counts over joined
rows. The audit never selects the text or vectors as output. Reconcile any
issues with ingestion records before activation.

An empty registry deliberately leaves both embedding views empty. Dimensions
alone cannot establish model identity. Verify provider, immutable model
revision, normalization, query/document prefixes, provider-specific query
instructions and the provenance of the entire collection against ingestion
records. If evidence is missing or mixed, leave it inactive. The v1 registration
script assumes IDS's cosine distance and takes psql variables. Example for an
isolated synthetic collection only, with a two-dimensional test model:

```powershell
psql -X -v collection_name=sample -v provider=test -v model_id=fixture -v model_revision=r1 -v embedding_dimension=2 -v normalization=unit -v query_prefix= -v document_prefix= -f deployment/database/register_mcp_model.sql
```

This owner-only operation inserts one verified row. It fails for absent, empty,
mixed-dimension or already registered collections. It cannot verify model
identity. Run with ingestion quiesced. The registry is manually maintained.
Deactivate the registration before a model change or collection replacement,
then re-audit. Do not expose an unverified collection to retrieval.

## Verify and roll back

Use an empty migrated disposable database. Set `TEST_DATABASE_URL` to the
asyncpg owner URL and `TEST_MCP_DATABASE_URL` to the reader URL on the same
database. The test owner must be able to SET ROLE to the test reader. Run
`uv run pytest test/test_mcp_contract.py -q`. Fixtures use synthetic rows
and roll back. Validate upgrade and downgrade separately on the disposable
database with an empty registry:

```powershell
uv run alembic downgrade ab32cd620ad7
uv run alembic upgrade head
psql -X -v ON_ERROR_STOP=1 -f deployment/database/grant_mcp_access.sql
uv run pytest test/test_mcp_contract.py -q
```

The downgrade refuses to drop any populated registry. Preserve and reconcile
its records separately before an authorized rollback. It leaves IDS data,
LangChain tables, pgvector and the cluster role intact. Revoke login separately
if retiring the service. Never point the tests at an application database.
