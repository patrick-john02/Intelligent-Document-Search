"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ApiError } from "@/lib/api";
import { DocumentCategory } from "@/lib/documentsApi";
import { fetchSearchCategories, searchBackendDocuments } from "@/lib/searchApi";
import { DocumentClearanceFilterOption } from "@/components/documents/types";
import {
  ActiveFilterChip,
  BackendRequestState,
  SearchFileTypeFilter,
  SearchMode,
  SearchQueryState,
  SearchResultItem,
  SearchStatusFilter,
  SearchViewLayout,
  SortOption,
} from "./types";

const PAGE_SIZE = 10;
const RECENT_SEARCHES_KEY = "ids_recent_searches_v1";
const MAX_RECENT_SEARCHES = 6;
const EMPTY_RECENT: string[] = [];

const VALID_MODES: SearchMode[] = ["smart", "keyword"];
const VALID_CLEARANCES: DocumentClearanceFilterOption[] = [
  "All",
  "Public",
  "Internal",
  "Restricted",
  "Confidential",
];
const VALID_FILE_TYPES: SearchFileTypeFilter[] = ["All", "pdf", "docx", "xlsx", "other"];
const VALID_STATUSES: SearchStatusFilter[] = ["All", "Indexed", "Processing", "Failed"];
const VALID_SORTS: SortOption[] = ["relevance", "newest", "oldest", "title"];
const VALID_VIEWS: SearchViewLayout[] = ["cards", "split"];

const DEFAULT_QUERY_STATE: SearchQueryState = {
  query: "",
  mode: "smart",
  category: "All",
  clearance: "All",
  fileType: "All",
  cabinet: "All",
  status: "All",
  fromDate: "",
  toDate: "",
  sort: "relevance",
  view: "cards",
  page: 1,
  browseAll: false,
};

// External store for recent searches in localStorage (SSR-safe, referentially stable snapshot)
const recentListeners = new Set<() => void>();
let cachedRecentRaw: string | null = null;
let cachedRecentList: string[] = EMPTY_RECENT;

function subscribeRecentSearches(callback: () => void) {
  recentListeners.add(callback);
  const onStorage = (e: StorageEvent) => {
    if (e.key === RECENT_SEARCHES_KEY) callback();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    recentListeners.delete(callback);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function getRecentSearchesSnapshot(): string[] {
  if (typeof window === "undefined") return EMPTY_RECENT;
  try {
    const raw = localStorage.getItem(RECENT_SEARCHES_KEY);
    if (raw === cachedRecentRaw) return cachedRecentList;
    cachedRecentRaw = raw;
    if (!raw) {
      cachedRecentList = EMPTY_RECENT;
      return cachedRecentList;
    }
    const parsed = JSON.parse(raw);
    cachedRecentList = Array.isArray(parsed)
      ? parsed.filter((item): item is string => typeof item === "string")
      : EMPTY_RECENT;
    return cachedRecentList;
  } catch {
    return EMPTY_RECENT;
  }
}

function getRecentSearchesServerSnapshot(): string[] {
  return EMPTY_RECENT;
}

function writeRecentSearches(next: string[]) {
  try {
    if (next.length === 0) {
      localStorage.removeItem(RECENT_SEARCHES_KEY);
      cachedRecentRaw = null;
      cachedRecentList = EMPTY_RECENT;
    } else {
      const serialized = JSON.stringify(next);
      localStorage.setItem(RECENT_SEARCHES_KEY, serialized);
      cachedRecentRaw = serialized;
      cachedRecentList = next;
    }
  } catch {
    /* ignore localStorage quota/access errors */
  }
  recentListeners.forEach((listener) => listener());
}

function parseEnum<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function parseSearchParams(params: URLSearchParams): SearchQueryState {
  const rawPage = Number(params.get("page") || "1");
  return {
    query: params.get("q") || "",
    mode: parseEnum(params.get("mode"), VALID_MODES, DEFAULT_QUERY_STATE.mode),
    category: params.get("category") || "All",
    clearance: parseEnum(params.get("clearance"), VALID_CLEARANCES, DEFAULT_QUERY_STATE.clearance),
    fileType: parseEnum(params.get("type"), VALID_FILE_TYPES, DEFAULT_QUERY_STATE.fileType),
    cabinet: params.get("cabinet") || "All",
    status: parseEnum(params.get("status"), VALID_STATUSES, DEFAULT_QUERY_STATE.status),
    fromDate: params.get("from") || "",
    toDate: params.get("to") || "",
    sort: parseEnum(params.get("sort"), VALID_SORTS, DEFAULT_QUERY_STATE.sort),
    view: parseEnum(params.get("view"), VALID_VIEWS, DEFAULT_QUERY_STATE.view),
    page: Number.isFinite(rawPage) && rawPage >= 1 ? Math.floor(rawPage) : 1,
    browseAll: params.get("browse") === "1",
  };
}

function serializeSearchParams(state: SearchQueryState): string {
  const params = new URLSearchParams();
  if (state.query.trim()) params.set("q", state.query.trim());
  if (state.mode !== DEFAULT_QUERY_STATE.mode) params.set("mode", state.mode);
  if (state.category !== "All") params.set("category", state.category);
  if (state.clearance !== "All") params.set("clearance", state.clearance);
  if (state.fileType !== "All") params.set("type", state.fileType);
  if (state.cabinet !== "All") params.set("cabinet", state.cabinet);
  if (state.status !== "All") params.set("status", state.status);
  if (state.fromDate) params.set("from", state.fromDate);
  if (state.toDate) params.set("to", state.toDate);
  if (state.sort !== DEFAULT_QUERY_STATE.sort) params.set("sort", state.sort);
  if (state.view !== DEFAULT_QUERY_STATE.view) params.set("view", state.view);
  if (state.page > 1) params.set("page", String(state.page));
  if (state.browseAll) params.set("browse", "1");
  return params.toString();
}

function matchesClientQuery(item: SearchResultItem, query: string): boolean {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return true;

  // Support quoted exact phrases alongside individual tokens
  const phrases: string[] = [];
  const remainder = trimmed.replace(/"([^"]+)"/g, (_, phrase: string) => {
    const clean = phrase.trim();
    if (clean) phrases.push(clean);
    return " ";
  });
  const tokens = remainder.split(/\s+/).filter(Boolean);

  const searchable = [
    item.title,
    item.orderNo,
    item.category,
    item.shelfLocation,
    item.fileName,
    String(item.seriesYear),
    item.excerptSnippet,
    item.tags.map((t) => t.name).join(" "),
  ]
    .join(" ")
    .toLowerCase();

  const phrasesOk = phrases.every((phrase) => searchable.includes(phrase));
  const tokensOk = tokens.every((token) => searchable.includes(token));
  return phrasesOk && tokensOk;
}

function errorMessageFrom(err: unknown): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return "Your session has expired. Please sign in again.";
    if (err.status === 403) return "You do not have permission to search these records.";
    return err.message || `Search request failed (${err.status}).`;
  }
  return "Unable to reach the archive search service. Please check your connection and try again.";
}

interface SearchFetchOutcome {
  key: string;
  status: "success" | "error";
  items: SearchResultItem[];
  usedServerQuery: boolean;
  error: string | null;
}

export function useSearchWorkspace() {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  // ---- 1. URL-synced client query & filter state ----
  const state = useMemo(
    () => parseSearchParams(new URLSearchParams(searchParams.toString())),
    [searchParams]
  );

  // Local draft input state keyed to URL query (resets cleanly on URL navigation without an effect)
  const [draftState, setDraftState] = useState<{ base: string; value: string }>(() => ({
    base: state.query,
    value: state.query,
  }));
  const draftQuery = draftState.base === state.query ? draftState.value : state.query;
  const setDraftQuery = useCallback(
    (value: string) => {
      setDraftState({ base: state.query, value });
    },
    [state.query]
  );

  // Client-only recent searches (localStorage external store)
  const recentSearches = useSyncExternalStore(
    subscribeRecentSearches,
    getRecentSearchesSnapshot,
    getRecentSearchesServerSnapshot
  );

  const recordRecentSearch = useCallback((term: string) => {
    const clean = term.trim();
    if (!clean) return;
    const prev = getRecentSearchesSnapshot();
    const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(
      0,
      MAX_RECENT_SEARCHES
    );
    writeRecentSearches(next);
  }, []);

  const clearRecentSearches = useCallback(() => {
    writeRecentSearches([]);
  }, []);

  // ---- 2. Authoritative backend state ----
  const [categories, setCategories] = useState<DocumentCategory[]>([]);
  const [categoriesState, setCategoriesState] = useState<BackendRequestState>("loading");
  const [catalogDocuments, setCatalogDocuments] = useState<SearchResultItem[]>([]);
  const [fetchOutcome, setFetchOutcome] = useState<SearchFetchOutcome | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  const searchAbortRef = useRef<AbortController | null>(null);

  // Load authoritative categories + baseline authorized catalog once for zero-state counts & facet options
  useEffect(() => {
    const controller = new AbortController();

    fetchSearchCategories(controller.signal)
      .then((cats) => {
        if (!controller.signal.aborted) {
          setCategories(cats);
          setCategoriesState("success");
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setCategoriesState("error");
        }
      });

    searchBackendDocuments("", controller.signal)
      .then(({ items }) => {
        if (!controller.signal.aborted) {
          setCatalogDocuments(items);
        }
      })
      .catch(() => {
        /* Handled on active search request */
      });

    return () => controller.abort();
  }, []);

  // Derived zero-state check (purely from client URL state)
  const hasFacetFilters =
    state.category !== "All" ||
    state.clearance !== "All" ||
    state.fileType !== "All" ||
    state.cabinet !== "All" ||
    state.status !== "All" ||
    Boolean(state.fromDate) ||
    Boolean(state.toDate);

  const isZeroState = !state.query.trim() && !hasFacetFilters && !state.browseAll;

  // Strip quotes before sending to backend ILIKE endpoint; exact phrase check still runs client-side
  const backendQuery = state.query.replace(/"/g, "").trim();
  const activeFetchKey = isZeroState ? null : `${backendQuery}::${reloadNonce}`;

  // Execute authoritative backend search whenever activeFetchKey changes (no synchronous setState)
  useEffect(() => {
    searchAbortRef.current?.abort();

    if (!activeFetchKey) {
      searchAbortRef.current = null;
      return;
    }

    const controller = new AbortController();
    searchAbortRef.current = controller;

    searchBackendDocuments(backendQuery, controller.signal)
      .then(({ items, usedServerQuery: serverFiltered }) => {
        if (controller.signal.aborted) return;
        setFetchOutcome({
          key: activeFetchKey,
          status: "success",
          items,
          usedServerQuery: serverFiltered,
          error: null,
        });
        if (!backendQuery) {
          setCatalogDocuments(items);
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted || (err as Error)?.name === "AbortError") return;
        setFetchOutcome({
          key: activeFetchKey,
          status: "error",
          items: [],
          usedServerQuery: false,
          error: errorMessageFrom(err),
        });
      });

    return () => controller.abort();
  }, [activeFetchKey, backendQuery]);

  // Derive requestState cleanly from activeFetchKey vs latest completed outcome
  const requestState: BackendRequestState = !activeFetchKey
    ? "idle"
    : fetchOutcome?.key !== activeFetchKey
    ? "loading"
    : fetchOutcome.status;

  const searchResults = useMemo(
    () => (activeFetchKey && fetchOutcome?.key === activeFetchKey ? fetchOutcome.items : []),
    [activeFetchKey, fetchOutcome]
  );
  const usedServerQuery =
    activeFetchKey && fetchOutcome?.key === activeFetchKey ? fetchOutcome.usedServerQuery : false;
  const errorMessage =
    activeFetchKey && fetchOutcome?.key === activeFetchKey ? fetchOutcome.error : null;

  // ---- 3. URL state updaters ----
  const updateState = useCallback(
    (patch: Partial<SearchQueryState>, options?: { resetPage?: boolean }) => {
      const next: SearchQueryState = {
        ...state,
        ...patch,
        page: options?.resetPage === false ? patch.page ?? state.page : patch.page ?? 1,
      };
      const qs = serializeSearchParams(next);
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router, state]
  );

  const submitSearch = useCallback(
    (rawQuery?: string) => {
      const target = (rawQuery !== undefined ? rawQuery : draftQuery).trim();
      setDraftState({ base: target, value: target });
      if (target) {
        recordRecentSearch(target);
        updateState({ query: target, browseAll: false, page: 1 });
      } else {
        updateState({ query: "", page: 1 });
      }
    },
    [draftQuery, recordRecentSearch, updateState]
  );

  const clearQuery = useCallback(() => {
    setDraftState({ base: "", value: "" });
    updateState({ query: "", page: 1 });
  }, [updateState]);

  const resetAllFilters = useCallback(() => {
    setDraftState({ base: "", value: "" });
    router.replace(pathname, { scroll: false });
  }, [pathname, router]);

  const retrySearch = useCallback(() => {
    setReloadNonce((n) => n + 1);
  }, []);

  // ---- 4. Derived facet options, counts & filtered/paginated results ----
  const facetSourceDocuments = isZeroState ? catalogDocuments : searchResults;

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const doc of catalogDocuments) {
      counts[doc.category] = (counts[doc.category] || 0) + 1;
    }
    return counts;
  }, [catalogDocuments]);

  const availableCategories = useMemo(() => {
    const names = new Set<string>();
    for (const cat of categories) {
      if (cat.name) names.add(cat.name);
    }
    for (const doc of catalogDocuments) {
      if (doc.category) names.add(doc.category);
    }
    for (const doc of searchResults) {
      if (doc.category) names.add(doc.category);
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b));
  }, [categories, catalogDocuments, searchResults]);

  const availableCabinets = useMemo(() => {
    const cabinets = new Set<string>();
    for (const doc of [...catalogDocuments, ...searchResults]) {
      if (doc.cabinet) cabinets.add(doc.cabinet);
    }
    return Array.from(cabinets).sort((a, b) => a.localeCompare(b));
  }, [catalogDocuments, searchResults]);

  const clearanceCounts = useMemo(() => {
    const counts: Record<DocumentClearanceFilterOption, number> = {
      All: facetSourceDocuments.length,
      Public: 0,
      Internal: 0,
      Restricted: 0,
      Confidential: 0,
    };
    for (const doc of facetSourceDocuments) {
      if (doc.clearance in counts) {
        counts[doc.clearance] += 1;
      }
    }
    return counts;
  }, [facetSourceDocuments]);

  const filteredResults = useMemo(() => {
    if (isZeroState) return [];

    const hasQuotes = /"[^"]+"/.test(state.query);
    const needsClientQueryFilter =
      Boolean(state.query.trim()) && (!usedServerQuery || hasQuotes);

    return searchResults
      .filter((item) => {
        if (needsClientQueryFilter && !matchesClientQuery(item, state.query)) return false;
        if (state.category !== "All" && item.category !== state.category) return false;
        if (state.clearance !== "All" && item.clearance !== state.clearance) return false;
        if (state.fileType !== "All" && item.fileType !== state.fileType) return false;
        if (state.cabinet !== "All" && item.cabinet !== state.cabinet) return false;
        if (state.status !== "All" && item.processingStatus !== state.status) return false;
        if (state.fromDate && item.seriesDate && item.seriesDate < state.fromDate) return false;
        if (state.toDate && item.seriesDate && item.seriesDate > state.toDate) return false;
        return true;
      })
      .sort((a, b) => {
        if (state.sort === "relevance") {
          const scoreDiff = (b.relevanceScore ?? -1) - (a.relevanceScore ?? -1);
          if (scoreDiff !== 0) return scoreDiff;
          return (b.ingestedDate || "").localeCompare(a.ingestedDate || "");
        }
        if (state.sort === "newest") {
          return (b.seriesDate || String(b.seriesYear)).localeCompare(
            a.seriesDate || String(a.seriesYear)
          );
        }
        if (state.sort === "oldest") {
          return (a.seriesDate || String(a.seriesYear)).localeCompare(
            b.seriesDate || String(b.seriesYear)
          );
        }
        if (state.sort === "title") {
          return a.title.localeCompare(b.title);
        }
        return 0;
      });
  }, [isZeroState, searchResults, state, usedServerQuery]);

  const totalPages = Math.max(1, Math.ceil(filteredResults.length / PAGE_SIZE));
  const safePage = Math.min(state.page, totalPages);

  const paginatedResults = useMemo(() => {
    const start = (safePage - 1) * PAGE_SIZE;
    return filteredResults.slice(start, start + PAGE_SIZE);
  }, [filteredResults, safePage]);

  const activeFilterChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];
    if (state.category !== "All") {
      chips.push({
        key: "category",
        label: `Category: ${state.category}`,
        onRemove: () => updateState({ category: "All" }),
      });
    }
    if (state.clearance !== "All") {
      chips.push({
        key: "clearance",
        label: `Clearance: ${state.clearance}`,
        onRemove: () => updateState({ clearance: "All" }),
      });
    }
    if (state.fileType !== "All") {
      const labelMap: Record<Exclude<SearchFileTypeFilter, "All">, string> = {
        pdf: "PDF",
        docx: "Word",
        xlsx: "Excel / CSV",
        other: "Images & Other",
      };
      chips.push({
        key: "fileType",
        label: `Format: ${labelMap[state.fileType]}`,
        onRemove: () => updateState({ fileType: "All" }),
      });
    }
    if (state.cabinet !== "All") {
      chips.push({
        key: "cabinet",
        label: `Cabinet: ${state.cabinet}`,
        onRemove: () => updateState({ cabinet: "All" }),
      });
    }
    if (state.status !== "All") {
      chips.push({
        key: "status",
        label: `Status: ${state.status}`,
        onRemove: () => updateState({ status: "All" }),
      });
    }
    if (state.fromDate || state.toDate) {
      const rangeLabel =
        state.fromDate && state.toDate
          ? `${state.fromDate} – ${state.toDate}`
          : state.fromDate
          ? `From ${state.fromDate}`
          : `Until ${state.toDate}`;
      chips.push({
        key: "dateRange",
        label: `Series Date: ${rangeLabel}`,
        onRemove: () => updateState({ fromDate: "", toDate: "" }),
      });
    }
    return chips;
  }, [state, updateState]);

  const activeFacetCount = activeFilterChips.length;

  return {
    // Client URL & input state
    state: { ...state, page: safePage },
    draftQuery,
    setDraftQuery,
    isZeroState,
    hasFacetFilters,
    activeFacetCount,
    activeFilterChips,
    recentSearches,
    clearRecentSearches,

    // Authoritative backend state
    categories,
    categoriesState,
    catalogCount: catalogDocuments.length,
    categoryCounts,
    availableCategories,
    availableCabinets,
    clearanceCounts,
    requestState,
    errorMessage,
    usedServerQuery,

    // Derived result slices
    filteredResults,
    paginatedResults,
    pageSize: PAGE_SIZE,
    totalPages,

    // Actions
    updateState,
    submitSearch,
    clearQuery,
    resetAllFilters,
    retrySearch,
  };
}
