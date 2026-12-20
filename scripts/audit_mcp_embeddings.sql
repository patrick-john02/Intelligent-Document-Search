-- Run with the IDS owner in a read-only transaction. Never infer the model
-- from its dimension. This returns counts, not document text or vectors.
WITH candidates AS (
    SELECT c.name AS collection_name, e.cmetadata AS meta,
           vector_dims(e.embedding) AS dims, e.document AS body
    FROM public.langchain_pg_embedding e
    JOIN public.langchain_pg_collection c ON c.uuid = e.collection_id
),
audit AS (
    SELECT e.*, dv.id AS version_id, dc.id AS chunk_row_id,
           dc.content IS DISTINCT FROM e.body AS content_differs,
           count(*) OVER (
               PARTITION BY e.collection_name, e.meta->>'document_version_id', e.meta->>'chunk_id'
           ) AS copies
    FROM candidates e
    LEFT JOIN public.document_version dv
      ON dv.id::text = e.meta->>'document_version_id'
     AND dv.document_id::text = e.meta->>'document_id'
    LEFT JOIN public.document_chunks dc
      ON dc.document_version_id = dv.id
     AND coalesce(nullif(dc.metadata->>'chunk_id', ''), dc.id::text) = e.meta->>'chunk_id'
)
SELECT collection_name, dims, count(*) AS joined_rows,
       count(*) FILTER (WHERE meta->>'document_id' IS NULL
                            OR meta->>'document_version_id' IS NULL
                            OR nullif(meta->>'chunk_id', '') IS NULL) AS missing_ids,
       count(*) FILTER (WHERE meta->>'document_version_id' !~ '^[0-9]+$'
                            OR meta->>'document_id' !~ '^[0-9]+$') AS invalid_ids,
       count(*) FILTER (WHERE version_id IS NULL) AS unmatched_versions,
       count(*) FILTER (WHERE chunk_row_id IS NULL) AS unmatched_chunks,
       count(*) FILTER (WHERE chunk_row_id IS NOT NULL AND content_differs) AS stale_text,
       count(*) FILTER (WHERE copies > 1) AS duplicate_rows,
       count(meta->>'embedding_model') AS model_tags,
       count(meta->>'model_revision') AS revision_tags
FROM audit
GROUP BY collection_name, dims
ORDER BY collection_name, dims;

SELECT count(*) AS indexed_versions_without_chunks
FROM public.document_version v
WHERE v.status = 'indexed'
  AND NOT EXISTS (SELECT FROM public.document_chunks c WHERE c.document_version_id = v.id);
