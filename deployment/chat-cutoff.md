# Chat follow-ups and HTTP 409

The API checks conversation ownership, then rejects restricted conversations before saving a message or invoking LangGraph. A successful chat list request can contain restricted rows. When startup logs say `CHAT_LEGACY_MAX_CONVERSATION_ID is unset`, a new chat can stream one answer, but its saved ID cannot be reused. New Chat starts a separate thread and does not carry over the prior prompt, attachments or answer.

## Implementation and rollout

1. Ship the chat page and sidebar together. They use the API's `is_restricted` flag and handle a write conflict by refreshing the list and active history. Never retry the prompt automatically.
2. For an existing cutover, recover the approved integer for **this database** from the change record. Keep it fixed across replicas and restarts. Recomputing today's maximum could restrict valid conversations created after the cutover.
3. If no approved value exists, schedule the maintenance procedure below. Until then leave the setting unset. Never guess a smaller value to restore history.
4. An authorized operator sets `CHAT_LEGACY_MAX_CONVERSATION_ID` in the API deployment configuration, restarts all API replicas and resumes workers. Verify the startup warning is gone and run the checks below.

## First cutover only

Follow the [Phase 0 change procedure](../documents_audit_and_plan.md) including approvals and the permission audit. Stop the API, all Celery workers and other chat writers. Confirm the target database and schema for both the application (`DATABASE_URL`) and LangGraph (`HOST`, `POSTGRES_PORT`, `POSTGRES_DB`). Confirm the table names and full read visibility. If these tables are in different databases or the schema is uncertain, stop and have the DBA reconcile them before proceeding.

Run this read-only check during the approved window. It returns aggregate IDs and counts without exposing messages or checkpoint contents.

```sql
BEGIN TRANSACTION READ ONLY;
WITH threads AS (
    SELECT thread_id FROM checkpoints
    UNION ALL SELECT thread_id FROM checkpoint_blobs
    UNION ALL SELECT thread_id FROM checkpoint_writes
)
SELECT (SELECT COALESCE(MAX(id), 0) FROM conversation) AS candidate_cutoff,
       COUNT(*) AS checkpoint_rows,
       COUNT(*) FILTER (WHERE thread_id IS NULL OR thread_id !~ '^[0-9]+$') AS invalid_rows,
       MAX(CASE WHEN thread_id ~ '^[0-9]+$' THEN thread_id::numeric END) AS max_thread_id
FROM threads;
COMMIT;
```

Stop on query errors, missing tables, invalid rows, or a maximum thread ID above the candidate. A null maximum is expected only with zero checkpoint rows. Use zero only on a verified empty installation without prior chat history or checkpoints. Confirm the next conversation ID will be above the cutoff without advancing or resetting the sequence. Record the approved cutoff, database identity and verification results in the change ticket.

## Acceptance and recovery

Use an authorized test account and synthetic prompts. Do not include document contents, credentials or prompts in diagnostics.

| Case | Expected result |
| --- | --- |
| Existing restricted chat | Masked title and history, notice and New Chat action. No rename, delete, feedback, regenerate or send. No stream POST from this chat. |
| Restriction changes while open | One rejected POST, then masked history and notice. No automatic second POST or assistant error bubble. |
| New Chat after configuration | Composer enabled. Send twice. Both streams complete and the second request reuses the first ID. Reopening shows both turns. |
| Cutoff unset in a test environment | First answer streams. After the list refresh the saved conversation is restricted. New Chat starts an independent request. |

If a new ID is rejected, verify the configured cutoff, database, replica consistency and ID sequence. On unexpected access, stop traffic, restore the last verified configuration or unset the value to restrict all history, restart and escalate. Do not lower the cutoff, delete checkpoints or disable the authorization check.
