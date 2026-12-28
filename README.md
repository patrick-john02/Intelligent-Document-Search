# Intelligent Document Search

A document archiving and retrieval application that turns uploaded files into a searchable knowledge base. Search by keywords or meaning, ask questions about your documents, and manage records through a role-based web dashboard.

The application combines a Next.js frontend, a FastAPI backend, and a LangGraph multi-agent workflow. PostgreSQL stores records, embeddings, and conversation state, while Celery processes document ingestion in the background.

## Features

- **Document management:** upload files, track versions, organize categories, and manage archive records.
- **Text extraction and OCR:** process digital documents and scanned pages using Kreuzberg, AnyDoc, and RapidOCR, with quality checks and fallback extraction.
- **Hybrid retrieval:** combine vector similarity with PostgreSQL lexical search and rerank results for relevance.
- **Document chat:** use specialist agents for research, document analysis, records lookup, and reporting, with source references and streamed responses.
- **Assisted archiving:** classify documents and review proposed archive changes.
- **Access control:** authenticate users, apply roles and document clearance levels, and manage sessions.

The upload API accepts `pdf`, `doc`, `docx`, `ppt`, `xlsx`, `xls`, `txt`, `csv`, `png`, `jpg`, `jpeg`, `webp`, `tiff`, and `bmp`. Extraction results depend on file contents and the available extraction engines.

## Technology stack

| Layer | Technologies |
| --- | --- |
| Frontend | Next.js 16, React 19, TypeScript, Material UI |
| API | FastAPI, SQLAlchemy, Alembic |
| Agent orchestration | LangChain, LangGraph |
| Chat and vision | Groq; Google Gemini for the supervisor |
| Embeddings and reranking | Ollama or Cloudflare Workers AI |
| Storage | PostgreSQL 16 with pgvector; local document files |
| Background processing | Celery, Redis |
| Extraction | Kreuzberg, AnyDoc, RapidOCR, PDF and Office parsers |

## Local setup

The commands below use **PowerShell**, run from the repository root unless stated otherwise. Docker Compose starts the database and Redis; the API, worker, and frontend run separately on your machine.

### 1. Prerequisites

- Python **3.11 or newer** and `uv`.
- Node.js compatible with the frontend's Next.js version, plus npm.
- Git, including access to the Git dependency declared in `pyproject.toml`.
- Docker with Docker Compose.
- Ollama for the local embedding and reranking configuration below.
- Groq and Google Gemini API keys for the configured chat agents.

### 2. Install dependencies

```powershell
uv sync
cd frontend
npm install
cd ..
```

### 3. Configure the environment

For a new checkout, copy the example file. If `.env` already exists, edit it directly.

```powershell
Copy-Item .env.example .env
```

Use the following settings for a local database and Ollama embeddings, replacing the API key and secret placeholders:

```dotenv
HOST=localhost
POSTGRES_USER=postgres
POSTGRES_PASSWORD=postgres
POSTGRES_DB=intelligent_document_search
POSTGRES_PORT=5432
DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/intelligent_document_search
REDIS_URL=redis://localhost:6379/0

DOCUMENT_PATH=./documents/
CORS_ORIGINS=http://localhost:3000

GROQ=your-groq-api-key
GROQ_MODEL=openai/gpt-oss-120b
GOOGLE_API_KEY=your-google-api-key
GEMINI_MODEL=gemini-3.1-flash-lite

OLLAMA_BASE_URL=http://localhost:11434
EMBEDDING_PROVIDER=ollama
EMBEDDING_MODEL=nomic-embed-text
EMBEDDING_TOKENIZER=nomic-ai/nomic-embed-text-v1.5
RERANKER_PROVIDER=ollama
RERANKER_MODEL=qwen2.5:1.5b-instruct

SECRET_KEY=replace-with-a-random-secret
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=30
LANGCHAIN_TRACING_V2=false
```

**Enable chat follow-ups.** Set `CHAT_LEGACY_MAX_CONVERSATION_ID` in the API environment before starting chat. Use `0` only for a verified empty installation with no prior conversations or LangGraph checkpoints. For an existing installation, use the fixed cutoff recorded during the [security cutover](documents_audit_and_plan.md). If no cutoff was recorded, follow the [chat cutoff runbook](deployment/chat-cutoff.md) before setting it. Never recalculate it on each restart.

When this setting is missing, a first message can stream successfully, but every saved conversation is restricted. After configuring the cutoff, restart the API and send two messages in a new chat. Conversations at or below the cutoff remain restricted.

Generate a random value for `SECRET_KEY` with:

```powershell
uv run python -c "import secrets; print(secrets.token_hex(32))"
```

The example file currently mixes a Cloudflare model name with the Ollama provider and repeats `EMBEDDING_DIMENSION`. Replace conflicting entries instead of appending another copy. Setting `EMBEDDING_DIMENSION` alone does not change the model's output.

The frontend defaults to `http://localhost:8000/api`. To override it, create `frontend/.env.local`:

```dotenv
NEXT_PUBLIC_API_URL=http://localhost:8000/api
```

### 4. Start infrastructure and download models

```powershell
docker compose --env-file .env -f deployment/docker-compose.yml up -d postgres redis
ollama pull nomic-embed-text
ollama pull qwen2.5:1.5b-instruct
```

Ensure Ollama is running at `http://localhost:11434`. The PostgreSQL container enables pgvector when it initializes a fresh database volume.

### 5. Apply migrations and seed development data

On a **fresh** database, initialize the LangChain tables between the two Alembic
steps below. Existing installations with both PGVector tables can skip the
first two commands and start at `upgrade head`. See the
[MCP database contract](deployment/database/README.md) for prerequisites,
read-only role setup, model verification and rollback.

```powershell
uv run alembic upgrade ab32cd620ad7
uv run python -c "import asyncio; from core.dependencies import vector_store; asyncio.run(vector_store.acreate_collection())"
uv run alembic upgrade head
uv run alembic current
$env:PYTHONUTF8 = "1"
uv run python seed.py
```

The repository already contains Alembic configuration and migrations. Create new migrations only when changing the schema.

`seed.py` creates roles, categories, statuses, and starter users. It also resets matching users' passwords and roles, so use it for development data.

| Role | Username | Development password |
| --- | --- | --- |
| Developer / Super Admin | `developer` | `Admin123!` |
| Admin Officer | `admin_user` | `Admin123!` |
| Staff | `staff_user` | `Staff123!` |

### 6. Start the application

Keep each process running in its own terminal.

**Terminal 1 — API, from the repository root:**

```powershell
uv run python run.py --reload
```

`run.py` selects an event loop compatible with the PostgreSQL conversation checkpointer on Windows.

**Terminal 2 — ingestion worker, from the repository root:**

```powershell
uv run celery -A rag.worker worker -Q default,ocr --pool=solo -l info
```

This single worker listens to both the `default` and `ocr` queues. The solo pool is suitable for local Windows development.

**Terminal 3 — frontend:**

```powershell
cd frontend
npm run dev
```

| Service | Address |
| --- | --- |
| Web application | http://localhost:3000 |
| Interactive API documentation | http://localhost:8000/docs |
| Alternative API documentation | http://localhost:8000/redoc |

### 7. Try the workflow

1. Open the web application and sign in with a seeded account.
2. Upload a document and wait for background processing to finish.
3. Search for a phrase or ask a natural-language question about the document.
4. Open the results and inspect the referenced source material.
5. Use chat for document research, analysis, or records questions.

## Optional configuration

### pgAdmin

```powershell
docker compose --env-file .env -f deployment/docker-compose.yml up -d pgadmin
```

Open http://localhost:5050 and sign in with `admin@admin.com` / `admin`. These local pgAdmin credentials are separate from application accounts.

When registering the database in pgAdmin, use `postgres` as the host, port `5432`, and the database credentials from `.env`. pgAdmin connects through the Docker network.

### Cloudflare embeddings and reranking

To use the supported Cloudflare providers, configure:

```dotenv
EMBEDDING_PROVIDER=cloudflare
CLOUDFLARE_EMBEDDING_MODEL=@cf/qwen/qwen3-embedding-0.6b
EMBEDDING_TOKENIZER=Qwen/Qwen3-Embedding-0.6B
CLOUDFLARE_ACCOUNT_ID=your-account-id
CLOUDFLARE_API_TOKEN=your-api-token
RERANKER_PROVIDER=cloudflare
CLOUDFLARE_RERANKER_MODEL=@cf/baai/bge-reranker-base
```

Existing embeddings must be regenerated when switching models: Nomic and Qwen3 produce vectors with different dimensions. Review [the re-embedding utility](scripts/reembed_vectors.py) before migrating stored vectors. Some classification functionality also uses Ollama, so keep its configuration available.

### Hosted PostgreSQL / Supabase

Set `DATABASE_URL` to the target database's asyncpg connection URL, ensure the `vector` extension is enabled, then run the same Alembic migration commands. Both the application database and the LangGraph checkpointer use this configuration. The local PostgreSQL container is unnecessary when using a hosted database.

## Project structure

```text
agents/        Supervisor and specialist agent workflows
alembic/       Database migrations
api/           Routes, request/response schemas, and database models
core/          Configuration, database connections, and authentication
deployment/    Docker configuration and database initialization
documents/     Local document storage
frontend/      Next.js web application
guardrails/    Agent guardrails
rag/           Extraction, classification, chunking, indexing, and workers
rag_eval/      RAG evaluation package
scripts/       Maintenance utilities
test/          Automated tests and manual diagnostic scripts
tools/         Agent tools for search, analysis, and archive operations
main.py        FastAPI application
run.py         Backend launcher with Windows event-loop support
seed.py        Development data seeding
```

## Development

After changing database models, generate and review a migration before applying it:

```powershell
uv run alembic revision --autogenerate -m "describe schema change"
uv run alembic upgrade head
```

Frontend checks, from `frontend/`:

```powershell
npm run lint
npm run build
```

The `test/` directory includes automated tests and scripts that call live services. Inspect a test's requirements before running it against your configured database. See [the RAG evaluation guide](rag_eval/README.md) for the separate evaluation package.

## Troubleshooting

| Problem | What to check |
| --- | --- |
| Uploads stay queued | Redis is running, and the Celery worker listens to both `default` and `ocr`. |
| Database connection fails | `DATABASE_URL` matches the running database; check containers with `docker compose --env-file .env -f deployment/docker-compose.yml ps`. |
| Search reports incompatible vector dimensions | The active embedding model matches the model used for stored chunks. Regenerate embeddings after a model switch. |
| Ollama model is unavailable | Ollama is running, the configured model has been pulled, and `OLLAMA_BASE_URL` is correct. |
| Chat follow-up returns HTTP 409 | Check the [chat cutoff runbook](deployment/chat-cutoff.md). A new chat supports only one turn while the cutoff is unset. |
| Chat fails or hangs on Windows | Start with `uv run python run.py --reload`; check provider credentials and database connectivity. |
| Frontend cannot reach the API | The API is running on port 8000, `NEXT_PUBLIC_API_URL` includes `/api`, and `CORS_ORIGINS` includes the frontend origin. Restart the frontend after changing its environment file. |

## License

Released under the [MIT License](LICENSE.md).
