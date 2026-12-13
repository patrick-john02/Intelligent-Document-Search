"use client";

import React from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import InsertDriveFileRoundedIcon from "@mui/icons-material/InsertDriveFileRounded";
import CreateNewFolderOutlinedIcon from "@mui/icons-material/CreateNewFolderOutlined";

import { ArchiveDocument, ArchiveFolder } from "./types";
import CabinetMapView from "./CabinetMapView";
import FolderGrid from "./FolderGrid";
import DocumentCard from "./DocumentCard";
import DocumentListView from "./DocumentListView";
import DocumentsEmptyFolderState from "./DocumentsEmptyFolderState";

export interface DocumentsExplorerViewProps {
  viewMode: "grid" | "list" | "cabinet";
  filteredDocuments: ArchiveDocument[];
  currentSubfolders: ArchiveFolder[];
  currentFiles: ArchiveDocument[];
  selectedDoc: ArchiveDocument | null;
  isDeletedMode: boolean;
  isLoading?: boolean;
  mutatingDocIds?: Set<string | number>;
  onOpenFolder: (folderId: string) => void;
  onFolderContextMenu: (event: React.MouseEvent<HTMLElement>, folder: ArchiveFolder) => void;
  getFolderItemCount: (folderId: string) => number;
  onNewSubfolder: () => void;
  onSelectDoc: (doc: ArchiveDocument | null) => void;
  onOpenDossier?: (doc: ArchiveDocument) => void;
  onOpenPreview: (doc: ArchiveDocument) => void;
  onDocContextMenu: (event: React.MouseEvent<HTMLElement>, doc: ArchiveDocument) => void;
  onAskMayumi: (doc: ArchiveDocument) => void;
  onOpenUpload: () => void;
  onMoveDocumentToFolder?: (docId: string, targetFolderId: string | null) => void;
}

export default function DocumentsExplorerView({
  viewMode,
  filteredDocuments,
  currentSubfolders,
  currentFiles,
  selectedDoc,
  isDeletedMode,
  isLoading = false,
  mutatingDocIds,
  onOpenFolder,
  onFolderContextMenu,
  getFolderItemCount,
  onNewSubfolder,
  onSelectDoc,
  onOpenPreview,
  onDocContextMenu,
  onAskMayumi,
  onOpenUpload,
  onMoveDocumentToFolder,
}: DocumentsExplorerViewProps) {
  if (isLoading && currentFiles.length === 0) {
    return (
      <Box sx={{ flex: 1, minHeight: 0, overflowY: "auto", pr: 0.75, pb: 4 }}>
        {viewMode === "list" ? (
          <Paper variant="outlined" sx={{ borderRadius: 2, p: 2 }}>
            <Stack spacing={1.5}>
              {Array.from({ length: 6 }).map((_, idx) => (
                <Skeleton key={idx} variant="rounded" height={42} />
              ))}
            </Stack>
          </Paper>
        ) : (
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: {
                xs: "repeat(1, 1fr)",
                sm: "repeat(2, 1fr)",
                md: "repeat(auto-fill, minmax(280px, 1fr))",
              },
              gap: 2,
            }}
          >
            {Array.from({ length: 6 }).map((_, idx) => (
              <Paper key={idx} variant="outlined" sx={{ p: 2, borderRadius: 2, minHeight: 168 }}>
                <Stack spacing={1.25}>
                  <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
                    <Skeleton variant="rounded" width={36} height={36} />
                    <Box sx={{ flex: 1 }}>
                      <Skeleton variant="text" width="80%" height={20} />
                      <Skeleton variant="text" width="45%" height={16} />
                    </Box>
                  </Stack>
                  <Skeleton variant="rounded" width={90} height={20} />
                  <Skeleton variant="text" width="60%" height={16} />
                </Stack>
              </Paper>
            ))}
          </Box>
        )}
      </Box>
    );
  }

  if (viewMode === "cabinet") {
    return (
      <CabinetMapView
        documents={filteredDocuments}
        selectedDocId={selectedDoc?.id}
        onSelectDoc={(doc) => {
          onSelectDoc(doc);
        }}
      />
    );
  }

  return (
    <Box
      onClick={() => onSelectDoc(null)}
      sx={{
        flex: 1,
        minHeight: 0,
        overflowY: "auto",
        pr: 0.75,
        pb: 4,
      }}
    >
      <FolderGrid
        folders={currentSubfolders}
        onOpenFolder={onOpenFolder}
        onFolderContextMenu={onFolderContextMenu}
        getFolderItemCount={getFolderItemCount}
        onNewSubfolder={onNewSubfolder}
        isDeletedMode={isDeletedMode}
        onDropDocument={onMoveDocumentToFolder}
      />

      {currentFiles.length > 0 && (
        <Box>
          <Box sx={{ display: "flex", alignItems: "center", justifyContent: "space-between", mb: 1.5, flexWrap: "wrap", gap: 1 }}>
            <Typography
              variant="subtitle2"
              sx={{
                fontWeight: 700,
                color: "text.secondary",
                fontSize: "0.82rem",
                textTransform: "uppercase",
                letterSpacing: "0.04em",
                display: "flex",
                alignItems: "center",
                gap: 0.75,
              }}
            >
              <InsertDriveFileRoundedIcon sx={{ fontSize: 16, color: "text.secondary" }} />
              Files ({currentFiles.length})
            </Typography>

            <Stack direction="row" spacing={1.5} sx={{ alignItems: "center" }}>
              {currentSubfolders.length === 0 && !isDeletedMode && (
                <Button
                  size="small"
                  onClick={(e) => {
                    e.stopPropagation();
                    onNewSubfolder();
                  }}
                  startIcon={<CreateNewFolderOutlinedIcon sx={{ fontSize: 15 }} />}
                  sx={{ fontSize: "0.75rem", fontWeight: 600, color: "primary.main" }}
                >
                  New Subfolder
                </Button>
              )}
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                Tip: Double-click any document to open preview
              </Typography>
            </Stack>
          </Box>

          {viewMode === "grid" ? (
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: {
                  xs: "repeat(1, 1fr)",
                  sm: "repeat(2, 1fr)",
                  md: "repeat(auto-fill, minmax(280px, 1fr))",
                },
                gap: 2,
              }}
            >
              {currentFiles.map((doc) => (
                <DocumentCard
                  key={doc.id}
                  document={doc}
                  isSelected={selectedDoc?.id === doc.id}
                  isMutating={Boolean(mutatingDocIds?.has(doc.id))}
                  canDrag={!isDeletedMode}
                  onSelect={() => onSelectDoc(doc)}
                  onDoubleClick={() => {
                    onSelectDoc(doc);
                    onOpenPreview(doc);
                  }}
                  onContextMenu={onDocContextMenu}
                />
              ))}
            </Box>
          ) : (
            <DocumentListView
              documents={currentFiles}
              selectedDocId={selectedDoc?.id}
              mutatingDocIds={mutatingDocIds}
              canDrag={!isDeletedMode}
              onSelect={onSelectDoc}
              onDoubleClick={(doc) => {
                onSelectDoc(doc);
                onOpenPreview(doc);
              }}
              onAskAi={onAskMayumi}
              onContextMenu={onDocContextMenu}
            />
          )}
        </Box>
      )}

      {currentSubfolders.length === 0 && currentFiles.length === 0 && (
        <DocumentsEmptyFolderState
          isDeletedMode={isDeletedMode}
          onOpenCreateFolder={onNewSubfolder}
          onOpenUpload={onOpenUpload}
        />
      )}
    </Box>
  );
}
