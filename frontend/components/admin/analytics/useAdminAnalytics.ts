"use client";

import { useCallback, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import dayjs from "dayjs";
import { useAuth } from "@/context/AuthContext";
import { ApiError } from "@/lib/api";
import {
  type ActivityBucket,
  type ActivityTrend,
  type AdminDashboardSummary,
  type AdminInsights,
  type CategoryDistributionItem,
  type ClassificationQuality,
  type OfficeActivity,
  type PeriodComparison,
  getAdminActivityTrend,
  getAdminCategoryDistribution,
  getAdminClassificationQuality,
  getAdminDashboardSummary,
  getAdminInsights,
  getAdminOfficeActivity,
} from "@/lib/adminDashboardApi";
import { saveBlob } from "@/lib/documentsApi";
import { STALE_TIMES, queryKeys } from "@/lib/queryKeys";

const ADMIN_ROLE_IDS = new Set([1, 3]);
export const ANALYTICS_INSIGHTS_LIMIT = 20;

export type AnalyticsHorizonMonths = 3 | 6 | 12 | 24;
export type OfficeSortKey = "uploads" | "personnel" | "uploadsPerStaff" | "office";

export interface AnalyticsSectionState<T> {
  data: T;
  isLoading: boolean;
  isFetching: boolean;
  error: string | null;
}

export interface OfficeAnalyticsRow {
  key: string;
  officeLabel: string;
  activePersonnel: number;
  uploadedVersions: number;
  uploadsPerStaff: number | null;
  uploadSharePercent: number;
}

export interface PeriodTrendTotals {
  documentsCreated: number;
  aiInquiries: number;
  citedReplies: number;
  groundingRatePercent: number | null;
  avgMonthlyInquiries: number;
  avgMonthlyDocuments: number;
}

function formatApiError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return "Your session expired. Please sign in again.";
    if (err.status === 403) {
      return "Administrator privileges are required to view usage analytics.";
    }
    return err.message || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export function formatReportingWindow(periods: PeriodComparison | null | undefined): string | null {
  if (!periods) return null;
  const currentStart = dayjs(periods.current_period.start);
  const currentEnd = dayjs(periods.current_period.end);
  const prevStart = dayjs(periods.previous_period.start);
  const prevEnd = dayjs(periods.previous_period.end);
  if (
    !currentStart.isValid() ||
    !currentEnd.isValid() ||
    !prevStart.isValid() ||
    !prevEnd.isValid()
  ) {
    return null;
  }
  return `Current: ${currentStart.format("MMM D")}–${currentEnd.format("MMM D, YYYY")} · Prior: ${prevStart.format("MMM D")}–${prevEnd.format("MMM D, YYYY")}`;
}

export function computeGroundingRate(cited: number, inquiries: number): number | null {
  if (inquiries <= 0) return null;
  return Number(((cited * 100) / inquiries).toFixed(1));
}

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const raw = String(value);
  // Mitigate spreadsheet formula injection when opened in Excel/Sheets
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  if (/[",\n\r]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

function downloadCsv(filename: string, headers: string[], rows: (string | number | null)[][]) {
  const lines = [
    headers.map(escapeCsvCell).join(","),
    ...rows.map((row) => row.map(escapeCsvCell).join(",")),
  ];
  const blob = new Blob([lines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
  saveBlob(blob, filename);
}

export function exportTrendBucketsCsv(buckets: ActivityBucket[], months: AnalyticsHorizonMonths) {
  const rows = buckets.map((bucket) => [
    bucket.month_start,
    bucket.document_records_created,
    bucket.ai_inquiries,
    bucket.cited_replies,
    computeGroundingRate(bucket.cited_replies, bucket.ai_inquiries) ?? "",
  ]);
  downloadCsv(
    `usage-analytics-trend-${months}m-${dayjs().format("YYYY-MM-DD")}.csv`,
    [
      "Month Start",
      "Documents Created",
      "AI Inquiries",
      "Cited Replies",
      "Citation Grounding Rate (%)",
    ],
    rows
  );
}

export function exportOfficeAnalyticsCsv(rows: OfficeAnalyticsRow[]) {
  const csvRows = rows.map((row) => [
    row.officeLabel,
    row.activePersonnel,
    row.uploadedVersions,
    row.uploadsPerStaff !== null ? row.uploadsPerStaff.toFixed(2) : "",
    row.uploadSharePercent,
  ]);
  downloadCsv(
    `office-activity-${dayjs().format("YYYY-MM-DD")}.csv`,
    [
      "Office",
      "Active Personnel",
      "Uploaded Versions",
      "Uploads per Active Staff",
      "Share of Uploads (%)",
    ],
    csvRows
  );
}

export function useAdminAnalytics() {
  const { user, isLoading: isAuthLoading } = useAuth();

  // Matches backend _require_admin in api/views/admin/admin_dashboard.py
  const isAuthorized = Boolean(
    user &&
      (user.is_superuser ||
        (user.system_role_id !== undefined && ADMIN_ROLE_IDS.has(user.system_role_id)))
  );

  const [months, setMonths] = useState<AnalyticsHorizonMonths>(12);
  const [officeSearch, setOfficeSearch] = useState("");
  const [officeSort, setOfficeSort] = useState<OfficeSortKey>("uploads");
  const [categorySearch, setCategorySearch] = useState("");

  // 1. Summary KPIs + reporting periods
  const summaryQuery = useQuery({
    queryKey: queryKeys.adminDashboard.summary(),
    queryFn: ({ signal }) => getAdminDashboardSummary(signal),
    staleTime: STALE_TIMES.adminSummary,
    enabled: isAuthorized,
  });

  // 2. Monthly activity trend (3M, 6M, 12M, or 24M)
  const activityTrendQuery = useQuery({
    queryKey: queryKeys.adminDashboard.activityTrend(months),
    queryFn: ({ signal }) => getAdminActivityTrend(months, signal),
    staleTime: STALE_TIMES.adminActivityTrend,
    enabled: isAuthorized,
  });

  // 3. Category distribution
  const categoryDistributionQuery = useQuery({
    queryKey: queryKeys.adminDashboard.categoryDistribution(),
    queryFn: async ({ signal }) => {
      const data = await getAdminCategoryDistribution(signal);
      return Array.isArray(data) ? data : [];
    },
    staleTime: STALE_TIMES.adminCategoryDistribution,
    enabled: isAuthorized,
  });

  // 4. Office activity
  const officeActivityQuery = useQuery({
    queryKey: queryKeys.adminDashboard.officeActivity(),
    queryFn: async ({ signal }) => {
      const data = await getAdminOfficeActivity(signal);
      return Array.isArray(data) ? data : [];
    },
    staleTime: STALE_TIMES.adminOfficeActivity,
    enabled: isAuthorized,
  });

  // 5. Full surging category insights (limit=20)
  const insightsQuery = useQuery({
    queryKey: queryKeys.adminDashboard.insights(ANALYTICS_INSIGHTS_LIMIT),
    queryFn: ({ signal }) => getAdminInsights(ANALYTICS_INSIGHTS_LIMIT, signal),
    staleTime: STALE_TIMES.adminInsights,
    enabled: isAuthorized,
  });

  // 6. Classification verification quality
  const classificationQualityQuery = useQuery({
    queryKey: queryKeys.adminDashboard.classificationQuality(),
    queryFn: ({ signal }) => getAdminClassificationQuality(signal),
    staleTime: STALE_TIMES.adminClassificationQuality,
    enabled: isAuthorized,
  });

  // Derived trend totals across selected window
  const trendTotals: PeriodTrendTotals = useMemo(() => {
    const buckets = activityTrendQuery.data?.buckets ?? [];
    const documentsCreated = buckets.reduce((sum, b) => sum + b.document_records_created, 0);
    const aiInquiries = buckets.reduce((sum, b) => sum + b.ai_inquiries, 0);
    const citedReplies = buckets.reduce((sum, b) => sum + b.cited_replies, 0);
    const bucketCount = Math.max(buckets.length, 1);

    return {
      documentsCreated,
      aiInquiries,
      citedReplies,
      groundingRatePercent: computeGroundingRate(citedReplies, aiInquiries),
      avgMonthlyInquiries: Number((aiInquiries / bucketCount).toFixed(1)),
      avgMonthlyDocuments: Number((documentsCreated / bucketCount).toFixed(1)),
    };
  }, [activityTrendQuery.data]);

  // Derived & sorted office rows
  const allOfficeRows: OfficeAnalyticsRow[] = useMemo(() => {
    const raw: OfficeActivity[] = officeActivityQuery.data ?? [];
    const totalUploads = raw.reduce((sum, item) => sum + item.uploaded_versions, 0);

    return raw.map((item) => {
      const officeLabel = item.office?.trim() || "Unassigned Office";
      const uploadsPerStaff =
        item.active_personnel > 0
          ? Number((item.uploaded_versions / item.active_personnel).toFixed(2))
          : null;
      const uploadSharePercent =
        totalUploads > 0 ? Number(((item.uploaded_versions * 100) / totalUploads).toFixed(1)) : 0;

      return {
        key: item.office ?? "__unassigned__",
        officeLabel,
        activePersonnel: item.active_personnel,
        uploadedVersions: item.uploaded_versions,
        uploadsPerStaff,
        uploadSharePercent,
      };
    });
  }, [officeActivityQuery.data]);

  const filteredOfficeRows = useMemo(() => {
    const q = officeSearch.trim().toLowerCase();
    const matched = q
      ? allOfficeRows.filter((row) => row.officeLabel.toLowerCase().includes(q))
      : allOfficeRows;

    return [...matched].sort((a, b) => {
      switch (officeSort) {
        case "personnel":
          return b.activePersonnel - a.activePersonnel || b.uploadedVersions - a.uploadedVersions;
        case "uploadsPerStaff":
          return (b.uploadsPerStaff ?? -1) - (a.uploadsPerStaff ?? -1);
        case "office":
          return a.officeLabel.localeCompare(b.officeLabel);
        case "uploads":
        default:
          return b.uploadedVersions - a.uploadedVersions || b.activePersonnel - a.activePersonnel;
      }
    });
  }, [allOfficeRows, officeSearch, officeSort]);

  // Filtered categories
  const rawCategories = useMemo(
    () => categoryDistributionQuery.data ?? [],
    [categoryDistributionQuery.data]
  );

  const filteredCategories = useMemo(() => {
    const q = categorySearch.trim().toLowerCase();
    if (!q) return rawCategories;
    return rawCategories.filter((cat) => cat.label.toLowerCase().includes(q));
  }, [rawCategories, categorySearch]);

  const isAnyFetching =
    summaryQuery.isFetching ||
    activityTrendQuery.isFetching ||
    categoryDistributionQuery.isFetching ||
    officeActivityQuery.isFetching ||
    insightsQuery.isFetching ||
    classificationQualityQuery.isFetching;

  const refreshAll = useCallback(async () => {
    await Promise.allSettled([
      summaryQuery.refetch(),
      activityTrendQuery.refetch(),
      categoryDistributionQuery.refetch(),
      officeActivityQuery.refetch(),
      insightsQuery.refetch(),
      classificationQualityQuery.refetch(),
    ]);
  }, [
    summaryQuery,
    activityTrendQuery,
    categoryDistributionQuery,
    officeActivityQuery,
    insightsQuery,
    classificationQualityQuery,
  ]);

  const summary: AnalyticsSectionState<AdminDashboardSummary | null> = {
    data: summaryQuery.data ?? null,
    isLoading: isAuthLoading || (isAuthorized && summaryQuery.isPending),
    isFetching: summaryQuery.isFetching,
    error: summaryQuery.error
      ? formatApiError(summaryQuery.error, "Failed to load executive usage summary.")
      : null,
  };

  const activityTrend: AnalyticsSectionState<ActivityTrend | null> = {
    data: activityTrendQuery.data ?? null,
    isLoading: isAuthLoading || (isAuthorized && activityTrendQuery.isPending),
    isFetching: activityTrendQuery.isFetching,
    error: activityTrendQuery.error
      ? formatApiError(activityTrendQuery.error, "Failed to load monthly usage trend.")
      : null,
  };

  const categoryDistribution: AnalyticsSectionState<CategoryDistributionItem[]> = {
    data: filteredCategories,
    isLoading: isAuthLoading || (isAuthorized && categoryDistributionQuery.isPending),
    isFetching: categoryDistributionQuery.isFetching,
    error: categoryDistributionQuery.error
      ? formatApiError(categoryDistributionQuery.error, "Failed to load category distribution.")
      : null,
  };

  const officeActivity: AnalyticsSectionState<OfficeAnalyticsRow[]> = {
    data: filteredOfficeRows,
    isLoading: isAuthLoading || (isAuthorized && officeActivityQuery.isPending),
    isFetching: officeActivityQuery.isFetching,
    error: officeActivityQuery.error
      ? formatApiError(officeActivityQuery.error, "Failed to load office activity totals.")
      : null,
  };

  const insights: AnalyticsSectionState<AdminInsights | null> = {
    data: insightsQuery.data ?? null,
    isLoading: isAuthLoading || (isAuthorized && insightsQuery.isPending),
    isFetching: insightsQuery.isFetching,
    error: insightsQuery.error
      ? formatApiError(insightsQuery.error, "Failed to load citation surge insights.")
      : null,
  };

  const classificationQuality: AnalyticsSectionState<ClassificationQuality | null> = {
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

  return {
    isAuthLoading,
    isAuthorized,
    isAnyFetching,
    months,
    setMonths,
    summary,
    activityTrend,
    trendTotals,
    categoryDistribution,
    allCategories: rawCategories,
    categorySearch,
    setCategorySearch,
    officeActivity,
    allOfficeRows,
    officeSearch,
    setOfficeSearch,
    officeSort,
    setOfficeSort,
    insights,
    classificationQuality,
    refreshAll,
    refreshSummary: () => void summaryQuery.refetch(),
    refreshActivityTrend: () => void activityTrendQuery.refetch(),
    refreshCategoryDistribution: () => void categoryDistributionQuery.refetch(),
    refreshOfficeActivity: () => void officeActivityQuery.refetch(),
    refreshInsights: () => void insightsQuery.refetch(),
    refreshClassificationQuality: () => void classificationQualityQuery.refetch(),
  };
}
