# IDS and MCP retrieval parity

Run from IDS with the sibling `Document-Intelligence-MCP` checkout, both locked
Python environments prepared, Docker running, and local Ollama serving
`nomic-embed-text:latest` on port 11434. Use the normal IDS development
settings for unrelated required fields. Run in a separate process.

```powershell
uv run --locked python -m evals.retrieval.parity
```

The runner creates a new PostgreSQL 16 container with pgvector on loopback,
initializes LangChain between the two IDS migration steps, and provisions the
reader. It adds the missing `public` enum value to the disposable fixture only.
It creates 11 synthetic documents, 12 versions and 24 chunk embeddings, starts
the sibling MCP server with temporary RSA keys, and removes the container on
exit. It never uses the configured application database. It prints the Ollama
digest so you can check whether runs used the same model.

## What the check measures

The five input schemas must match after ignoring generated field titles.
The runner exercises the real LangChain tools and reads citations from
`ToolMessage.artifact`. It compares eight semantic, five keyword, five exact
reference, three type, three year, three targeted and three historical queries.
For each query it divides the intersection of the first five
(version ID, chunk ID) pairs by the larger returned count, capped at five.
The mean must reach 80%. The complete ordered citation lists and text must
match, and the expected version must appear in the first five. Separate
checks cover both fetch tools, missing authorization, forged arguments,
inaccessible versions, deleted and unindexed records, and signed target lists.

The candidate pool is 20, RRF uses 60 and both rerankers are disabled.
Latency is nearest-rank p50/p95 over 30 tool calls per implementation.
IDS runs first within each pair. MCP includes signing and session setup.
Small fixtures, warm caches and call order limit performance conclusions.
The synthetic judgments check expected versions, not real archive relevance.

## Enable or roll back

Keep `TOOLS_SOURCE=local` until the embedding registration and actual served
model agree. Configure the MCP reader, domains, stateless HTTP and public key
as described in the sibling README. Set `MCP_URL` to that endpoint, for example
`http://127.0.0.1:8001/mcp` if MCP runs on port 8001. Use HTTPS off loopback.
Provide the matching private PEM only to IDS via `MCP_PRIVATE_KEY_FILE`.
Both issuer settings default to `ids`. Keep key files outside the repositories.

Set `RESEARCHER_TOOLS_SOURCE=mcp` for the five tools or
`DOC_ANALYSIS_TOOLS_SOURCE=mcp` for document reads including comparison inputs.
Set `TOOLS_SOURCE=mcp` to enable both unless overridden. Restart IDS after
changing flags or keys. For rollback clear both overrides, set the global
flag to `local` and restart. An MCP failure never retries through local tools.

MCP reads indexed chunks only. It cannot read files from disk or resolve
pasted comparison text as a document. Comparison uses the same 6,000-character
fetch limit and OCR warning as document reads. Recheck chunk coverage before
any cutover. No production switch is part of the evaluation.

## Duplicate checks

The run also compares the archive review's duplicate check with `DUPLICATES_SOURCE`
set to `local` and then `mcp`. Seven cases cover exact, near-identical, unrelated and
long documents for users who may and may not read them. Documents, match types and
scores must all agree. A forbidden source must be reported as not checked.

Two differences are expected on real data. IDS looks at the five nearest chunks for
similar meaning, including the source's own, so MCP can find matches that IDS misses.
IDS also compares the source's extracted text with the other document's joined chunks,
including any OCR warning. MCP compares extracted text on both sides, so scores can
differ slightly.

To switch, enable the `duplicates` domain in MCP and set `DUPLICATES_SOURCE=mcp`, then
restart the API and the Celery worker. To roll back, set it to `local` and restart both.
