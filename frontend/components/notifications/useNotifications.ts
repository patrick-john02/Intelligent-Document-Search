"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";

import { useAuth } from "@/context/AuthContext";
import { getDefaultRole } from "@/components/dashboard/types";
import {
  ARCHIVE_REVIEW_CHANGED,
  ArchiveProposal,
  listQueue,
} from "@/lib/archiveReviewApi";
import { getMyUploads, MyUploadItem } from "@/lib/dashboardApi";
import { CACHE_POLICY, queryKeys, STALE_TIMES } from "@/lib/queryKeys";

export type NotificationType = "review" | "process" | "warning" | "system";

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  /** Real backend timestamp (proposals) or status label (uploads without timestamps). */
  metaLabel: string;
  unread: boolean;
  type: NotificationType;
  link?: string;
}

// ---------- Per-user seen-state store (synced across desktop & mobile mounts) ----------

const STORAGE_PREFIX = "notifications_seen:";
const MAX_STORED_IDS = 200;
const EMPTY_SEEN: ReadonlySet<string> = new Set();

const listeners = new Set<() => void>();
const memoryCache = new Map<string, ReadonlySet<string>>();

function notifySeenListeners() {
  listeners.forEach((listener) => listener());
}

function subscribeSeenStore(listener: () => void): () => void {
  listeners.add(listener);
  if (typeof window === "undefined") {
    return () => {
      listeners.delete(listener);
    };
  }
  const onStorage = (e: StorageEvent) => {
    if (!e.key || e.key.startsWith(STORAGE_PREFIX)) {
      if (e.key) memoryCache.delete(e.key);
      listener();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

function readSeenSet(storageKey: string | null): ReadonlySet<string> {
  if (!storageKey || typeof window === "undefined") return EMPTY_SEEN;
  const cached = memoryCache.get(storageKey);
  if (cached) return cached;

  try {
    const raw = window.localStorage.getItem(storageKey);
    if (!raw) {
      memoryCache.set(storageKey, EMPTY_SEEN);
      return EMPTY_SEEN;
    }
    const parsed: unknown = JSON.parse(raw);
    const next = Array.isArray(parsed)
      ? new Set(parsed.filter((v): v is string => typeof v === "string"))
      : EMPTY_SEEN;
    memoryCache.set(storageKey, next);
    return next;
  } catch {
    return EMPTY_SEEN;
  }
}

function writeSeenIds(storageKey: string | null, idsToAdd: string[]) {
  if (!storageKey || idsToAdd.length === 0) return;
  const current = readSeenSet(storageKey);
  let changed = false;
  const merged = Array.from(current);
  for (const id of idsToAdd) {
    if (!current.has(id)) {
      merged.push(id);
      changed = true;
    }
  }
  if (!changed) return;

  const trimmed = merged.slice(-MAX_STORED_IDS);
  const nextSet = new Set(trimmed);
  memoryCache.set(storageKey, nextSet);
  try {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(storageKey, JSON.stringify(trimmed));
    }
  } catch {
    /* ignore storage quota / private mode failures; memoryCache still holds state */
  }
  notifySeenListeners();
}

// ---------- Formatting & Mapping Helpers ----------

function parseUtcDate(iso?: string | null): Date | null {
  if (!iso) return null;
  const hasZone = /Z$|[+-]\d{2}:?\d{2}$/.test(iso);
  const d = new Date(hasZone ? iso : `${iso}Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatBackendTimestamp(iso?: string | null): string {
  const d = parseUtcDate(iso);
  if (!d) return "Recently recorded";
  return d.toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function proposalToNotification(
  proposal: ArchiveProposal,
  seenSet: ReadonlySet<string>
): AppNotification {
  const docLabel = proposal.current.title || proposal.file_name || `Document #${proposal.document_id}`;
  const id = `proposal:${proposal.id}:${proposal.status}`;

  if (proposal.status === "failed") {
    return {
      id,
      title: "Archiving Review Failed",
      message: `"${docLabel}" could not be reviewed automatically. Open Archive Review to retry.`,
      metaLabel: formatBackendTimestamp(proposal.created_at),
      unread: !seenSet.has(id),
      type: "warning",
      link: `/archive-review?proposal=${proposal.id}`,
    };
  }

  const duplicateCount = proposal.proposal?.duplicates?.length ?? 0;
  if (duplicateCount > 0) {
    return {
      id,
      title: "Duplicate Record Flagged",
      message: `Potential duplicate detected for "${docLabel}" (${duplicateCount} ${
        duplicateCount === 1 ? "match" : "matches"
      }).`,
      metaLabel: formatBackendTimestamp(proposal.created_at),
      unread: !seenSet.has(id),
      type: "warning",
      link: `/archive-review?proposal=${proposal.id}`,
    };
  }

  return {
    id,
    title: proposal.needs_human_review ? "Archive Review Required" : "Archive Proposal Ready",
    message: `"${docLabel}" is awaiting archive review.`,
    metaLabel: formatBackendTimestamp(proposal.created_at),
    unread: !seenSet.has(id),
    type: "review",
    link: `/archive-review?proposal=${proposal.id}`,
  };
}

function uploadToNotification(
  upload: MyUploadItem,
  seenSet: ReadonlySet<string>
): AppNotification {
  const id = `upload:${upload.version_id}:${upload.status}`;
  const name = upload.file_name || `Document #${upload.document_id}`;

  switch (upload.status) {
    case "failed":
      return {
        id,
        title: "Document Processing Failed",
        message: `"${name}" encountered an error during ingestion.`,
        metaLabel: "Upload status · Failed",
        unread: !seenSet.has(id),
        type: "warning",
        link: "/documents",
      };
    case "queued":
    case "processing":
      return {
        id,
        title: upload.status === "queued" ? "Upload Queued" : "Processing Document",
        message: `"${name}" is currently ${upload.status} on the server.`,
        metaLabel: `Upload status · ${upload.status === "queued" ? "Queued" : "Processing"}`,
        unread: !seenSet.has(id),
        type: "system",
        link: "/documents",
      };
    case "indexed":
    default:
      return {
        id,
        title: "Document Indexed",
        message: `"${name}" is indexed and searchable in the archive.`,
        metaLabel: "Upload status · Indexed",
        unread: !seenSet.has(id),
        type: "process",
        link: "/documents",
      };
  }
}

const errorMessage = (err: unknown) =>
  err instanceof Error ? err.message : "Unable to load notifications.";

// ---------- Hook ----------

export function useNotifications() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const effectiveRole = getDefaultRole(user);

  const isSignedIn = Boolean(user);
  const canReview = isSignedIn && (effectiveRole === "staff" || effectiveRole === "admin");
  const storageKey = user?.username ? `${STORAGE_PREFIX}${user.username}` : null;

  const seenSet = useSyncExternalStore(
    subscribeSeenStore,
    () => readSeenSet(storageKey),
    () => EMPTY_SEEN
  );

  // Share the same pending queue cache with MenuContent so navbar & sidebar never duplicate calls
  const pendingQuery = useQuery({
    queryKey: queryKeys.archiveReview.queue("pending", 200),
    queryFn: () => listQueue("pending", 200),
    enabled: canReview,
    staleTime: STALE_TIMES.archiveReviewQueue,
  });

  const failedQuery = useQuery({
    queryKey: queryKeys.archiveReview.queue("failed", 10),
    queryFn: () => listQueue("failed", 10),
    enabled: canReview,
    staleTime: STALE_TIMES.archiveReviewQueue,
  });

  // Share the same my-uploads cache with StaffDashboard; poll only while uploads are active
  const uploadsQuery = useQuery({
    queryKey: queryKeys.dashboard.myUploads(10),
    queryFn: ({ signal }) => getMyUploads(10, signal),
    enabled: isSignedIn,
    staleTime: STALE_TIMES.myUploadsSettled,
    refetchInterval: (query) => {
      const items = query.state.data;
      const hasActive = Array.isArray(items)
        ? items.some((u) => u.status === "queued" || u.status === "processing")
        : false;
      return hasActive ? CACHE_POLICY.myUploadsPollMs : false;
    },
    refetchIntervalInBackground: false,
  });

  // Keep notification counts synced immediately after accept / reject / rerun in Archive Review
  useEffect(() => {
    if (!canReview) return;
    const handleReviewChange = () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.archiveReview.all });
    };
    window.addEventListener(ARCHIVE_REVIEW_CHANGED, handleReviewChange);
    return () => window.removeEventListener(ARCHIVE_REVIEW_CHANGED, handleReviewChange);
  }, [canReview, queryClient]);

  const notifications = useMemo<AppNotification[]>(() => {
    const proposalRows = [
      ...(failedQuery.data ?? []),
      ...(pendingQuery.data ?? []).slice(0, 20),
    ].sort((a, b) => {
      const timeA = parseUtcDate(a.created_at)?.getTime() ?? 0;
      const timeB = parseUtcDate(b.created_at)?.getTime() ?? 0;
      return timeB - timeA;
    });

    const proposalItems = proposalRows.map((row) => proposalToNotification(row, seenSet));
    const uploadItems = (uploadsQuery.data ?? []).map((u) => uploadToNotification(u, seenSet));

    return [...proposalItems, ...uploadItems];
  }, [failedQuery.data, pendingQuery.data, uploadsQuery.data, seenSet]);

  const unreadCount = useMemo(
    () => notifications.reduce((acc, item) => (item.unread ? acc + 1 : acc), 0),
    [notifications]
  );

  const pendingReviewCount = pendingQuery.data?.length ?? 0;

  const enabledQueries = canReview
    ? [pendingQuery, failedQuery, uploadsQuery]
    : [uploadsQuery];

  const isLoading =
    isSignedIn &&
    enabledQueries.every((q) => q.isPending) &&
    notifications.length === 0;

  const isFetching = enabledQueries.some((q) => q.isFetching);

  const failedQueries = enabledQueries.filter((q) => Boolean(q.error));
  const error =
    failedQueries.length === enabledQueries.length && failedQueries.length > 0
      ? errorMessage(failedQueries[0].error)
      : null;
  const partialError =
    failedQueries.length > 0 && failedQueries.length < enabledQueries.length
      ? "Some activity feeds could not be refreshed."
      : null;

  const markAsRead = useCallback(
    (id: string) => {
      writeSeenIds(storageKey, [id]);
    },
    [storageKey]
  );

  const markAllAsRead = useCallback(() => {
    writeSeenIds(
      storageKey,
      notifications.filter((n) => n.unread).map((n) => n.id)
    );
  }, [notifications, storageKey]);

  const refresh = useCallback(async () => {
    const tasks: Promise<unknown>[] = [uploadsQuery.refetch()];
    if (canReview) {
      tasks.push(pendingQuery.refetch(), failedQuery.refetch());
    }
    await Promise.all(tasks);
  }, [canReview, failedQuery, pendingQuery, uploadsQuery]);

  return {
    notifications,
    unreadCount,
    pendingReviewCount,
    canReview,
    isLoading,
    isFetching,
    error,
    partialError,
    markAsRead,
    markAllAsRead,
    refresh,
  };
}
