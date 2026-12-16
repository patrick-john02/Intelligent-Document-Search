from enum import Enum
from typing import Literal


UploadStatus = Literal["queued", "processing", "indexed", "failed", "unknown"]
PROCESSING_STAGES = frozenset(
    {"extracting", "classifying", "chunking", "chunked", "embedding"}
)


def normalize_upload_status(raw_status: str) -> UploadStatus:
    if raw_status == "failed" or raw_status.startswith("failed:"):
        return "failed"
    if raw_status == "uploaded":
        return "queued"
    if raw_status == "indexed":
        return "indexed"
    if raw_status in PROCESSING_STAGES:
        return "processing"
    return "unknown"


class JobStatus(str, Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    COMPLETED = "completed"
    FAILED = "failed"

class ClearanceLevel(str, Enum):
    PUBLIC = "public"
    INTERNAL = "internal"
    CONFIDENTIAL = "confidential"
    SECRET = "secret"
    TOP_SECRET = "top_secret"

class ClassificationStatus(str, Enum):
    AUTO_ASSIGNED = "auto_assigned"
    NEEDS_REVIEW = "needs_review"
    UNKNOWN = "unknown"
    VERIFIED = "verified"

class ProposalStatus(str, Enum):
    PENDING = "pending" #archiving agent finished, waiting for human
    ACCEPTED = "accepted" #human accepted as-is
    EDITED = "edited" #human accepted after changing some values
    REJECTED = "rejected" #human rejected the proposal
    FAILED = "failed" #archiving agent errored / rate-limited (can be re-run)
    SUPERSEDED = "superseded" #replaced by a newer run (rerun or a new version)


# CLEARANCE HIERARCHY
# Lower levels are strictly accessible by higher clearance levels:
# public (0) < internal (1) < confidential (2) < secret (3) < top_secret (4)
CLEARANCE_ORDER = {
    ClearanceLevel.PUBLIC.value: 0,
    ClearanceLevel.INTERNAL.value: 1,
    ClearanceLevel.CONFIDENTIAL.value: 2,
    ClearanceLevel.SECRET.value: 3,
    ClearanceLevel.TOP_SECRET.value: 4,
}


def get_subordinate_clearance_levels(user_clearance: str | ClearanceLevel | None) -> list[str]:
    """
    Returns all clearance level strings equal to or below the given user's clearance.
    E.g., for 'secret', returns ['public', 'internal', 'confidential', 'secret'].
    Defaults to ['public'] if unspecified.
    """
    if not user_clearance:
        return [ClearanceLevel.PUBLIC.value]

    raw_val = user_clearance.value if hasattr(user_clearance, "value") else str(user_clearance).lower()
    user_rank = CLEARANCE_ORDER.get(raw_val, 0)

    return [
        level for level, rank in CLEARANCE_ORDER.items()
        if rank <= user_rank
    ]

