"use client";

import React, { useEffect, useRef, useState } from "react";
import Box from "@mui/material/Box";
import CssBaseline from "@mui/material/CssBaseline";
import Snackbar from "@mui/material/Snackbar";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import LinearProgress from "@mui/material/LinearProgress";
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import { alpha } from "@mui/material/styles";
import { downloadDocumentVersion, getDocument, saveBlob } from "@/lib/documentsApi";
import { apiDocumentToArchive } from "@/components/documents/documentMapper";

// Layout & Context
import SideMenu from "@/components/SideMenu";
import DashboardNavbar from "@/components/DashboardNavbar";
import AppTheme from "@/shared-theme/AppTheme";
import { useAuth } from "@/context/AuthContext";
import { getDefaultRole } from "@/components/dashboard/types";

// Types
import { ArchiveDocument } from "@/components/documents/types";

// Modular Document Page Components
import DocumentsHeaderBar from "@/components/documents/DocumentsHeaderBar";
import DocumentsToolbar from "@/components/documents/DocumentsToolbar";
import FileExplorerSidebar from "@/components/documents/FileExplorerSidebar";
import DocumentsExplorerView from "@/components/documents/DocumentsExplorerView";
import DocumentIntelligencePane, { IntelligenceTab } from "@/components/documents/DocumentIntelligencePane";
import UploadDocumentDialog from "@/components/documents/UploadDocumentDialog";
import ArchivingAgentModal from "@/components/documents/ArchivingAgentModal";
import DocumentUploadActivityPanel from "@/components/documents/DocumentUploadActivityPanel";
import { DeleteDocumentDialog } from "@/components/documents/DocumentActionDialogs";
import { DocumentContextMenu } from "@/components/documents/DocumentsContextMenus";
import DocumentPreviewModal from "@/components/documents/preview/DocumentPreviewModal";

// Custom Hooks
import { useDocumentsManager } from "@/components/documents/useDocumentsManager";
import { useArchivingTask } from "@/components/documents/useArchivingTask";

export default function DocumentArchivePage(props: { disableCustomTheme?: boolean }) {
  const { user } = useAuth();
  const effectiveRole = getDefaultRole(user);

  const {
    documents,
    isLoadingDocuments,
    documentsError,
    vaultError,
    activeViewError,
    mutatingDocIds,
    refreshDocuments,
    visibleDocuments,
    categories,
    availableCabinets,
    breadcrumbTrail,
    selectedDoc,
    setSelectedDoc,
    viewMode,
    setViewMode,
    searchQuery,
    setSearchQuery,
    selectedCategory,
    setSelectedCategory,
    selectedCabinet,
    setSelectedCabinet,
    selectedFileType,
    setSelectedFileType,
    selectedClearance,
    setSelectedClearance,
    sortBy,
    setSortBy,
    fromDate,
    setFromDate,
    toDate,
    setToDate,
    isDeletedMode,
    setIsDeletedMode,
    totalDeletedCount,
    clearanceCounts,
    filteredDocuments,
    isFilterActive,
    activeFilterCount,
    notice,
    notify,
    dismissNotice,
    navigateToRoot,
    handleRestoreDocument,
    handleDeleteDocument,
    handleResetFilters,
    handleArchivingComplete,
  } = useDocumentsManager();

  // Layout Panels & Modal States
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [isUploadOpen, setIsUploadOpen] = useState<boolean>(false);
  const [droppedFiles, setDroppedFiles] = useState<File[]>([]);
  const [isWorkspaceDragOver, setIsWorkspaceDragOver] = useState<boolean>(false);
  const [isIntelligenceOpen, setIsIntelligenceOpen] = useState<boolean>(false);
  const [intelligenceTab, setIntelligenceTab] = useState<IntelligenceTab>("dossier");
  const [previewDoc, setPreviewDoc] = useState<ArchiveDocument | null>(null);

  // Dialog & Context Menu States
  const [deleteDocTarget, setDeleteDocTarget] = useState<ArchiveDocument | null>(null);
  const [deleteDocError, setDeleteDocError] = useState<string | null>(null);
  const [menuAnchorEl, setMenuAnchorEl] = useState<null | HTMLElement>(null);
  const [menuDoc, setMenuDoc] = useState<ArchiveDocument | null>(null);

  // Abort controllers for stale detail fetches
  const previewAbortRef = useRef<AbortController | null>(null);
  const dossierAbortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    return () => {
      previewAbortRef.current?.abort();
      dossierAbortRef.current?.abort();
    };
  }, []);

  // Backend enforces authoritative owner / documents:write authorization (ADR-DOC-10);
  // on the client, only disallow optimistic unsaved entries.
  const canDeleteDocument = (doc: ArchiveDocument | null): boolean =>
    Boolean(doc && typeof doc.id === "number");

  const handleRequestDeleteDocument = (doc: ArchiveDocument) => {
    setDeleteDocError(null);
    setDeleteDocTarget(doc);
  };

  const handleConfirmDeleteDocument = async (doc: ArchiveDocument) => {
    setDeleteDocError(null);
    const result = await handleDeleteDocument(doc, { suppressErrorToast: true });
    if (result.ok) {
      setDeleteDocTarget(null);
      setPreviewDoc((curr) => (curr?.id === doc.id ? null : curr));
    } else if (result.error) {
      setDeleteDocError(result.error);
    }
  };

  const handleDownloadDocument = async (doc: ArchiveDocument) => {
    if (!doc.currentVersionId) {
      notify("This document has no uploaded file to download.", "info");
      return;
    }
    try {
      const blob = await downloadDocumentVersion(doc.currentVersionId);
      saveBlob(blob, doc.fileName || `document-${doc.id}`);
    } catch (err) {
      notify(`Download failed: ${err instanceof Error ? err.message : "Unexpected error"}`, "error");
    }
  };

  useEffect(() => {
    const hasOpenOverlay = Boolean(
      previewDoc || isUploadOpen || deleteDocTarget || menuAnchorEl
    );
    if (!selectedDoc || hasOpenOverlay) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedDoc(null);
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [selectedDoc, setSelectedDoc, previewDoc, isUploadOpen, deleteDocTarget, menuAnchorEl]);

  const handleOpenDocContextMenu = (event: React.MouseEvent<HTMLElement>, doc: ArchiveDocument) => {
    event.stopPropagation();
    setMenuAnchorEl(event.currentTarget);
    setMenuDoc(doc);
  };

  const handleCopyText = async (text: string, label: string) => {
    setMenuAnchorEl(null);
    if (!navigator.clipboard) {
      notify("Clipboard is not available in this browser", "error");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      notify(`Copied ${label} to clipboard`);
    } catch {
      notify(`Could not copy ${label}`, "error");
    }
  };

  const stageDroppedFiles = (files: File[]) => {
    const fileKey = (f: File) => `${f.name}:${f.size}:${f.lastModified}`;
    setDroppedFiles((prev) => {
      const base = isUploadOpen ? prev : [];
      const seen = new Set(base.map(fileKey));
      return [...base, ...files.filter((f) => !seen.has(fileKey(f)))];
    });
    setIsUploadOpen(true);
  };

  const handleToggleInspector = () => {
    if (!isIntelligenceOpen) {
      setIsIntelligenceOpen(true);
      setIntelligenceTab("dossier");
    } else if (intelligenceTab === "dossier") {
      setIsIntelligenceOpen(false);
    } else {
      setIntelligenceTab("dossier");
    }
  };

  const handleOpenMayumi = (doc?: ArchiveDocument | null) => {
    if (doc) setSelectedDoc(doc);
    setIsIntelligenceOpen(true);
    setIntelligenceTab("mayumi");
  };

  // Open viewer immediately with list data, then refresh from GET /api/documents/{id}
  const openPreview = (doc: ArchiveDocument) => {
    previewAbortRef.current?.abort();
    setPreviewDoc(doc);
    if (typeof doc.id !== "number") return;
    const controller = new AbortController();
    previewAbortRef.current = controller;
    getDocument(doc.id, controller.signal)
      .then((fresh) => {
        if (controller.signal.aborted) return;
        const mapped = apiDocumentToArchive(fresh);
        setPreviewDoc((current) => (current && current.id === doc.id ? mapped : current));
      })
      .catch(() => {
        /* keep list data if detail refresh is cancelled or fails */
      });
  };

  const handleOpenDossier = (doc?: ArchiveDocument | null) => {
    if (!doc) return;
    dossierAbortRef.current?.abort();
    setSelectedDoc(doc);
    setIsIntelligenceOpen(true);
    setIntelligenceTab("dossier");
    if (typeof doc.id !== "number") return;
    const controller = new AbortController();
    dossierAbortRef.current = controller;
    getDocument(doc.id, controller.signal)
      .then((fresh) => {
        if (controller.signal.aborted) return;
        const mapped = apiDocumentToArchive(fresh);
        setSelectedDoc(mapped);
      })
      .catch(() => {});
  };

  // Background Archiving Agent Hook
  const {
    isActive: isAgentActive,
    isMinimized: isAgentMinimized,
    progress: agentProgress,
    stepIndex: agentStepIndex,
    currentStep: agentCurrentStep,
    steps: agentSteps,
    queuedFiles: agentQueuedFiles,
    isFinished: isAgentFinished,
    isReviewing: isAgentReviewing,
    startArchiving,
    retryFile,
    minimize: minimizeAgent,
    maximize: maximizeAgent,
    dismiss: dismissAgent,
  } = useArchivingTask(
    (newDocs) => {
      handleArchivingComplete(newDocs);
      if (newDocs.length > 0) {
        setIsIntelligenceOpen(true);
        setIntelligenceTab("dossier");
      }
    },
    (message) => notify(message, "error")
  );

  const activeScopeLabel =
    selectedCategory !== "All"
      ? selectedCategory
      : selectedCabinet !== "All"
      ? selectedCabinet === "__UNASSIGNED__"
        ? "Unassigned Location"
        : selectedCabinet
      : isDeletedMode
      ? "Retention Vault"
      : "All Documents";

  return (
    <AppTheme {...props}>
      <CssBaseline enableColorScheme />
      <Box sx={{ display: "flex", minHeight: "100dvh", width: "100%", overflowX: "hidden" }}>
        <SideMenu currentRole={effectiveRole} />

        {/* Main Document Archive Workspace */}
        <Box
          component="main"
          sx={(theme) => ({
            flexGrow: 1,
            minWidth: 0,
            minHeight: "100dvh",
            height: { xs: "auto", md: "100dvh" },
            backgroundColor: theme.vars
              ? `rgba(${theme.vars.palette.background.defaultChannel} / 1)`
              : alpha(theme.palette.background.default, 1),
            display: "flex",
            flexDirection: "column",
            overflow: { xs: "visible", md: "hidden" },
            px: { xs: 1.5, sm: 3 },
            pb: 2,
            pt: { xs: 8, md: 1.5 },
          })}
        >
          {/* Top Unified Navbar */}
          <Box sx={{ flexShrink: 0, mb: 0.5 }}>
            <DashboardNavbar currentRole={effectiveRole} />
          </Box>

          {/* Archive Header & Controls */}
          <DocumentsHeaderBar
            breadcrumbTrail={breadcrumbTrail}
            onNavigateRoot={navigateToRoot}
            fileCount={filteredDocuments.length}
            totalCount={visibleDocuments.length}
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            isIntelligenceOpen={isIntelligenceOpen}
            intelligenceTab={intelligenceTab}
            onToggleInspector={handleToggleInspector}
            selectedDoc={selectedDoc}
            onAskAi={handleOpenMayumi}
            isDeletedMode={isDeletedMode}
            totalDeletedCount={totalDeletedCount}
            onToggleDeletedMode={() => setIsDeletedMode((prev) => !prev)}
            onOpenUpload={() => setIsUploadOpen(true)}
            isSidebarOpen={isSidebarOpen}
            onToggleSidebar={() => setIsSidebarOpen((prev) => !prev)}
          />

          {/* Search & Filters Toolbar */}
          <DocumentsToolbar
            searchQuery={searchQuery}
            onSearchChange={setSearchQuery}
            selectedFileType={selectedFileType}
            onFileTypeChange={setSelectedFileType}
            selectedClearance={selectedClearance}
            onClearanceChange={setSelectedClearance}
            clearanceCounts={clearanceCounts}
            fromDate={fromDate}
            toDate={toDate}
            onFromDateChange={setFromDate}
            onToDateChange={setToDate}
            sortBy={sortBy}
            onSortChange={setSortBy}
            isFilterActive={isFilterActive}
            activeFilterCount={activeFilterCount}
            onResetFilters={handleResetFilters}
          />

          {/* 3-Pane Workspace Container */}
          <Box
            sx={{
              display: "flex",
              gap: 2,
              flex: 1,
              minHeight: 0,
              overflow: { xs: "visible", md: "hidden" },
              width: "100%",
            }}
          >
            {/* 1. Left Collapsible Archive Directory Sidebar */}
            <FileExplorerSidebar
              documents={visibleDocuments}
              categories={categories}
              selectedCategory={selectedCategory}
              selectedCabinet={selectedCabinet}
              selectedFileType={selectedFileType}
              onSelectCategory={setSelectedCategory}
              onSelectCabinet={setSelectedCabinet}
              onSelectFileType={setSelectedFileType}
              onSelectAll={navigateToRoot}
              isOpen={isSidebarOpen}
              onToggleOpen={() => setIsSidebarOpen((prev) => !prev)}
            />

            {/* 2. Center Document Workspace */}
            <Box
              onDragOver={(e) => {
                if (e.dataTransfer.types.includes("Files")) {
                  e.preventDefault();
                  setIsWorkspaceDragOver(true);
                }
              }}
              onDragLeave={(e) => {
                if (!e.currentTarget.contains(e.relatedTarget as Node)) {
                  setIsWorkspaceDragOver(false);
                }
              }}
              onDrop={(e) => {
                if (!e.dataTransfer.types.includes("Files")) return;
                e.preventDefault();
                setIsWorkspaceDragOver(false);
                if (e.dataTransfer.files.length > 0) {
                  stageDroppedFiles(Array.from(e.dataTransfer.files));
                }
              }}
              sx={{
                flex: 1,
                minWidth: 0,
                display: "flex",
                flexDirection: "column",
                height: { xs: "auto", md: "100%" },
                overflow: { xs: "visible", md: "hidden" },
                position: "relative",
              }}
            >
              {/* Workspace Drag-and-Drop Active Overlay */}
              {isWorkspaceDragOver && (
                <Box
                  sx={{
                    position: "absolute",
                    inset: 0,
                    zIndex: 200,
                    bgcolor: (theme) => alpha(theme.palette.background.paper, 0.92),
                    backdropFilter: "blur(6px)",
                    border: "2.5px dashed",
                    borderColor: "primary.main",
                    borderRadius: 2.5,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 1.5,
                    pointerEvents: "none",
                  }}
                >
                  <Box
                    sx={{
                      width: 64,
                      height: 64,
                      borderRadius: "50%",
                      bgcolor: (theme) => alpha(theme.palette.primary.main, 0.12),
                      color: "primary.main",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    <CloudUploadOutlinedIcon sx={{ fontSize: 36 }} />
                  </Box>
                  <Typography variant="h6" sx={{ fontWeight: 800 }}>
                    Drop records to stage for archiving
                  </Typography>
                  <Typography variant="body2" sx={{ color: "text.secondary" }}>
                    Files will be validated and staged in the upload dialog
                  </Typography>
                </Box>
              )}

              {isLoadingDocuments && <LinearProgress sx={{ flexShrink: 0, mb: 1 }} />}

              {!isDeletedMode && documentsError && (
                <Alert
                  severity="error"
                  sx={{ mb: 1.5, flexShrink: 0 }}
                  action={
                    <Button color="inherit" size="small" onClick={() => void refreshDocuments()}>
                      Retry
                    </Button>
                  }
                >
                  Could not load documents: {documentsError}
                </Alert>
              )}

              {isDeletedMode && vaultError && (
                <Alert
                  severity="warning"
                  sx={{ mb: 1.5, flexShrink: 0 }}
                  action={
                    <Button color="inherit" size="small" onClick={() => void refreshDocuments()}>
                      Retry
                    </Button>
                  }
                >
                  Could not load Retention Vault records: {vaultError}
                </Alert>
              )}

              <DocumentsExplorerView
                viewMode={viewMode}
                filteredDocuments={filteredDocuments}
                selectedDoc={selectedDoc}
                isDeletedMode={isDeletedMode}
                isFilterActive={isFilterActive}
                isLoading={isLoadingDocuments}
                hasError={Boolean(activeViewError)}
                mutatingDocIds={mutatingDocIds}
                onSelectDoc={(doc) => setSelectedDoc(doc)}
                onOpenPreview={openPreview}
                onDocContextMenu={handleOpenDocContextMenu}
                onAskMayumi={(doc) => handleOpenMayumi(doc)}
                onOpenUpload={() => setIsUploadOpen(true)}
                onResetFilters={handleResetFilters}
              />
            </Box>

            {/* 3. Right Intelligence Pane (Dossier + Mayumi + Processing & Custody) */}
            <DocumentIntelligencePane
              open={isIntelligenceOpen}
              onClose={() => setIsIntelligenceOpen(false)}
              document={selectedDoc}
              activeScopeLabel={activeScopeLabel}
              activeTab={intelligenceTab}
              onTabChange={(tab) => setIntelligenceTab(tab)}
              onOpenDocument={(doc) => openPreview(doc)}
              onDownloadDocument={handleDownloadDocument}
              onDeleteDocument={handleRequestDeleteDocument}
              onRestoreDocument={handleRestoreDocument}
              canDeleteDocument={canDeleteDocument}
              isMutatingDocument={Boolean(selectedDoc && mutatingDocIds.has(selectedDoc.id))}
            />
          </Box>
        </Box>

        {/* Document Context Menu */}
        <DocumentContextMenu
          anchorEl={menuAnchorEl}
          document={menuDoc}
          onClose={() => setMenuAnchorEl(null)}
          onOpenPreview={openPreview}
          onDownload={handleDownloadDocument}
          onViewDetails={handleOpenDossier}
          onAskAi={(doc) => handleOpenMayumi(doc)}
          onCopyText={handleCopyText}
          isDeletedMode={isDeletedMode}
          onRestoreDocument={handleRestoreDocument}
          onDeleteDocument={handleRequestDeleteDocument}
          canDelete={canDeleteDocument(menuDoc)}
          isMutating={Boolean(menuDoc && mutatingDocIds.has(menuDoc.id))}
        />

        {/* Soft-Delete Confirmation Dialog */}
        <DeleteDocumentDialog
          document={deleteDocTarget}
          isDeleting={Boolean(deleteDocTarget && mutatingDocIds.has(deleteDocTarget.id))}
          error={deleteDocError}
          onClose={() => {
            setDeleteDocTarget(null);
            setDeleteDocError(null);
          }}
          onConfirm={handleConfirmDeleteDocument}
        />

        {/* Action Feedback Snackbar */}
        <Snackbar
          key={notice?.message}
          open={Boolean(notice)}
          autoHideDuration={notice?.severity === "error" ? 8000 : 3000}
          onClose={(_, reason) => {
            if (reason !== "clickaway") dismissNotice();
          }}
          anchorOrigin={{ vertical: "bottom", horizontal: "center" }}
        >
          <Alert
            onClose={dismissNotice}
            severity={notice?.severity ?? "success"}
            variant="filled"
            sx={{ width: "100%", borderRadius: 1.5, fontSize: "0.82rem" }}
          >
            {notice?.message}
          </Alert>
        </Snackbar>

        {/* Upload Document Dialog */}
        <UploadDocumentDialog
          open={isUploadOpen}
          onClose={() => {
            setIsUploadOpen(false);
            setDroppedFiles([]);
          }}
          onStartArchiving={(files, config) => {
            void startArchiving(files, config);
            notify(`${files.length} record(s) queued for Alon's archiving pipeline.`, "info");
          }}
          initialFiles={droppedFiles}
          existingDocuments={documents}
          existingCabinets={availableCabinets}
          defaultCategoryName={selectedCategory}
        />

        {/* Archiving Agent Pipeline Modal */}
        <ArchivingAgentModal
          open={isAgentActive && !isAgentMinimized}
          progress={agentProgress}
          stepIndex={agentStepIndex}
          currentStep={agentCurrentStep}
          steps={agentSteps}
          queuedFiles={agentQueuedFiles}
          isFinished={isAgentFinished}
          isReviewing={isAgentReviewing}
          onMinimize={minimizeAgent}
          onDismiss={dismissAgent}
        />

        {/* Non-blocking Document Upload Activity Panel */}
        {isAgentActive && isAgentMinimized && (
          <DocumentUploadActivityPanel
            queuedFiles={agentQueuedFiles}
            currentStep={agentCurrentStep}
            isFinished={isAgentFinished}
            isReviewing={isAgentReviewing}
            onOpenDetails={maximizeAgent}
            onRetryFile={(fileId) => void retryFile(fileId)}
            onDismiss={dismissAgent}
          />
        )}

        {/* High-Resolution Document Reader Preview Modal */}
        <DocumentPreviewModal
          document={previewDoc}
          open={Boolean(previewDoc)}
          onClose={() => setPreviewDoc(null)}
          onAskMayumi={(doc) => {
            setPreviewDoc(null);
            handleOpenMayumi(doc);
          }}
        />
      </Box>
    </AppTheme>
  );
}
