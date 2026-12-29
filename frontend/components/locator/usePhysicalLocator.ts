"use client";

import { useCallback, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import { getAllDocuments, updateDocument } from "@/lib/documentsApi";
import { CACHE_POLICY, STALE_TIMES, queryKeys } from "@/lib/queryKeys";
import { apiDocumentToArchive } from "@/components/documents/documentMapper";
import type { ArchiveDocument } from "@/components/documents/types";
import {
  type LocatorCabinet,
  type LocatorSearchMatch,
  type LocatorShelfTier,
  UNASSIGNED_CABINET_KEY,
  UNSPECIFIED_SHELF_KEY,
} from "./types";

function parseShelfNumber(shelfLabel: string): number | null {
  const match = shelfLabel.match(/(\d+)/);
  if (!match) return null;
  const num = Number.parseInt(match[1], 10);
  return Number.isFinite(num) ? num : null;
}

function isRestrictedClearance(doc: ArchiveDocument): boolean {
  return (
    doc.rawClearance === "confidential" ||
    doc.rawClearance === "secret" ||
    doc.rawClearance === "top_secret"
  );
}

function getPrimaryCategory(docs: ArchiveDocument[]): string {
  const counts = new Map<string, number>();
  for (const doc of docs) {
    const cat = doc.category || "Uncategorized";
    counts.set(cat, (counts.get(cat) ?? 0) + 1);
  }
  let topName = "Uncategorized";
  let topCount = -1;
  for (const [name, count] of counts.entries()) {
    if (count > topCount || (count === topCount && name.localeCompare(topName) < 0)) {
      topName = name;
      topCount = count;
    }
  }
  return topName;
}

function formatLocatorError(err: unknown, fallback: string): string {
  if (err instanceof ApiError) {
    if (err.status === 401) return "Your session expired. Please sign in again.";
    if (err.status === 403) {
      return "You do not have permission to update this document's shelf location. Only the uploader or an authorized records administrator can relocate it.";
    }
    if (err.status === 404) return "This document no longer exists or is no longer accessible.";
    return err.message || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

export interface RelocateResult {
  ok: boolean;
  error?: string;
}

export function usePhysicalLocator() {
  const queryClient = useQueryClient();

  const [selectedCabinetKey, setSelectedCabinetKey] = useState<string>("");
  const [selectedShelfKey, setSelectedShelfKey] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [submittedQuery, setSubmittedQuery] = useState<string>("");
  const [highlightedDocId, setHighlightedDocId] = useState<string | number | null>(null);
  const [isRelocating, setIsRelocating] = useState(false);

  const documentsQuery = useQuery({
    queryKey: queryKeys.documents.list(),
    queryFn: getAllDocuments,
    select: (items) => items.map(apiDocumentToArchive),
    staleTime: STALE_TIMES.documentsSettled,
    refetchInterval: (query) => {
      const data = query.state.data;
      const hasProcessing = Array.isArray(data)
        ? data.some((doc) => {
            const current = doc.versions.find((v) => v.is_current) ?? doc.versions[0];
            const status = (current?.status || "").toLowerCase();
            return Boolean(status && status !== "indexed" && !status.startsWith("failed"));
          })
        : false;
      return hasProcessing ? CACHE_POLICY.documentsPollMs : false;
    },
    refetchIntervalInBackground: false,
  });

  const documents = useMemo(() => documentsQuery.data ?? [], [documentsQuery.data]);

  // Dynamically group all accessible documents into cabinets and shelf tiers
  const cabinets = useMemo<LocatorCabinet[]>(() => {
    const cabMap = new Map<
      string,
      {
        label: string;
        isUnassigned: boolean;
        docs: ArchiveDocument[];
        shelfMap: Map<string, { label: string; isUnspecified: boolean; docs: ArchiveDocument[] }>;
      }
    >();

    for (const doc of documents) {
      const rawCabinet = doc.cabinet.trim();
      const cabKey = rawCabinet || UNASSIGNED_CABINET_KEY;
      const cabLabel = rawCabinet || "Unassigned Location";

      let cabEntry = cabMap.get(cabKey);
      if (!cabEntry) {
        cabEntry = {
          label: cabLabel,
          isUnassigned: !rawCabinet,
          docs: [],
          shelfMap: new Map(),
        };
        cabMap.set(cabKey, cabEntry);
      }
      cabEntry.docs.push(doc);

      const rawShelf = doc.shelf.trim();
      const shelfKey = rawShelf || UNSPECIFIED_SHELF_KEY;
      const shelfLabel = rawShelf || "Unspecified Shelf";

      let shelfEntry = cabEntry.shelfMap.get(shelfKey);
      if (!shelfEntry) {
        shelfEntry = {
          label: shelfLabel,
          isUnspecified: !rawShelf,
          docs: [],
        };
        cabEntry.shelfMap.set(shelfKey, shelfEntry);
      }
      shelfEntry.docs.push(doc);
    }

    const result: LocatorCabinet[] = [];

    for (const [key, entry] of cabMap.entries()) {
      const shelves: LocatorShelfTier[] = Array.from(entry.shelfMap.entries())
        .map(([sKey, sEntry]) => {
          const binders = Array.from(
            new Set(sEntry.docs.map((d) => d.folder.trim()).filter(Boolean))
          ).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

          const sortedDocs = [...sEntry.docs].sort((a, b) => {
            const folderCmp = (a.folder || "").localeCompare(b.folder || "", undefined, {
              numeric: true,
            });
            if (folderCmp !== 0) return folderCmp;
            return a.title.localeCompare(b.title);
          });

          return {
            key: sKey,
            label: sEntry.label,
            tierNumber: sEntry.isUnspecified ? null : parseShelfNumber(sEntry.label),
            isUnspecified: sEntry.isUnspecified,
            documentCount: sortedDocs.length,
            binders,
            documents: sortedDocs,
          };
        })
        .sort((a, b) => {
          if (a.isUnspecified !== b.isUnspecified) return a.isUnspecified ? 1 : -1;
          if (a.tierNumber !== null && b.tierNumber !== null && a.tierNumber !== b.tierNumber) {
            return b.tierNumber - a.tierNumber; // Top shelf first (physical elevation)
          }
          if (a.tierNumber !== null && b.tierNumber === null) return -1;
          if (a.tierNumber === null && b.tierNumber !== null) return 1;
          return a.label.localeCompare(b.label, undefined, { numeric: true });
        });

      const restrictedCount = entry.docs.filter(isRestrictedClearance).length;

      result.push({
        key,
        label: entry.label,
        isUnassigned: entry.isUnassigned,
        documentCount: entry.docs.length,
        shelvesCount: shelves.length,
        primaryCategory: getPrimaryCategory(entry.docs),
        restrictedCount,
        shelves,
      });
    }

    return result.sort((a, b) => {
      if (a.isUnassigned !== b.isUnassigned) return a.isUnassigned ? 1 : -1;
      return a.label.localeCompare(b.label, undefined, { numeric: true });
    });
  }, [documents]);

  // Existing named cabinet labels (excluding Unassigned) for MoveLocationDialog
  const availableCabinetNames = useMemo(
    () => cabinets.filter((c) => !c.isUnassigned).map((c) => c.label),
    [cabinets]
  );

  // Derive active cabinet & shelf safely during render
  const activeCabinet = useMemo<LocatorCabinet | null>(() => {
    if (cabinets.length === 0) return null;
    return cabinets.find((c) => c.key === selectedCabinetKey) ?? cabinets[0];
  }, [cabinets, selectedCabinetKey]);

  const activeShelf = useMemo<LocatorShelfTier | null>(() => {
    if (!activeCabinet || activeCabinet.shelves.length === 0) return null;
    return (
      activeCabinet.shelves.find((s) => s.key === selectedShelfKey) ?? activeCabinet.shelves[0]
    );
  }, [activeCabinet, selectedShelfKey]);

  // Multi-match search results for submitted query
  const searchMatches = useMemo<LocatorSearchMatch[]>(() => {
    const q = submittedQuery.trim().toLowerCase();
    if (!q) return [];

    const matches: LocatorSearchMatch[] = [];
    for (const cab of cabinets) {
      for (const shelf of cab.shelves) {
        for (const doc of shelf.documents) {
          const haystack = [
            doc.title,
            doc.orderNo,
            doc.shelfLocation,
            doc.category,
            doc.fileName ?? "",
            doc.uploadedBy.name,
            doc.uploadedBy.office ?? "",
            `#${doc.id}`,
          ]
            .join(" ")
            .toLowerCase();

          if (haystack.includes(q)) {
            matches.push({
              document: doc,
              cabinetKey: cab.key,
              cabinetLabel: cab.label,
              shelfKey: shelf.key,
              shelfLabel: shelf.label,
            });
          }
        }
      }
    }
    return matches;
  }, [cabinets, submittedQuery]);

  const selectCabinet = useCallback((cabinetKey: string) => {
    setSelectedCabinetKey(cabinetKey);
    setSelectedShelfKey("");
    setHighlightedDocId(null);
  }, []);

  const selectShelf = useCallback((shelfKey: string) => {
    setSelectedShelfKey(shelfKey);
    setHighlightedDocId(null);
  }, []);

  const jumpToMatch = useCallback((match: LocatorSearchMatch) => {
    setSelectedCabinetKey(match.cabinetKey);
    setSelectedShelfKey(match.shelfKey);
    setHighlightedDocId(match.document.id);
  }, []);

  const locateDocuments = useCallback(
    (rawQuery: string) => {
      const trimmed = rawQuery.trim();
      setSubmittedQuery(trimmed);
      if (!trimmed) {
        setHighlightedDocId(null);
        return { count: 0, firstMatch: null as LocatorSearchMatch | null };
      }

      const q = trimmed.toLowerCase();
      let firstMatch: LocatorSearchMatch | null = null;
      let count = 0;

      for (const cab of cabinets) {
        for (const shelf of cab.shelves) {
          for (const doc of shelf.documents) {
            const haystack = [
              doc.title,
              doc.orderNo,
              doc.shelfLocation,
              doc.category,
              doc.fileName ?? "",
              doc.uploadedBy.name,
              doc.uploadedBy.office ?? "",
              `#${doc.id}`,
            ]
              .join(" ")
              .toLowerCase();

            if (haystack.includes(q)) {
              count += 1;
              if (!firstMatch) {
                firstMatch = {
                  document: doc,
                  cabinetKey: cab.key,
                  cabinetLabel: cab.label,
                  shelfKey: shelf.key,
                  shelfLabel: shelf.label,
                };
              }
            }
          }
        }
      }

      if (firstMatch) {
        setSelectedCabinetKey(firstMatch.cabinetKey);
        setSelectedShelfKey(firstMatch.shelfKey);
        setHighlightedDocId(firstMatch.document.id);
      } else {
        setHighlightedDocId(null);
      }

      return { count, firstMatch };
    },
    [cabinets]
  );

  const clearSearch = useCallback(() => {
    setSearchQuery("");
    setSubmittedQuery("");
    setHighlightedDocId(null);
  }, []);

  const relocateDocument = useCallback(
    async (
      doc: ArchiveDocument,
      nextLocation: { cabinet: string; shelf: string; folder: string }
    ): Promise<RelocateResult> => {
      if (typeof doc.id !== "number") {
        return { ok: false, error: "This document cannot be relocated yet." };
      }
      const formatted = [nextLocation.cabinet, nextLocation.shelf, nextLocation.folder]
        .map((part) => part.trim())
        .filter(Boolean)
        .join(" • ");

      setIsRelocating(true);
      try {
        await updateDocument(doc.id, { physical_shelf_location: formatted });
        await queryClient.invalidateQueries({ queryKey: queryKeys.documents.all });
        const nextCabKey = nextLocation.cabinet.trim() || UNASSIGNED_CABINET_KEY;
        const nextShelfKey = nextLocation.shelf.trim() || UNSPECIFIED_SHELF_KEY;
        setSelectedCabinetKey(nextCabKey);
        setSelectedShelfKey(nextShelfKey);
        setHighlightedDocId(doc.id);
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: formatLocatorError(err, "Could not update physical shelf location."),
        };
      } finally {
        setIsRelocating(false);
      }
    },
    [queryClient]
  );

  const totalAssignedCount = useMemo(
    () => documents.filter((d) => Boolean(d.cabinet.trim())).length,
    [documents]
  );

  const totalUnassignedCount = documents.length - totalAssignedCount;

  return {
    documents,
    totalDocumentsCount: documents.length,
    totalAssignedCount,
    totalUnassignedCount,
    cabinets,
    availableCabinetNames,
    activeCabinet,
    activeShelf,
    isLoading: documentsQuery.isPending,
    isFetching: documentsQuery.isFetching,
    error: documentsQuery.error
      ? formatLocatorError(documentsQuery.error, "Failed to load physical document coordinates.")
      : null,
    refresh: () => documentsQuery.refetch(),
    searchQuery,
    setSearchQuery,
    submittedQuery,
    searchMatches,
    highlightedDocId,
    selectCabinet,
    selectShelf,
    locateDocuments,
    jumpToMatch,
    clearSearch,
    relocateDocument,
    isRelocating,
  };
}
