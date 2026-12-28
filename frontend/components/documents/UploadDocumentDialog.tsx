"use client";

import React, { useState, useRef, useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogActions from "@mui/material/DialogActions";
import Box from "@mui/material/Box";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import Button from "@mui/material/Button";
import Paper from "@mui/material/Paper";
import IconButton from "@mui/material/IconButton";
import Chip from "@mui/material/Chip";
import Divider from "@mui/material/Divider";
import Avatar from "@mui/material/Avatar";
import Tooltip from "@mui/material/Tooltip";
import TextField from "@mui/material/TextField";
import MenuItem from "@mui/material/MenuItem";
import Alert from "@mui/material/Alert";
import ToggleButton from "@mui/material/ToggleButton";
import ToggleButtonGroup from "@mui/material/ToggleButtonGroup";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";

// MUI Icons
import CloudUploadOutlinedIcon from "@mui/icons-material/CloudUploadOutlined";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import AutoAwesomeOutlinedIcon from "@mui/icons-material/AutoAwesomeOutlined";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import PictureAsPdfRoundedIcon from "@mui/icons-material/PictureAsPdfRounded";
import TableChartRoundedIcon from "@mui/icons-material/TableChartRounded";
import ArticleRoundedIcon from "@mui/icons-material/ArticleRounded";
import ImageOutlinedIcon from "@mui/icons-material/ImageOutlined";
import InsertDriveFileRoundedIcon from "@mui/icons-material/InsertDriveFileRounded";
import CheckCircleRoundedIcon from "@mui/icons-material/CheckCircleRounded";
import WarningAmberRoundedIcon from "@mui/icons-material/WarningAmberRounded";
import TuneRoundedIcon from "@mui/icons-material/TuneRounded";
import SmartToyOutlinedIcon from "@mui/icons-material/SmartToyOutlined";

import CabinetSelectDropdown from "./CabinetSelectDropdown";
import {
  formatFileSize,
  titleFromFileName,
  ArchivingCabinetConfig,
  StagedUploadItem,
} from "./useArchivingTask";
import {
  ALLOWED_UPLOAD_EXTENSIONS,
  CLEARANCE_OPTIONS,
  ClearanceLevelValue,
  listCategories,
  MAX_UPLOAD_BYTES,
  UPLOAD_ACCEPT_ATTRIBUTE,
} from "@/lib/documentsApi";
import { queryKeys, STALE_TIMES } from "@/lib/queryKeys";
import { ArchiveDocument } from "./types";

export const MAX_BULK_FILES = 25;

const ALLOWED_EXT_SET = new Set<string>(ALLOWED_UPLOAD_EXTENSIONS);
const IMAGE_EXT_SET = new Set(["png", "jpg", "jpeg", "webp", "tiff", "bmp"]);

export interface StagedItem {
  id: string;
  file: File;
  title: string;
  departmentOrder: string;
  seriesDate: string;
}

interface UploadDocumentDialogProps {
  open: boolean;
  onClose: () => void;
  onStartArchiving: (
    files: (File | StagedUploadItem)[],
    config: ArchivingCabinetConfig
  ) => void;
  initialFiles?: File[];
  existingDocuments?: ArchiveDocument[];
  existingCabinets?: string[];
  defaultCategoryName?: string;
}

function validateIncomingFiles(files: File[]) {
  const accepted: File[] = [];
  const rejected: string[] = [];

  files.forEach((f) => {
    const ext = (f.name.split(".").pop() || "").toLowerCase();
    if (!ALLOWED_EXT_SET.has(ext)) {
      rejected.push(`${f.name} (unsupported .${ext || "unknown"} format)`);
      return;
    }
    if (f.size > MAX_UPLOAD_BYTES) {
      rejected.push(`${f.name} (${formatFileSize(f.size)} exceeds 50 MB limit)`);
      return;
    }
    accepted.push(f);
  });

  return { accepted, rejected };
}

function buildInitialState(initialFiles: File[]) {
  if (!initialFiles || initialFiles.length === 0) {
    return { items: [] as StagedItem[], notice: null as string | null };
  }
  const { accepted, rejected } = validateIncomingFiles(initialFiles);
  const today = new Date().toISOString().split("T")[0];
  const items: StagedItem[] = accepted.slice(0, MAX_BULK_FILES).map((f, i) => ({
    id: `init-${i}-${f.name}-${f.lastModified}`,
    file: f,
    title: titleFromFileName(f.name),
    departmentOrder: "",
    seriesDate: today,
  }));
  const notice =
    rejected.length > 0
      ? `Skipped ${rejected.length} file(s): ${rejected.join("; ")}`
      : null;
  return { items, notice };
}

export default function UploadDocumentDialog(props: UploadDocumentDialogProps) {
  if (!props.open) return null;
  const filesKey = (props.initialFiles ?? [])
    .map((f) => `${f.name}:${f.size}:${f.lastModified}`)
    .join("|");
  return <UploadDocumentDialogInner key={filesKey} {...props} />;
}

function UploadDocumentDialogInner({
  open,
  onClose,
  onStartArchiving,
  initialFiles = [],
  existingDocuments = [],
  existingCabinets = [],
  defaultCategoryName,
}: UploadDocumentDialogProps) {
  const theme = useTheme();
  const isSmallScreen = useMediaQuery(theme.breakpoints.down("sm"));

  const initial = useMemo(() => buildInitialState(initialFiles), [initialFiles]);
  const [ingestionMode, setIngestionMode] = useState<"autonomous" | "precision">("autonomous");
  const [stagedFiles, setStagedFiles] = useState<StagedItem[]>(initial.items);
  const [validationNotice, setValidationNotice] = useState<string | null>(initial.notice);
  const [isDragOver, setIsDragOver] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [selectedCategoryId, setSelectedCategoryId] = useState<number | "">("");
  const [clearanceLevel, setClearanceLevel] = useState<ClearanceLevelValue>("public");
  const [bulkSeriesDate, setBulkSeriesDate] = useState(() =>
    new Date().toISOString().split("T")[0]
  );
  const [bulkDepartmentOrder, setBulkDepartmentOrder] = useState("");

  const [cabinet, setCabinet] = useState("Cabinet A");
  const [shelf, setShelf] = useState("Shelf 1");
  const [folder, setFolder] = useState("Folder 01");

  const categoriesQuery = useQuery({
    queryKey: queryKeys.categories.all,
    queryFn: listCategories,
    enabled: open,
    staleTime: STALE_TIMES.categories,
  });

  const categories = useMemo(() => categoriesQuery.data ?? [], [categoriesQuery.data]);
  const categoriesError = categoriesQuery.error
    ? categoriesQuery.error instanceof Error
      ? categoriesQuery.error.message
      : "Could not load categories"
    : null;

  // Derive default category without syncing via useEffect
  const categoryId: number | "" = useMemo(() => {
    if (selectedCategoryId !== "") return selectedCategoryId;
    if (categories.length === 0) return "";
    if (defaultCategoryName && defaultCategoryName !== "All") {
      const match = categories.find((c) => c.name === defaultCategoryName);
      if (match) return match.id;
    }
    return categories[0].id;
  }, [selectedCategoryId, categories, defaultCategoryName]);

  const handleFilesAdded = (files: FileList | File[] | null) => {
    if (!files || files.length === 0) return;
    const { accepted, rejected } = validateIncomingFiles(Array.from(files));

    if (rejected.length > 0) {
      setValidationNotice(`Skipped ${rejected.length} file(s): ${rejected.join("; ")}`);
    } else {
      setValidationNotice(null);
    }

    if (accepted.length === 0) return;

    const today = bulkSeriesDate || new Date().toISOString().split("T")[0];
    setStagedFiles((prev) => {
      const remainingSlots = MAX_BULK_FILES - prev.length;
      if (remainingSlots <= 0) return prev;
      const validToAdd = accepted.slice(0, remainingSlots);

      const mapped: StagedItem[] = validToAdd.map((f, i) => ({
        id: `staged-${Date.now()}-${i}-${f.name}`,
        file: f,
        title: titleFromFileName(f.name),
        departmentOrder: bulkDepartmentOrder || "",
        seriesDate: today,
      }));
      return [...prev, ...mapped];
    });
  };

  const handleRemoveFile = (id: string) => {
    setStagedFiles((prev) => prev.filter((item) => item.id !== id));
  };

  const handleUpdateItem = (id: string, patch: Partial<StagedItem>) => {
    setStagedFiles((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleApplyBulkOrderNo = () => {
    if (!bulkDepartmentOrder.trim()) return;
    setStagedFiles((prev) =>
      prev.map((item) => ({
        ...item,
        departmentOrder: bulkDepartmentOrder.trim(),
      }))
    );
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  };

  const handleDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
    if (e.dataTransfer.files) {
      handleFilesAdded(e.dataTransfer.files);
    }
  };

  const isCapacityFull = stagedFiles.length >= MAX_BULK_FILES;
  const totalBytes = stagedFiles.reduce((acc, f) => acc + f.file.size, 0);

  const canSubmit = useMemo(() => {
    if (stagedFiles.length === 0 || categoryId === "") return false;
    if (ingestionMode === "precision") {
      return stagedFiles.every(
        (f) => f.departmentOrder.trim() !== "" || bulkDepartmentOrder.trim() !== ""
      );
    }
    return true;
  }, [stagedFiles, categoryId, ingestionMode, bulkDepartmentOrder]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    const payload: StagedUploadItem[] = stagedFiles.map((item) => ({
      file: item.file,
      customTitle: item.title.trim() || titleFromFileName(item.file.name),
      customDepartmentOrder:
        item.departmentOrder.trim() ||
        bulkDepartmentOrder.trim() ||
        (ingestionMode === "autonomous" ? "AUTO_EXTRACT" : "UNASSIGNED"),
      customSeriesDate: item.seriesDate || bulkSeriesDate,
    }));

    onStartArchiving(payload, {
      cabinet,
      shelf,
      folder,
      categoryId: Number(categoryId),
      categoryName: categories.find((c) => c.id === categoryId)?.name ?? "General",
      clearanceLevel,
      seriesDate: bulkSeriesDate,
      departmentOrder:
        bulkDepartmentOrder.trim() ||
        (ingestionMode === "autonomous" ? "AUTO_EXTRACT" : "UNASSIGNED"),
    });

    setStagedFiles([]);
    onClose();
  };

  const getFileIcon = (fileName: string) => {
    const ext = (fileName.split(".").pop() || "").toLowerCase();
    if (ext === "xlsx" || ext === "xls" || ext === "csv") {
      return <TableChartRoundedIcon sx={{ fontSize: 20, color: "success.main" }} />;
    }
    if (ext === "docx" || ext === "doc") {
      return <ArticleRoundedIcon sx={{ fontSize: 20, color: "info.main" }} />;
    }
    if (ext === "pdf") {
      return <PictureAsPdfRoundedIcon sx={{ fontSize: 20, color: "error.main" }} />;
    }
    if (IMAGE_EXT_SET.has(ext)) {
      return <ImageOutlinedIcon sx={{ fontSize: 20, color: "secondary.main" }} />;
    }
    return <InsertDriveFileRoundedIcon sx={{ fontSize: 20, color: "text.secondary" }} />;
  };

  const checkDuplicate = (filename: string) => {
    const clean = filename.toLowerCase();
    return existingDocuments.some(
      (doc) => doc.fileName?.toLowerCase() === clean || doc.title?.toLowerCase() === clean
    );
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      maxWidth="md"
      fullWidth
      fullScreen={isSmallScreen}
      aria-labelledby="upload-document-dialog-title"
      slotProps={{
        paper: {
          sx: {
            borderRadius: isSmallScreen ? 0 : 2.5,
            overflow: "hidden",
            width: "100%",
            maxHeight: isSmallScreen ? "100dvh" : "90vh",
            display: "flex",
            flexDirection: "column",
          },
        },
      }}
    >
      {/* Header Bar */}
      <DialogTitle
        id="upload-document-dialog-title"
        sx={{
          py: 1.75,
          px: { xs: 2, sm: 3 },
          display: "flex",
          flexDirection: { xs: "column", sm: "row" },
          justifyContent: "space-between",
          alignItems: { xs: "stretch", sm: "center" },
          gap: 1.25,
          borderBottom: "1px solid",
          borderColor: "divider",
          bgcolor: "background.default",
          flexShrink: 0,
        }}
      >
        <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 1 }}>
          <Stack spacing={0.25}>
            <Typography variant="h6" sx={{ fontWeight: 800, fontSize: "1.05rem", lineHeight: 1.25 }}>
              Upload Records & Scans
            </Typography>
            <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.75rem" }}>
              Ingest official documents, ordinances, spreadsheets, and scanned files.
            </Typography>
          </Stack>

          {isSmallScreen && (
            <IconButton
              size="small"
              aria-label="Close upload dialog"
              onClick={onClose}
              sx={{ color: "text.secondary" }}
            >
              <CloseRoundedIcon fontSize="small" />
            </IconButton>
          )}
        </Box>

        <Stack direction="row" spacing={1} sx={{ alignItems: "center", justifyContent: "space-between" }}>
          <ToggleButtonGroup
            value={ingestionMode}
            exclusive
            onChange={(_, val) => val && setIngestionMode(val)}
            size="small"
            aria-label="Indexing mode selection"
            sx={{
              bgcolor: alpha(theme.palette.divider, 0.2),
              borderRadius: 1.5,
              p: 0.25,
              width: { xs: "100%", sm: "auto" },
              "& .MuiToggleButton-root": {
                flex: { xs: 1, sm: "0 0 auto" },
                py: 0.45,
                px: 1.1,
                fontSize: "0.72rem",
                fontWeight: 700,
                textTransform: "none",
                borderRadius: 1.25,
                border: "none",
                "&.Mui-selected": {
                  bgcolor: "background.paper",
                  color: "primary.main",
                },
              },
            }}
          >
            <ToggleButton value="autonomous">
              <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                <SmartToyOutlinedIcon sx={{ fontSize: 14, color: "info.main" }} />
                <span>Autonomous (Alon)</span>
              </Stack>
            </ToggleButton>
            <ToggleButton value="precision">
              <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                <TuneRoundedIcon sx={{ fontSize: 14 }} />
                <span>Manual Indexing</span>
              </Stack>
            </ToggleButton>
          </ToggleButtonGroup>

          {!isSmallScreen && (
            <Tooltip title="Close">
              <IconButton
                size="small"
                aria-label="Close upload dialog"
                onClick={onClose}
                sx={{ color: "text.secondary" }}
              >
                <CloseRoundedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}
        </Stack>
      </DialogTitle>

      {/* Main Form Content */}
      <Box
        component="form"
        onSubmit={handleSubmit}
        sx={{
          display: "flex",
          flexDirection: "column",
          flex: 1,
          minHeight: 0,
          overflow: "hidden",
        }}
      >
        <DialogContent sx={{ p: { xs: 2, sm: 3 }, flex: 1, minHeight: 0, overflowY: "auto" }}>
          <Stack spacing={2.25}>
            {/* Alon Agent Pipeline Summary */}
            <Paper
              variant="outlined"
              sx={{
                p: 1.5,
                borderRadius: 1.5,
                borderColor: "divider",
                bgcolor: alpha(theme.palette.info.main, 0.04),
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                flexWrap: "wrap",
                gap: 1.25,
              }}
            >
              <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", flex: 1, minWidth: 200 }}>
                <Avatar
                  src="/alon.png"
                  alt="Agent Alon"
                  sx={{
                    width: 32,
                    height: 32,
                    bgcolor: "background.paper",
                    border: "1.5px solid",
                    borderColor: "info.main",
                    "& img": { objectFit: "contain", p: 0.25 },
                  }}
                />
                <Box>
                  <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: "0.82rem", lineHeight: 1.2 }}>
                    Agent Alon · Archiving Pipeline
                  </Typography>
                  <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.73rem" }}>
                    {ingestionMode === "autonomous"
                      ? "Uploads run OCR, classification, and draft archive proposals asynchronously."
                      : "Precision mode: define explicit titles and order numbers per record before upload."}
                  </Typography>
                </Box>
              </Stack>

              <Chip
                label={`${stagedFiles.length}/${MAX_BULK_FILES} records`}
                size="small"
                color={isCapacityFull ? "success" : "default"}
                variant="outlined"
                sx={{ fontWeight: 700, fontSize: "0.72rem" }}
              />
            </Paper>

            {validationNotice && (
              <Alert
                severity="warning"
                onClose={() => setValidationNotice(null)}
                sx={{ fontSize: "0.78rem" }}
              >
                {validationNotice}
              </Alert>
            )}

            {/* Keyboard-Accessible Drop Zone */}
            <Paper
              variant="outlined"
              role="button"
              tabIndex={isCapacityFull ? -1 : 0}
              aria-label="Upload files drop zone. Press Enter or Space to browse files."
              aria-disabled={isCapacityFull || undefined}
              onDragOver={handleDragOver}
              onDragLeave={handleDragLeave}
              onDrop={handleDrop}
              onClick={() => {
                if (!isCapacityFull) fileInputRef.current?.click();
              }}
              onKeyDown={(e) => {
                if (isCapacityFull) return;
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              sx={{
                p: { xs: 2.25, sm: 3 },
                textAlign: "center",
                borderRadius: 2,
                border: "2px dashed",
                borderColor: isCapacityFull
                  ? "success.main"
                  : isDragOver
                  ? "primary.main"
                  : "divider",
                bgcolor: isCapacityFull
                  ? alpha(theme.palette.success.main, 0.05)
                  : isDragOver
                  ? alpha(theme.palette.primary.main, 0.06)
                  : alpha(theme.palette.background.default, 0.6),
                cursor: isCapacityFull ? "default" : "pointer",
                transition: "border-color 0.15s ease, background-color 0.15s ease",
                "&:hover": {
                  borderColor: isCapacityFull ? "success.main" : "primary.main",
                },
                "&:focus-visible": {
                  outline: "2px solid",
                  outlineColor: "primary.main",
                  outlineOffset: 2,
                },
              }}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                hidden
                accept={UPLOAD_ACCEPT_ATTRIBUTE}
                disabled={isCapacityFull}
                onChange={(e) => {
                  handleFilesAdded(e.target.files);
                  e.target.value = "";
                }}
              />

              <Box
                aria-hidden="true"
                sx={{
                  width: 42,
                  height: 42,
                  borderRadius: "50%",
                  bgcolor: isCapacityFull
                    ? alpha(theme.palette.success.main, 0.12)
                    : alpha(theme.palette.primary.main, 0.08),
                  color: isCapacityFull ? "success.main" : "primary.main",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  mx: "auto",
                  mb: 1,
                }}
              >
                {isCapacityFull ? (
                  <CheckCircleRoundedIcon sx={{ fontSize: 24 }} />
                ) : (
                  <CloudUploadOutlinedIcon sx={{ fontSize: 24 }} />
                )}
              </Box>

              <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: "0.9rem" }}>
                {isCapacityFull ? (
                  `Batch capacity reached (${MAX_BULK_FILES} files)`
                ) : isDragOver ? (
                  "Drop files here to stage for archiving"
                ) : (
                  <>
                    Drag & drop files here, or{" "}
                    <Box component="span" sx={{ color: "primary.main", textDecoration: "underline" }}>
                      browse computer
                    </Box>
                  </>
                )}
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mt: 0.5, fontSize: "0.75rem" }}>
                Supports PDF, Word, Excel, CSV, TXT, PPT, and scanned images (max 50 MB each)
              </Typography>
            </Paper>

            {/* Staged Records Section */}
            {stagedFiles.length > 0 && (
              <Box>
                <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center", mb: 1 }}>
                  <Stack direction="row" spacing={1} sx={{ alignItems: "center" }}>
                    <Typography
                      variant="caption"
                      sx={{
                        fontWeight: 700,
                        textTransform: "uppercase",
                        letterSpacing: "0.05em",
                        color: "text.secondary",
                      }}
                    >
                      Staged Records ({stagedFiles.length})
                    </Typography>
                    <Chip
                      size="small"
                      label={formatFileSize(totalBytes)}
                      variant="outlined"
                      sx={{ height: 20, fontSize: "0.68rem", fontWeight: 700 }}
                    />
                  </Stack>

                  <Button
                    size="small"
                    color="inherit"
                    onClick={() => setStagedFiles([])}
                    sx={{ fontSize: "0.74rem", fontWeight: 600, color: "text.secondary" }}
                  >
                    Clear all
                  </Button>
                </Box>

                <Paper variant="outlined" sx={{ maxHeight: 240, overflowY: "auto", borderRadius: 1.5, p: 0.75 }}>
                  <Stack spacing={0.75}>
                    {stagedFiles.map((item) => {
                      const isDup = checkDuplicate(item.file.name);
                      return (
                        <Paper
                          key={item.id}
                          elevation={0}
                          sx={{
                            p: 1.25,
                            borderRadius: 1.5,
                            border: "1px solid",
                            borderColor: isDup ? "warning.main" : "divider",
                            bgcolor: isDup ? alpha(theme.palette.warning.main, 0.04) : "background.paper",
                            display: "flex",
                            flexDirection: { xs: "column", md: "row" },
                            alignItems: { xs: "stretch", md: "center" },
                            gap: 1.25,
                          }}
                        >
                          <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, flex: 1, minWidth: 0 }}>
                            <Box sx={{ flexShrink: 0, display: "flex", alignItems: "center" }}>
                              {getFileIcon(item.file.name)}
                            </Box>

                            <Box sx={{ minWidth: 0, flex: 1 }}>
                              <Tooltip title={item.file.name}>
                                <Typography variant="body2" noWrap sx={{ fontWeight: 700, fontSize: "0.8rem" }}>
                                  {item.file.name}
                                </Typography>
                              </Tooltip>
                              <Stack direction="row" spacing={1} sx={{ alignItems: "center", mt: 0.25, flexWrap: "wrap" }}>
                                <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.7rem" }}>
                                  {formatFileSize(item.file.size)}
                                </Typography>
                                {isDup && (
                                  <Chip
                                    size="small"
                                    icon={<WarningAmberRoundedIcon sx={{ fontSize: 12 }} />}
                                    label="Potential Duplicate"
                                    color="warning"
                                    variant="outlined"
                                    sx={{ height: 18, fontSize: "0.62rem", fontWeight: 700 }}
                                  />
                                )}
                              </Stack>
                            </Box>

                            <Tooltip title="Remove record">
                              <IconButton
                                size="small"
                                aria-label={`Remove ${item.file.name}`}
                                onClick={() => handleRemoveFile(item.id)}
                                sx={{
                                  color: "text.secondary",
                                  display: { xs: "inline-flex", md: "none" },
                                  "&:hover": { color: "error.main" },
                                }}
                              >
                                <DeleteOutlineRoundedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </Tooltip>
                          </Box>

                          {ingestionMode === "precision" ? (
                            <Stack
                              direction={{ xs: "column", sm: "row" }}
                              spacing={1}
                              sx={{ flex: { md: 1.3 }, minWidth: 0 }}
                            >
                              <TextField
                                size="small"
                                placeholder="Document Title"
                                value={item.title}
                                onChange={(e) => handleUpdateItem(item.id, { title: e.target.value })}
                                slotProps={{ htmlInput: { "aria-label": `Title for ${item.file.name}` } }}
                                sx={{ flex: 1 }}
                              />
                              <TextField
                                size="small"
                                placeholder="Order No. (required)"
                                value={item.departmentOrder}
                                onChange={(e) =>
                                  handleUpdateItem(item.id, { departmentOrder: e.target.value })
                                }
                                slotProps={{ htmlInput: { "aria-label": `Order number for ${item.file.name}` } }}
                                sx={{ width: { xs: "100%", sm: 155 } }}
                              />
                            </Stack>
                          ) : (
                            <Chip
                              size="small"
                              icon={<AutoAwesomeOutlinedIcon sx={{ fontSize: 13 }} />}
                              label="Alon Auto-Extract"
                              color="info"
                              variant="outlined"
                              sx={{ height: 22, fontSize: "0.68rem", fontWeight: 700, alignSelf: { xs: "flex-start", md: "center" } }}
                            />
                          )}

                          <Tooltip title="Remove record">
                            <IconButton
                              size="small"
                              aria-label={`Remove ${item.file.name}`}
                              onClick={() => handleRemoveFile(item.id)}
                              sx={{
                                color: "text.secondary",
                                flexShrink: 0,
                                display: { xs: "none", md: "inline-flex" },
                                "&:hover": { color: "error.main" },
                              }}
                            >
                              <DeleteOutlineRoundedIcon sx={{ fontSize: 17 }} />
                            </IconButton>
                          </Tooltip>
                        </Paper>
                      );
                    })}
                  </Stack>
                </Paper>
              </Box>
            )}

            <Divider />

            {/* Metadata & Storage Settings */}
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns: { xs: "1fr", md: "1.2fr 1fr" },
                gap: 2.5,
              }}
            >
              <Box>
                <Typography
                  variant="caption"
                  sx={{
                    fontWeight: 700,
                    textTransform: "uppercase",
                    letterSpacing: "0.05em",
                    color: "text.secondary",
                    display: "block",
                    mb: 1.25,
                  }}
                >
                  Classification & Security
                </Typography>

                {categoriesError && (
                  <Alert severity="error" sx={{ mb: 1.5, fontSize: "0.78rem" }}>
                    {categoriesError}
                  </Alert>
                )}

                <Stack spacing={1.5}>
                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                      gap: 1.5,
                    }}
                  >
                    <TextField
                      select
                      required
                      size="small"
                      label="Document Category"
                      value={categoryId}
                      onChange={(e) => setSelectedCategoryId(Number(e.target.value))}
                      disabled={categoriesQuery.isPending || categories.length === 0}
                    >
                      {categories.map((c) => (
                        <MenuItem key={c.id} value={c.id}>
                          {c.name}
                        </MenuItem>
                      ))}
                    </TextField>

                    <TextField
                      select
                      required
                      size="small"
                      label="Clearance Level"
                      value={clearanceLevel}
                      onChange={(e) => setClearanceLevel(e.target.value as ClearanceLevelValue)}
                    >
                      {CLEARANCE_OPTIONS.map((o) => (
                        <MenuItem key={o.value} value={o.value}>
                          {o.label}
                        </MenuItem>
                      ))}
                    </TextField>
                  </Box>

                  <Box
                    sx={{
                      display: "grid",
                      gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" },
                      gap: 1.5,
                    }}
                  >
                    <TextField
                      size="small"
                      type="date"
                      label="Series Date"
                      value={bulkSeriesDate}
                      onChange={(e) => setBulkSeriesDate(e.target.value)}
                      slotProps={{ inputLabel: { shrink: true } }}
                    />

                    <TextField
                      size="small"
                      label={
                        ingestionMode === "autonomous"
                          ? "Default Order No (Optional)"
                          : "Batch Order No"
                      }
                      placeholder={
                        ingestionMode === "autonomous"
                          ? "Leave blank for Alon OCR"
                          : "e.g. PAO-2024-001"
                      }
                      value={bulkDepartmentOrder}
                      onChange={(e) => setBulkDepartmentOrder(e.target.value)}
                    />
                  </Box>

                  {ingestionMode === "precision" && bulkDepartmentOrder && (
                    <Button
                      size="small"
                      variant="text"
                      onClick={handleApplyBulkOrderNo}
                      sx={{ fontSize: "0.72rem", alignSelf: "flex-start", p: 0 }}
                    >
                      Apply &quot;{bulkDepartmentOrder}&quot; to all staged records
                    </Button>
                  )}
                </Stack>
              </Box>

              <Box>
                <CabinetSelectDropdown
                  cabinet={cabinet}
                  onCabinetChange={setCabinet}
                  shelf={shelf}
                  onShelfChange={setShelf}
                  folder={folder}
                  onFolderChange={setFolder}
                  existingCabinets={existingCabinets}
                />
              </Box>
            </Box>
          </Stack>
        </DialogContent>

        {/* Dialog Actions */}
        <DialogActions
          sx={{
            py: 1.5,
            px: { xs: 2, sm: 3 },
            borderTop: "1px solid",
            borderColor: "divider",
            bgcolor: "background.default",
            display: "flex",
            flexDirection: { xs: "column", sm: "row" },
            justifyContent: "space-between",
            alignItems: { xs: "stretch", sm: "center" },
            gap: 1.25,
            flexShrink: 0,
          }}
        >
          <Typography
            variant="caption"
            sx={{ color: "text.secondary", fontSize: "0.74rem", display: "flex", alignItems: "center", gap: 0.5 }}
          >
            <AutoAwesomeOutlinedIcon sx={{ fontSize: 14, color: "info.main" }} />
            Ingestion runs asynchronously in the background.
          </Typography>

          <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
            <Button onClick={onClose} color="inherit" size="small">
              Cancel
            </Button>

            <Button
              type="submit"
              variant="contained"
              color="primary"
              size="small"
              disabled={!canSubmit}
              startIcon={<CloudUploadOutlinedIcon />}
              sx={{ px: 2 }}
            >
              {stagedFiles.length > 0
                ? `Ingest & Archive (${stagedFiles.length})`
                : "Ingest & Archive"}
            </Button>
          </Stack>
        </DialogActions>
      </Box>
    </Dialog>
  );
}
