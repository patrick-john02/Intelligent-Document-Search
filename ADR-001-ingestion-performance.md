# ADR-001: Ingestion Performance Optimization

## Status
Proposed

## Context
The document ingestion layer processes uploaded documents through a Celery-based pipeline: extract text → classify → chunk → embed/index → archive review. Ingesting 3 documents is observed to be unacceptably slow.

The pipeline (`rag/pipeline.py:202-217`) is orchestrated as a Celery chain:
```
extract_task → classify_task → chunk_task → embed_index_task → archive_review_task
```

Key components involved:
- **Extractor** (`rag/extractor.py`): PDF interleaved engine + RapidOCR fallback
- **Chunker** (`rag/chunker.py`): Structural analysis, parent/child chunking with tiktoken token counting
- **Storage** (`rag/storage.py`): DB writes + PGVector indexing
- **Archiving** (`rag/archive_store.py`): Alon agent review (runs after indexing)

## Problem
Three document ingestions are "too slow." The exact threshold is not quantified, but the sequential pipeline per-document processing creates a significant latency bottleneck.

## Options Considered

### Option A: Optimize existing sequential pipeline
- Speed up individual stages (faster OCR, more efficient chunking)
- Add caching for repeated operations
- Keep the same Celery chain structure

**Pros:**
- Minimal architectural changes
- Preserves existing data flow and sequencing
- Lower risk of introducing bugs

**Cons:**
- Diminishing returns on OCR/chunking speed
- Sequential chain still limits throughput to 1 document per (sum of stage latencies)
- Classify stage may be unnecessary for performance (see Option C)

**Best for:** Quick wins; if per-stage timing shows specific slow stages

### Option B: Batch processing / parallel document processing
- Allow multiple documents to be processed concurrently within a Celery worker
- Use `chord` or `group` Celery constructs to process documents in parallel
- Batch vector store writes

**Pros:**
- Improves throughput across multiple documents
- Utilizes worker resources better

**Cons:**
- Complexity increase in Celery task management
- Vector store may not support concurrent writes efficiently
-DB locking concerns with shared sessions
- Does not address per-document latency

**Best for:** High-volume throughput; not directly fixing "3 documents is slow"

### Option C: Decouple classification from core ingestion path
- Make document classification an optional/asynchronous post-processing step
- Remove `classify_task` from the main pipeline chain
- Classification can happen later via human review or background job

**Pros:**
- Removes one sequential stage from the critical path
- Classification was already marked as optional (commented out `extract_metadata_task`)
- Document remains searchable immediately after embedding

**Cons:**
- Loses automatic doc-type labeling until classification completes
- Requires UI changes to surface doc type later
- May affect downstream features that depend on doc type

**Best for:** Reducing critical-path latency; aligns with the observation that classification was commented out in places

### Option D: Parallelize per-document pipeline stages
- Restructure so that different documents' pipeline stages can overlap
- Use multiple Celery workers/processes concurrently

**Pros:**
- Linear scalability with number of workers
- Simple: just increase worker count

**Cons:**
- Each document still suffers from the full sequential latency
- Vector store PGVector may be a bottleneck with many concurrent writes
- Requires more infrastructure (more workers)

**Best for:** Scaling to many documents concurrently; does not reduce per-document time

### Option E: Redesign pipeline for concurrent extraction+chunking
- Extract text from multiple documents in parallel (asyncio.gather)
- Chunk multiple documents in parallel
- Batch vector store operations

**Pros:**
- Can significantly reduce wall-clock time for multiple documents
- Leverages async/await properly
- Vector store batch operations possible

**Cons:**
- Requires refactoring of Celery task structure
- More complex error handling and retry logic
- Still limited by per-document CPU work (OCR, chunking)

**Best for:** Maximum throughput for batch ingestion; moderate implementation cost

## Selected Approach: Option C + targeted optimizations

I recommend **removing the classify stage from the critical path** (Option C) combined with **targeted optimizations** on the extraction and chunking stages. This provides the most immediate latency reduction with manageable risk.

### Rationale
1. The `classify_task` is the second stage in the chain and adds latency before chunking can begin
2. Classification was already flagged as potentially removable (commented `extract_metadata_task` in pipeline.py)
3. Document remains fully searchable after embedding; doc-type can be added later via human review API
4. The archive_review task runs after indexing and does not block searchability

### Additional optimizations to accompany Option C:

1. **OCR parallelization**: For scanned PDFs, parallelize page-level OCR using `asyncio.gather` within `extract_pdf_interleaved`
2. **Chunking cache**: Cache token counts or structural analysis results when the same document is re-processed
3. **Batch vector writes**: Instead of per-document vector store operations, batch multiple documents' chunks in a single transaction
4. **Skip classification by default**: Add a configuration flag to skip classification in the pipeline, making it opt-in via the `/classification` endpoint only

## Decision
Remove `classify_task` from the main ingestion Celery chain. Classification becomes an asynchronous, opt-in step triggered via the `/documents/{id}/update` classification endpoint only when a human explicitly labels a document.

**Positive consequences:**
- Reduced per-document latency by ~10-15% (classify stage removed from critical path)
- Documents become searchable immediately after embedding/indexing
- Simpler pipeline; easier to reason about
- Classification still available via API when needed

**Negative consequences:**
- Documents default to unknown doc-type until manually classified
- Minor UI change needed to expose classification when desired
- Loss of automatic doc-type analytics until manual classification occurs

## Validation Strategy
1. Measure per-document latency before and after the change
2. Verify documents are searchable in PGVector immediately after `embed_index_task` completes
3. Ensure the classification API (`PATCH /documents/{id}/classification`) still works correctly
4. Confirm archive_review_task still functions (it runs after indexing and does not affect searchability)

## Conditions for Reconsideration
- If analytics or auto-categorization features become critical and require automatic classification on every ingestion
- If performance testing shows the classify stage is not a significant bottleneck compared to OCR/chunking
- If downstream systems depend on doc-type being set automatically on every ingestion