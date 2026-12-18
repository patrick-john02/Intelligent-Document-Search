import dayjs from "dayjs";
import type { ClearanceLevelValue } from "@/lib/documentsApi";
import type {
  ApiFacetRequest,
  ApiSearchCriteria,
  ApiSearchCriteriaRead,
  ApiSearchFilters,
  ApiSearchRequest,
} from "@/lib/searchApi";
import type {
  SearchClearanceFilter,
  SearchFileTypeFilter,
  SearchMode,
  SearchQueryState,
  SearchStatusFilter,
  SearchStatusValue,
  SearchViewLayout,
  SortOption,
} from "./types";

export const PAGE_SIZE = 10;
export const MAX_OFFSET = 10_000;
export const MAX_PAGE = Math.floor(MAX_OFFSET / PAGE_SIZE) + 1;

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const POSITIVE_INT_RE = /^\d+$/;

const VALID_MODES: readonly SearchMode[] = ["smart", "keyword"];
const VALID_CLEARANCE_VALUES: readonly ClearanceLevelValue[] = [
  "public",
  "internal",
  "confidential",
  "secret",
  "top_secret",
];
const VALID_FILE_TYPES: readonly SearchFileTypeFilter[] = ["All", "pdf", "docx", "xlsx", "other"];
const VALID_STATUS_VALUES: readonly SearchStatusValue[] = ["indexed", "processing", "failed"];
const VALID_SORTS: readonly SortOption[] = ["relevance", "newest", "oldest", "title"];
const VALID_VIEWS: readonly SearchViewLayout[] = ["cards", "split"];

export const DEFAULT_FACETS: Pick<
  SearchQueryState,
  | "categoryId"
  | "legacyCategoryName"
  | "clearance"
  | "fileType"
  | "cabinet"
  | "status"
  | "fromDate"
  | "toDate"
> = {
  categoryId: null,
  legacyCategoryName: null,
  clearance: "All",
  fileType: "All",
  cabinet: "All",
  status: "All",
  fromDate: "",
  toDate: "",
};

export const DEFAULT_QUERY_STATE: SearchQueryState = {
  query: "",
  mode: "smart",
  ...DEFAULT_FACETS,
  sort: "relevance",
  view: "split",
  page: 1,
  browseAll: false,
};

export function parseEnum<T extends string>(
  value: string | null | undefined,
  allowed: readonly T[],
  fallback: T
): T {
  return value && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;
}

function parseCaseInsensitiveEnum<T extends string>(
  value: string | null | undefined,
  allowed: readonly T[],
  fallback: T | "All"
): T | "All" {
  if (!value) return fallback;
  const normalized = value.trim().toLowerCase();
  return (allowed as readonly string[]).includes(normalized) ? (normalized as T) : fallback;
}

export function isValidIsoDate(value: string | null | undefined): boolean {
  if (!value || !ISO_DATE_RE.test(value)) return false;
  const parsed = dayjs(value);
  return parsed.isValid() && parsed.format("YYYY-MM-DD") === value;
}

export function isDateRangeInvalid(fromDate: string, toDate: string): boolean {
  return Boolean(fromDate && toDate && fromDate > toDate);
}

export function isQueryTooShort(query: string): boolean {
  const trimmed = query.trim();
  if (!trimmed) return false;
  return trimmed.replace(/"/g, "").trim().length < 2;
}

export function hasActiveFacets(state: SearchQueryState): boolean {
  return (
    state.categoryId !== null ||
    state.legacyCategoryName !== null ||
    state.clearance !== "All" ||
    state.fileType !== "All" ||
    state.cabinet !== "All" ||
    state.status !== "All" ||
    Boolean(state.fromDate) ||
    Boolean(state.toDate)
  );
}

export function parseSearchParams(params: URLSearchParams): SearchQueryState {
  const rawCategory = params.get("category")?.trim() || "";
  let categoryId: number | null = null;
  let legacyCategoryName: string | null = null;
  if (rawCategory && rawCategory.toLowerCase() !== "all") {
    if (POSITIVE_INT_RE.test(rawCategory)) {
      const parsedId = Number(rawCategory);
      if (Number.isSafeInteger(parsedId) && parsedId > 0) {
        categoryId = parsedId;
      }
    } else {
      legacyCategoryName = rawCategory;
    }
  }

  const rawFrom = params.get("from")?.trim() || "";
  const rawTo = params.get("to")?.trim() || "";
  const rawCabinet = params.get("cabinet")?.trim() || "";
  const rawPage = Number(params.get("page") || "1");
  const clampedPage =
    Number.isFinite(rawPage) && rawPage >= 1 ? Math.min(MAX_PAGE, Math.floor(rawPage)) : 1;

  return {
    query: (params.get("q") || "").slice(0, 300),
    mode: parseEnum(params.get("mode"), VALID_MODES, DEFAULT_QUERY_STATE.mode),
    categoryId,
    legacyCategoryName,
    clearance: parseCaseInsensitiveEnum(
      params.get("clearance"),
      VALID_CLEARANCE_VALUES,
      "All"
    ) as SearchClearanceFilter,
    fileType: parseEnum(params.get("type"), VALID_FILE_TYPES, DEFAULT_QUERY_STATE.fileType),
    cabinet: rawCabinet && rawCabinet.toLowerCase() !== "all" ? rawCabinet : "All",
    status: parseCaseInsensitiveEnum(
      params.get("status"),
      VALID_STATUS_VALUES,
      "All"
    ) as SearchStatusFilter,
    fromDate: isValidIsoDate(rawFrom) ? rawFrom : "",
    toDate: isValidIsoDate(rawTo) ? rawTo : "",
    sort: parseEnum(params.get("sort"), VALID_SORTS, DEFAULT_QUERY_STATE.sort),
    view: parseEnum(params.get("view"), VALID_VIEWS, DEFAULT_QUERY_STATE.view),
    page: clampedPage,
    browseAll: params.get("browse") === "1",
  };
}

export function serializeSearchParams(state: SearchQueryState): string {
  const params = new URLSearchParams();
  const trimmedQuery = state.query.trim();
  if (trimmedQuery) params.set("q", trimmedQuery);
  if (state.mode !== DEFAULT_QUERY_STATE.mode) params.set("mode", state.mode);
  if (state.categoryId !== null) {
    params.set("category", String(state.categoryId));
  } else if (state.legacyCategoryName) {
    params.set("category", state.legacyCategoryName);
  }
  if (state.clearance !== "All") params.set("clearance", state.clearance);
  if (state.fileType !== "All") params.set("type", state.fileType);
  if (state.cabinet !== "All") params.set("cabinet", state.cabinet);
  if (state.status !== "All") params.set("status", state.status);
  if (isValidIsoDate(state.fromDate)) params.set("from", state.fromDate);
  if (isValidIsoDate(state.toDate)) params.set("to", state.toDate);
  if (state.sort !== DEFAULT_QUERY_STATE.sort) params.set("sort", state.sort);
  if (state.view !== DEFAULT_QUERY_STATE.view) params.set("view", state.view);
  if (state.page > 1) params.set("page", String(Math.min(MAX_PAGE, Math.floor(state.page))));
  if (state.browseAll) params.set("browse", "1");
  return params.toString();
}

export function stateToFilters(state: SearchQueryState): ApiSearchFilters {
  const filters: ApiSearchFilters = {};
  if (state.categoryId !== null) {
    filters.category_id = state.categoryId;
  }
  if (state.clearance !== "All") {
    filters.clearance = state.clearance;
  }
  if (state.cabinet !== "All" && state.cabinet.trim()) {
    filters.cabinet = state.cabinet.trim();
  }
  if (state.fileType !== "All") {
    filters.file_type = state.fileType;
  }
  if (state.status !== "All") {
    filters.status = state.status;
  }

  const fromValid = isValidIsoDate(state.fromDate);
  const toValid = isValidIsoDate(state.toDate);
  const rangeInvalid = fromValid && toValid && isDateRangeInvalid(state.fromDate, state.toDate);
  if (!rangeInvalid) {
    if (fromValid) filters.from_date = state.fromDate;
    if (toValid) filters.to_date = state.toDate;
  }

  return filters;
}

export function stateToCriteria(state: SearchQueryState): ApiSearchCriteria {
  return {
    query: state.query.trim(),
    mode: "keyword",
    sort: state.sort,
    schema_version: 1,
    filters: stateToFilters(state),
  };
}

export function stateToSearchRequest(state: SearchQueryState): ApiSearchRequest {
  const safePage = Math.min(MAX_PAGE, Math.max(1, Math.floor(state.page || 1)));
  return {
    ...stateToCriteria(state),
    page_size: PAGE_SIZE,
    offset: Math.min(MAX_OFFSET, (safePage - 1) * PAGE_SIZE),
  };
}

export function stateToFacetRequest(state: SearchQueryState): ApiFacetRequest {
  return {
    query: state.query.trim(),
    filters: stateToFilters(state),
  };
}

export function criteriaToState(
  criteria: ApiSearchCriteriaRead,
  currentView: SearchViewLayout,
  currentMode: SearchMode
): SearchQueryState {
  const filters = criteria.filters ?? {};
  const categoryId =
    typeof filters.category_id === "number" &&
    Number.isSafeInteger(filters.category_id) &&
    filters.category_id > 0
      ? filters.category_id
      : null;

  const clearance = parseCaseInsensitiveEnum(
    typeof filters.clearance === "string" ? filters.clearance : null,
    VALID_CLEARANCE_VALUES,
    "All"
  ) as SearchClearanceFilter;

  const fileType = parseEnum(
    typeof filters.file_type === "string" ? filters.file_type : null,
    VALID_FILE_TYPES,
    "All"
  );

  const cabinet =
    typeof filters.cabinet === "string" && filters.cabinet.trim() ? filters.cabinet.trim() : "All";

  const status = parseCaseInsensitiveEnum(
    typeof filters.status === "string" ? filters.status : null,
    VALID_STATUS_VALUES,
    "All"
  ) as SearchStatusFilter;

  const fromDate =
    typeof filters.from_date === "string" && isValidIsoDate(filters.from_date)
      ? filters.from_date
      : "";
  const toDate =
    typeof filters.to_date === "string" && isValidIsoDate(filters.to_date) ? filters.to_date : "";

  const query = typeof criteria.query === "string" ? criteria.query.trim().slice(0, 300) : "";
  const sort = parseEnum(
    typeof criteria.sort === "string" ? criteria.sort : null,
    VALID_SORTS,
    DEFAULT_QUERY_STATE.sort
  );

  const nextState: SearchQueryState = {
    query,
    mode: currentMode,
    categoryId,
    legacyCategoryName: null,
    clearance,
    fileType,
    cabinet,
    status,
    fromDate,
    toDate,
    sort,
    view: currentView,
    page: 1,
    browseAll: false,
  };

  if (!query && !hasActiveFacets(nextState)) {
    nextState.browseAll = true;
  }

  return nextState;
}
