import dayjs from "dayjs";

/**
 * Extracts a 4-digit year from a YYYY-MM-DD string without timezone shifting.
 */
export function extractSeriesYear(seriesDate?: string | null): string | null {
  if (!seriesDate) return null;
  const match = seriesDate.trim().match(/^(\d{4})/);
  if (match) return match[1];
  const parsed = dayjs(seriesDate);
  return parsed.isValid() ? String(parsed.year()) : null;
}

/**
 * Formats an ISO timestamp into a concise relative or calendar label.
 * Treats naive ISO timestamps as UTC to stay consistent with backend storage.
 */
export function formatDashboardTimestamp(iso?: string | null): string {
  if (!iso) return "";
  const hasZone = /Z$|[+-]\d{2}:?\d{2}$/.test(iso);
  const parsed = dayjs(hasZone ? iso : `${iso}Z`);
  if (!parsed.isValid()) return "";

  const diffSeconds = Math.floor((Date.now() - parsed.valueOf()) / 1000);
  if (diffSeconds < 60) return "Just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;

  return parsed.format("MMM D, YYYY");
}
