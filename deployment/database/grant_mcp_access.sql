-- Run as the database administrator after the IDS migration and after every
-- recreation of the views. Never change shared PUBLIC privileges here.
BEGIN;
DO $$
BEGIN
    IF EXISTS (
        SELECT FROM pg_roles
        WHERE rolname = 'docintel_mcp_ro'
          AND (rolsuper OR rolcreatedb OR rolcreaterole OR rolreplication OR rolbypassrls)
    ) OR EXISTS (
        SELECT FROM pg_auth_members WHERE member = 'docintel_mcp_ro'::regrole
    ) THEN
        RAISE EXCEPTION 'MCP requires an unprivileged role with no memberships';
    END IF;
    EXECUTE format('GRANT CONNECT ON DATABASE %I TO docintel_mcp_ro', current_database());
END $$;

REVOKE ALL ON SCHEMA mcp_contract FROM docintel_mcp_ro;
REVOKE ALL ON ALL TABLES IN SCHEMA mcp_contract, public FROM docintel_mcp_ro;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA mcp_contract, public FROM docintel_mcp_ro;
GRANT USAGE ON SCHEMA mcp_contract TO docintel_mcp_ro;
GRANT SELECT ON
    mcp_contract.v1_document_versions,
    mcp_contract.v1_chunks,
    mcp_contract.v1_parent_chunks,
    mcp_contract.v1_embedding_model,
    mcp_contract.v1_chunk_embeddings,
    mcp_contract.v1_duplicate_inputs,
    mcp_contract.v1_exact_duplicate_pairs
TO docintel_mcp_ro;

-- REVOKE cannot override access via PUBLIC, ownership or column grants.
DO $$
DECLARE
    reader constant regrole := 'docintel_mcp_ro'::regrole;
BEGIN
    IF has_database_privilege(reader, current_database(), 'CREATE')
       OR has_schema_privilege(reader, 'public', 'CREATE')
       OR has_schema_privilege(reader, 'mcp_contract', 'CREATE')
       OR EXISTS (
           SELECT FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname IN ('public', 'mcp_contract')
             AND c.relkind IN ('r','p','v','m','f')
             AND (has_table_privilege(reader, c.oid, 'INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER')
                  OR has_any_column_privilege(reader, c.oid, 'INSERT,UPDATE,REFERENCES')
                  OR (has_any_column_privilege(reader, c.oid, 'SELECT')
                      AND NOT (n.nspname = 'mcp_contract' AND c.relkind = 'v'
                               AND c.relname IN ('v1_document_versions', 'v1_chunks',
                                   'v1_parent_chunks', 'v1_embedding_model', 'v1_chunk_embeddings',
                                   'v1_duplicate_inputs', 'v1_exact_duplicate_pairs'))))
       ) OR EXISTS (
           SELECT FROM pg_sequence s JOIN pg_class c ON c.oid = s.seqrelid
           JOIN pg_namespace n ON n.oid = c.relnamespace
           WHERE n.nspname IN ('public', 'mcp_contract')
             AND has_sequence_privilege(reader, s.seqrelid, 'SELECT,UPDATE,USAGE')
       ) THEN
        RAISE EXCEPTION 'Unexpected effective MCP privileges. Review PUBLIC grants and ownership';
    END IF;
END $$;
COMMIT;
    