# Disposable PostgreSQL for security tests

Use a fresh `pgvector/pgvector:pg16` container with an empty database and a
loopback-only port. Use synthetic test fixtures exclusively. Never use production
databases, records, dumps, credentials, or a real application `.env`. Keep this
container dedicated to the test run and discard its data at teardown.

`DATABASE_URL` and `TEST_DATABASE_URL` use the disposable database administrator.
The search fixtures create, populate, and drop their own schemas.
`TEST_MCP_DATABASE_URL` uses the separate `docintel_mcp_ro` login in the **same**
database. The MCP tests compare the database, server address and port across both
connections. They exercise the reader's grants on the MCP contract views and
verify denial of base-table access and writes. Keep `public.documents` empty
before and after the run. The MCP suite adds synthetic rows in a transaction
that it rolls back. Keep other applications and writers disconnected.

## Provision and run locally

Run the following in a fresh PowerShell session from a worktree with no
application `.env`. Docker needs to be running in Linux-container mode. Check
each command's result before proceeding. Use the same session for all blocks
so the process environment carries the test settings.

```powershell
uv sync --frozen
$env:POSTGRES_USER = 'postgres'
$env:POSTGRES_DB = 'ids_security_test'
$env:POSTGRES_PASSWORD = [Guid]::NewGuid().ToString('N')
$readerPassword = [Guid]::NewGuid().ToString('N')
$db = docker run --rm --detach --publish 127.0.0.1::5432 `
  --env POSTGRES_USER --env POSTGRES_DB --env POSTGRES_PASSWORD `
  --env POSTGRES_INITDB_ARGS=--auth-host=scram-sha-256 pgvector/pgvector:pg16
```

Run `pg_isready` until it reports that it is accepting connections. The TCP check
waits for the final server after the container's temporary initialization server
has shut down.

```powershell
docker exec $db pg_isready -h 127.0.0.1 -U postgres -d ids_security_test
$binding = docker port $db 5432/tcp
if ($binding -notmatch '^127\.0\.0\.1:([0-9]+)$') { throw "Unexpected database binding: $binding" }
$env:HOST = '127.0.0.1'
$env:POSTGRES_PORT = $Matches[1]
$target = "${env:HOST}:${env:POSTGRES_PORT}/${env:POSTGRES_DB}"
$env:DATABASE_URL = "postgresql+asyncpg://${env:POSTGRES_USER}:${env:POSTGRES_PASSWORD}@$target"
$env:CORS_ORIGINS = 'http://localhost:3000'
$env:GROQ = 'test-groq'
$env:GOOGLE_API_KEY = 'test-google'
$env:SECRET_KEY = 'security-gate-test-only-signing-key'
$env:ALGORITHM = 'HS256'
$env:EMBEDDING_PROVIDER = 'ollama'
```

Confirm the disposable target using `docker port $db 5432/tcp` and `$target`
before running either Alembic command or initializing the collection. Follow
the [database contract setup](README.md#install-on-disposable-postgresql) in
order. Install `vector` explicitly in `public`. Alembic sets up `pg_trgm` and the
text-search schema. The collection initializer creates the two LangChain tables
without ingesting or embedding documents.

```powershell
function Invoke-TestSql {
    $input | docker exec -i $db psql -X -v ON_ERROR_STOP=1 -U postgres -d ids_security_test @args
    if ($LASTEXITCODE -ne 0) { throw 'Disposable PostgreSQL command failed' }
}

Invoke-TestSql -c 'CREATE EXTENSION vector'
uv run --no-sync alembic upgrade ab32cd620ad7
uv run --no-sync python -c 'import asyncio; from core.dependencies import vector_store; asyncio.run(vector_store.acreate_collection())'
uv run --no-sync alembic upgrade head
uv run --no-sync alembic current
Get-Content -Raw deployment/database/provision_mcp_role.sql | Invoke-TestSql -f -
Get-Content -Raw deployment/database/grant_mcp_access.sql | Invoke-TestSql -f -
"$readerPassword`n$readerPassword" | Invoke-TestSql -c '\password docintel_mcp_ro'
Invoke-TestSql -c 'ALTER ROLE docintel_mcp_ro LOGIN'
Invoke-TestSql -c 'SELECT count(*) FROM public.documents'
```

Confirm the document count is zero. The role starts with `NOLOGIN`. Enable it
only after the grant script verifies its effective access and you set its
password. The role defaults to read-only transactions. Its relation grants
allow reads from the approved views even when a test requests a read-write
transaction, while denying access to the underlying tables.

```powershell
$env:TEST_DATABASE_URL = $env:DATABASE_URL
$env:TEST_MCP_DATABASE_URL = "postgresql+asyncpg://docintel_mcp_ro:$readerPassword@$target"
Remove-Item Env:REQUIRE_SECURITY_DB_TESTS -ErrorAction SilentlyContinue
uv run --no-sync pytest test/test_search_api.py test/test_document_views.py test/test_access_filter_parity.py test/test_legacy_chat_containment.py test/test_archive_proposal_containment.py test/test_mcp_contract.py -q -rs
Invoke-TestSql -c 'SELECT count(*) FROM public.documents'
```

On a checkout that includes the Backend gate plugin and inventory, reproduce
the CI invocation by setting `REQUIRE_SECURITY_DB_TESTS=1` and
`SECURITY_GATE_REPORT` to a fresh writable file path, then running exactly
`uv run pytest test/ -p test.security_gate`. The workflow requires a zero exit
code, a report with `status: pass`, and a SHA-256 matching the inventory bytes
committed at `HEAD`. It attempts to upload the report after a failed run.

## Teardown

Run teardown even if provisioning or the tests fail. The container's `--rm`
flag removes its anonymous storage when it stops. Close the dedicated shell
to discard its connection URLs, passwords, and dummy settings.

```powershell
docker stop $db
docker ps -a --filter "id=$db"
```

## Handoff B verification at `824d283`

Local verification used the frozen lockfile, Python 3.11.15, PostgreSQL 16.14,
and pgvector 0.8.5. Alembic reported `ddd908abb353 (head)`.
`docintel_mcp_ro` could log in and select from `mcp_contract.v1_chunks`.
Its default transactions were read-only. It had no elevated role attributes,
no `SELECT` on `public.documents`, and no `CREATE` on schema `public`.
Both asyncpg URLs targeted the same disposable database on loopback.
`public.documents` contained zero rows before and after the tests. The
container was stopped and Docker confirmed its removal.

With `REQUIRE_SECURITY_DB_TESTS` unset, the full `test/` run exited 1 with
324 passed, 19 failed, and zero skipped. These modules include the
PostgreSQL-backed cases. Their counts include any unit cases in the same files.

| Module | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| `test_search_api` | 9 | 3 | 0 |
| `test_document_views` | 51 | 6 | 0 |
| `test_access_filter_parity` | 5 | 0 | 0 |
| `test_legacy_chat_containment` | 1 | 2 | 0 |
| `test_archive_proposal_containment` | 0 | 2 | 0 |
| `test_mcp_contract` | 7 | 1 | 0 |

The MCP guard `test_contract_types_and_permissions` failed because the
migrated and granted `v1_duplicate_inputs` and `v1_exact_duplicate_pairs`
views are absent from its expected view inventory. The migrations, grants,
and contract test match `5a81ecb` for this check. Refer the mismatch to the
Architect under the Phase 0 baseline guard stop rule before integration.

With `REQUIRE_SECURITY_DB_TESTS=1`, the fixed CI command exited 1 when pytest
could not import `test.security_gate`. It wrote no report, as expected on this
base. The workflow passed actionlint 1.7.12 and Bash syntax checks. The
report validator accepted a matching committed-inventory hash and rejected
a missing report, a failed status, and a hash mismatch.
