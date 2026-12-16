import { api } from "./api";
import type { DashboardUploadStatus } from "./dashboardApi";

// ---------- Backend response types (mirrors api/schema/admin_dashboard_schema.py) ----------

export type ClearanceLevel =
  | "public"
  | "internal"
  | "confidential"
  | "secret"
  | "top_secret";

export type ProposalStatus =
  | "pending"
  | "accepted"
  | "edited"
  | "rejected"
  | "failed"
  | "superseded";

export type UploadTimeSource = "version_upload" | "document_created";

export interface ReportingPeriod {
  start: string; // ISO datetime with timezone
  end: string;
}

export interface PeriodComparison {
  current_period: ReportingPeriod;
  previous_period: ReportingPeriod;
}

export interface CountChange {
  current: number;
  previous: number;
  change_percent: number | null;
}

// Matches AdminDashboardSummary
export interface AdminDashboardSummary {
  total_digitalized: number;
  active_personnel: number;
  monthly_ai_queries: number;
  periods: PeriodComparison;
  document_records_created: CountChange;
  ai_inquiries: CountChange;
}

// Matches ActivityBucket
export interface ActivityBucket {
  month_start: string; // YYYY-MM-DD
  document_records_created: number;
  ai_inquiries: number;
  cited_replies: number;
}

// Matches ActivityTrend
export interface ActivityTrend {
  timezone: string;
  as_of: string;
  buckets: ActivityBucket[];
}

// Matches CategoryDistributionItem
export interface CategoryDistributionItem {
  category_id: number;
  label: string;
  count: number;
}

// Matches ReviewSummary
export interface ReviewSummary {
  pending_archive_review: number;
  failed_archiving: number;
  classification_review: number;
  text_review: number;
  total_needing_attention: number;
}

// Matches RecentIngestion
export interface RecentIngestion {
  document_id: number;
  version_id: number;
  title: string;
  reference_number: string;
  category: string;
  document_type: string | null;
  clearance_level: ClearanceLevel;
  processing_status: DashboardUploadStatus;
  archive_review_status: ProposalStatus | null;
  uploader_office: string | null;
  uploaded_at: string | null;
  upload_time_source: UploadTimeSource | null;
}

// Matches ClassificationQuality
export interface ClassificationQuality {
  reviewed_versions: number;
  compared_versions: number;
  matches: number;
  agreement_percent: number | null;
}

// Matches OfficeActivity
export interface OfficeActivity {
  office: string | null;
  active_personnel: number;
  uploaded_versions: number;
}

// Matches CategoryInsight
export interface CategoryInsight {
  category_id: number;
  category: string;
  cited_replies: CountChange;
}

// Matches AdminInsights
export interface AdminInsights {
  periods: PeriodComparison;
  minimum_replies_per_period: number;
  minimum_change_percent: number;
  insights: CategoryInsight[];
}

// ---------- Helpers ----------

function clampInt(value: number, min: number, max: number): number {
  const n = Math.trunc(value);
  if (!Number.isFinite(n) || n < min) return min;
  return Math.min(n, max);
}

// ---------- Admin Dashboard API calls (prefix: /api/admin/dashboard) ----------

export const getAdminDashboardSummary = (signal?: AbortSignal) =>
  api.get<AdminDashboardSummary>("/admin/dashboard", { signal });

export const getAdminActivityTrend = (months = 7, signal?: AbortSignal) => {
  const params = new URLSearchParams({ months: String(clampInt(months, 1, 24)) });
  return api.get<ActivityTrend>(`/admin/dashboard/activity-trend?${params}`, { signal });
};

export const getAdminCategoryDistribution = (signal?: AbortSignal) =>
  api.get<CategoryDistributionItem[]>("/admin/dashboard/category-distribution", { signal });

export const getAdminReviewSummary = (signal?: AbortSignal) =>
  api.get<ReviewSummary>("/admin/dashboard/review-summary", { signal });

export const getAdminRecentIngestions = (limit = 10, signal?: AbortSignal) => {
  const params = new URLSearchParams({ limit: String(clampInt(limit, 1, 100)) });
  return api.get<RecentIngestion[]>(`/admin/dashboard/recent-ingestions?${params}`, { signal });
};

export const getAdminClassificationQuality = (signal?: AbortSignal) =>
  api.get<ClassificationQuality>("/admin/dashboard/classification-quality", { signal });

export const getAdminOfficeActivity = (signal?: AbortSignal) =>
  api.get<OfficeActivity[]>("/admin/dashboard/office-activity", { signal });

export const getAdminInsights = (limit = 5, signal?: AbortSignal) => {
  const params = new URLSearchParams({ limit: String(clampInt(limit, 1, 20)) });
  return api.get<AdminInsights>(`/admin/dashboard/insights?${params}`, { signal });
};
