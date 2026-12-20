-- Run once per PostgreSQL cluster as a role administrator.
-- A name collision must stop provisioning. Do not silently adopt a role.
BEGIN;
CREATE ROLE docintel_mcp_ro NOLOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE
    NOINHERIT NOREPLICATION NOBYPASSRLS CONNECTION LIMIT 10;
ALTER ROLE docintel_mcp_ro SET default_transaction_read_only = on;
ALTER ROLE docintel_mcp_ro SET statement_timeout = '10s';
ALTER ROLE docintel_mcp_ro SET lock_timeout = '3s';
ALTER ROLE docintel_mcp_ro SET idle_in_transaction_session_timeout = '30s';
ALTER ROLE docintel_mcp_ro SET search_path = pg_catalog, mcp_contract;
COMMIT;
