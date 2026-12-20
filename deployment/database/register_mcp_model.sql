-- psql only. Run as IDS owner after verifying the full collection's provenance.
-- Bind the required variables with \set or -v. No default model is assumed.
\set ON_ERROR_STOP on
BEGIN;
INSERT INTO mcp_contract.embedding_model_registry (
    collection_id, collection_name, provider, model_id, model_revision,
    embedding_dimension, normalization, query_prefix, document_prefix,
    distance_metric, is_active, verified_at
)
SELECT c.uuid, c.name, :'provider', :'model_id', :'model_revision',
       :'embedding_dimension'::integer, :'normalization', :'query_prefix',
       :'document_prefix', 'cosine', true, CURRENT_TIMESTAMP
FROM public.langchain_pg_collection c
WHERE c.name = :'collection_name'
  AND EXISTS (SELECT FROM public.langchain_pg_embedding WHERE collection_id = c.uuid)
  AND NOT EXISTS (
      SELECT FROM public.langchain_pg_embedding e
      WHERE e.collection_id = c.uuid
        AND public.vector_dims(e.embedding) IS DISTINCT FROM :'embedding_dimension'::integer
  )
RETURNING collection_id AS registered_collection
-- gset requires exactly one row. Missing, empty or mixed collections fail.
\gset
COMMIT;
\echo 'Registered collection' :registered_collection
