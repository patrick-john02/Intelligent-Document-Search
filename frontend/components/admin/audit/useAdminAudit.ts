"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import dayjs from "dayjs";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import {
  type ClassificationQuality,
  type ClearanceLevel,
  type ProposalStatus,
  type RecentIngestion,
  type ReviewSummary,
  getAdminClassificationQuality,
  getAdminRecentIngestions,
  getAdminReviewSummary,
} from "@/lib/adminDashboardApi";
import {
  ARCHIVE_REVIEW_CHANGED,
  type ArchiveProposal,
  listQueue,
} from "@/lib/archiveReviewApi";
import type { DashboardUploadStatus } from "@/lib/dashboardApi";
import { type ApiDocument, getDeletedDocuments } from "@/lib/documentsApi";
import { CACHE_POLICY, STALE_TIMES, queryKeys } from "@/lib/queryKeys";

const ADMIN_ROLE_IDS = new Set([1, 3]);
export const AUDIT_INGESTIONS_LIMIT = 50;
export const AUDIT_PROPOSALS_LIMIT = 50;

export type AuditReviewStatusFilter = "accepted" | "edited" | "rejected" | "failed" | "pending";

export interface AuditSectionState<T> {
  data: T;
  isLoading: boolean;
  isFetching: boolean;
  error: string | null;
}

export const CLEARANCE_LABELS: Record<ClearanceLevel, string> = {
  public: "Public",
  internal: "Internal",
  confidential: "Confidential",
  secret: "Secret",
  top_secret: "Top Secret",
};

export const CLEARANCE_COLORS: Record<
  ClearanceLevel,
  "default" | "info" | "warning" | "error" | "secondary"
> = {
  public: "default",
  internal: "info",
  confidential: "warning",
  secret: "secondary",
  top_secret: "error",
};

export const PROCESSING_STATUS_LABELS: Record<DashboardUploadStatus, string> = {
  queued: "Queued",
  processing: "Processing",
  indexed: "Indexed",
  failed: "Failed",
  unknown: "Unknown",
};

export const PROPOSAL_STATUS_LABELS: Record<ProposalStatus, string> = {
  pending: "Pending Review",
  accepted: "Accepted",
  edited: "Accepted (Edited)",
  rejected: "Rejected",
  failed: "Failed",
  superseded: "Superseded",
};

export function formatAuditDateTime(iso?: string | null): string {
  if (!iso) return "—";
  const parsed = dayjs(iso);
  if (!parsed.isValid()) return iso;
  return parsed.format("MMM D, YYYY · h:mm A");
}

export function formatAuditDateOnly(iso?: string | null): string {
  if (!iso) return "—";
  const parsed = dayjs(iso);
  if (!parsed.isValid()) return iso;
  return parsed.format("MMM D, YYYY");
}

function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return "Your session expired. Please sign in again.";
    if (err.status === 403) return "Administrator privileges are required to view this audit data.";
    return err.message || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function isActiveIngestion(item: RecentIngestion): boolean {
  return item.processing_status === "queued" || item.processing_status === "processing";
}

export function getDocumentUploaderName(doc: ApiDocument): string {
  const creator = doc.created_by;
  if (!creator) return "Unknown uploader";
  const fullName = [creator.first_name, creator.last_name].filter(Boolean).join(" ").trim();
  return fullName || creator.username || "Unknown uploader";
}

export function useAdminAudit() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const queryClient = useQueryClient();

  // Matches backend _require_admin in api/views/admin/admin_dashboard.py
  const isAuthorized = Boolean(
    user &&
      (user.is_superuser ||
        (user.system_role_id !== undefined && ADMIN_ROLE_IDS.has(user.system_role_id)))
  );

  // Ingestion & Clearance Ledger filters
  const [ingestionSearch, setIngestionSearch] = useState("");
  const [clearanceFilter, setClearanceFilter] = useState<ClearanceLevel | "All">("All");
  const [processingFilter, setProcessingFilter] = useState<DashboardUploadStatus | "All">("All");
  const [reviewFilter, setReviewFilter] = useState<ProposalStatus | "none" | "All">("All");
  const [officeFilter, setOfficeFilter] = useState<string>("All");

  // Review Decisions tab filters
  const [decisionStatus, setDecisionStatus] = useState<AuditReviewStatusFilter>("accepted");
  const [decisionSearch, setDecisionSearch] = useState("");

  // Retention Vault tab filters
  const [vaultSearch, setVaultSearch] = useState("");
  const [vaultClearanceFilter, setVaultClearanceFilter] = useState<ClearanceLevel | "All">("All");

  // 1. Actionable review summary
  const reviewSummaryQuery = useQuery({
    queryKey: queryKeys.adminDashboard.reviewSummary(),
    queryFn: ({ signal }) => getAdminReviewSummary(signal),
    staleTime: STALE_TIMES.adminReviewSummary,
    enabled: isAuthorized,
  });

  // 2. Human vs ML classification agreement
  const classificationQualityQuery = useQuery({
    queryKey: queryKeys.adminDashboard.classificationQuality(),
    queryFn: ({ signal }) => getAdminClassificationQuality(signal),
    staleTime: STALE_TIMES.adminClassificationQuality,
    enabled: isAuthorized,
  });

  // 3. Recent ingestions ledger (bounded 10s polling only while queued/processing & tab visible)
  const ingestionsQuery = useQuery({
    queryKey: queryKeys.adminDashboard.recentIngestions(AUDIT_INGESTIONS_LIMIT),
    queryFn: async ({ signal }) => {
      const data = await getAdminRecentIngestions(AUDIT_INGESTIONS_LIMIT, signal);
      return Array.isArray(data) ? data : [];
    },
    staleTime: (query) =>
      query.state.data?.some(isActiveIngestion)
        ? STALE_TIMES.adminIngestionsActive
        : STALE_TIMES.adminIngestionsSettled,
    refetchInterval: (query) =>
      query.state.data?.some(isActiveIngestion) ? CACHE_POLICY.adminIngestionsPollMs : false,
    refetchIntervalInBackground: false,
    enabled: isAuthorized,
  });

  // 4. Archive review decisions (persisted human-in-the-loop outcomes)
  const reviewDecisionsQuery = useQuery({
    queryKey: queryKeys.archiveReview.queue(decisionStatus, AUDIT_PROPOSALS_LIMIT),
    queryFn: async () => {
      const data = await listQueue(decisionStatus, AUDIT_PROPOSALS_LIMIT);
      return Array.isArray(data) ? data : [];
    },
    staleTime: STALE_TIMES.archiveReviewQueue,
    enabled: isAuthorized,
  });

  // 5. Retention Vault (soft-deleted documents)
  const retentionVaultQuery = useQuery({
    queryKey: queryKeys.documents.deleted(),
    queryFn: async () => {
      const data = await getDeletedDocuments();
      return Array.isArray(data) ? data : [];
    },
    staleTime: STALE_TIMES.documentsSettled,
    enabled: isAuthorized,
  });

  // Sync with archive review mutations triggered elsewhere in the app
  useEffect(() => {
    if (!isAuthorized) return;
    const handleReviewChange = () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.archiveReview.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminDashboard.reviewSummary() });
      void queryClient.invalidateQueries({
        queryKey: queryKeys.adminDashboard.recentIngestions(AUDIT_INGESTIONS_LIMIT),
      });
    };
    window.addEventListener(ARCHIVE_REVIEW_CHANGED, handleReviewChange);
    return () => window.removeEventListener(ARCHIVE_REVIEW_CHANGED, handleReviewChange);
  }, [isAuthorized, queryClient]);

  const rawIngestions = useMemo(() => ingestionsQuery.data ?? [], [ingestionsQuery.data]);
  const rawDecisions = useMemo(() => reviewDecisionsQuery.data ?? [], [reviewDecisionsQuery.data]);
  const rawVaultDocs = useMemo(() => retentionVaultQuery.data ?? [], [retentionVaultQuery.data]);

  const hasActiveIngestions = useMemo(
    () => rawIngestions.some(isActiveIngestion),
    [rawIngestions]
  );

  // Dynamically derive available offices from loaded ingestions
  const availableOffices = useMemo(() => {
    const officeSet = new Set<string>();
    for (const item of rawIngestions) {
      if (item.uploader_office?.trim()) {
        officeSet.add(item.uploader_office.trim());
      }
    }
    return Array.from(officeSet).sort((a, b) => a.localeCompare(b));
  }, [rawIngestions]);

  // Clearance breakdown across loaded ingestions
  const clearanceBreakdown = useMemo(() => {
    let restricted = 0;
    for (const item of rawIngestions) {
      if (
        item.clearance_level === "confidential" ||
        item.clearance_level === "secret" ||
        item.clearance_level === "top_secret"
      ) {
        restricted += 1;
      }
    }
    return {
      total: rawIngestions.length,
      restricted,
    };
  }, [rawIngestions]);

  // Filtered ingestions
  const filteredIngestions = useMemo(() => {
    const q = ingestionSearch.trim().toLowerCase();
    return rawIngestions.filter((item) => {
      if (clearanceFilter !== "All" && item.clearance_level !== clearanceFilter) return false;
      if (processingFilter !== "All" && item.processing_status !== processingFilter) return false;
      if (reviewFilter === "none" && item.archive_review_status !== null) return false;
      if (
        reviewFilter !== "All" &&
        reviewFilter !== "none" &&
        item.archive_review_status !== reviewFilter
      ) {
        return false;
      }
      if (officeFilter !== "All" && (item.uploader_office ?? "").trim() !== officeFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        item.title,
        item.reference_number,
        item.category,
        item.document_type ?? "",
        item.uploader_office ?? "",
        CLEARANCE_LABELS[item.clearance_level],
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [
    rawIngestions,
    ingestionSearch,
    clearanceFilter,
    processingFilter,
    reviewFilter,
    officeFilter,
  ]);

  const activeIngestionFilterCount = useMemo(() => {
    let count = 0;
    if (clearanceFilter !== "All") count += 1;
    if (processingFilter !== "All") count += 1;
    if (reviewFilter !== "All") count += 1;
    if (officeFilter !== "All") count += 1;
    return count;
  }, [clearanceFilter, processingFilter, reviewFilter, officeFilter]);

  const isIngestionFilterActive =
    ingestionSearch.trim().length > 0 || activeIngestionFilterCount > 0;

  const resetIngestionFilters = useCallback(() => {
    setIngestionSearch("");
    setClearanceFilter("All");
    setProcessingFilter("All");
    setReviewFilter("All");
    setOfficeFilter("All");
  }, []);

  // Filtered review decisions
  const filteredDecisions = useMemo(() => {
    const q = decisionSearch.trim().toLowerCase();
    if (!q) return rawDecisions;
    return rawDecisions.filter((proposal) => {
      const haystack = [
        String(proposal.id),
        proposal.file_name,
        proposal.current.title,
        proposal.current.department_order ?? "",
        proposal.current.document_type ?? "",
        proposal.review_note ?? "",
        proposal.reviewed_by_id !== null ? `user ${proposal.reviewed_by_id}` : "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [rawDecisions, decisionSearch]);

  // Filtered retention vault records
  const filteredVaultDocs = useMemo(() => {
    const q = vaultSearch.trim().toLowerCase();
    return rawVaultDocs.filter((doc) => {
      if (vaultClearanceFilter !== "All" && doc.clearance_level !== vaultClearanceFilter) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        doc.title ?? "",
        doc.department_order ?? "",
        doc.category?.name ?? "",
        getDocumentUploaderName(doc),
        doc.created_by?.office ?? "",
        CLEARANCE_LABELS[doc.clearance_level],
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [rawVaultDocs, vaultSearch, vaultClearanceFilter]);

  const isVaultFilterActive = vaultSearch.trim().length > 0 || vaultClearanceFilter !== "All";

  const resetVaultFilters = useCallback(() => {
    setVaultSearch("");
    setVaultClearanceFilter("All");
  }, []);

  const isAnyFetching =
    reviewSummaryQuery.isFetching ||
    classificationQualityQuery.isFetching ||
    ingestionsQuery.isFetching ||
    reviewDecisionsQuery.isFetching ||
    retentionVaultQuery.isFetching;

  const refreshAll = useCallback(async () => {
    await Promise.allSettled([
      reviewSummaryQuery.refetch(),
      classificationQualityQuery.refetch(),
      ingestionsQuery.refetch(),
      reviewDecisionsQuery.refetch(),
      retentionVaultQuery.refetch(),
    ]);
  }, [
    reviewSummaryQuery,
    classificationQualityQuery,
    ingestionsQuery,
    reviewDecisionsQuery,
    retentionVaultQuery,
  ]);

  const reviewSummary: AuditSectionState<ReviewSummary | null> = {
    data: reviewSummaryQuery.data ?? null,
    isLoading: isAuthLoading || (isAuthorized && reviewSummaryQuery.isPending),
    isFetching: reviewSummaryQuery.isFetching,
    error: reviewSummaryQuery.error
      ? formatApiError(reviewSummaryQuery.error, "Failed to load review queue summary.")
      : null,
  };

  const classificationQuality: AuditSectionState<ClassificationQuality | null> = {
    data: classificationQualityQuery.data ?? null,
    isLoading: isAuthLoading || (isAuthorized && classificationQualityQuery.isPending),
    isFetching: classificationQualityQuery.isFetching,
    error: classificationQualityQuery.error
      ? formatApiError(
          classificationQualityQuery.error,
          "Failed to load classification quality metrics."
        )
      : null,
  };

  const ingestions: AuditSectionState<RecentIngestion[]> = {
    data: filteredIngestions,
    isLoading: isAuthLoading || (isAuthorized && ingestionsQuery.isPending),
    isFetching: ingestionsQuery.isFetching,
    error: ingestionsQuery.error
      ? formatApiError(ingestionsQuery.error, "Failed to load recent ingestions ledger.")
      : null,
  };

  const reviewDecisions: AuditSectionState<ArchiveProposal[]> = {
    data: filteredDecisions,
    isLoading: isAuthLoading || (isAuthorized && reviewDecisionsQuery.isPending),
    isFetching: reviewDecisionsQuery.isFetching,
    error: reviewDecisionsQuery.error
      ? formatApiError(reviewDecisionsQuery.error, "Failed to load archive review decisions.")
      : null,
  };

  const retentionVault: AuditSectionState<ApiDocument[]> = {
    data: filteredVaultDocs,
    isLoading: isAuthLoading || (isAuthorized && retentionVaultQuery.isPending),
    isFetching: retentionVaultQuery.isFetching,
    error: retentionVaultQuery.error
      ? formatApiError(retentionVaultQuery.error, "Failed to load retention vault records.")
      : null,
  };

  return {
    isAuthLoading,
    isAuthorized,
    isAnyFetching,
    hasActiveIngestions,
    // Summary / KPI data
    reviewSummary,
    classificationQuality,
    clearanceBreakdown,
    totalVaultCount: rawVaultDocs.length,
    // Tab 1: Ingestion & Clearance Ledger
    ingestions,
    totalIngestionsCount: rawIngestions.length,
    ingestionSearch,
    setIngestionSearch,
    clearanceFilter,
    setClearanceFilter,
    processingFilter,
    setProcessingFilter,
    reviewFilter,
    setReviewFilter,
    officeFilter,
    setOfficeFilter,
    availableOffices,
    activeIngestionFilterCount,
    isIngestionFilterActive,
    resetIngestionFilters,
    // Tab 2: Review Decisions
    reviewDecisions,
    totalDecisionsCount: rawDecisions.length,
    decisionStatus,
    setDecisionStatus,
    decisionSearch,
    setDecisionSearch,
    // Tab 3: Retention Vault
    retentionVault,
    vaultSearch,
    setVaultSearch,
    vaultClearanceFilter,
    setVaultClearanceFilter,
    isVaultFilterActive,
    resetVaultFilters,
    // Refresh actions
    refreshAll,
    refreshReviewSummary: () => void reviewSummaryQuery.refetch(),
    refreshClassificationQuality: () => void classificationQualityQuery.refetch(),
    refreshIngestions: () => void ingestionsQuery.refetch(),
    refreshReviewDecisions: () => void reviewDecisionsQuery.refetch(),
    refreshRetentionVault: () => void retentionVaultQuery.refetch(),
  };
}
