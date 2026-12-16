import dayjs from "dayjs";
import type {
  ClearanceLevel,
  CountChange,
  ProposalStatus,
} from "@/lib/adminDashboardApi";
import type { DashboardUploadStatus } from "@/lib/dashboardApi";

export type ChipColor =
  | "default"
  | "primary"
  | "secondary"
  | "error"
  | "info"
  | "success"
  | "warning";

export interface StatusMeta {
  label: string;
  color: ChipColor;
}

const MONTH_SHORT_NAMES = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
] as const;

export function formatSignedPercent(value: number | null): string | null {
  if (value === null || !Number.isFinite(value)) return null;
  const rounded = Number(value.toFixed(1));
  const prefix = rounded > 0 ? "+" : "";
  return `${prefix}${rounded}%`;
}

export function getChangeColorToken(
  changePercent: number | null
): "success.main" | "error.main" | "text.secondary" {
  if (changePercent === null || !Number.isFinite(changePercent) || changePercent === 0) {
    return "text.secondary";
  }
  return changePercent > 0 ? "success.main" : "error.main";
}

export function formatPeriodDeltaText(
  change: CountChange | null | undefined,
  unitLabel: string
): string {
  if (!change) return "—";
  const pct = formatSignedPercent(change.change_percent);
  if (pct !== null) {
    return `${pct} vs prior period (${change.current.toLocaleString()} vs ${change.previous.toLocaleString()})`;
  }
  if (change.current === 0 && change.previous === 0) {
    return `0 ${unitLabel} in both periods`;
  }
  return `${change.current.toLocaleString()} ${unitLabel} (no prior baseline)`;
}

/**
 * Formats a backend YYYY-MM-DD month bucket label without browser timezone shifting.
 * Includes the 2-digit year when buckets span across calendar years.
 */
export function formatMonthBucketLabel(
  monthStart: string,
  includeYear: boolean
): string {
  const match = monthStart.trim().match(/^(\d{4})-(\d{2})/);
  if (!match) return monthStart;
  const year = match[1];
  const monthIndex = Number(match[2]) - 1;
  const monthName = MONTH_SHORT_NAMES[monthIndex];
  if (!monthName) return monthStart;
  return includeYear ? `${monthName} '${year.slice(2)}` : monthName;
}

export function formatIngestionTimestamp(iso: string | null): string {
  if (!iso) return "—";
  const parsed = dayjs(iso);
  if (!parsed.isValid()) return "—";
  return parsed.format("MMM D, YYYY");
}

export function formatClearanceMeta(level: ClearanceLevel): StatusMeta {
  switch (level) {
    case "top_secret":
      return { label: "Top Secret", color: "error" };
    case "secret":
      return { label: "Secret", color: "error" };
    case "confidential":
      return { label: "Confidential", color: "warning" };
    case "internal":
      return { label: "Internal", color: "info" };
    case "public":
    default:
      return { label: "Public", color: "default" };
  }
}

export function formatProcessingMeta(status: DashboardUploadStatus): StatusMeta {
  switch (status) {
    case "indexed":
      return { label: "Indexed", color: "success" };
    case "processing":
      return { label: "Processing", color: "info" };
    case "queued":
      return { label: "Queued", color: "default" };
    case "failed":
      return { label: "Failed", color: "error" };
    case "unknown":
    default:
      return { label: "Unknown", color: "warning" };
  }
}

export function formatProposalMeta(status: ProposalStatus | null): StatusMeta | null {
  if (!status) return null;
  switch (status) {
    case "pending":
      return { label: "Pending Review", color: "warning" };
    case "accepted":
      return { label: "Approved", color: "success" };
    case "edited":
      return { label: "Edited & Approved", color: "success" };
    case "rejected":
      return { label: "Rejected", color: "error" };
    case "failed":
      return { label: "Archive Failed", color: "error" };
    case "superseded":
      return { label: "Superseded", color: "default" };
    default:
      return { label: status, color: "default" };
  }
}
