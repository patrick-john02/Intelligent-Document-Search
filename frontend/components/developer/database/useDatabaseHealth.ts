"use client";

import { useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import {
  type AdminDashboardSummary,
  type CategoryDistributionItem,
  type RecentIngestion,
  type ReviewSummary,
  type RuntimeSettingsResponse,
  getAdminCategoryDistribution,
  getAdminDashboardSummary,
  getAdminRecentIngestions,
  getAdminReviewSummary,
  getAdminRuntimeSettings,
} from "@/lib/adminDashboardApi";
import { CACHE_POLICY, STALE_TIMES, queryKeys } from "@/lib/queryKeys";

export const DB_HEALTH_INGESTIONS_LIMIT = 50;

export type PipelineFilter = "all" | "failed" | "active";

export interface HealthSectionState<T> {
  data: T;
  isLoading: boolean;
  isFetching: boolean;
  error: string | null;
}

export interface PipelineBreakdown {
  total: number;
  indexed: number;
  processing: number;
  queued: number;
  failed: number;
  unknown: number;
}

export interface UseDatabaseHealthOptions {
  coverageEnabled?: boolean;
}

function isActiveIngestion(item: RecentIngestion): boolean {
  return item.processing_status === "queued" || item.processing_status === "processing";
}

function formatHealthError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return "Your session expired. Please sign in again.";
    if (err.status === 403) {
      return "Super Admin privileges are required to inspect Vector & DB Health telemetry.";
    }
    return err.message || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function useDatabaseHealth(options?: UseDatabaseHealthOptions) {
  const coverageEnabled = options?.coverageEnabled ?? false;
  const { user, isLoading: isAuthLoading } = useAuth();

  // Strictly Super Admin (matches navigationConfig roles: ['developer'] & getDefaultRole)
  const isAuthorized = Boolean(user?.is_superuser);

  const [pipelineFilter, setPipelineFilter] = useState<PipelineFilter>("all");

  // 1. Live server runtime AI/vector configuration
  const runtimeQuery = useQuery({
    queryKey: queryKeys.adminSettings.runtime(),
    queryFn: ({ signal }) => getAdminRuntimeSettings(signal),
    staleTime: STALE_TIMES.adminRuntimeSettings,
    enabled: isAuthorized,
  });

  // 2. Archive summary (indexed document counts)
  const summaryQuery = useQuery({
    queryKey: queryKeys.adminDashboard.summary(),
    queryFn: ({ signal }) => getAdminDashboardSummary(signal),
    staleTime: STALE_TIMES.adminSummary,
    enabled: isAuthorized,
  });

  // 3. Review & archiving failure summary
  const reviewSummaryQuery = useQuery({
    queryKey: queryKeys.adminDashboard.reviewSummary(),
    queryFn: ({ signal }) => getAdminReviewSummary(signal),
    staleTime: STALE_TIMES.adminReviewSummary,
    enabled: isAuthorized,
  });

  // 4. Recent ingestions pipeline statuses (bounded 10s polling only while active & tab visible)
  const ingestionsQuery = useQuery({
    queryKey: queryKeys.adminDashboard.recentIngestions(DB_HEALTH_INGESTIONS_LIMIT),
    queryFn: async ({ signal }) => {
      const data = await getAdminRecentIngestions(DB_HEALTH_INGESTIONS_LIMIT, signal);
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

  // 5. Category distribution (lazy-loaded on Archive Coverage tab)
  const categoryDistributionQuery = useQuery({
    queryKey: queryKeys.adminDashboard.categoryDistribution(),
    queryFn: async ({ signal }) => {
      const data = await getAdminCategoryDistribution(signal);
      return Array.isArray(data) ? data : [];
    },
    staleTime: STALE_TIMES.adminCategoryDistribution,
    enabled: isAuthorized && coverageEnabled,
  });

  const rawIngestions = useMemo(() => ingestionsQuery.data ?? [], [ingestionsQuery.data]);
  const rawCategories = useMemo(
    () => categoryDistributionQuery.data ?? [],
    [categoryDistributionQuery.data]
  );

  const hasActiveIngestions = useMemo(
    () => rawIngestions.some(isActiveIngestion),
    [rawIngestions]
  );

  const pipelineBreakdown = useMemo<PipelineBreakdown>(() => {
    const counts: PipelineBreakdown = {
      total: rawIngestions.length,
      indexed: 0,
      processing: 0,
      queued: 0,
      failed: 0,
      unknown: 0,
    };
    for (const item of rawIngestions) {
      counts[item.processing_status] += 1;
    }
    return counts;
  }, [rawIngestions]);

  const filteredIngestions = useMemo(() => {
    if (pipelineFilter === "failed") {
      return rawIngestions.filter((item) => item.processing_status === "failed");
    }
    if (pipelineFilter === "active") {
      return rawIngestions.filter(isActiveIngestion);
    }
    return rawIngestions;
  }, [rawIngestions, pipelineFilter]);

  const expectedDimensions = useMemo<number | null>(() => {
    const provider = runtimeQuery.data?.ai_pipeline.embedding_provider;
    if (!provider) return null;
    return provider === "cloudflare" ? 1024 : 768;
  }, [runtimeQuery.data]);

  const isAnyFetching =
    runtimeQuery.isFetching ||
    summaryQuery.isFetching ||
    reviewSummaryQuery.isFetching ||
    ingestionsQuery.isFetching ||
    categoryDistributionQuery.isFetching;

  const refreshAll = useCallback(async () => {
    const tasks: Promise<unknown>[] = [
      runtimeQuery.refetch(),
      summaryQuery.refetch(),
      reviewSummaryQuery.refetch(),
      ingestionsQuery.refetch(),
    ];
    if (coverageEnabled || categoryDistributionQuery.data !== undefined) {
      tasks.push(categoryDistributionQuery.refetch());
    }
    await Promise.allSettled(tasks);
  }, [
    runtimeQuery,
    summaryQuery,
    reviewSummaryQuery,
    ingestionsQuery,
    coverageEnabled,
    categoryDistributionQuery,
  ]);

  const runtime: HealthSectionState<RuntimeSettingsResponse | null> = {
    data: runtimeQuery.data ?? null,
    isLoading: isAuthLoading || (isAuthorized && runtimeQuery.isPending),
    isFetching: runtimeQuery.isFetching,
    error: runtimeQuery.error
      ? formatHealthError(runtimeQuery.error, "Failed to load runtime vector configuration.")
      : null,
  };

  const summary: HealthSectionState<AdminDashboardSummary | null> = {
    data: summaryQuery.data ?? null,
    isLoading: isAuthLoading || (isAuthorized && summaryQuery.isPending),
    isFetching: summaryQuery.isFetching,
    error: summaryQuery.error
      ? formatHealthError(summaryQuery.error, "Failed to load indexed archive summary.")
      : null,
  };

  const reviewSummary: HealthSectionState<ReviewSummary | null> = {
    data: reviewSummaryQuery.data ?? null,
    isLoading: isAuthLoading || (isAuthorized && reviewSummaryQuery.isPending),
    isFetching: reviewSummaryQuery.isFetching,
    error: reviewSummaryQuery.error
      ? formatHealthError(reviewSummaryQuery.error, "Failed to load archiving failure summary.")
      : null,
  };

  const ingestions: HealthSectionState<RecentIngestion[]> = {
    data: filteredIngestions,
    isLoading: isAuthLoading || (isAuthorized && ingestionsQuery.isPending),
    isFetching: ingestionsQuery.isFetching,
    error: ingestionsQuery.error
      ? formatHealthError(ingestionsQuery.error, "Failed to load recent indexing pipeline status.")
      : null,
  };

  const categoryDistribution: HealthSectionState<CategoryDistributionItem[]> = {
    data: rawCategories,
    isLoading:
      isAuthLoading || (isAuthorized && coverageEnabled && categoryDistributionQuery.isPending),
    isFetching: categoryDistributionQuery.isFetching,
    error: categoryDistributionQuery.error
      ? formatHealthError(
          categoryDistributionQuery.error,
          "Failed to load archive category distribution."
        )
      : null,
  };

  return {
    isAuthLoading,
    isAuthorized,
    isAnyFetching,
    hasActiveIngestions,
    runtime,
    expectedDimensions,
    summary,
    reviewSummary,
    ingestions,
    isIngestionsCapped: rawIngestions.length >= DB_HEALTH_INGESTIONS_LIMIT,
    pipelineBreakdown,
    pipelineFilter,
    setPipelineFilter,
    categoryDistribution,
    refreshAll,
    refreshRuntime: () => void runtimeQuery.refetch(),
    refreshSummary: () => void summaryQuery.refetch(),
    refreshReviewSummary: () => void reviewSummaryQuery.refetch(),
    refreshIngestions: () => void ingestionsQuery.refetch(),
    refreshCategoryDistribution: () => void categoryDistributionQuery.refetch(),
  };
}
