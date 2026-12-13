"use client";

import React from "react";
import Box from "@mui/material/Box";
import Stack from "@mui/material/Stack";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import IconButton from "@mui/material/IconButton";
import Divider from "@mui/material/Divider";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import Tooltip from "@mui/material/Tooltip";
import { alpha, Theme } from "@mui/material/styles";

// Icons
import GridViewRoundedIcon from "@mui/icons-material/GridViewRounded";
import ViewListRoundedIcon from "@mui/icons-material/ViewListRounded";
import MapOutlinedIcon from "@mui/icons-material/MapOutlined";
import InfoOutlinedIcon from "@mui/icons-material/InfoOutlined";
import InfoRoundedIcon from "@mui/icons-material/InfoRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import DeleteSweepRoundedIcon from "@mui/icons-material/DeleteSweepRounded";
import RestoreFromTrashRoundedIcon from "@mui/icons-material/RestoreFromTrashRounded";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import MenuRoundedIcon from "@mui/icons-material/MenuRounded";
import MenuOpenRoundedIcon from "@mui/icons-material/MenuOpenRounded";

import DocumentsBreadcrumbs from "./DocumentsBreadcrumbs";
import { IntelligenceTab } from "./DocumentIntelligencePane";
import { ArchiveDocument } from "./types";

type ViewMode = "grid" | "list" | "cabinet";

export interface DocumentsHeaderBarProps {
  breadcrumbTrail: { id: string | null; name: string }[];
  currentFolderId: string | null;
  onNavigateFolder: (folderId: string | null) => void;
  onNavigateBack: () => void;
  folderCount: number;
  fileCount: number;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  isIntelligenceOpen: boolean;
  intelligenceTab: IntelligenceTab;
  onToggleInspector: () => void;
  selectedDoc: ArchiveDocument | null;
  onAskAi: (doc?: ArchiveDocument | null) => void;
  isDeletedMode: boolean;
  totalDeletedCount: number;
  onToggleDeletedMode: () => void;
  onOpenUpload: () => void;
  isSidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  onMoveDocumentToFolder?: (docId: string, targetFolderId: string | null) => void;
}

const CONTROL_HEIGHT = 34;

// Square, outlined icon button that shows an "active" state (sidebar, inspector, Mayumi)
const toggleIconSx = (active: boolean) => ({
  width: CONTROL_HEIGHT,
  height: CONTROL_HEIGHT,
  borderRadius: 1.5,
  border: "1px solid",
  borderColor: active ? "primary.main" : "divider",
  color: active ? "primary.main" : "text.secondary",
  bgcolor: active ? "action.selected" : "background.paper",
  "&:hover": { borderColor: "primary.main", bgcolor: "action.hover" },
});

export default function DocumentsHeaderBar({
  breadcrumbTrail,
  currentFolderId,
  onNavigateFolder,
  onNavigateBack,
  folderCount,
  fileCount,
  viewMode,
  onViewModeChange,
  isIntelligenceOpen,
  intelligenceTab,
  onToggleInspector,
  selectedDoc,
  onAskAi,
  isDeletedMode,
  totalDeletedCount,
  onToggleDeletedMode,
  onOpenUpload,
  isSidebarOpen = false,
  onToggleSidebar,
  onMoveDocumentToFolder,
}: DocumentsHeaderBarProps) {
  const isInspectorActive = isIntelligenceOpen && intelligenceTab === "dossier";
  const isMayumiActive = isIntelligenceOpen && intelligenceTab === "mayumi";

  return (
    // Vault mode is shown here (tinted header + chip) instead of in a separate banner row
    <Box
      sx={(theme: Theme) => ({
        display: "flex",
        justifyContent: "space-between",
        alignItems: "center",
        py: 1,
        px: isDeletedMode ? 1.5 : 0,
        borderBottom: "1px solid",
        borderColor: isDeletedMode ? alpha(theme.palette.warning.main, 0.5) : "divider",
        bgcolor: isDeletedMode ? alpha(theme.palette.warning.main, 0.08) : "transparent",
        borderRadius: isDeletedMode ? "8px 8px 0 0" : 0,
        flexWrap: "wrap",
        gap: 1.5,
        flexShrink: 0,
      })}
    >
      {/* Left: sidebar toggle, breadcrumbs, vault indicator */}
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, flexWrap: "wrap", minWidth: 0 }}>
        {onToggleSidebar && (
          <Tooltip title={isSidebarOpen ? "Collapse file directory" : "Expand file directory"}>
            <IconButton
              size="small"
              onClick={onToggleSidebar}
              aria-label={isSidebarOpen ? "Collapse file directory" : "Expand file directory"}
              sx={toggleIconSx(isSidebarOpen)}
            >
              {isSidebarOpen ? <MenuOpenRoundedIcon fontSize="small" /> : <MenuRoundedIcon fontSize="small" />}
            </IconButton>
          </Tooltip>
        )}

        <DocumentsBreadcrumbs
          breadcrumbTrail={breadcrumbTrail}
          currentFolderId={currentFolderId}
          onNavigate={onNavigateFolder}
          onBack={onNavigateBack}
          folderCount={folderCount}
          fileCount={fileCount}
          isDeletedMode={isDeletedMode}
          onMoveDocumentToFolder={onMoveDocumentToFolder}
        />

        {isDeletedMode && (
          <Chip
            icon={<DeleteSweepRoundedIcon />}
            label={`Retention Vault · ${totalDeletedCount} ${totalDeletedCount === 1 ? "item" : "items"}`}
            color="warning"
            size="small"
            variant="outlined"
            sx={{ fontWeight: 700 }}
          />
        )}
      </Box>

      {/* Right: view switcher, selection actions, vault toggle, upload */}
      <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexShrink: 0 }}>
        <ToggleButtonGroup
          value={viewMode}
          exclusive
          onChange={(_, newMode: ViewMode | null) => newMode && onViewModeChange(newMode)}
          size="small"
          aria-label="View mode selection"
          sx={{
            "& .MuiToggleButton-root": {
              borderRadius: 1.5,
              py: 0.5,
              px: 1,
              height: CONTROL_HEIGHT,
              minWidth: 36,
            },
          }}
        >
          <Tooltip title="Grid layout">
            <ToggleButton value="grid" aria-label="Grid layout">
              <GridViewRoundedIcon sx={{ fontSize: 18 }} />
            </ToggleButton>
          </Tooltip>
          <Tooltip title="List view table">
            <ToggleButton value="list" aria-label="List view table">
              <ViewListRoundedIcon sx={{ fontSize: 18 }} />
            </ToggleButton>
          </Tooltip>
          <Tooltip title="Physical cabinet view">
            <ToggleButton value="cabinet" aria-label="Physical cabinet view">
              <MapOutlinedIcon sx={{ fontSize: 18 }} />
            </ToggleButton>
          </Tooltip>
        </ToggleButtonGroup>

        <Divider orientation="vertical" flexItem sx={{ height: 20, my: "auto" }} />

        {/* Document inspector & Mayumi AI actions */}
        <Tooltip title={isInspectorActive ? "Hide details inspector" : "Show details inspector"}>
          <IconButton
            size="small"
            onClick={onToggleInspector}
            aria-label="Toggle details inspector"
            aria-pressed={isInspectorActive}
            sx={toggleIconSx(isInspectorActive)}
          >
            {isInspectorActive ? (
              <InfoRoundedIcon sx={{ fontSize: 19 }} />
            ) : (
              <InfoOutlinedIcon sx={{ fontSize: 19 }} />
            )}
          </IconButton>
        </Tooltip>

        <Tooltip
          title={
            selectedDoc
              ? `Ask Mayumi about "${selectedDoc.title}"`
              : "Ask Mayumi about the archive"
          }
        >
          <Button
            size="small"
            variant={isMayumiActive ? "contained" : "outlined"}
            color={isMayumiActive ? "primary" : "inherit"}
            onClick={() => onAskAi(selectedDoc)}
            aria-label={
              selectedDoc
                ? `Ask Mayumi about ${selectedDoc.title}`
                : "Ask Mayumi about the archive"
            }
            aria-pressed={isMayumiActive}
            startIcon={<AutoAwesomeRoundedIcon sx={{ fontSize: 16 }} />}
            sx={{
              height: CONTROL_HEIGHT,
              minWidth: CONTROL_HEIGHT,
              px: { xs: 1, md: 1.25 },
              borderRadius: 1.5,
              fontSize: "0.78rem",
              fontWeight: 700,
              boxShadow: "none",
              "& .MuiButton-startIcon": {
                mr: { xs: 0, md: 0.75 },
                ml: 0,
              },
              ...(!isMayumiActive && {
                borderColor: "divider",
                color: "text.secondary",
                bgcolor: "background.paper",
                "&:hover": { borderColor: "primary.main", color: "primary.main", bgcolor: "action.hover" },
              }),
            }}
          >
            <Box component="span" sx={{ display: { xs: "none", md: "inline" } }}>
              Ask Mayumi
            </Box>
          </Button>
        </Tooltip>

        <Divider orientation="vertical" flexItem sx={{ height: 20, my: "auto" }} />

        <Tooltip title={isDeletedMode ? "Back to active records" : "Show deleted records"}>
          <Button
            variant={isDeletedMode ? "contained" : "outlined"}
            color={isDeletedMode ? "warning" : "inherit"}
            size="small"
            startIcon={
              isDeletedMode ? (
                <RestoreFromTrashRoundedIcon sx={{ fontSize: 17 }} />
              ) : (
                <DeleteOutlineRoundedIcon sx={{ fontSize: 17 }} />
              )
            }
            onClick={onToggleDeletedMode}
            aria-pressed={isDeletedMode}
            sx={{
              borderRadius: 1.5,
              textTransform: "none",
              fontWeight: 700,
              fontSize: "0.8rem",
              px: 1.5,
              height: CONTROL_HEIGHT,
              boxShadow: "none",
              ...(!isDeletedMode && {
                borderColor: "divider",
                color: "text.secondary",
                "&:hover": { borderColor: "warning.main", color: "warning.dark" },
              }),
            }}
          >
            {isDeletedMode ? "Exit vault" : `Deleted (${totalDeletedCount})`}
          </Button>
        </Tooltip>

        {!isDeletedMode && (
          <Button
            variant="contained"
            color="primary"
            size="small"
            startIcon={<CloudUploadOutlinedIcon sx={{ fontSize: 18 }} />}
            onClick={onOpenUpload}
            sx={{
              borderRadius: 1.5,
              textTransform: "none",
              fontWeight: 700,
              boxShadow: "none",
              px: 2,
              height: CONTROL_HEIGHT,
            }}
          >
            Upload
          </Button>
        )}
      </Stack>
    </Box>
  );
}
