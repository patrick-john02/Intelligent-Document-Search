"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import { CLEARANCE_OPTIONS, listCategories } from "@/lib/documentsApi";
import { queryKeys, STALE_TIMES } from "@/lib/queryKeys";
import {
  ApiFacetOption,
  ApiFacetRequest,
  ApiSearchCriteriaRead,
  apiSearchResultToItem,
  fetchSearchFacets,
  listSavedSearches,
  searchDocuments,
  searchErrorMessage,
} from "@/lib/searchApi";
import { Notice } from "@/components/documents/types";
import {
  criteriaToState,
  DEFAULT_FACETS,
  hasActiveFacets,
  isDateRangeInvalid,
  isQueryTooShort,
  MAX_PAGE,
  PAGE_SIZE,
  parseSearchParams,
  serializeSearchParams,
  stateToCriteria,
  stateToSearchRequest,
} from "./searchUrlState";
import {
  ActiveFilterChip,
  BackendRequestState,
  SearchFileTypeFilter,
  SearchQueryState,
  SearchStatusValue,
} from "./types";

const RECENT_SEARCHES_KEY = "ids_recent_searches_v1";
const MAX_RECENT_SEARCHES = 6;
const EMPTY_RECENT: string[] = [];
const EMPTY_FACETS: Record<string, ApiFacetOption[]> = {};
const ZERO_FACET_REQUEST: ApiFacetRequest = { query: "", filters: {} };

const STATUS_LABEL_MAP: Record<SearchStatusValue, string> = {
  indexed: "Indexed & Ready",
  processing: "Processing",
  failed: "Ingestion Failed",
};

const FILE_TYPE_LABEL_MAP: Record<Exclude<SearchFileTypeFilter, "All">, string> = {
  pdf: "PDF",
  docx: "Word",
  xlsx: "Excel / CSV",
  other: "Images & Other",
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

  const [notice, setNotice] = useState<Notice | null>(null);
  const clearNotice = useCallback(() => setNotice(null), []);
  const isMountedRef = useRef(true);
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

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

  // ---- 2. Derived URL state & validation flags ----
  const hasFacetFilters = hasActiveFacets(state);
  const isZeroState = !state.query.trim() && !hasFacetFilters && !state.browseAll;
  const isShortQuery = isQueryTooShort(state.query);
  const dateRangeInvalid = isDateRangeInvalid(state.fromDate, state.toDate);

  const searchRequest = useMemo(() => stateToSearchRequest(state), [state]);
  const currentCriteria = useMemo(() => stateToCriteria(state), [state]);

  // ---- 3. Authoritative backend state via TanStack Query ----
  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories.all,
    queryFn: () => listCategories(),
    staleTime: STALE_TIMES.categories,
  });

  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
  const categoriesState: BackendRequestState = categoriesQuery.isPending
    ? "loading"
    : categoriesQuery.isError
    ? "error"
    : "success";

  const waitingForLegacyCategory =
    state.legacyCategoryName !== null && !categoriesQuery.isError;

  const resultsQuery = useQuery({
    queryKey: queryKeys.search.results(searchRequest),
    queryFn: ({ signal }) => searchDocuments(searchRequest, signal),
    enabled: !isZeroState && !isShortQuery && !waitingForLegacyCategory,
    staleTime: STALE_TIMES.searchResults,
    placeholderData: keepPreviousData,
  });

  const zeroFacetsQuery = useQuery({
    queryKey: queryKeys.search.facets(ZERO_FACET_REQUEST),
    queryFn: ({ signal }) => fetchSearchFacets(ZERO_FACET_REQUEST, signal),
    enabled: isZeroState,
    staleTime: STALE_TIMES.searchFacets,
  });

  const savedSearchesQuery = useQuery({
    queryKey: queryKeys.search.saved(),
    queryFn: ({ signal }) => listSavedSearches(signal),
    staleTime: STALE_TIMES.savedSearches,
  });

  // ---- 4. URL state updaters ----
  const replaceState = useCallback(
    (next: SearchQueryState) => {
      const qs = serializeSearchParams(next);
      router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
    },
    [pathname, router]
  );

  const updateState = useCallback(
    (patch: Partial<SearchQueryState>, options?: { resetPage?: boolean }) => {
      const next: SearchQueryState = {
        ...state,
        ...patch,
        page: options?.resetPage === false ? patch.page ?? state.page : patch.page ?? 1,
      };
      replaceState(next);
    },
    [replaceState, state]
  );

  const submitSearch = useCallback(
    (rawQuery?: string) => {
      const target = (rawQuery !== undefined ? rawQuery : draftQuery).trim();
      if (isQueryTooShort(target)) {
        return;
      }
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

  const resetFacets = useCallback(() => {
    updateState({ ...DEFAULT_FACETS, page: 1 });
  }, [updateState]);

  const browseAllRecords = useCallback(() => {
    setDraftState({ base: "", value: "" });
    updateState({ ...DEFAULT_FACETS, query: "", browseAll: true, page: 1 });
  }, [updateState]);

  const resetAllFilters = useCallback(() => {
    setDraftState({ base: "", value: "" });
    router.replace(pathname, { scroll: false });
  }, [pathname, router]);

  const applySavedSearch = useCallback(
    (criteria: ApiSearchCriteriaRead) => {
      const next = criteriaToState(criteria, state.view, state.mode);
      if (
        next.categoryId !== null &&
        categoriesQuery.isSuccess &&
        !categories.some((c) => c.id === next.categoryId)
      ) {
        setNotice({ message: "A saved category no longer exists.", severity: "info" });
      }
      setDraftState({ base: next.query, value: next.query });
      replaceState(next);
    },
    [categories, categoriesQuery.isSuccess, replaceState, state.mode, state.view]
  );

  const retrySearch = useCallback(() => {
    void resultsQuery.refetch();
  }, [resultsQuery]);

  // ---- 5. URL normalization side effects ----
  // Resolve legacy ?category=<name> URLs to authoritative category_id once categories load
  useEffect(() => {
    if (!state.legacyCategoryName || !categoriesQuery.isSuccess) return;
    const targetName = state.legacyCategoryName.trim().toLowerCase();
    const matched = categories.find((cat) => cat.name.trim().toLowerCase() === targetName);
    if (matched) {
      replaceState({ ...state, categoryId: matched.id, legacyCategoryName: null });
    } else {
      const missingName = state.legacyCategoryName;
      replaceState({ ...state, categoryId: null, legacyCategoryName: null });
      queueMicrotask(() => {
        if (isMountedRef.current) {
          setNotice({
            message: `Category '${missingName}' no longer exists.`,
            severity: "info",
          });
        }
      });
    }
  }, [categories, categoriesQuery.isSuccess, replaceState, state]);

  // ---- 6. Derived search results, pagination & active chips ----
  const items = useMemo(
    () => (resultsQuery.data ? resultsQuery.data.results.map(apiSearchResultToItem) : []),
    [resultsQuery.data]
  );

  const total = resultsQuery.data?.total ?? 0;
  const facets = isZeroState
    ? zeroFacetsQuery.data?.facets ?? EMPTY_FACETS
    : resultsQuery.data?.facets ?? zeroFacetsQuery.data?.facets ?? EMPTY_FACETS;
  const catalogCount = zeroFacetsQuery.data?.total ?? 0;

  const totalPages = Math.min(MAX_PAGE, Math.max(1, Math.ceil(total / PAGE_SIZE)));
  const isTruncated = total > MAX_PAGE * PAGE_SIZE;

  // Clamp out-of-range ?page= values once authoritative total arrives
  useEffect(() => {
    if (isZeroState || isShortQuery || !resultsQuery.data || resultsQuery.isPlaceholderData) {
      return;
    }
    if (total > 0 && state.page > totalPages) {
      replaceState({ ...state, page: totalPages });
    } else if (total === 0 && state.page > 1) {
      replaceState({ ...state, page: 1 });
    }
  }, [
    isShortQuery,
    isZeroState,
    replaceState,
    resultsQuery.data,
    resultsQuery.isPlaceholderData,
    state,
    total,
    totalPages,
  ]);

  const requestState: BackendRequestState =
    isZeroState || isShortQuery
      ? "idle"
      : resultsQuery.isPending
      ? "loading"
      : resultsQuery.isError
      ? "error"
      : "success";

  const isRefreshing =
    !isZeroState && !isShortQuery && resultsQuery.isFetching && !resultsQuery.isPending;

  const errorMessage = resultsQuery.isError ? searchErrorMessage(resultsQuery.error) : null;
  const errorStatus =
    resultsQuery.error instanceof ApiError ? resultsQuery.error.status : null;

  const activeFilterChips = useMemo<ActiveFilterChip[]>(() => {
    const chips: ActiveFilterChip[] = [];

    if (state.categoryId !== null || state.legacyCategoryName !== null) {
      const categoryLabel =
        state.categoryId !== null
          ? facets.category_id?.find((opt) => opt.value === String(state.categoryId))?.label ??
            categories.find((c) => c.id === state.categoryId)?.name ??
            `Category #${state.categoryId}`
          : state.legacyCategoryName ?? "";
      chips.push({
        key: "category",
        label: `Category: ${categoryLabel}`,
        onRemove: () => updateState({ categoryId: null, legacyCategoryName: null }),
      });
    }

    if (state.clearance !== "All") {
      const clearanceLabel =
        CLEARANCE_OPTIONS.find((opt) => opt.value === state.clearance)?.label ?? state.clearance;
      chips.push({
        key: "clearance",
        label: `Clearance: ${clearanceLabel}`,
        onRemove: () => updateState({ clearance: "All" }),
      });
    }

    if (state.fileType !== "All") {
      chips.push({
        key: "fileType",
        label: `Format: ${FILE_TYPE_LABEL_MAP[state.fileType]}`,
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
        label: `Status: ${STATUS_LABEL_MAP[state.status]}`,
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
  }, [categories, facets.category_id, state, updateState]);

  const activeFacetCount = activeFilterChips.length;

  return {
    // Client URL & input state
    state,
    draftQuery,
    setDraftQuery,
    isZeroState,
    hasFacetFilters,
    isShortQuery,
    dateRangeInvalid,
    activeFacetCount,
    activeFilterChips,
    recentSearches,
    clearRecentSearches,
    currentCriteria,
    notice,
    clearNotice,

    // Authoritative backend state
    categories,
    categoriesState,
    catalogCount,
    facets,
    savedSearches: savedSearchesQuery.data ?? [],
    savedSearchesQuery,
    requestState,
    isRefreshing,
    errorMessage,
    errorStatus,

    // Server-paginated result slice
    items,
    total,
    pageSize: PAGE_SIZE,
    totalPages,
    isTruncated,

    // Actions
    updateState,
    submitSearch,
    clearQuery,
    resetFacets,
    browseAllRecords,
    resetAllFilters,
    applySavedSearch,
    retrySearch,
  };
}
