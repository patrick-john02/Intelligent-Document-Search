"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import {
  ClearanceLevel,
  ClassificationQuality,
  ProposalStatus,
  RecentIngestion,
  ReviewSummary,
  getAdminClassificationQuality,
  getAdminRecentIngestions,
  getAdminReviewSummary,
} from "@/lib/adminDashboardApi";
import {
  ARCHIVE_REVIEW_CHANGED,
  ArchiveProposal,
  listQueue,
} from "@/lib/archiveReviewApi";
import type { DashboardUploadStatus } from "@/lib/dashboardApi";
import { getDeletedDocuments } from "@/lib/documentsApi";
import { CACHE_POLICY, STALE_TIMES, queryKeys } from "@/lib/queryKeys";
import { apiDocumentToArchive } from "@/components/documents/documentMapper";
import type { ArchiveDocument } from "@/components/documents/types";

const ADMIN_ROLE_IDS = new Set([1, 3]);
const AUDIT_INGESTIONS_LIMIT = 50;
const AUDIT_DECISIONS_LIMIT = 50;

const REVIEW_SUMMARY_KEY = queryKeys.adminDashboard.reviewSummary();
const QUALITY_KEY = queryKeys.adminDashboard.classificationQuality();
const INGESTIONS_KEY = queryKeys.adminDashboard.recentIngestions(AUDIT_INGESTIONS_LIMIT);
const DELETED_DOCS_KEY = queryKeys.documents.deleted();

export type ClearanceFilterValue = "all" | ClearanceLevel;
export type ProcessingFilterValue = "all" | DashboardUploadStatus;
export type ReviewStatusFilterValue = "all" | "none" | ProposalStatus;
export type DecisionStatusTab = "accepted" | "edited" | "rejected" | "failed" | "pending";

export interface AuditSectionState<T> {
  data: T;
  isLoading: boolean;
  isFetching: boolean;
  error: string | null;
}

function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return "Your session expired. Please sign in again.";
    if (err.status === 403) return "Admin privileges are required to view this audit section.";
    return err.message || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function isActiveIngestion(item: RecentIngestion): boolean {
  return item.processing_status === "queued" || item.processing_status === "processing";
}

export function useAdminAudit() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const queryClient = useQueryClient();

  const isAuthorized = Boolean(
    user &&
      (user.is_superuser ||
        (user.system_role_id !== undefined && ADMIN_ROLE_IDS.has(user.system_role_id)))
  );
  const queriesEnabled = !isAuthLoading && isAuthorized;

  // Ledger filter state
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedClearance, setSelectedClearance] = useState<ClearanceFilterValue>("all");
  const [selectedProcessingStatus, setSelectedProcessingStatus] =
    useState<ProcessingFilterValue>("all");
  const [selectedReviewStatus, setSelectedReviewStatus] =
    useState<ReviewStatusFilterValue>("all");
  const [selectedOffice, setSelectedOffice] = useState<string>("all");

  // Review Decisions tab status selector
  const [decisionStatus, setDecisionStatus] = useState<DecisionStatusTab>("accepted");

  // 1. Actionable review summary
  const reviewSummaryQuery = useQuery({
    queryKey: REVIEW_SUMMARY_KEY,
    queryFn: ({ signal }) => getAdminReviewSummary(signal),
    staleTime: STALE_TIMES.adminReviewSummary,
    enabled: queriesEnabled,
  });

  // 2. Classification quality agreement
  const classificationQualityQuery = useQuery({
    queryKey: QUALITY_KEY,
    queryFn: ({ signal }) => getAdminClassificationQuality(signal),
    staleTime: STALE_TIMES.adminClassificationQuality,
    enabled: queriesEnabled,
  });

  // 3. Recent ingestions ledger (limit 50; polls every 10s only while queued/processing)
  const recentIngestionsQuery = useQuery({
    queryKey: INGESTIONS_KEY,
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
    enabled: queriesEnabled,
  });

  // 4. Archive review decisions queue for the selected ProposalStatus
  const reviewDecisionsQuery = useQuery({
    queryKey: queryKeys.archiveReview.queue(decisionStatus, AUDIT_DECISIONS_LIMIT),
    queryFn: async () => {
      const data = await listQueue(decisionStatus, AUDIT_DECISIONS_LIMIT);
      return Array.isArray(data) ? data : [];
    },
    staleTime: STALE_TIMES.archiveReviewQueue,
    enabled: queriesEnabled,
  });

  // 5. Retention Vault (soft-deleted documents) — errors isolated independently
  const retentionVaultQuery = useQuery({
    queryKey: DELETED_DOCS_KEY,
    queryFn: async () => {
      const data = await getDeletedDocuments();
      return Array.isArray(data) ? data.map(apiDocumentToArchive) : [];
    },
    staleTime: STALE_TIMES.documentsSettled,
    enabled: queriesEnabled,
  });

  const ingestionsList = useMemo(
    () => recentIngestionsQuery.data ?? [],
    [recentIngestionsQuery.data]
  );

  const hasActiveIngestions = useMemo(
    () => ingestionsList.some(isActiveIngestion),
    [ingestionsList]
  );

  // When an active ingestion transitions to indexed, refresh summary & quality metrics
  const prevStatusesRef = useRef<Map<number, DashboardUploadStatus>>(new Map());
  useEffect(() => {
    const previous = prevStatusesRef.current;
    const newlyIndexed = ingestionsList.some((item) => {
      const prev = previous.get(item.version_id);
      return item.processing_status === "indexed" && prev !== undefined && prev !== "indexed";
    });

    const nextMap = new Map<number, DashboardUploadStatus>();
    for (const item of ingestionsList) {
      nextMap.set(item.version_id, item.processing_status);
    }
    prevStatusesRef.current = nextMap;

    if (newlyIndexed) {
      void queryClient.invalidateQueries({ queryKey: REVIEW_SUMMARY_KEY });
      void queryClient.invalidateQueries({ queryKey: QUALITY_KEY });
    }
  }, [ingestionsList, queryClient]);

  // Keep review decisions & summary synced if a review action happens in another component
  useEffect(() => {
    if (!queriesEnabled) return;
    const onArchiveReviewChanged = () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.archiveReview.all });
      void queryClient.invalidateQueries({ queryKey: REVIEW_SUMMARY_KEY });
      void queryClient.invalidateQueries({ queryKey: QUALITY_KEY });
    };
    window.addEventListener(ARCHIVE_REVIEW_CHANGED, onArchiveReviewChanged);
    return () => window.removeEventListener(ARCHIVE_REVIEW_CHANGED, onArchiveReviewChanged);
  }, [queriesEnabled, queryClient]);

  const availableOffices = useMemo(() => {
    const offices = new Set<string>();
    for (const item of ingestionsList) {
      if (item.uploader_office && item.uploader_office.trim()) {
        offices.add(item.uploader_office.trim());
      }
    }
    return Array.from(offices).sort((a, b) => a.localeCompare(b));
  }, [ingestionsList]);

  const filteredIngestions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ingestionsList.filter((item) => {
      if (selectedClearance !== "all" && item.clearance_level !== selectedClearance) {
        return false;
      }
      if (
        selectedProcessingStatus !== "all" &&
        item.processing_status !== selectedProcessingStatus
      ) {
        return false;
      }
      if (selectedReviewStatus !== "all") {
        if (selectedReviewStatus === "none") {
          if (item.archive_review_status !== null) return false;
        } else if (item.archive_review_status !== selectedReviewStatus) {
          return false;
        }
      }
      if (selectedOffice !== "all" && (item.uploader_office ?? "").trim() !== selectedOffice) {
        return false;
      }
      if (!q) return true;

      const searchable = [
        item.title,
        item.reference_number,
        item.category,
        item.document_type ?? "",
        item.uploader_office ?? "",
        String(item.document_id),
        String(item.version_id),
      ]
        .join(" ")
        .toLowerCase();
      return searchable.includes(q);
    });
  }, [
    ingestionsList,
    searchQuery,
    selectedClearance,
    selectedProcessingStatus,
    selectedReviewStatus,
    selectedOffice,
  ]);

  const activeFilterCount =
    (selectedClearance !== "all" ? 1 : 0) +
    (selectedProcessingStatus !== "all" ? 1 : 0) +
    (selectedReviewStatus !== "all" ? 1 : 0) +
    (selectedOffice !== "all" ? 1 : 0);

  const isFilterActive = Boolean(searchQuery.trim()) || activeFilterCount > 0;

  const resetFilters = useCallback(() => {
    setSearchQuery("");
    setSelectedClearance("all");
    setSelectedProcessingStatus("all");
    setSelectedReviewStatus("all");
    setSelectedOffice("all");
  }, []);

  const refreshAll = useCallback(async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: REVIEW_SUMMARY_KEY }),
      queryClient.invalidateQueries({ queryKey: QUALITY_KEY }),
      queryClient.invalidateQueries({ queryKey: INGESTIONS_KEY }),
      queryClient.invalidateQueries({ queryKey: queryKeys.archiveReview.all }),
      queryClient.invalidateQueries({ queryKey: DELETED_DOCS_KEY }),
    ]);
  }, [queryClient]);

  const isAnyFetching =
    reviewSummaryQuery.isFetching ||
    classificationQualityQuery.isFetching ||
    recentIngestionsQuery.isFetching ||
    reviewDecisionsQuery.isFetching ||
    retentionVaultQuery.isFetching;

  const reviewSummary: AuditSectionState<ReviewSummary | null> = {
    data: reviewSummaryQuery.data ?? null,
    isLoading: isAuthLoading || (queriesEnabled && reviewSummaryQuery.isPending),
    isFetching: reviewSummaryQuery.isFetching,
    error: reviewSummaryQuery.error
      ? formatApiError(reviewSummaryQuery.error, "Failed to load review queue summary.")
      : null,
  };

  const classificationQuality: AuditSectionState<ClassificationQuality | null> = {
    data: classificationQualityQuery.data ?? null,
    isLoading: isAuthLoading || (queriesEnabled && classificationQualityQuery.isPending),
    isFetching: classificationQualityQuery.isFetching,
    error: classificationQualityQuery.error
      ? formatApiError(
          classificationQualityQuery.error,
          "Failed to load classification quality metrics."
        )
      : null,
  };

  const recentIngestions: AuditSectionState<RecentIngestion[]> = {
    data: ingestionsList,
    isLoading: isAuthLoading || (queriesEnabled && recentIngestionsQuery.isPending),
    isFetching: recentIngestionsQuery.isFetching,
    error: recentIngestionsQuery.error
      ? formatApiError(recentIngestionsQuery.error, "Failed to load ingestion ledger.")
      : null,
  };

  const reviewDecisions: AuditSectionState<ArchiveProposal[]> = {
    data: reviewDecisionsQuery.data ?? [],
    isLoading: isAuthLoading || (queriesEnabled && reviewDecisionsQuery.isPending),
    isFetching: reviewDecisionsQuery.isFetching,
    error: reviewDecisionsQuery.error
      ? formatApiError(reviewDecisionsQuery.error, "Failed to load archive review decisions.")
      : null,
  };

  const retentionVault: AuditSectionState<ArchiveDocument[]> = {
    data: retentionVaultQuery.data ?? [],
    isLoading: isAuthLoading || (queriesEnabled && retentionVaultQuery.isPending),
    isFetching: retentionVaultQuery.isFetching,
    error: retentionVaultQuery.error
      ? formatApiError(retentionVaultQuery.error, "Failed to load Retention Vault records.")
      : null,
  };

  return {
    isAuthLoading,
    isAuthorized,
    hasActiveIngestions,
    isAnyFetching,
    reviewSummary,
    classificationQuality,
    recentIngestions,
    filteredIngestions,
    availableOffices,
    reviewDecisions,
    retentionVault,
    // Ledger filters
    searchQuery,
    setSearchQuery,
    selectedClearance,
    setSelectedClearance,
    selectedProcessingStatus,
    setSelectedProcessingStatus,
    selectedReviewStatus,
    setSelectedReviewStatus,
    selectedOffice,
    setSelectedOffice,
    activeFilterCount,
    isFilterActive,
    resetFilters,
    // Review decisions filter
    decisionStatus,
    setDecisionStatus,
    // Refresh actions
    refreshAll,
    refreshReviewSummary: () => void reviewSummaryQuery.refetch(),
    refreshClassificationQuality: () => void classificationQualityQuery.refetch(),
    refreshIngestions: () => void recentIngestionsQuery.refetch(),
    refreshDecisions: () => void reviewDecisionsQuery.refetch(),
    refreshRetentionVault: () => void retentionVaultQuery.refetch(),
  };
}
