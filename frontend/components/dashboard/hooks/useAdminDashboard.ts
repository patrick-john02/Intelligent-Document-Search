"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import {
  ActivityTrend,
  AdminDashboardSummary,
  AdminInsights,
  CategoryDistributionItem,
  ClassificationQuality,
  OfficeActivity,
  RecentIngestion,
  ReviewSummary,
  getAdminActivityTrend,
  getAdminCategoryDistribution,
  getAdminClassificationQuality,
  getAdminDashboardSummary,
  getAdminInsights,
  getAdminOfficeActivity,
  getAdminRecentIngestions,
  getAdminReviewSummary,
} from "@/lib/adminDashboardApi";
import { CACHE_POLICY, STALE_TIMES, queryKeys } from "@/lib/queryKeys";
import type { SectionState } from "./useStaffDashboard";

export type TrendWindowMonths = 3 | 7 | 12;

const RECENT_INGESTIONS_LIMIT = 10;
const INSIGHTS_LIMIT = 5;
const ADMIN_ROLE_IDS = new Set([1, 3]);

const SUMMARY_KEY = queryKeys.adminDashboard.summary();
const CATEGORY_KEY = queryKeys.adminDashboard.categoryDistribution();
const REVIEW_KEY = queryKeys.adminDashboard.reviewSummary();
const INGESTIONS_KEY = queryKeys.adminDashboard.recentIngestions(RECENT_INGESTIONS_LIMIT);
const QUALITY_KEY = queryKeys.adminDashboard.classificationQuality();
const OFFICE_KEY = queryKeys.adminDashboard.officeActivity();
const INSIGHTS_KEY = queryKeys.adminDashboard.insights(INSIGHTS_LIMIT);

function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return "Your session expired. Please sign in again.";
    if (err.status === 403) return "Admin privileges are required to view this section.";
    return err.message || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

function isActiveIngestion(item: RecentIngestion): boolean {
  return item.processing_status === "queued" || item.processing_status === "processing";
}

export function useAdminDashboard() {
  const { user, isLoading: isAuthLoading } = useAuth();
  const queryClient = useQueryClient();
  const [trendMonths, setTrendMonths] = useState<TrendWindowMonths>(7);

  const isAuthorized = Boolean(
    user &&
      (user.is_superuser ||
        (user.system_role_id !== undefined && ADMIN_ROLE_IDS.has(user.system_role_id)))
  );

  // 1. Executive KPI Summary & month-to-date period deltas
  const summaryQuery = useQuery({
    queryKey: SUMMARY_KEY,
    queryFn: ({ signal }) => getAdminDashboardSummary(signal),
    staleTime: STALE_TIMES.adminSummary,
    enabled: isAuthorized,
  });

  // 2. Classification quality (ensemble vs latest human-verified agreement)
  const classificationQualityQuery = useQuery({
    queryKey: QUALITY_KEY,
    queryFn: ({ signal }) => getAdminClassificationQuality(signal),
    staleTime: STALE_TIMES.adminClassificationQuality,
    enabled: isAuthorized,
  });

  // 3. Monthly activity trend (documents created, inquiries, cited replies)
  const activityTrendQuery = useQuery({
    queryKey: queryKeys.adminDashboard.activityTrend(trendMonths),
    queryFn: ({ signal }) => getAdminActivityTrend(trendMonths, signal),
    staleTime: STALE_TIMES.adminActivityTrend,
    enabled: isAuthorized,
  });

  // 4. Category distribution across visible documents
  const categoryDistributionQuery = useQuery({
    queryKey: CATEGORY_KEY,
    queryFn: async ({ signal }) => {
      const data = await getAdminCategoryDistribution(signal);
      return Array.isArray(data) ? data : [];
    },
    staleTime: STALE_TIMES.adminCategoryDistribution,
    enabled: isAuthorized,
  });

  // 5. Actionable review summary (archive queue, failed, classification, text review)
  const reviewSummaryQuery = useQuery({
    queryKey: REVIEW_KEY,
    queryFn: ({ signal }) => getAdminReviewSummary(signal),
    staleTime: STALE_TIMES.adminReviewSummary,
    enabled: isAuthorized,
  });

  // 6. Recent ingestions: bounded 10s polling only while items are queued or processing
  const recentIngestionsQuery = useQuery({
    queryKey: INGESTIONS_KEY,
    queryFn: async ({ signal }) => {
      const data = await getAdminRecentIngestions(RECENT_INGESTIONS_LIMIT, signal);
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

  // 7. Office activity (active personnel + visible uploaded versions by office)
  const officeActivityQuery = useQuery({
    queryKey: OFFICE_KEY,
    queryFn: async ({ signal }) => {
      const data = await getAdminOfficeActivity(signal);
      return Array.isArray(data) ? data : [];
    },
    staleTime: STALE_TIMES.adminOfficeActivity,
    enabled: isAuthorized,
  });

  // 8. Citation surge insights
  const insightsQuery = useQuery({
    queryKey: INSIGHTS_KEY,
    queryFn: ({ signal }) => getAdminInsights(INSIGHTS_LIMIT, signal),
    staleTime: STALE_TIMES.adminInsights,
    enabled: isAuthorized,
  });

  const ingestionsList = useMemo(
    () => recentIngestionsQuery.data ?? [],
    [recentIngestionsQuery.data]
  );
  const hasActiveIngestions = useMemo(
    () => ingestionsList.some(isActiveIngestion),
    [ingestionsList]
  );

  // When an ingestion transitions from queued/processing -> indexed, refresh aggregate counts
  const prevIngestionStatusesRef = useRef<Map<number, RecentIngestion["processing_status"]>>(
    new Map()
  );
  useEffect(() => {
    const previous = prevIngestionStatusesRef.current;
    const newlyIndexed = ingestionsList.some((item) => {
      const prev = previous.get(item.version_id);
      return item.processing_status === "indexed" && prev !== undefined && prev !== "indexed";
    });

    const nextMap = new Map<number, RecentIngestion["processing_status"]>();
    for (const item of ingestionsList) {
      nextMap.set(item.version_id, item.processing_status);
    }
    prevIngestionStatusesRef.current = nextMap;

    if (newlyIndexed) {
      void queryClient.invalidateQueries({ queryKey: SUMMARY_KEY });
      void queryClient.invalidateQueries({ queryKey: REVIEW_KEY });
      void queryClient.invalidateQueries({ queryKey: CATEGORY_KEY });
    }
  }, [ingestionsList, queryClient]);

  const refreshAll = useCallback(() => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.adminDashboard.all });
  }, [queryClient]);

  const summary: SectionState<AdminDashboardSummary | null> = {
    data: summaryQuery.data ?? null,
    isLoading: isAuthLoading || (isAuthorized && summaryQuery.isPending),
    error: summaryQuery.error
      ? formatApiError(summaryQuery.error, "Failed to load executive dashboard summary.")
      : null,
  };

  const classificationQuality: SectionState<ClassificationQuality | null> = {
    data: classificationQualityQuery.data ?? null,
    isLoading: isAuthLoading || (isAuthorized && classificationQualityQuery.isPending),
    error: classificationQualityQuery.error
      ? formatApiError(
          classificationQualityQuery.error,
          "Failed to load classification quality metrics."
        )
      : null,
  };

  const activityTrend: SectionState<ActivityTrend | null> = {
    data: activityTrendQuery.data ?? null,
    isLoading: isAuthLoading || (isAuthorized && activityTrendQuery.isPending),
    error: activityTrendQuery.error
      ? formatApiError(activityTrendQuery.error, "Failed to load activity trend data.")
      : null,
  };

  const categoryDistribution: SectionState<CategoryDistributionItem[]> = {
    data: categoryDistributionQuery.data ?? [],
    isLoading: isAuthLoading || (isAuthorized && categoryDistributionQuery.isPending),
    error: categoryDistributionQuery.error
      ? formatApiError(
          categoryDistributionQuery.error,
          "Failed to load category distribution."
        )
      : null,
  };

  const reviewSummary: SectionState<ReviewSummary | null> = {
    data: reviewSummaryQuery.data ?? null,
    isLoading: isAuthLoading || (isAuthorized && reviewSummaryQuery.isPending),
    error: reviewSummaryQuery.error
      ? formatApiError(reviewSummaryQuery.error, "Failed to load review queue summary.")
      : null,
  };

  const recentIngestions: SectionState<RecentIngestion[]> = {
    data: ingestionsList,
    isLoading: isAuthLoading || (isAuthorized && recentIngestionsQuery.isPending),
    error: recentIngestionsQuery.error
      ? formatApiError(recentIngestionsQuery.error, "Failed to load recent ingestions.")
      : null,
  };

  const officeActivity: SectionState<OfficeActivity[]> = {
    data: officeActivityQuery.data ?? [],
    isLoading: isAuthLoading || (isAuthorized && officeActivityQuery.isPending),
    error: officeActivityQuery.error
      ? formatApiError(officeActivityQuery.error, "Failed to load office activity totals.")
      : null,
  };

  const insights: SectionState<AdminInsights | null> = {
    data: insightsQuery.data ?? null,
    isLoading: isAuthLoading || (isAuthorized && insightsQuery.isPending),
    error: insightsQuery.error
      ? formatApiError(insightsQuery.error, "Failed to load retrieval insights.")
      : null,
  };

  return {
    isAuthLoading,
    isAuthorized,
    trendMonths,
    setTrendMonths,
    hasActiveIngestions,
    summary,
    classificationQuality,
    activityTrend,
    categoryDistribution,
    reviewSummary,
    recentIngestions,
    officeActivity,
    insights,
    refreshSummary: () => void summaryQuery.refetch(),
    refreshClassificationQuality: () => void classificationQualityQuery.refetch(),
    refreshActivityTrend: () => void activityTrendQuery.refetch(),
    refreshCategoryDistribution: () => void categoryDistributionQuery.refetch(),
    refreshReviewSummary: () => void reviewSummaryQuery.refetch(),
    refreshRecentIngestions: () => void recentIngestionsQuery.refetch(),
    refreshOfficeActivity: () => void officeActivityQuery.refetch(),
    refreshInsights: () => void insightsQuery.refetch(),
    refreshAll,
  };
}
