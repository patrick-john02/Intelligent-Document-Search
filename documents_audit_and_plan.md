# Documents Module — Audit & Implementation Plan

- **Revision:** 4.4 (2026-12-28)
- **Defect-reproduction baseline:** `5a81ecb`
- **Implementation baseline:** `ad6e1db` (PR #10)
- **Status:**
  - **Phase 0 implementation authorized.** The approved mitigation for legacy-chat exposure is migration-free containment (P0.13), including the limited UI exception (Part B2). One residual risk is **explicitly accepted** by the user (§A2b, RR5).
  - **Main is under a do-not-deploy restriction** until all Phase 0 exit criteria are met. Deployment stays subject to §A8, the regression tests, records-authority approvals and the stop-and-escalate conditions.
  - Phases 1–4: **planning only.**
  - Part C: cross-repository MCP security-audit handoff.

**Revision history**
- **R1.** Re-verified audit and Phase 0.
- **R2.** Clearance and declassification policy.
- **R3.** Clearance + grant on every surface (D23 hotfix); historical-chat design; cache policy; MCP audit; RR4 access review.
- **R4.**
  - **Superusers lose implicit document access** (ADR-DOC-10).
  - **All clearance changes are frozen in Phase 0** (CC2 revised).
  - **Legacy chat containment in Phase 0** using a conversation-ID boundary (ADR-DOC-11, P0.13).
  - Admin role gets no automatic `documents:read_all`.
  - Background-job identity rules (ADR-DOC-12).
  - **Legacy conversation recovery workflow** designed for Phase 1 (ADR-DOC-13, M6).
  - Consolidated consistency matrix, deployment prerequisites, final Phase 0 handoff.
- **R4.1.**
  - Phase 0 implementation authorized.
  - **Limited frontend exception for P0.13** (approved notice; composer and actions disabled; state derived from the backend).
  - An additive backend `is_restricted` flag to support it.
  - Placeholder and 409 texts aligned with the approved notice; nothing promises restoration.
  - Final task delegation (Part B for Backend, Part B2 for Frontend).
- **R4.2.**
  - Backend Engineer escalation accepted.
  - **D27** registered: archive-proposal disclosure. The requested ID "D26" was already assigned to legacy chat exposure in R4, so the next free ID is used.
  - **P0.14** added: read-time archive-proposal containment (ADR-DOC-14). No other approved decision is changed.
- **R4.3.** Accepted PR #10 history and the delivered P0.1 implementation, updated the implementation baseline and working-tree gate, prioritized closing the permission-alias exposure, and added a deployment permission audit.

- **R4.4.** Approved the F6 conversation-list response fix and the assertion changes for reconciliation findings #2-#5 only. The search compilation fixture repair is setup-only. P0.12 must eager-load the uploader's system role and role permissions.
  - Maintain a mandatory, function-level security inventory with minimum case counts. Removing entries or lowering minimums requires an approved decision.
  - Test enforcement for missing database settings, mandatory skips, missing or deselected cases, xfail/xpass, and allowed optional skips.
  - Local database skips and local R3-R5 commits are allowed. Merging into main requires an operational mandatory CI check that passes with the committed inventory and no skipped mandatory security tests. The separate deployment gate in A8, including the role_permissions audit in step 1a, is unchanged.
  - Backend owns pytest configuration, markers, hooks, the inventory and application tests. DevOps owns CI workflows, disposable PostgreSQL provisioning and infrastructure documentation. Work can proceed concurrently in isolated worktrees.
  - Push, merge, deployment and branch-protection changes each require separate authorization.

> Facts were verified against source on the baseline. **UNVERIFIED** marks items outside this repo. Code-level detail lives in Part B.

### Terminology

| Term | Meaning |
|---|---|
| **Security clearance** | Access level of a document (`documents.clearance_level`) or user ceiling |
| **Grant** | Right to read: owner, `documents:read_all`, or `documents:read_public` (public documents only). **Never implied by superuser status** (ADR-DOC-10) |
| **Readable** | Clearance within the viewer's levels **AND** a grant. `read_all` never bypasses clearance |
| **Technical administration** | User management and system dashboards (`is_superuser`, admin role IDs) |
| **Records administration** | Document access, document management, categories, clearance decisions. Requires explicit, records-authority-approved permissions |
| **Legacy conversation** | `conversation.id ≤ CHAT_LEGACY_MAX_CONVERSATION_ID`, i.e. created before Phase 0 cutover under the broken clearance-only model |
| **Provenance** | The documents whose content contributed to a chat message |
| **Document classification** / **Category** | Document type / archival grouping. Never altered by clearance operations, and vice versa |

---

## A1. Verified repository facts

| Area | Fact | Evidence |
|---|---|---|
| Stack | FastAPI 0.140.13, Starlette 1.3.1, python-multipart 0.0.32, SQLAlchemy 2.0.51 async + asyncpg 0.31, pytest 9.1.1 | `uv.lock` |
| Conventions | `expire_on_commit=False`; naive Manila timestamps on documents | `core/database.py:10`; `document.py:68-69` |
| RBAC | String permissions, none seeded. **Superuser → `{"*"}` and all clearance levels**, so the IT/developer account has implicit org-wide top-secret access | `core/security.py:74-81`; `tools/access/permissions.py:71-72`; `seed.py:74-88` |
| Technical-admin gates | User management checks `is_superuser`. The admin dashboard checks `is_superuser` or `system_role_id ∈ ADMIN_ROLE_IDS` | `user_management.py:26,46`; `admin_dashboard.py:59-67` |
| HTTP read policy | Clearance AND grant (`_source_visibility`) | `api/views/search.py:71-81` |
| RAG/dashboard read policy | **Clearance only (D23)** | `tools/documents/search.py:66-112`; `tools/analysis/fetch.py:65`; `tools/records/lookup.py:48,192`; `tools/reporting/reporting_tools.py:51`; `tools/analysis/detect_duplicates.py:64,109`; `agents/nodes.py:69`; `chat_view.py:68-77,165,424,527`; `dashboard.py:71-73`; `admin_dashboard.py:125-405` |
| Clearance write paths | Upload, and the `PATCH /update` `setattr` loop. The frontend never calls `PATCH /update` | `document_views.py:255-259,388` |
| Enum ordering trap | `document_enum` order ≠ clearance order | `alembic/versions/65ea336b85b2_*:97`; `seed.py:16-18` |
| Retrieval | Live version-ID resolver, then dense `$in` / lexical `ANY`; fail-closed on error; reused by parent context, duplicates and archive tools | `tools/documents/search.py:66-112,303-364,429-444` |
| MCP | Client signs `clearance_levels` and targets, with no grant claims. Read-only DB role over 7 views, which lack `created_by_id`. The server repo is not local | `tools/mcp_client.py:42-73`; `deployment/database/*.sql` |
| **Conversation boundary** | `conversation.id` is an immutable serial PK. `conversation.created_at` has **`onupdate=func.now()`**, so a rename changes it and it is **unusable** as a boundary. LangGraph `thread_id = str(conversation.id)` is the only thread mapping | `api/models/conversations.py:20-24`; `chat_view.py:479-482` |
| Graph invocation | `agent_app` is invoked only from `/talk` and `/talk/stream`, after `_prepare_turn`. Specialists are stateless; `AsyncPostgresStore` is unused; no summaries exist | `chat_view.py:415-484,602-787`; `agents/graph.py:40-41` |
| Chat surfaces exposing content or metadata | `GET /chat/list` (titles), `GET /{cid}/chats-lists`, `GET /{cid}/messages`, `PATCH /messages/{id}/feedback` (returns content), `GET/POST /{cid}/reports`, `PATCH /{id}` (rename), `DELETE /delete/{id}` (hard delete, cascade), `GET /dashboard/recent-citations` | `chat_view.py:113-216,789-940`; `dashboard.py:173-200` |
| Titles | Set from the user's first prompt (`content[:30]`) or the client, and renamable | `chat_view.py:446-450,789-815` |
| Provenance | `chat_messages_sources` comes from current-turn artifacts only. Eight tools emit no artifacts. Earlier turns flow into the model context | `chat_view.py:400-406,497-597`; `agents/nodes.py:159-199` |
| Reindex side effect | `chat_messages_sources.chunk_id` is `ON DELETE SET NULL`; reindex deletes chunks, so citation rows lose `chunk_id`. `document_version_id` survives | `conversations.py:77-79`; `rag/storage.py:82` |
| **Background jobs** | Ingestion tasks (extract, classify, chunk, embed, metadata, classification store) query **only the given `document_version_id`** (and the same document's versions), so they are capability-scoped. The archiving agent runs tools with the **uploader's** clearance | `rag/storage.py`, `rag/metadata.py:30-32`, `rag/classification/store.py`, `rag/archive_store.py:19-23,57`; `agents/archiving_agent/runner.py:230-291` |
| Caches | `_targets_cache` (60 s, keyed by ids + levels only); `_categories_cache` (non-sensitive) | `agents/nodes.py:27-100` |
| **Archive proposals (R4.2)** | The `archive_proposals.proposal` JSON is returned **verbatim** by `GET /archive/queue`, `GET /archive/version/{id}/latest` and `GET /archive/{id}` through `_to_response`. Only the **primary** document is checked (`archive_review_document_filters`) | `api/views/archive_review_views.py:32-197` |
| Proposal contents | `duplicates[]` = other documents' `document_id`, `title`, `match_type`, `similarity`. Free text (`title`, `summary`, `document_type_reason`, `key_fields`, `issues`, `suggested_new_type`, `series_year`, `department_order`) is LLM output from a dossier that lists **other documents' IDs, titles, types, shelf locations and similarity scores**, plus ReAct tool results (`find_similar_archived`, `check_duplicates`) that are not persisted. `suggested_shelf_location` and `shelf_location_reason` come from similar documents (with a count) on both paths. Guardrails append template issues, including a duplicate count | `agents/archiving_agent/schema.py`; `runner.py:109-205,255-272`; `tools/archiving/archive_tools.py:197-344,381-443` |
| Proposal paths | `model_name = "ml-fast-path"` marks deterministic template proposals (persisted by `save_alon_result`); every other model name is the LLM/ReAct path | `runner.py:244-253`; `rag/archive_store.py:69-78` |
| `error_message` | Raw exception text, `f"{type(e).__name__}: {e}"[:500]` | `runner.py:286-288` |
| Accept consumes proposal data | `POST /archive/{id}/accept` applies stored proposal values (title, type, year, department, shelf) when the reviewer sends no override | `archive_review_views.py:227-310` |
| Other proposal consumers | Admin dashboard and reporting tools read only `status` / `created_at` for primary documents (covered by P0.12). `agent_executions.output_summary` stores the summary or raw findings and is **exposed by no endpoint** (grep) | `admin_dashboard.py:247-263`; `tools/reporting/reporting_tools.py:46-57,125`; `rag/archive_store.py:36-50` |
| `DocumentAuditLogs` | Exists, never written, not append-only | `document.py:222-236` |
| Test harness | Router app + overrides + `SimpleNamespace` users + disposable Postgres | `test/test_search_api.py:96-129` |

---

## A2. Confirmed defects

| ID | Sev | Defect | Phase |
|---|---|---|---|
| D1 | Critical | `GET /documents/all` returns 422 (`document_views.py:72-99`) | 0 |
| D2 | Critical | Restore returns 500, tz-aware datetime (`:574`) | 0 |
| D3 | Critical | New-version returns 500 after commit and dispatch (`:531-537`) | 0 |
| D4 | Critical | New-version is unauthorized and accepts deleted docs (`:446-505`) | 0 |
| D5 | Critical | Upload path traversal (`:370-372,478-480`) | 0 |
| D6 | High | Unbounded upload (`:365,464`) | 0 |
| D7 | High | Classification confirm is unauthorized (`:269-281`) | 0 |
| D8 | High | `GET /{id}` skips clearance (`:140-158`) | 0 |
| D9 | High | Update, delete and restore skip clearance; unvalidated FKs | 0 |
| D10 | High | Vault list skips clearance (`:114-129`) | 0 |
| D11 | High | Permission-string drift | 0 |
| D12 | Medium | Download authorization failure returns 401 (`:204-207`) | 0 |
| D13 | Medium | `storage_path` exposed (`document_schema.py:21`) | 0 |
| D14 | Medium | Version-number race | 0 lock / 1 constraint |
| D15 | Medium | Upload overwrite | 0 |
| D16 | High | Category mutations unauthorized (`category_views.py:42-111`) | 0 |
| D20 | High | Owner can declassify via `PATCH /update` | 0 (freeze) / 1 (workflow) |
| D22 | Medium | Null clearance returns 500 | 0 |
| **D23** | **Critical** | Clearance-only chat/RAG, attachments, mentions, citations and dashboards: an **active bypass** | **0 (P0.12)** |
| **D24** | High | MCP contract cannot enforce grants | 0 (guard) / Part C |
| **D25** | **High** | **Superuser implies org-wide document access**: technical administration grants records access | **0 (P0.1)** |
| **D26** | **High** | **Legacy chat content exposure**: all existing conversations were generated under D23 and remain readable, resumable (checkpoint into LLM context), exportable, renamable and deletable | **0 (P0.13)** |
| **D27** | **High** | **Archive-proposal disclosure.** Proposal endpoints authorize only the primary document, then return persisted references to other documents (IDs, titles, similarity, match type), LLM text derived from other documents, count-bearing strings and raw error text. The data was generated under the clearance-only scope (D23) and is never revalidated for the viewer. The accept path applies stored values the reviewer may not be authorized to see. *Reproduce on the baseline before fixing* | **0 (P0.14)** |
| D21 | Medium | Stale clearance label from vector metadata | 1 |
| D17 | Low | Unreachable deprecated `/documents/search` | 3 |
| D18 | Low | User management returns 401 for authorization failures | 1 |
| D19 | Medium | UI collapses secret and top_secret | 2 |

### A2b. Residual risks

| ID | Risk | Disposition |
|---|---|---|
| RR1 | Post-cutover conversations: no read-time revalidation of message content after a later access reduction | Phase 1 (ADR-DOC-08). In Phase 0, only RR5 can trigger it |
| RR2 | Authorization-dependent caches | Phase 0 key fix; Phase 1 removal (ADR-DOC-09) |
| RR3 | MCP server unverified | Part C |
| RR4 | Implicit `internal` clearance for all non-superusers | Phase 1 (M1 + access review) |
| **RR5** | Phase 0, post-cutover conversations: a reader who loses a grant or superuser status through change management keeps answers generated while authorized, until Phase 1. **In-app clearance changes are frozen, so this is the only path** | **Explicitly accepted by the user (2026-12-27).** Control: every change-management ticket that removes a grant or superuser status must record the affected user, so Phase 1 can prioritize revalidation |
| RR6 | Reindex nulls `chat_messages_sources.chunk_id` (all conversations, including legacy) | Accepted; provenance keeps `document_version_id`. Phase 1 reviews |

---

## A3. Recommendations (not defects)

- **R1.** Single policy module.
- **R2.** Explicit user clearance.
- **R3.** Two-person declassification.
- **R4.** Pagination.
- **R5.** Content sniffing and a proxy limit.
- **R6.** Access audit events.
- **R7.** No frontend or LLM controls.
- **R8.** Chat retention policy. Phase 0 blocks deletion of *legacy* conversations; a general retention rule is still required.
- **R9.** Grant granularity.

---

## A4. Architectural decisions

### Unchanged from R3
- **ADR-DOC-01** Folders → Categories + derived Cabinets.
- **ADR-DOC-02** Processing & Custody tab.
- **ADR-DOC-03** RBAC & clearance schema.
- **ADR-DOC-04** Verified dead-code removal.
- **ADR-DOC-06** Enforcement at the data layer from live state.

### ADR-DOC-05 — Clearance & declassification (revised R4)

**Status:** Accepted.

**Phase 0 rules**

| Rule | Statement |
|---|---|
| **CC1/CC2 (freeze)** | No clearance change in **either direction** by any caller, **including superusers**. Upload sets the initial value (within the uploader's ceiling). A request with the same value is a no-op |
| CC3 | Explicit null → 422 |
| CC4 | Use `CLEARANCE_ORDER` only |
| CC5 | Denied attempts emit a structured security log event |
| CC6 | No other operation alters clearance |

There is no superuser exception and no undocumented DB bypass. Exceptional changes follow the authorized, auditable change-management process.

**Phase 1:**
- Downgrade workflow: separate request/approve permissions, justification, no self-approval, the approver's clearance ≥ the current level, the current level stays effective until approval, atomic change + append-only audit.
- A dedicated audited raise endpoint.
- `clearance_level` removed from `PATCH /update`.

### ADR-DOC-07 — Clearance AND grant on every surface
**Status:** Accepted.
- Unchanged from R3, including the fail-closed unset principal.
- **R4 additions:** grants are never implied by technical administration (ADR-DOC-10). The Admin role is **not** automatically granted `documents:read_all`. Org-wide access exists only where the records authority approves it and it is assigned through change management, and it never bypasses clearance.

### ADR-DOC-08 — Historical chat authorization (post-cutover conversations)
- **Status:** Requirements accepted; Phase 1 design.
- **Rules:** H1 direct, H2 forward taint, H3 unknown provenance, H5 user input, H6 reports, H7 placeholder, H8 read-time/dynamic, H9 no deletion, H10 LLM-context cut, H11 audited original access, as in R3.
- **H4 (legacy) is superseded by ADR-DOC-11 (Phase 0 containment) and ADR-DOC-13 (Phase 1 recovery).**

### ADR-DOC-09 — Cache authorization
- **Status:** Accepted, unchanged.
- **C1:** a TTL is never a security boundary.
- **C2:** caches are either authorization-independent or keyed by the full principal and validated against an access epoch.
- **C3:** the epoch bumps on every access change.
- **C4:** re-authorize on read, or remove the cache.
- **Phase 0:** principal-keyed `_targets_cache`. **Phase 1:** remove it.

### ADR-DOC-10 — Separate technical administration from records administration
- **Status:** Accepted (user decision, 2026-12-27).
- **Decision:**
  - The `*` wildcard no longer implies any permission in the records namespaces: `documents:*` (and aliases `document:`, `documents.`, `document.`), `categories:*`, `clearance:*`, `chat:*`.
  - `is_superuser` keeps technical-admin functions (user management, admin-dashboard access) and, until M1, its clearance *ceiling*.
  - A superuser therefore reads only documents they own, plus any explicitly granted.
- **Consequences:**
  - (+) The IT account no longer has implicit access to all records.
  - (−) The developer account loses org-wide visibility; admin-dashboard and archive-review data for superusers shrink to granted scope.
  - (−) Existing test fixtures that model a "privileged user" must grant `documents:read_all` explicitly. One existing assertion changes **by this decision**: the superuser row of `test_search_api.py`'s visibility matrix.
- **Phase 1:** M1 replaces the superuser clearance ceiling with explicit per-user clearance. Superuser status implies no clearance.

### ADR-DOC-11 — Phase 0 legacy chat containment (migration-free)
- **Status:** Accepted. This resolves the R3 deployment risk.
- **Boundary:**
  - `CHAT_LEGACY_MAX_CONVERSATION_ID` (an `AppSettings` integer) is captured during the deployment maintenance window with the old application and workers stopped. A conversation is **legacy** if `id ≤ boundary`.
  - It is reliable because IDs are immutable and serial, the thread ID is derived only from the conversation ID, and the window guarantees no in-flight writes.
  - **If unset, every conversation is legacy** (fail-closed: chat history masked and resumption blocked), and an error is logged at startup.
  - `created_at` is rejected as a boundary (onupdate).
- **Containment (backend, every surface in A1 "Chat surfaces"):**

  | Surface | Legacy behavior |
  |---|---|
  | Conversation list | Title replaced by the fixed string "Restricted conversation". The id and created_at remain. **Additive `is_restricted: true`** (R4.1) |
  | Messages (both endpoints) | **All** messages, user and assistant, return fixed placeholder content and `citations: []`. id, sender_type, task_type and created_at remain; `is_helpful` is null. (User prompts can quote earlier restricted answers and contain @-mention file names, so they are masked too.) The paginated response carries an **additive `is_restricted: true`** (R4.1) |
  | `/talk`, `/talk/stream` with a legacy `conversation_id` | **409** before any write or graph invocation, so legacy checkpoints never enter LLM context. New conversations get IDs above the boundary and therefore new threads |
  | Rename, delete, message feedback, report creation | **409** (originals preserved; no modification or deletion) |
  | Report list | Title and content replaced by placeholders |
  | `/dashboard/recent-citations` | Excludes legacy conversations |
  | Admin dashboard chat metrics | Counts only, no content. Unchanged |

- **Not affected:** originals in `chat_messages`, `chat_messages_sources`, `generated_reports` and the checkpoint tables are never modified by the application.
- **Placeholder text (R4.1):** "This message is restricted following a security update." It reveals no title, document, clearance or count, and promises no restoration.
- **409 detail (R4.1):** "This conversation is restricted following a security update. Start a new conversation to continue."
- **Limited UI exception (R4.1; user-approved):**
  - The chat page shows the approved notice for restricted conversations, disables the composer and unavailable actions, and reuses the existing New Chat action.
  - The restricted state comes **only** from backend responses: the `is_restricted` flag or a 409. The frontend never computes the boundary.
  - The backend checks and the 409 are unchanged. Details are in Part B2.

### ADR-DOC-12 — Background-job identity
- **Status:** Accepted.
- **Decision:**
  - (a) Ingestion pipeline tasks are **capability-scoped** to the single `document_version_id` passed by an authorized request. They must not read other documents, and Phase 0 verifies this (A1).
  - (b) The archiving agent runs under the **uploader's** `AccessPrincipal`, never a service principal with `read_all`.
  - (c) No code path may construct a principal with grants the user does not hold. There is **no unrestricted service identity**.
  - (d) A missing principal (e.g. a deleted or deactivated uploader) yields no retrieval results (fail-closed).

### ADR-DOC-13 — Legacy conversation recovery (Phase 1 design; not authorized)

**Status:** Accepted requirements; design proposed.

**Workflow** (M6 `conversation_recovery_requests`; events in M4 audit with a `conversation_id`):
1. **Request.** The conversation owner submits a recovery request with a mandatory business justification. One pending request per conversation.
2. **Review.** A reviewer holding `chat:recovery_review` (records namespace; never implied by `*`) who is **not the requester (no self-approval, including superusers)** inspects originals only through the audited H11 endpoint. The reviewer can open only messages whose provenance documents the reviewer can read.
3. **Automatic verifiability check** (the reviewer cannot override it). A legacy message is *restorable* only if **all** of the following hold:
   - (a) Its turn maps unambiguously to the checkpoint (turn ordinal and message counts agree).
   - (b) Every specialist invoked in that turn is in a code-reviewed, versioned **artifact-complete allowlist**: specialists whose tools all emit artifacts. Doc-analyst and reporter turns are excluded today because `fetch_document_content`, `compare_documents`, `count_records`, etc. emit none.
   - (c) Every provenance document (artifacts + per-turn attachment and target IDs from checkpoint history) is **currently readable by the requester**.
   - (d) Every earlier message in the conversation is restorable (forward taint).
   - User messages are restorable when they precede the first non-restorable assistant message.
4. **Decision.** The reviewer approves the restorable prefix (or a subset of it) or rejects. **Approval cannot extend beyond the computed restorable set and never overrides current document access.** Unverifiable messages stay restricted.
5. **Restoration** is recorded per message (request id, message id, reviewer, time). Visibility at **every** read = restored ∧ H1 (currently readable) ∧ all earlier messages visible. Losing access re-restricts automatically.
6. **Regeneration (recommended for unverifiable content).** The owner may start a **new** conversation that re-runs selected *restored* user prompts under current authorization. Legacy assistant content and checkpoints never enter the new context. The new conversation records the legacy conversation id as its origin.
7. **Legacy conversations stay read-only** after restoration. They are never resumed.
8. **Titles** are restored only by explicit reviewer approval. **Reports** are restored only if every assistant message in the conversation is restored; otherwise use regeneration.
9. **Audit (append-only):** `conversation.recovery_requested | reviewed | approved | rejected | cancelled | message_restored | regenerated | restriction_reapplied`.
- **Pre-rollout:** measure how many legacy conversations and messages are restorable versus unverifiable, for records-authority sign-off.

### ADR-DOC-14 — Archive-proposal containment (R4.2)
- **Status:** Accepted (user decision, 2026-12-28).
- **Decision:** containment happens at read time and the persisted `proposal` JSON is never modified. Access to the primary document authorizes nothing about referenced documents. Every reference is revalidated with `readable_documents_filter(viewer)` (ADR-DOC-07, the same policy as P0.12) in **one batched query per response**. Fields are handled with an **allow-list**: any field not listed below as safe is suppressed. A field whose dependencies cannot be established is suppressed.

**Field policy**

| Field(s) | LLM / ReAct path (`model_name ≠ "ml-fast-path"`) | Fast path |
|---|---|---|
| `duplicates[]` | Keep only entries whose `document_id` is an integer **and** is readable by the viewer now. Drop malformed, missing, deleted and unreadable entries. Replace the stored title with the **current** title; keep `match_type` and `similarity` only for kept entries | Same |
| `document_type`, `document_type_confidence`, `agrees_with_classifier` | Keep. The type is a fixed vocabulary (`DOC_TYPES`), the confidence is a clamped number, and agreement is recomputed deterministically. These describe the primary document only | Keep |
| `title`, `summary`, `document_type_reason`, `key_fields`, `series_year`, `department_order`, `suggested_new_type` | **Suppress** (null / `[]`). The LLM input contained other documents, and that provenance was not persisted | Keep. These are templates or upload values of the primary document |
| `suggested_shelf_location`, `shelf_location_reason` | **Suppress** | **Suppress** (derived from similar documents whose IDs are not persisted) |
| `issues[]` | Keep only exact matches of the deterministic guardrail templates in `runner._apply_guardrails`. Drop every other string. **Recompute** the duplicate-count template from the authorized duplicates (omit it when there are none) | Same |
| `needs_human_review` | Stored value OR (any reference excluded) OR (any field suppressed) | Same |
| `error_message` (row) | Replace any non-null value with the fixed string "The archiving run failed." | Same |
| `review_note` (row) | Returned only to its author (`reviewed_by_id == viewer.id`), otherwise null | Same |
| `final_values` (row) | Keep. These are values a human applied to the primary document, and are now that document's own metadata | Same |
| Malformed `proposal` JSON | `proposal = null`, `needs_human_review = true` (fail-closed) | Same |

- **Accept path:** `accept_proposal` builds its defaults from the **sanitized proposal for the accepting reviewer**, never from the raw JSON. For a suppressed field, final value = the reviewer's override or the document's current value.
- **Fail-closed:** if the authorization query fails, the request fails (no fallback to unsanitized data). Missing identity → 401 (existing dependency).
- **Consequence (accepted by the escalation decision):** LLM-path proposals show and apply only type, confidence, agreement, authorized duplicates and template issues. Reviewers must type other values themselves, or rerun Alon. Reruns after P0.12 are scoped to the uploader, but they are still revalidated per viewer.
- **Phase 1 follow-up (planning only):** persist dossier and tool provenance on new proposals so generated fields can be restored when every dependency is readable by the viewer.

---

## A5. Authorization consistency matrix (state after Phase 0)

| Surface | Enforcement | Verified by (Part B test) | Remaining → phase |
|---|---|---|---|
| Document endpoints (list, detail, vault, download, mutations) | `readable_documents_filter`, `can_manage_document`, clearance freeze | `test_document_views` | Workflow → 1 |
| Search API | `readable_documents_filter` (moved) | `test_search_api` | — |
| Hybrid / dense / lexical / parent context | Resolver + principal clause; vector pre-filter | `test_retrieval_access` | D21 label → 1 |
| Agent ORM tools | `active_document_filter()` | `test_retrieval_access` | — |
| Duplicate detection (tool + archiving) | Resolver / `active_document_filter()` under the principal | `test_retrieval_access` | Restricted-duplicate signal → 1+ |
| Chat attachments / mentions | `readable_documents_filter` | `test_retrieval_access` | — |
| Citations (write, read, recent-citations) and previews | `readable_documents_filter`; previews call the document endpoints | `test_retrieval_access`, `test_document_views` | — |
| User / admin dashboards | `readable_documents_filter`; admin page gate is technical only | `test_retrieval_access`, `test_admin_dashboard` | — |
| Background ingestion | Capability-scoped per version | Inspection checklist (P0.12) | — |
| Archiving agent | Uploader principal; no service principal | `test_retrieval_access` | — |
| MCP client | Fail-closed unless explicit `documents:read_all` | `test_retrieval_access` | Grant claims + server → Part C |
| Superuser | No implied records permissions | `test_document_permissions`, `test_search_api` | M1 → 1 |
| Legacy conversations, checkpoints, reports, titles | ADR-DOC-11 containment | `test_legacy_chat_containment` | Recovery → 1 |
| Archive proposals (queue, latest, detail, accept) | ADR-DOC-14: primary-document filter + batched revalidation of references + field allow-list | `test_archive_proposal_containment` | Provenance capture → 1 |
| Post-cutover history after an access reduction | None (RR5 accepted) | — | ADR-DOC-08 → 1 |
| Caches | Principal-keyed | `test_retrieval_access` | Removal → 1 |
| Missing principal | Deny all | `test_document_permissions`, `test_retrieval_access` | — |

---

## A6. Phases

### Phase 0 — Critical Stabilization & Security
- **Status:** Approved
- **Owner:** Backend
- **Migration:** none
- **Scope:** D1–D16, D20 (freeze), D22, D23, D24 (guard), D25, D26, **D27 (P0.14)**, and the RR2 key fix.
- **Exit criteria:**
  - Part B is done.
  - The deployment prerequisites (§A8) are executed and recorded.

### Phase 1 — Authorization completion
- **Status:** Planning only
- **1a. RR4 access review → M1:** user clearance NOT NULL, default `public`, assigned only by an audited command for approved users. Superuser implies no clearance.
- **1b. Least-privilege permissions:** Staff `documents:read_public`, `clearance:request_downgrade`; Records Officer adds `documents:read_all`, `documents:write`, `categories:write`; `clearance:approve_downgrade`, `chat:audit_read` and `chat:recovery_review` granted individually. All assignments via records-authority change management; R9 decided.
- **1c. Downgrade workflow (M3)** and the dedicated raise endpoint, which lifts the Phase 0 freeze.
- **1d. Append-only audit (M4):** extend `DocumentAuditLogs` with `event_type`, old/new value, `clearance_request_id`, `conversation_id`, details; append-only trigger; access-epoch row.
- **1e. Post-cutover history authorization (ADR-DOC-08):** M5 provenance, provenance in all tools, read-time restriction on all chat surfaces, H10 context cut, H11 audited originals. Revalidate the users recorded under the RR5 control first.
- **1f. Legacy recovery (ADR-DOC-13, M6)** with pre-rollout measurement.
- **1g. Other:** caches (remove `_targets_cache`), D21, D18, M2, RR6 review.
- **Phase 1 acceptance (additions):**
  - Self-approval is rejected for clearance and recovery requests, for every role.
  - Recovery restores only the computed restorable set. A message restored and later made unreadable is re-restricted on the next read.
  - Regeneration never includes legacy assistant content or checkpoints in model input (captured-input test).
  - Every request, review, decision, restoration and re-restriction leaves an append-only audit row that cannot be updated or deleted.
  - Approval cannot override current access (test: approve while the requester lacks access → content still restricted).
- **Phase 1 tests:** state machines for M3 and M6; restorable-set computation over fixtures (artifact-complete vs. doc-analyst turns, attachments, forward taint, ambiguous turn mapping); audit-trigger tests; regeneration context test; M1–M6 up/down.

### Phase 2 — UI truthfulness
- **Status:** Planning only
- **Scope:** R2 scope, plus any restricted-conversation UI beyond the Phase 0 notice (Part B2), e.g. recovery-request entry points once Phase 1 exists. Driven only by backend responses.

### Phase 3 — Dead-code removal
- **Status:** Planning only. Unchanged.

### Phase 4 — Hardening
- **Status:** Planning only. R4, R5, R6, R8, file sweeper.

---

## A7. Migration register & breaking changes

| # | Phase | Change | Reversible |
|---|---|---|---|
| — | 0 | **None.** One new setting, `CHAT_LEGACY_MAX_CONVERSATION_ID`, captured at deploy | — |
| M1 | 1 | `users.clearance_level` NOT NULL, default `public`; audited assignment after the access review | Drop column |
| M2 | 1 | `UNIQUE(document_id, version_number)` behind a duplicate pre-check | Drop constraint |
| M3 | 1 | `document_clearance_requests` | Drop table (export first) |
| M4 | 1 | Extend `document_audit_logs` (+ `conversation_id`) + append-only trigger + access epoch | Destructive; requires an operator flag |
| M5 | 1 | `chat_messages.provenance` JSON; `chat_messages_sources.kind` | Drop columns |
| M6 | 1 | `conversation_recovery_requests` + per-message restoration records | Drop tables (export first) |

| Breaking / behavioral change | Phase | Impact |
|---|---|---|
| **All existing conversations archived:** masked, read-only, not resumable, not deletable | 0 | Users must start new conversations. Requires communication. The approved in-app notice is shown (Part B2) |
| Additive `is_restricted: bool` (default `false`) on `ConversationsResponse` and `PaginatedChatMessagesResponse` | 0 | Non-breaking for existing clients |
| **Archive proposals sanitized per viewer** (ADR-DOC-14): LLM-path free-text and shelf suggestions are null; duplicates are filtered; `error_message` is generic; `review_note` is author-only | 0 | Same response shape (keys preserved), so the frontend is unchanged. Reviewers see fewer suggestions |
| `accept` applies only fields visible to the reviewer | 0 | Reviewers must enter suppressed values themselves |
| **Superuser has no implicit document access** | 0 | The developer/IT account sees only its own documents |
| **No clearance changes at all** (upload sets the initial value) | 0 | Over- or under-classification is fixed only in Phase 1 |
| Chat/RAG and dashboards grant-scoped; Admin role not granted `read_all` | 0 | Admin officers and staff see own plus explicitly granted documents |
| MCP path fails closed for principals without an explicit `read_all` | 0 | The `local` default is unaffected |
| Archive duplicate detection limited to the uploader's readable documents | 0 | Lower dedup recall |
| Retrieval without a principal returns nothing | 0 | Evals and dev scripts must set a principal |
| Upload above own ceiling → 403; `storage_path` removed; 401 → 404 on download; 411/413/415 codes; category mutations need `categories:write`; null clearance → 422 | 0 | — |
| `clearance_level` removed from `PATCH /update`; new users `public`; history placeholders after access changes | 1 | — |

---

## A8. Phase 0 deployment prerequisites

| # | Step | Owner | Record in the change ticket |
|---|---|---|---|
| 1 | Approve the change ticket. Confirm **no role-permission grants** are part of this deployment (no automatic `read_all` for Admin or anyone) | Change manager + records authority | Approval reference |
| 1a | With authorized target-database access, audit `role_permissions.permission_name` read-only. List every role holding a records-namespace permission, including aliases activated by PR #10. The records authority approves or removes each identified grant before deployment. Unexpected holders → **stop and escalate** | DBA + records authority | Audit results and dispositions |
| 2 | Communicate to users: archived conversations, new-conversation requirement, narrower chat and dashboard scope, clearance changes frozen | Product owner | Notice date |
| 3 | Maintenance window: stop the API and **all Celery workers** | DevOps | Start time |
| 4 | Capture the boundary: `SELECT coalesce(max(id), 0) FROM conversation` | DBA | Value |
| 5 | Verify the checkpoint threads: the max numeric `thread_id` in the LangGraph checkpoint tables is ≤ the boundary, and no non-numeric thread IDs exist. Confirm the table names in the target DB. If the check fails, **stop and escalate** | DBA | Query output |
| 6 | Set `CHAT_LEGACY_MAX_CONVERSATION_ID` in the deployment secret or config | DevOps | Config revision |
| 7 | Deploy Phase 0 and start the services; confirm no startup error about a missing boundary | DevOps | Logs |
| 8 | Post-deploy verification: §B "Manual smoke" | QA | Results |
| 9 | Ongoing RR5 control: any later ticket removing a grant or superuser status records the affected users | Change manager | Process note |

**Rollback:**
- Code revert is per commit, but **reverting P0.12, P0.13 or the D25 part of P0.1 re-opens D23, D26 or D25 respectively and is a security incident** requiring security-officer approval.
- No data changes are involved.

---

## Part B — Phase 0 Handoff (Backend Engineer) — FINAL

**Objective:** Implement Phase 0 exactly as scoped:
- Stabilization fixes D1–D16 and D22.
- The clearance freeze (D20).
- One clearance-AND-grant access model on every surface (D23).
- The MCP fail-closed guard (D24).
- Removal of superuser implicit records access (D25).
- Legacy chat containment (D26).
- **Archive-proposal containment (D27, P0.14).**
- The principal-keyed cache (RR2).

**Resume instruction (R4.3):** create a dedicated Phase 0 continuation branch from `ad6e1db` and commit this planning delta first. Accept the existing PR #10 commit structure. Keep `5a81ecb` for historical defect tests in a temporary detached worktree outside `.claude/worktrees/` and remove that temporary worktree after verification. Use `ad6e1db` for the widened permission-alias regression.

**Working-tree gate (R4.3; run after the planning commit and before each Phase 0 task):**
1. Run `git worktree list --porcelain`. Verify every path under `.claude/worktrees/` is registered and record its branch and HEAD. Report any unregistered `.claude/` path and leave it untouched. Preserve the two existing Claude worktrees.
2. Run `git status --porcelain --untracked-files=all` with pathspec exclusions only for the verified unrelated agent worktree paths. The result must contain only authorized Phase 0 files.
3. Stage files by explicit path only. Never use `git add -A` or `git add .`.
4. Check `core/` and `tools/` for BL-MCP-1 implementation markers: `_signed_client`, `archive:pages`, `archive:duplicates`, `DUPLICATES_SOURCE`, and the JWT claim `archive_version_id`. Verify `tools/mcp_client.py` still defines `archive_client()`.
5. Verify `documents_audit_and_plan.md` matches the handoff revision in force.
6. **On failure, stop and escalate.** Preserve other people's changes and leave deferred work untouched.

**Constraints:**
- No new dependencies, no migrations, no unrelated refactoring, no new features beyond the containment responses defined here.
- **No UI changes except the Part B2 exception**, which the Frontend Engineer implements.
- Agent and retrieval changes are limited to applying the shared principal and filter.
- Existing tests may change **setup** (principal, explicit grants). Approved assertion changes are the superuser row in `test_search_api.py` (ADR-DOC-10) and the R4.4 reconciliation findings #2-#5. Preserve or strengthen their coverage.
- Code snippets in reviews ≤15 lines (AGENTS.md).

**Stop rule:** escalate to the Architect before continuing if any of these happens:
- A guard test fails on the baseline for a reason other than D23–D26.
- A surface not listed here returns unreadable content.
- The background-job inspection (P0.12) finds a job reading other documents.
- A deployment prerequisite check fails.

### Status-code policy

| Code | Meaning |
|---|---|
| 401 | Unauthenticated |
| 403 | No mutation right, **any clearance change**, or upload above the ceiling |
| 404 | Not found **or not readable** |
| 409 | Category in use, **or a write to a legacy conversation** |
| 411 / 413 / 415 | Upload without length / too large / bad type |
| 422 | Malformed input, null clearance, or a missing referenced id |

### Tasks

**P0.1 Access policy** — `tools/access/permissions.py` (existing implementation accepted; follow-up below)
- **Constants:**
  - `WRITE_DOCUMENTS = "documents:write"` (aliases `document:write`, `documents.write`, `document.write`); `MANAGE_CATEGORIES = "categories:write"`.
  - `RECORDS_NAMESPACES` = the prefixes `documents:`, `document:`, `documents.`, `document.`, `categories:`, `clearance:`, `chat:`.
- **`has_permission` (D25):** `"*"` grants a permission only if it is **outside** `RECORDS_NAMESPACES`. Records permissions require an explicit grant or alias.
- **`AccessPrincipal`:**
  - Frozen dataclass with `user_id`, `levels`, `read_all`, `read_public`. `principal_for(user)` derives `read_all` and `read_public` **only** via the D25 `has_permission`.
  - The superuser keeps its levels (all) as a ceiling until M1.
  - If importing `core.security` creates a cycle, pass the permission set in; do not duplicate the logic.
- **`current_access_principal`** ContextVar, default `None`.
- **Filters:**
  - `principal_document_filter(principal)` = not deleted ∧ clearance ∈ levels ∧ (read_all ∨ owner ∨ (read_public ∧ public)).
  - `readable_documents_filter(user)` **replaces** `_source_visibility` (`search.py:71-81`) as a pure move.
  - `active_document_filter()` returns `false()` when no principal is set.
  - `principal_sql_clause(principal)` is the raw-SQL equivalent, with a parity test.
  - A vault filter with the same grant and clearance terms and `is_deleted IS TRUE`.
- **Helpers:**
  - `clearance_rank` (unknown values raise); `user_can_access_clearance`; `can_manage_document` (clearance within levels ∧ (`WRITE_DOCUMENTS` ∨ owner)).
  - `authorize_clearance_change`: Phase 0 freeze. A different target → 403 for everyone; the same value → no-op.
- `archive_review_document_filters` → `has_permission(..., WRITE_DOCUMENTS)`.
- Grep the repo for literal `"*" in` and `intersection({"*"` checks and route them through `has_permission`.

**P0.1 follow-up (P0.1-F):** verify ORM and `principal_sql_clause` parity in PostgreSQL across all principal types, and verify that `read_all` cannot bypass clearance. A stable CC5 event key is optional. The wildcard cleanup in `search_views.py` stays in P0.3.

**P0.2 Bounded, traversal-safe storage** — new `core/file_storage.py`; `MAX_UPLOAD_BYTES` (50 MiB) in `AppSettings`; documented in `.env.example`
- `sanitize_display_name`: basename only, strip control/NUL, NFC, ≤255 characters, empty → 422. **Never used in a path.**
- `resolve_extension`: else 415.
- `save_upload`: stream 1 MiB chunks into `.tmp` with incremental hashing; 413 past the limit with cleanup; `os.replace` to `<ext>/<sha256>/<uuid4hex>.<ext>`; assert inside the root; `run_in_threadpool`.
- `discard(path)`.
- Early-bound middleware (pattern `core/openapi_categories.py:30`, registered in `main.py`) for upload and new-version: 411 / 413 before form parsing.

**P0.3 Read routes** (D1, D8, D11, D12)
- `/all`: no params; `readable_documents_filter`; `created_at desc`.
- `/{id}` and download: filtered; 404; no 401.
- `search_views.py`: shared filter.

**P0.4 Upload** (D5, D6, D15)
- Checks before any bytes are written, in this order: filename → sanitize → 415 → category (422) → `user_can_access_clearance` (403).
- Save, then commit; on failure roll back and discard; dispatch after the commit.

**P0.5 New version** (D3, D4, D14, D15)
- Filtered load `with_for_update()` → 404; `can_manage_document` → 403.
- Version number under the lock; prior versions not current; insert, commit, dispatch.
- Return the ORM object with `uploaded_by` loaded. Never touch clearance.

**P0.6 Restore and Vault** (D2, D9, D10)
- Vault filter → 404; `can_manage_document` → 403; naive timestamp; `title` optional and ignored.
- Vault list: all deleted docs only with `WRITE_DOCUMENTS`, otherwise own.

**P0.7 Update and delete** (D9, D20, D22)
- Metadata: `can_manage_document` plus FK existence (422).
- Clearance, if in `model_fields_set`: null → 422; same value → no-op; otherwise **403 (freeze)** plus the CC5 log, rejecting the **whole** request.

**P0.8 Classification confirm** (D7)
- Filtered version load → 404; `can_manage_document` → 403 before any side effect.

**P0.9 Category mutations** (D16)
- `MANAGE_CATEGORIES` → 403; in-use → 409; 204 with no body.

**P0.10 Stop exposing storage paths** (D13)
- Remove `storage_path` from `DocumentVersionSchema`; verify the consumers.

**P0.11 Guard tests** (tests only; write first)

**P0.12 Access hotfix across surfaces** (D23, D24, RR2; ADR-DOC-12)
- **Principal boundaries:**
  - `chat_view` `/talk` and `/talk/stream`: set and reset `current_access_principal` alongside the existing ContextVars.
  - `agents/archiving_agent/runner.py`: the uploader principal, via a new `get_uploader_principal` next to `get_uploader_clearance` in `rag/archive_store.py`. Eager-load the uploader's system role and role permissions before deriving grants. A missing or inactive uploader → no principal.
  - Assert `current_allowed_clearance == principal.levels` at each boundary.
- **Resolver:** `resolve_authorized_version_ids` adds `principal_sql_clause`; `[]` when no principal is set.
- **ORM tools:** replace no-argument `clearance_filter()` with `active_document_filter()` in `tools/analysis/fetch.py`, `tools/records/lookup.py`, `tools/reporting/reporting_tools.py`, `tools/analysis/detect_duplicates.py` and `agents/nodes.py:_load_targets`.
- **Chat HTTP:** mentionable-documents, the `_prepare_turn` attachment check, `_add_message_citations` and `_messages_with_citations` → `readable_documents_filter(current_user)`.
- **Dashboards:** `dashboard.py:_visible_documents` and the admin-dashboard `visible_document_filters(user)` → `readable_documents_filter`. The admin page gate is unchanged (technical access only).
- **MCP guard:** `archive_client()` raises unless `principal.read_all` (explicit grant only; fail-closed, no fallback).
- **RR2:** the `_targets_cache` key = (ids, full principal).
- **Inspection checklist** (record the result in the PR): confirm every ingestion task queries only its `document_version_id` (`rag/storage.py`, `rag/metadata.py`, `rag/classification/store.py`, `rag/pipeline.py`), and that no code constructs a principal with grants beyond the user's.
- **Non-test callers:** update `evals/retrieval/parity.py` and `test/try_*.py` to set a principal (setup only).

**P0.13 Legacy chat containment** (D26; ADR-DOC-11) — `core/configurations.py`, `api/views/chat_view.py`, `api/views/dashboard.py`
- **Setting:** `CHAT_LEGACY_MAX_CONVERSATION_ID: int | None = None`. A single helper, `is_legacy_conversation(conversation_id) -> bool`, returns `True` for every id when the setting is unset, and the condition is logged at startup.
- **Masking (no DB writes):**
  - `GET /chat/list`: fixed title for legacy rows.
  - Both message endpoints: placeholder content and empty citations for every message in a legacy conversation; **skip the citation query** for legacy conversations.
  - `GET /{cid}/reports`: placeholder title and content.
- **409 before any side effect:** `_prepare_turn` when `payload.conversation_id` is legacy (before the user message is saved and before the graph runs); `PATCH /{id}`; `DELETE /delete/{id}`; `PATCH /messages/{id}/feedback` (resolve the message's conversation); `POST /{cid}/reports`.
- **Recent citations:** `/dashboard/recent-citations` adds `Conversation.id > boundary` (and, when the setting is unset, returns nothing).
- **Restricted flag (R4.1, for Part B2):**
  - Add `is_restricted: bool = False` to `ConversationsResponse` and `PaginatedChatMessagesResponse` in `api/schema/chat_schema.py`.
  - Set it from `is_legacy_conversation` in `GET /chat/list`, `GET /{cid}/messages` and the rename response path. Rename itself returns 409 for legacy conversations, so new conversations always report `false`.
  - No other fields.
- **Texts (module constants; must match ADR-DOC-11 exactly):**
  - Masked title: "Restricted conversation".
  - Message placeholder: "This message is restricted following a security update."
  - Report placeholders: title "Restricted report"; content = the message placeholder.
  - 409 detail: "This conversation is restricted following a security update. Start a new conversation to continue."
  - **None of them may promise restoration.**
- Do **not** add endpoints or a recovery flow (Phase 1).

**P0.14 Archive-proposal containment** (D27; ADR-DOC-14) — `api/views/archive_review_views.py` only
- **Reproduce first:** a failing test showing a staff owner receives another user's unreadable document (ID and title) in `duplicates` from all three read endpoints on the baseline.
- **One sanitizer, used by every response:**
  - Replace `_to_response(proposal)` with a sanitizer that takes the proposal row, the viewer and a precomputed `authorized_ids: set[int]`, and returns a new response object. Implement the ADR-DOC-14 field policy as an **allow-list**.
  - **Never mutate** the ORM row's `proposal` attribute: work on a deep copy, so autoflush can't write the change.
  - Template matching uses anchored regexes built from the exact `runner._apply_guardrails` strings:
    - "No extracted text found for this document."
    - "Low OCR quality (x.xx < y.yy)."
    - "Check skipped: {name}.", with `{name}` in the two literals at `tools/archiving/archive_tools.py:303,312`.
    - The classifier-disagreement template, with both labels in the classifier label set.
    - The duplicate-count template, which is always recomputed.
- **Batched authorization:**
  - Collect every referenced `document_id` across all rows in the response (queue page, latest, or detail).
  - Run **one** query: `select(DocumentModel.id, DocumentModel.title).where(DocumentModel.id.in_(ids), readable_documents_filter(viewer))`.
  - Pass the resulting id → current-title map to the sanitizer. No per-row queries.
- **Endpoints:** queue, latest and detail all go through the sanitizer. The primary-document filter stays `archive_review_document_filters` (updated in P0.1).
- **Accept:** derive `alon` defaults from the sanitized proposal for `current_user` (same batch helper). Suppressed fields fall back to the override, else the current document value. `final_values` records what was applied. Reject and rerun are unchanged.
- **Constraints:** reuse `readable_documents_filter`; add no new authorization logic, migrations, response fields or dependencies.
- **Inspection checklist** (record in the PR): confirm with grep that no other endpoint, tool or serializer returns `archive_proposals.proposal`, `error_message`, `review_note` or `agent_executions.output_summary`. If one does, apply the same sanitizer, or **stop and escalate** if it doesn't fit.

**Sequencing:**
1. Close the widened permission-alias exposure (S1) first with **P0.7**, **P0.3**, **P0.6**, and **P0.8**, in that order, with their `test_document_views` cases. PR #10 recognized previously inert permission aliases at routes with missing clearance or grant enforcement.
2. Then **P0.2**, **P0.9**, **P0.10**, **P0.13**, **P0.14**, **P0.1-F**, and the remaining **P0.11** tests. Reproduce D27 on `5a81ecb` before implementing P0.14.
3. Then **P0.12**, **P0.4**, and **P0.5**. P0.4 and P0.5 require P0.2. P0.12 scopes new proposal generation to the uploader; P0.14 still revalidates every proposal per viewer.

Use one commit per task going forward. P0.12 is two commits: resolver/tools, then HTTP surfaces. Merge and release require separate authorization. Never merge or release a permissions expansion ahead of its corresponding authorization controls. Main stays under a do-not-deploy restriction through Phase 0 exit.

### Regression tests

**Shared setup:**
- Follow `test/test_search_api.py`.
- Recorders for ingestion, reindex and confirm; `STORAGE_DIRECTORY` → `tmp_path`.
- Users: an owner, staff without grants, a read_public user, a read_all user, and a superuser **without** explicit grants.
- Documents at all five clearances with mixed owners.
- Label each test **defect** (fails on the baseline) or **guard** (passes on the baseline).

**`test/test_document_permissions.py`** (unit; defect)

| Case | Expected |
|---|---|
| `WRITE_DOCUMENTS` aliases | All grant write |
| `"*"` vs. records permissions (`documents:read_all`, `documents:write`, `categories:write`, `clearance:*`, `chat:*`) | Grants none of them (D25) |
| `"*"` vs. a non-records permission | Granted |
| `principal_for(superuser)` | `read_all = read_public = False`, levels = all |
| `clearance_rank` | Covers all five levels; unknown raises |
| `can_manage_document` | Correct across owner × grant × clearance |
| `authorize_clearance_change`, every ordered pair of different levels (20) | 403 for owner, writer **and superuser** |
| `authorize_clearance_change`, same value | No-op |
| Filter parity | ORM filter and SQL clause return the same id sets |
| Unset principal | Denies everything |
| read_all without the clearance level | Document not readable (read_all never bypasses clearance) |

**`test/test_file_storage.py`** (unit; defect)
- Hostile filenames never write outside the root.
- Oversized → 413 with cleanup.
- Hash and size correct.
- Identical uploads → distinct paths.

**`test/test_document_views.py`** (Postgres; defect)

*Stabilization and authorization:*

| Defect | Case | Expected |
|---|---|---|
| D1 | List with no params | Grant-and-clearance visibility per user type |
| D2 | Restore with and without title | 200 |
| D3/D14 | New-version | Valid body; concurrent uploads get distinct numbers |
| D4 | New-version as non-owner / on a hidden or deleted doc | 403 / 404; no row, file or dispatch |
| D6 | Over limit / missing length | 413 / 411 |
| D7 | Classification confirm | 403 without side effects |
| D8/D10 | Clearance filtering | Hidden docs excluded |
| D9 | Bad FK id | 422 |
| D12 | Unauthorized download | Never 401 |
| D13 | Any response | No `storage_path` key |
| D16 | Category mutations | 403 / 409 |
| Ceiling | Upload above the uploader's ceiling | 403 |
| D25 | Superuser without grants | Sees and downloads only own documents; another user's document → 404 |

*Clearance freeze (D20, D22):*

| Case | Expected |
|---|---|
| Owner, writer or superuser changes clearance in either direction | 403, DB unchanged, security log emitted |
| Same value | 200, no change |
| Null clearance | 422 |
| Metadata + clearance change in one request | 403, no metadata persisted |
| Confirm, new-version, restore, delete | Clearance unchanged |

**`test/test_retrieval_access.py`** (Postgres)

*Defect (D23, D25):*

| Case | Expected |
|---|---|
| Staff principal without grants: `search_documents`, `fetch_document_content`, `fetch_parent_context`, records find/count/details, reporting counts, `detect_duplicates` | Only own documents |
| read_public principal | Own + public |
| read_all principal | Everything within clearance, never above |
| Superuser without grants | Own documents only |
| Chat attachment of a non-readable doc | 404 |
| Mentionable documents | Only readable docs |
| Citations of a non-readable doc | Neither written nor returned |
| Recent-documents, analytics, bookmarks, admin-dashboard data | Grant-scoped |
| Archiving runner | Uploader principal set (not superuser or service); duplicate search scoped; missing uploader → no results |

*Defect (D24):* `archive_client()` raises without an explicit `read_all`.

*Defect (RR2):* principals with equal levels but different grants or users never share a `_targets_cache` entry.

*Guard (ADR-DOC-06):*

| Guard | Expected |
|---|---|
| Resolver after a doc's clearance is raised via a direct DB fixture update | Excluded, with no re-embedding |
| Dense filter | Exactly `{"document_version_id": {"$in": ids}}`; empty ids → `[]`, vector store not called |
| Unset context | Tools return nothing |
| Citations | Hidden after a clearance raise |
| MCP claims | `clearance_levels` equal the ContextVar; missing levels → `ValueError` |

**`test/test_legacy_chat_containment.py`** (Postgres; defect D26)
- **Fixtures:** a legacy conversation (id ≤ boundary) with user and assistant messages, citations, a report and a checkpoint thread, and a new conversation (id > boundary). Use a recording fake `agent_app` that captures its `thread_id` and input state.

| Case | Expected |
|---|---|
| List | Legacy title masked with `is_restricted: true`; new conversation's title intact with `is_restricted: false` |
| `GET /{cid}/messages` | `is_restricted` is `true` for a legacy conversation and `false` for a new one |
| Both message endpoints, legacy | Every message has placeholder content and `citations == []`; no document title or ID anywhere in the response (recursive check) |
| Both message endpoints, new | Real content |
| `/talk` and `/talk/stream` with a legacy id | 409; **no** `chat_messages` row added; the fake graph is **never** called |
| New conversation | Works; the fake graph is called with `thread_id == str(new_id)` and the new id > boundary |
| Rename, delete, feedback, report create on legacy | 409, with row counts and content byte-identical before and after |
| Report list, legacy | Placeholders |
| `/dashboard/recent-citations` | Excludes legacy citations |
| Boundary unset | Every conversation is treated as legacy (fail-closed) |
| Originals | Legacy `chat_messages`, `chat_messages_sources` and `generated_reports` rows are byte-identical after the whole test module runs |

**`test/test_archive_proposal_containment.py`** (Postgres; defect D27)
- **Fixtures:**
  - Viewer A (staff) owns primary document P.
  - Other users own documents: X (internal, unreadable to A), Y (public, readable to A via `read_public` in that case), Z (confidential, above A's clearance), D (soft-deleted), plus an id that doesn't exist.
  - Proposals on P: one LLM-path (`model_name` ≠ fast path) whose `duplicates` reference X, Y, Z, D and the missing id, and whose free text contains X's title; and one fast-path proposal with a shelf suggestion and a duplicate-count issue.
- Snapshot the raw `archive_proposals` rows before the tests run.

| Case | Expected |
|---|---|
| **Baseline reproduction** | On unfixed code, A sees X's id and title in `duplicates` from queue, latest and detail. The test is marked defect: it must fail on the baseline |
| Mixed references | Only authorized entries remain (Y when A holds `read_public`; none otherwise), with the current title. Z (above clearance), D (deleted), missing and malformed entries are excluded |
| Unauthorized content anywhere | A recursive scan of the whole response finds none of X's or Z's ids, titles, filenames, similarity values or shelf strings |
| Generated content | LLM-path `title`, `summary`, `document_type_reason`, `key_fields`, `series_year`, `department_order`, `suggested_new_type`, shelf fields → null / `[]`, even though X's title appears only in free text. Fast-path shelf fields → null |
| Issues | Non-template strings dropped; template strings kept; the duplicate count is recomputed from authorized duplicates (or absent when none) |
| Aggregates / flags | `needs_human_review` true when anything was excluded or suppressed |
| Error and note | `error_message` is generic; `review_note` is visible only to its author |
| Revocation after creation | After the proposal is stored, Y's owner grant or clearance is changed by a DB fixture update; Y is then excluded on the next read |
| Authorized duplicates | A read_all viewer with sufficient clearance sees all live, readable duplicates with the correct current titles and `similarity` |
| Consistency | Queue, latest and detail return identical sanitized proposals for the same viewer and row |
| Batching | Statement-count check: one reference-authorization query per request, regardless of page size |
| Fail-closed | Authorization query forced to raise → the request errors, and no proposal content is returned. No authenticated user → 401 |
| Accept path | Accepting the LLM-path proposal with no overrides applies **no** suppressed value: title, department, year and shelf stay as the document's current values. `final_values` reflects only what was applied. Accepting with overrides applies the overrides. Reject and rerun are unaffected |
| Preservation | After every test, the `archive_proposals.proposal` JSON (and every column except the workflow fields legitimately changed by accept or reject) is byte-identical to the snapshot |

**Existing suites** stay green with setup-only changes: `test_alon_hybrid`, `test_search_api` (superuser matrix row expected `{2, 4, 7, 8}`, i.e. user 1's own non-deleted docs within the superuser ceiling; verify against the fixture; fixtures intending a privileged user grant `documents:read_all` explicitly), `test_search_schema`, `test_parent_context_access`, `test_mcp_client`, `test_mcp_contract`, `test_auth`, `test_chat_pagination` (needs a boundary setting in its fixture), `test_admin_dashboard`.

### Definition of done
- Every defect test failed on `5a81ecb` (output recorded in the PR) and passes after the fix. The permission-alias widening is verified separately on `ad6e1db` and coverage demonstrates that normalized aliases respect clearance and grants. Every guard test passes before and after.
- No clearance change is possible through any API, for any role.
- No surface returns content, titles, filenames or citations for a document the viewer cannot read.
- `*` grants no records permission.
- A missing principal denies everything.
- Legacy conversations are masked, read-only, never resumed, and byte-identical.
- No literal permission strings or `"*" in` checks remain outside `permissions.py`. No no-argument `clearance_filter()` remains in `tools/` or `agents/`.
- No client string reaches a filesystem path.
- No dependency or migration; `uv.lock` unchanged. UI changes are confined to Part B2.
- Background-job inspection result recorded.
- The `is_restricted` flag and the four texts match ADR-DOC-11 exactly. They are the contract Part B2 depends on, so tell the Frontend Engineer when they are merged.
- **Archive proposals:**
  - No archive-proposal response contains a reference to, or content derived from, a document the viewer cannot read.
  - Persisted proposal JSON is never modified.
  - Accept applies only sanitized values.
  - The P0.14 inspection checklist is recorded in the PR.

### Manual smoke (post-deploy)
- Documents list, detail, delete → vault → restore, download and upload work.
- A clearance change returns 403.
- A staff chat question about another user's internal document returns no content from it.
- An old conversation shows placeholders and the approved notice; its composer and actions are disabled.
- A forced send to an old conversation (e.g. via the API) returns 409.
- A new conversation works.
- The superuser account sees only its own documents.
- A staff owner's archive proposal shows no other user's unreadable duplicate. Accepting it without edits does not change the title or shelf location.

---

## Part B2 — Phase 0 Frontend Task (Frontend Engineer) — P0.13 UI exception only

**Objective:** When the backend marks a conversation restricted, show the approved notice, offer the existing New Chat action, and disable sending and unavailable actions. Render nothing beyond what the backend returns.

**Dependency:** the backend's P0.13 contract (`is_restricted` on `GET /chat/list` items and on `GET /chat/{id}/messages`; 409 on writes). Do not start integration until it is merged. You can build against the documented contract in the meantime.

**Approved notice text (verbatim):** "Previous conversations are restricted following a security update. You can start a new conversation to continue."

**Scope (verified files):**

| File | Change |
|---|---|
| `frontend/app/(dashboard)/chat/page.tsx` | See below |
| `frontend/components/chat/ConversationSidebar.tsx` | See below |
| `frontend/components/chat/ChatMessageItem.tsx` | Only if it has no existing prop for hiding actions; check first and reuse what exists |

**`page.tsx` changes**
1. **Types:** add `is_restricted?: boolean` to the local `ApiConversation` and `PaginatedChatMessagesResponse` interfaces (`page.tsx:40-61`) and carry it into `ConversationItem` (`isRestricted`). Do not create duplicate contract types.
2. **Derived state:** the active conversation is restricted when the latest `/messages` response **or** its list item says `is_restricted`. A 409 from `/chat/talk/stream` for the active conversation also marks it restricted; then refresh the list via the existing loader. Never compare conversation IDs against a number.
3. **Notice:** render the notice above the composer while the active conversation is restricted.
   - Use the existing MUI `Alert` (`severity="info"`, theme tokens; follow the `Alert` usage at `page.tsx:926-949`).
   - Its action button calls the existing `handleNewChat` (`page.tsx:533`).
   - The notice text comes from the frontend constant above. Never render backend content or titles inside it.
4. **Composer:** extend the existing fieldset `disabled` condition (`page.tsx:1125`) with the restricted state. Do not change `ChatComposer` internals.
5. **Message actions:** for restricted conversations, do not offer feedback or regenerate. Pass `canRegenerate={false}` and the existing disabled reason (or none); suppress feedback through the existing props. Citations are already empty from the backend.
6. **Empty-state prompts:** `ChatEmptyState` must not be able to send into a restricted conversation. This is already covered by the disabled composer and send guard; add a guard in `sendPrompt` that returns early when the active conversation is restricted.
7. **409 handling:** show the approved notice instead of a raw error bubble. Do not retry.

**`ConversationSidebar.tsx` changes**
- For items with `isRestricted`, do not render the per-row options button (rename/delete).
- Keep selection, so users can open a restricted conversation and see the notice. Show the backend-provided masked title as is.
- Do not add icons, chips or styling beyond hiding the options button, unless an existing visual pattern for disabled items already exists.

**Must not**
- Compute the restricted state from conversation IDs or dates.
- Render original content, titles, citations or attachments (none are delivered).
- Promise restoration, link to a recovery flow, or add new routes, dependencies, state libraries or redesigns.
- Touch `DocumentAiDrawer` or `MayumiAiSynthesisCard`. They only continue conversations they created in the current session, and the backend 409 still protects them.

**Accessibility and responsiveness**
- The notice is an MUI `Alert`, so it is announced by screen readers. The button has a visible label.
- Disabled controls use native or MUI disabled semantics.
- Verify at 320, 375, 768, 1024 and 1440 px when browser verification is authorized, and report which widths were actually checked.

**Verification (per AGENTS.md)**
- File-scoped lint on the changed files.
- Request approval before running the project-wide `npx --no-install tsc --noEmit`.
- Manual check against the backend running with a boundary set:

  | Conversation | Expected |
  |---|---|
  | Restricted | Masked title; placeholders; notice; composer disabled; no rename/delete/feedback/regenerate |
  | After New Chat | Composer enabled; sending works |
  | Forced 409 (e.g. a stale tab) | Shows the notice, not an error bubble |

- No automated frontend test framework is installed (AGENTS.md); report that limitation.

**Acceptance criteria**
- The restricted state is derived only from `is_restricted` or a 409.
- The notice text matches exactly.
- New Chat is reused.
- The composer and all unavailable actions are disabled or hidden.
- No restricted data is displayed.
- No changes outside the listed files.
- Lint is clean.
- Viewports are reported.

---

## Phase 0 Task Delegation (final)

| # | Owner | Tasks | Depends on | Exit condition |
|---|---|---|---|---|
| 1 | Backend Engineer | R4.3 planning commit on a continuation branch from `ad6e1db` | R4.3 approval | Revised working-tree gate passes |
| 2 | Backend Engineer | P0.7, P0.3, P0.6, P0.8 first, followed by P0.2, P0.9, P0.10, P0.13, P0.14, P0.1-F and remaining P0.11 | 1 | S1 closed, each task's tests pass, D27 reproduced on `5a81ecb` before its fix |
| 3 | Backend Engineer | P0.12 (2 commits), P0.4, P0.5 | 2 | Full Part B test suite and inspection checklist |
| 4 | Frontend Engineer | Part B2 | P0.13 contract merged | B2 acceptance criteria |
| 5 | Code Reviewer | Independent review of the full `5a81ecb..HEAD` diff including PR #10 and Part B2, against the DoD and stop rules | 3, 4 | No open high-severity findings |
| 6 | QA Engineer | Full regression run (Part B list), manual smoke, legacy containment checks | 5 | Results recorded |
| 7 | DevOps + DBA + change manager | §A8 deployment prerequisites, executed in the maintenance window | 6 + records-authority approvals | Change ticket complete |

**Escalate to the Architect** on any stop-rule condition (Part B), a failed prerequisite check (§A8), or a contract mismatch between B and B2. Do not expand scope otherwise.

---

## Part C — Security Audit Handoff: Document-Intelligence-MCP repository

**Status:** cross-repo dependency; audit only; the repository is not in this workspace.

**Changes since R3:** the MCP server must also be verified against **ADR-DOC-10** (no implied records access for administrative or service identities) and **ADR-DOC-12** (no unrestricted service identity).

**Scope:**
1. **Verified identity:** RS256 only, pinned key, iss/aud/exp/iat, lifetime ≤ 300 s, scope per tool, rejection before any DB access.
2. **Clearance enforcement:** claim allowlist; pre-filter before ranking or `LIMIT`; never trust embedding metadata.
3. **Document access:** server-side target enforcement; deleted or unindexed versions hidden; uniform not-found responses; both sides of duplicate pairs authorized.
4. **Parent-context authorization.**
5. **Consistency with IDS:** grant claims plus a new `v2` view exposing `created_by_id` (never mutate `v1`), enforcing the same predicate as `principal_document_filter`. No server-side service identity bypasses claims. Until then the IDS client guard stays.
6. **Data handling:** no content in logs, resource limits, CVE review.
7. **Parity tests:** use `evals/retrieval/parity.py` under every principal type, including a superuser without grants.

**Deliverables:** findings report, parity report, proposed `v2` contract and claims for joint review.

---

## Backlog — deferred initiatives (not authorized)

### BL-MCP-1 — MCP archive-scope expansion
- **Status:** deferred (user decision, 2026-12-28); not part of Phase 0.
- **Scope:**
  - The `archive:pages` and `archive:duplicates` JWT scopes and the `archive_version_id` claim.
  - The `DUPLICATES_SOURCE` setting.
  - Replacing `archive_client()` with `_signed_client()` and changing the request-signing contract.
- **Location:** unverified. Last reported worktree `D:\PROJECTS\Intelligent-Document-Search-mcp-archive-scopes`, branch `feat/mcp-archive-scopes`, backup `D:\PROJECTS\_backups\ids-mcp-archive-scopes-20261228\`. Leave all deferred work untouched.
- **Known defect in the draft:** `_request()` calls `_signed_client()` with no arguments although the function requires three positional parameters, so MCP calls would raise `TypeError`. The parameters are also overwritten from request context.
- **Approval prerequisites** (architecture and security review):
  - D24 resolved, and every Part C requirement met.
  - Verified identity and JWT claims: algorithm, key pinning, `iss`/`aud`/`exp`, scope-per-tool, and the meaning of `archive_version_id`.
  - Clearance **and** grant enforcement (ADR-DOC-07, ADR-DOC-10, ADR-DOC-12): the archiving agent acts as the uploader principal, never a service identity.
  - Archive-specific tool scopes (least privilege; one document for page reads).
  - Parent-context and duplicate-retrieval authorization on both sides of every pair.
  - A versioned request-signing contract shared with the MCP repository.
  - Local versus MCP parity (`evals/retrieval/parity.py`) under every principal type.
  - Fail-closed behavior with no silent fallback.
  - Integration and regression tests in both repositories.

---

## Open questions for the records authority (before Phase 1)

1. RR4 access review: which users legitimately need `internal`?
2. Which users, if any, receive `documents:read_all`?
3. Grant granularity (R9).
4. Chat retention rule (R8).
5. Sign-off on the legacy recovery measurement (ADR-DOC-13).
