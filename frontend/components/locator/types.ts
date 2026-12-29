import type { ArchiveDocument } from "@/components/documents/types";

export const UNASSIGNED_CABINET_KEY = "__UNASSIGNED_CABINET__";
export const UNSPECIFIED_SHELF_KEY = "__UNSPECIFIED_SHELF__";

export interface LocatorShelfTier {
  key: string;
  label: string;
  tierNumber: number | null;
  isUnspecified: boolean;
  documentCount: number;
  binders: string[];
  documents: ArchiveDocument[];
}

export interface LocatorCabinet {
  key: string;
  label: string;
  isUnassigned: boolean;
  documentCount: number;
  shelvesCount: number;
  primaryCategory: string;
  restrictedCount: number;
  shelves: LocatorShelfTier[];
}

export interface LocatorSearchMatch {
  document: ArchiveDocument;
  cabinetKey: string;
  cabinetLabel: string;
  shelfKey: string;
  shelfLabel: string;
}
