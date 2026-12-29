"use client";

import React, { useState } from "react";
import Alert from "@mui/material/Alert";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import IconButton from "@mui/material/IconButton";
import InputAdornment from "@mui/material/InputAdornment";
import Paper from "@mui/material/Paper";
import Skeleton from "@mui/material/Skeleton";
import Stack from "@mui/material/Stack";
import Table from "@mui/material/Table";
import TableBody from "@mui/material/TableBody";
import TableCell from "@mui/material/TableCell";
import TableContainer from "@mui/material/TableContainer";
import TableHead from "@mui/material/TableHead";
import TableRow from "@mui/material/TableRow";
import TextField from "@mui/material/TextField";
import Tooltip from "@mui/material/Tooltip";
import Typography from "@mui/material/Typography";
import useMediaQuery from "@mui/material/useMediaQuery";
import { alpha, useTheme } from "@mui/material/styles";

import AddRoundedIcon from "@mui/icons-material/AddRounded";
import CategoryOutlinedIcon from "@mui/icons-material/CategoryOutlined";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import LabelOutlinedIcon from "@mui/icons-material/LabelOutlined";
import SearchRoundedIcon from "@mui/icons-material/SearchRounded";

import type { DocumentCategory } from "@/lib/documentsApi";
import { formatAuditDateOnly } from "@/components/admin/audit/auditUtils";
import type { CategoryMutationResult, SettingsSectionState } from "./useOfficeSettings";

interface CategoriesTaxonomySectionProps {
  categories: SettingsSectionState<DocumentCategory[]>;
  totalCategoriesCount: number;
  searchQuery: string;
  onSearchChange: (value: string) => void;
  isMutating: boolean;
  onCreateCategory: (name: string) => Promise<CategoryMutationResult>;
  onRenameCategory: (
    category: DocumentCategory,
    name: string
  ) => Promise<CategoryMutationResult>;
  onDeleteCategory: (category: DocumentCategory) => Promise<CategoryMutationResult>;
  onRetryCategories: () => void;
  documentTypes: SettingsSectionState<string[]>;
  onRetryDocumentTypes: () => void;
  onNotify: (message: string, severity?: "success" | "error" | "info") => void;
}

export default function CategoriesTaxonomySection({
  categories,
  totalCategoriesCount,
  searchQuery,
  onSearchChange,
  isMutating,
  onCreateCategory,
  onRenameCategory,
  onDeleteCategory,
  onRetryCategories,
  documentTypes,
  onRetryDocumentTypes,
  onNotify,
}: CategoriesTaxonomySectionProps) {
  const theme = useTheme();
  const fullScreenDialog = useMediaQuery(theme.breakpoints.down("sm"));

  const [editorMode, setEditorMode] = useState<"create" | "edit" | null>(null);
  const [editingCategory, setEditingCategory] = useState<DocumentCategory | null>(null);
  const [nameInput, setNameInput] = useState("");
  const [editorError, setEditorError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<DocumentCategory | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const openCreateDialog = () => {
    setEditorMode("create");
    setEditingCategory(null);
    setNameInput("");
    setEditorError(null);
  };

  const openRenameDialog = (category: DocumentCategory) => {
    setEditorMode("edit");
    setEditingCategory(category);
    setNameInput(category.name);
    setEditorError(null);
  };

  const closeEditorDialog = () => {
    if (isMutating) return;
    setEditorMode(null);
    setEditingCategory(null);
    setEditorError(null);
  };

  const handleSubmitEditor = async (e: React.FormEvent) => {
    e.preventDefault();
    setEditorError(null);

    if (editorMode === "create") {
      const result = await onCreateCategory(nameInput);
      if (result.ok) {
        onNotify(`Created category "${nameInput.trim()}".`, "success");
        setEditorMode(null);
        setNameInput("");
      } else {
        setEditorError(result.error || "Could not create category.");
      }
      return;
    }

    if (editorMode === "edit" && editingCategory) {
      const result = await onRenameCategory(editingCategory, nameInput);
      if (result.ok) {
        onNotify(`Updated category to "${nameInput.trim()}".`, "success");
        setEditorMode(null);
        setEditingCategory(null);
      } else {
        setEditorError(result.error || "Could not rename category.");
      }
    }
  };

  const openDeleteDialog = (category: DocumentCategory) => {
    setDeleteTarget(category);
    setDeleteError(null);
  };

  const closeDeleteDialog = () => {
    if (isMutating) return;
    setDeleteTarget(null);
    setDeleteError(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteError(null);
    const result = await onDeleteCategory(deleteTarget);
    if (result.ok) {
      onNotify(`Deleted category "${deleteTarget.name}".`, "success");
      setDeleteTarget(null);
    } else {
      setDeleteError(result.error || "Could not delete category.");
    }
  };

  return (
    <Stack spacing={2.5}>
      {/* 1. Document Categories Management (Live CRUD) */}
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 2 }}>
        <Stack spacing={2}>
          <Box
            sx={{
              display: "flex",
              flexDirection: { xs: "column", sm: "row" },
              justifyContent: "space-between",
              alignItems: { xs: "stretch", sm: "flex-start" },
              gap: 1.5,
            }}
          >
            <Box sx={{ minWidth: 0 }}>
              <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
                <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                  Document Categories
                </Typography>
                <Chip
                  size="small"
                  variant="outlined"
                  color="primary"
                  label={`${totalCategoriesCount} Active`}
                  sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
                />
              </Stack>
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                Manage archive categories used during document upload, smart search filtering, and
                usage analytics. Categories assigned to existing documents cannot be deleted.
              </Typography>
            </Box>

            <Button
              size="small"
              variant="contained"
              color="primary"
              onClick={openCreateDialog}
              startIcon={<AddRoundedIcon sx={{ fontSize: 16 }} />}
              sx={{ alignSelf: { xs: "flex-start", sm: "center" }, flexShrink: 0 }}
            >
              Add Category
            </Button>
          </Box>

          {/* Search Bar */}
          <TextField
            size="small"
            value={searchQuery}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder="Filter categories by name..."
            slotProps={{
              htmlInput: { "aria-label": "Filter document categories" },
              input: {
                startAdornment: (
                  <InputAdornment position="start">
                    <SearchRoundedIcon sx={{ fontSize: 18, color: "text.secondary" }} />
                  </InputAdornment>
                ),
                endAdornment: searchQuery ? (
                  <InputAdornment position="end">
                    <IconButton
                      size="small"
                      aria-label="Clear category filter"
                      onClick={() => onSearchChange("")}
                    >
                      <ClearRoundedIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </InputAdornment>
                ) : null,
              },
            }}
            sx={{
              maxWidth: { sm: 360 },
              "& .MuiOutlinedInput-root": {
                borderRadius: 2,
                fontSize: "0.84rem",
                height: 36,
                bgcolor: (t) => alpha(t.palette.text.primary, 0.03),
              },
            }}
          />

          {/* Error State */}
          {categories.error && (
            <Alert
              severity="error"
              sx={{ borderRadius: 2 }}
              action={
                <Button color="inherit" size="small" onClick={onRetryCategories}>
                  Retry
                </Button>
              }
            >
              Could not load categories: {categories.error}
            </Alert>
          )}

          {/* Loading Skeletons */}
          {categories.isLoading && categories.data.length === 0 ? (
            <Stack spacing={1.25}>
              {Array.from({ length: 4 }).map((_, idx) => (
                <Skeleton key={idx} variant="rounded" height={44} />
              ))}
            </Stack>
          ) : categories.error && categories.data.length === 0 ? null : categories.data.length === 0 ? (
            <Box
              sx={{
                p: { xs: 3, sm: 4 },
                textAlign: "center",
                border: "1px dashed",
                borderColor: "divider",
                borderRadius: 1.5,
              }}
            >
              <CategoryOutlinedIcon sx={{ fontSize: 38, color: "text.disabled", mb: 0.75 }} />
              <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                {searchQuery.trim()
                  ? "No categories match your filter"
                  : "No document categories configured yet"}
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mb: 1.5 }}>
                {searchQuery.trim()
                  ? "Try clearing your search term or create a new category."
                  : "Create your first category so staff can classify newly uploaded records."}
              </Typography>
              {searchQuery.trim() ? (
                <Button size="small" variant="outlined" onClick={() => onSearchChange("")}>
                  Clear Filter
                </Button>
              ) : (
                <Button
                  size="small"
                  variant="contained"
                  onClick={openCreateDialog}
                  startIcon={<AddRoundedIcon sx={{ fontSize: 16 }} />}
                >
                  Add Category
                </Button>
              )}
            </Box>
          ) : (
            <>
              {/* Mobile Card List (CSS responsive, zero hydration flash) */}
              <Stack
                spacing={1.25}
                role="list"
                aria-label="Document categories"
                sx={{ display: { xs: "flex", md: "none" } }}
              >
                {categories.data.map((cat) => (
                  <Paper
                    key={cat.id}
                    role="listitem"
                    variant="outlined"
                    sx={{ p: 1.5, borderRadius: 1.5, bgcolor: "background.default" }}
                  >
                    <Stack spacing={1}>
                      <Box>
                        <Typography variant="subtitle2" sx={{ fontWeight: 700, wordBreak: "break-word" }}>
                          {cat.name}
                        </Typography>
                        <Typography variant="caption" sx={{ color: "text.secondary" }}>
                          ID #{cat.id} · Created {formatAuditDateOnly(cat.created_at)}
                        </Typography>
                      </Box>

                      <Stack direction="row" spacing={1} sx={{ justifyContent: "flex-end" }}>
                        <Button
                          size="small"
                          variant="outlined"
                          color="inherit"
                          onClick={() => openRenameDialog(cat)}
                          startIcon={<EditOutlinedIcon sx={{ fontSize: 15 }} />}
                          sx={{ borderColor: "divider", color: "text.secondary" }}
                        >
                          Rename
                        </Button>
                        <Button
                          size="small"
                          variant="outlined"
                          color="error"
                          onClick={() => openDeleteDialog(cat)}
                          startIcon={<DeleteOutlineRoundedIcon sx={{ fontSize: 15 }} />}
                        >
                          Delete
                        </Button>
                      </Stack>
                    </Stack>
                  </Paper>
                ))}
              </Stack>

              {/* Desktop Table */}
              <TableContainer
                component={Paper}
                variant="outlined"
                sx={{
                  display: { xs: "none", md: "block" },
                  borderRadius: 1.5,
                  borderColor: "divider",
                }}
              >
                <Table size="small" aria-label="Document categories table">
                  <TableHead>
                    <TableRow sx={{ bgcolor: "action.hover" }}>
                      <TableCell scope="col">Category Name</TableCell>
                      <TableCell scope="col">ID</TableCell>
                      <TableCell scope="col">Created</TableCell>
                      <TableCell scope="col" align="right">
                        Actions
                      </TableCell>
                    </TableRow>
                  </TableHead>
                  <TableBody>
                    {categories.data.map((cat) => (
                      <TableRow key={cat.id} hover>
                        <TableCell>
                          <Typography variant="body2" sx={{ fontWeight: 700, fontSize: "0.84rem" }}>
                            {cat.name}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="caption" sx={{ fontFamily: "monospace", color: "text.secondary" }}>
                            #{cat.id}
                          </Typography>
                        </TableCell>
                        <TableCell>
                          <Typography variant="caption" sx={{ color: "text.secondary" }}>
                            {formatAuditDateOnly(cat.created_at)}
                          </Typography>
                        </TableCell>
                        <TableCell align="right">
                          <Stack direction="row" spacing={0.5} sx={{ justifyContent: "flex-end" }}>
                            <Tooltip title={`Rename ${cat.name}`}>
                              <IconButton
                                size="small"
                                aria-label={`Rename category ${cat.name}`}
                                onClick={() => openRenameDialog(cat)}
                              >
                                <EditOutlinedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </Tooltip>
                            <Tooltip title={`Delete ${cat.name}`}>
                              <IconButton
                                size="small"
                                color="error"
                                aria-label={`Delete category ${cat.name}`}
                                onClick={() => openDeleteDialog(cat)}
                              >
                                <DeleteOutlineRoundedIcon sx={{ fontSize: 17 }} />
                              </IconButton>
                            </Tooltip>
                          </Stack>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </TableContainer>
            </>
          )}
        </Stack>
      </Paper>

      {/* 2. Authoritative Document Types Registry (Live Read-Only) */}
      <Paper variant="outlined" sx={{ p: { xs: 2, sm: 2.5 }, borderRadius: 2 }}>
        <Stack spacing={1.5}>
          <Box>
            <Stack direction="row" spacing={1} useFlexGap sx={{ alignItems: "center", flexWrap: "wrap" }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
                Classification Document Types (DOC_TYPES)
              </Typography>
              <Chip
                size="small"
                variant="outlined"
                label="Backend Registry · Read-Only"
                sx={{ height: 22, fontSize: "0.7rem", fontWeight: 700, borderRadius: 1 }}
              />
            </Stack>
            <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
              Controlled vocabulary enforced by the ML ensemble classifier, Agent Alon archive
              proposals, and human review dropdowns.
            </Typography>
          </Box>

          {documentTypes.error && (
            <Alert
              severity="warning"
              sx={{ borderRadius: 1.5 }}
              action={
                <Button color="inherit" size="small" onClick={onRetryDocumentTypes}>
                  Retry
                </Button>
              }
            >
              Could not load document types: {documentTypes.error}
            </Alert>
          )}

          {documentTypes.isLoading && documentTypes.data.length === 0 ? (
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
              {Array.from({ length: 6 }).map((_, idx) => (
                <Skeleton key={idx} variant="rounded" width={110} height={28} />
              ))}
            </Stack>
          ) : documentTypes.data.length > 0 ? (
            <Stack direction="row" spacing={1} useFlexGap sx={{ flexWrap: "wrap" }}>
              {documentTypes.data.map((docType) => (
                <Chip
                  key={docType}
                  size="small"
                  variant="outlined"
                  icon={<LabelOutlinedIcon sx={{ fontSize: 14 }} />}
                  label={docType}
                  sx={{ borderRadius: 1.5, fontWeight: 600, fontSize: "0.76rem" }}
                />
              ))}
            </Stack>
          ) : !documentTypes.error ? (
            <Typography variant="caption" sx={{ color: "text.secondary" }}>
              No document types returned by the server.
            </Typography>
          ) : null}
        </Stack>
      </Paper>

      {/* Create / Rename Category Dialog */}
      <Dialog
        open={editorMode !== null}
        onClose={closeEditorDialog}
        fullScreen={fullScreenDialog}
        maxWidth="xs"
        fullWidth
        aria-labelledby="category-editor-dialog-title"
        slotProps={{
          paper: { sx: { borderRadius: fullScreenDialog ? 0 : 2 } },
        }}
      >
        <DialogTitle
          id="category-editor-dialog-title"
          sx={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            pb: 1,
            borderBottom: "1px solid",
            borderColor: "divider",
          }}
        >
          <Typography variant="subtitle1" sx={{ fontWeight: 800 }}>
            {editorMode === "create" ? "Add Document Category" : "Rename Document Category"}
          </Typography>
          <IconButton
            size="small"
            aria-label="Close category dialog"
            disabled={isMutating}
            onClick={closeEditorDialog}
          >
            <CloseRoundedIcon fontSize="small" />
          </IconButton>
        </DialogTitle>

        <Box component="form" onSubmit={(e) => void handleSubmitEditor(e)}>
          <DialogContent sx={{ pt: 2.5 }}>
            <Stack spacing={2}>
              {editorError && (
                <Alert severity="error" sx={{ borderRadius: 1.5 }}>
                  {editorError}
                </Alert>
              )}
              <TextField
                autoFocus
                fullWidth
                required
                label="Category Name"
                placeholder="e.g. Budget & Treasury"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                slotProps={{ htmlInput: { maxLength: 255 } }}
                helperText="Used to organize documents across upload, search facets, and analytics."
              />
            </Stack>
          </DialogContent>
          <DialogActions sx={{ px: 3, py: 1.75, borderTop: "1px solid", borderColor: "divider" }}>
            <Button
              size="small"
              variant="outlined"
              color="inherit"
              disabled={isMutating}
              onClick={closeEditorDialog}
              sx={{ borderColor: "divider", color: "text.secondary" }}
            >
              Cancel
            </Button>
            <Button
              size="small"
              type="submit"
              variant="contained"
              disabled={isMutating || !nameInput.trim()}
              startIcon={isMutating ? <CircularProgress size={14} color="inherit" /> : undefined}
            >
              {isMutating
                ? "Saving..."
                : editorMode === "create"
                  ? "Create Category"
                  : "Save Changes"}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Delete Category Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onClose={closeDeleteDialog}
        maxWidth="xs"
        fullWidth
        aria-labelledby="delete-category-dialog-title"
        slotProps={{
          paper: { sx: { borderRadius: 2 } },
        }}
      >
        <DialogTitle id="delete-category-dialog-title" sx={{ fontWeight: 800, pb: 1 }}>
          Delete Category
        </DialogTitle>
        <DialogContent>
          <Stack spacing={1.5}>
            {deleteError && (
              <Alert severity="error" sx={{ borderRadius: 1.5 }}>
                {deleteError}
              </Alert>
            )}
            <Typography variant="body2">
              Are you sure you want to delete{" "}
              <strong>{deleteTarget?.name}</strong>? Categories currently assigned to archived
              documents are protected by the backend and cannot be removed.
            </Typography>
          </Stack>
        </DialogContent>
        <DialogActions sx={{ px: 3, py: 1.75, borderTop: "1px solid", borderColor: "divider" }}>
          <Button
            size="small"
            variant="outlined"
            color="inherit"
            disabled={isMutating}
            onClick={closeDeleteDialog}
            sx={{ borderColor: "divider", color: "text.secondary" }}
          >
            Cancel
          </Button>
          <Button
            size="small"
            variant="contained"
            color="error"
            disabled={isMutating}
            onClick={() => void handleConfirmDelete()}
            startIcon={
              isMutating ? (
                <CircularProgress size={14} color="inherit" />
              ) : (
                <DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} />
              )
            }
          >
            {isMutating ? "Deleting..." : "Delete Category"}
          </Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
