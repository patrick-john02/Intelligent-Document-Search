"use client";

import React, { useState } from "react";
import { useMutation, useQueryClient, UseQueryResult } from "@tanstack/react-query";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import Divider from "@mui/material/Divider";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogActions from "@mui/material/DialogActions";
import TextField from "@mui/material/TextField";
import IconButton from "@mui/material/IconButton";
import Typography from "@mui/material/Typography";
import CircularProgress from "@mui/material/CircularProgress";
import Tooltip from "@mui/material/Tooltip";
import Stack from "@mui/material/Stack";

import BookmarksOutlinedIcon from "@mui/icons-material/BookmarksOutlined";
import BookmarkAddOutlinedIcon from "@mui/icons-material/BookmarkAddOutlined";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";

import { CLEARANCE_OPTIONS, DocumentCategory } from "@/lib/documentsApi";
import { queryKeys } from "@/lib/queryKeys";
import {
  ApiSavedSearch,
  ApiSearchCriteria,
  ApiSearchCriteriaRead,
  createSavedSearch,
  deleteSavedSearch,
  renameSavedSearch,
  searchErrorMessage,
} from "@/lib/searchApi";
import { NoticeSeverity } from "@/components/documents/types";

export interface SavedSearchesMenuProps {
  currentCriteria: ApiSearchCriteria;
  canSaveCurrent: boolean;
  categories: DocumentCategory[];
  savedSearchesQuery: UseQueryResult<ApiSavedSearch[], Error>;
  onApplySavedSearch: (criteria: ApiSearchCriteriaRead) => void;
  onNotify: (message: string, severity?: NoticeSeverity) => void;
}

type DialogState =
  | { kind: "closed" }
  | { kind: "save" }
  | { kind: "rename"; target: ApiSavedSearch }
  | { kind: "delete"; target: ApiSavedSearch };

function summarizeCriteria(
  criteria: ApiSearchCriteriaRead,
  categories: DocumentCategory[]
): string {
  const parts: string[] = [];
  const query = criteria.query?.trim();
  if (query) {
    parts.push(`"${query}"`);
  }

  const f = criteria.filters;
  if (f) {
    if (typeof f.category_id === "number") {
      const cat = categories.find((c) => c.id === f.category_id);
      parts.push(cat ? cat.name : `Category #${f.category_id}`);
    }
    if (f.clearance) {
      const clearance = CLEARANCE_OPTIONS.find((c) => c.value === f.clearance);
      parts.push(clearance ? clearance.label : f.clearance);
    }
    if (f.file_type) {
      parts.push(f.file_type.toUpperCase());
    }
    if (f.cabinet) {
      parts.push(f.cabinet);
    }
    if (f.status) {
      parts.push(f.status.charAt(0).toUpperCase() + f.status.slice(1));
    }
    if (f.from_date || f.to_date) {
      parts.push(
        f.from_date && f.to_date
          ? `${f.from_date}–${f.to_date}`
          : f.from_date
          ? `From ${f.from_date}`
          : `Until ${f.to_date}`
      );
    }
  }

  if (parts.length === 0) {
    return "All authorized records";
  }
  return parts.join(" • ");
}

export default function SavedSearchesMenu({
  currentCriteria,
  canSaveCurrent,
  categories,
  savedSearchesQuery,
  onApplySavedSearch,
  onNotify,
}: SavedSearchesMenuProps) {
  const queryClient = useQueryClient();
  const [anchorEl, setAnchorEl] = useState<HTMLElement | null>(null);
  const [dialog, setDialog] = useState<DialogState>({ kind: "closed" });
  const [nameInput, setNameInput] = useState("");
  const [fieldError, setFieldError] = useState<string | null>(null);

  const menuOpen = Boolean(anchorEl);
  const savedSearches = savedSearchesQuery.data ?? [];

  const invalidateSaved = () =>
    queryClient.invalidateQueries({ queryKey: queryKeys.search.saved() });

  const createMutation = useMutation({
    mutationFn: (name: string) =>
      createSavedSearch({ name, criteria: currentCriteria }),
    onSuccess: () => {
      void invalidateSaved();
      setDialog({ kind: "closed" });
      setFieldError(null);
      onNotify("Search saved.", "success");
    },
    onError: (err) => {
      setFieldError(searchErrorMessage(err));
    },
  });

  const renameMutation = useMutation({
    mutationFn: ({ id, name }: { id: number; name: string }) =>
      renameSavedSearch(id, name),
    onSuccess: () => {
      void invalidateSaved();
      setDialog({ kind: "closed" });
      setFieldError(null);
      onNotify("Saved search renamed.", "success");
    },
    onError: (err) => {
      setFieldError(searchErrorMessage(err));
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: number) => deleteSavedSearch(id),
    onSuccess: () => {
      void invalidateSaved();
      setDialog({ kind: "closed" });
      onNotify("Saved search deleted.", "success");
    },
    onError: (err) => {
      onNotify(searchErrorMessage(err), "error");
    },
  });

  const handleCloseMenu = () => setAnchorEl(null);

  const openSaveDialog = () => {
    handleCloseMenu();
    const defaultName = currentCriteria.query.trim().slice(0, 100) || "Untitled search";
    setNameInput(defaultName);
    setFieldError(null);
    setDialog({ kind: "save" });
  };

  const openRenameDialog = (saved: ApiSavedSearch) => {
    handleCloseMenu();
    setNameInput(saved.name);
    setFieldError(null);
    setDialog({ kind: "rename", target: saved });
  };

  const openDeleteDialog = (saved: ApiSavedSearch) => {
    handleCloseMenu();
    setDialog({ kind: "delete", target: saved });
  };

  const handleCloseDialog = () => {
    if (createMutation.isPending || renameMutation.isPending || deleteMutation.isPending) {
      return;
    }
    setDialog({ kind: "closed" });
    setFieldError(null);
  };

  const handleSubmitNameForm = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setFieldError("Enter a name for this saved search.");
      return;
    }
    setFieldError(null);
    if (dialog.kind === "save") {
      createMutation.mutate(trimmed);
    } else if (dialog.kind === "rename") {
      renameMutation.mutate({ id: dialog.target.id, name: trimmed });
    }
  };

  const isNameSaving = createMutation.isPending || renameMutation.isPending;

  return (
    <>
      <Button
        size="small"
        variant="outlined"
        color="inherit"
        id="saved-searches-button"
        aria-controls={menuOpen ? "saved-searches-menu" : undefined}
        aria-haspopup="menu"
        aria-expanded={menuOpen ? "true" : undefined}
        onClick={(e) => setAnchorEl(e.currentTarget)}
        startIcon={<BookmarksOutlinedIcon sx={{ fontSize: 16 }} aria-hidden="true" />}
        sx={{
          borderRadius: 1.5,
          borderColor: "divider",
          textTransform: "none",
          fontWeight: 600,
          fontSize: "0.8rem",
          height: 36,
          px: 1.5,
          whiteSpace: "nowrap",
        }}
      >
        Saved{savedSearches.length > 0 ? ` (${savedSearches.length})` : ""}
      </Button>

      <Menu
        id="saved-searches-menu"
        anchorEl={anchorEl}
        open={menuOpen}
        onClose={handleCloseMenu}
        slotProps={{
          list: {
            "aria-labelledby": "saved-searches-button",
            dense: false,
          },
          paper: {
            sx: {
              width: { xs: "calc(100vw - 32px)", sm: 360 },
              maxWidth: "100%",
              maxHeight: 420,
              borderRadius: 2,
            },
          },
        }}
      >
        <MenuItem
          disabled={!canSaveCurrent}
          onClick={openSaveDialog}
          sx={{ minHeight: 44, gap: 1.25, fontWeight: 600, fontSize: "0.84rem" }}
        >
          <BookmarkAddOutlinedIcon sx={{ fontSize: 18, color: "primary.main" }} aria-hidden="true" />
          Save current search…
        </MenuItem>

        <Divider sx={{ my: 0.5 }} />

        {savedSearchesQuery.isPending ? (
          <Box
            sx={{
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 1.25,
              py: 2.5,
              px: 2,
            }}
          >
            <CircularProgress size={18} />
            <Typography variant="body2" sx={{ color: "text.secondary" }}>
              Loading saved searches…
            </Typography>
          </Box>
        ) : savedSearchesQuery.isError ? (
          <Box sx={{ px: 2, py: 1.5 }}>
            <Typography variant="body2" sx={{ color: "error.main", mb: 1, fontSize: "0.82rem" }}>
              {searchErrorMessage(savedSearchesQuery.error)}
            </Typography>
            <MenuItem
              onClick={() => void savedSearchesQuery.refetch()}
              sx={{
                minHeight: 44,
                borderRadius: 1,
                gap: 1,
                fontSize: "0.82rem",
                fontWeight: 600,
                px: 1.25,
              }}
            >
              <RefreshRoundedIcon sx={{ fontSize: 16 }} aria-hidden="true" />
              Retry
            </MenuItem>
          </Box>
        ) : savedSearches.length === 0 ? (
          <Box sx={{ px: 2, py: 2, textAlign: "center" }}>
            <Typography variant="body2" sx={{ color: "text.secondary", fontSize: "0.82rem" }}>
              No saved searches yet
            </Typography>
          </Box>
        ) : (
          savedSearches.map((saved) => (
            <Box
              key={saved.id}
              role="none"
              sx={{
                display: "flex",
                alignItems: "center",
                pr: 0.75,
                "&:hover": { bgcolor: "action.hover" },
              }}
            >
              <MenuItem
                onClick={() => {
                  handleCloseMenu();
                  onApplySavedSearch(saved.criteria);
                }}
                sx={{
                  flex: 1,
                  minWidth: 0,
                  minHeight: 44,
                  py: 1,
                  flexDirection: "column",
                  alignItems: "flex-start",
                  "&:hover": { bgcolor: "transparent" },
                }}
              >
                <Typography
                  variant="body2"
                  noWrap
                  sx={{ fontWeight: 600, fontSize: "0.84rem", width: "100%" }}
                >
                  {saved.name}
                </Typography>
                <Typography
                  variant="caption"
                  noWrap
                  sx={{ color: "text.secondary", fontSize: "0.74rem", width: "100%" }}
                >
                  {summarizeCriteria(saved.criteria, categories)}
                </Typography>
              </MenuItem>

              <Stack direction="row" spacing={0.25} sx={{ flexShrink: 0 }}>
                <Tooltip title="Rename">
                  <IconButton
                    size="small"
                    aria-label={`Rename saved search ${saved.name}`}
                    onClick={() => openRenameDialog(saved)}
                    sx={{ minWidth: { xs: 44, sm: 34 }, minHeight: { xs: 44, sm: 34 } }}
                  >
                    <EditOutlinedIcon sx={{ fontSize: 17 }} />
                  </IconButton>
                </Tooltip>
                <Tooltip title="Delete">
                  <IconButton
                    size="small"
                    color="error"
                    aria-label={`Delete saved search ${saved.name}`}
                    onClick={() => openDeleteDialog(saved)}
                    sx={{ minWidth: { xs: 44, sm: 34 }, minHeight: { xs: 44, sm: 34 } }}
                  >
                    <DeleteOutlineRoundedIcon sx={{ fontSize: 17 }} />
                  </IconButton>
                </Tooltip>
              </Stack>
            </Box>
          ))
        )}
      </Menu>

      {/* Save / Rename Dialog */}
      <Dialog
        open={dialog.kind === "save" || dialog.kind === "rename"}
        onClose={handleCloseDialog}
        fullWidth
        maxWidth="xs"
        aria-labelledby="saved-search-dialog-title"
      >
        <Box component="form" onSubmit={handleSubmitNameForm} noValidate>
          <DialogTitle id="saved-search-dialog-title">
            {dialog.kind === "rename" ? "Rename saved search" : "Save current search"}
          </DialogTitle>
          <DialogContent>
            <TextField
              autoFocus
              required
              fullWidth
              margin="dense"
              label="Search name"
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                if (fieldError) setFieldError(null);
              }}
              error={Boolean(fieldError)}
              helperText={fieldError || `${nameInput.trim().length}/100 characters`}
              disabled={isNameSaving}
              slotProps={{
                htmlInput: { maxLength: 100 },
              }}
            />
          </DialogContent>
          <DialogActions sx={{ px: 3, pb: 2 }}>
            <Button
              onClick={handleCloseDialog}
              disabled={isNameSaving}
              sx={{ textTransform: "none", fontWeight: 600 }}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant="contained"
              disabled={isNameSaving}
              sx={{ textTransform: "none", fontWeight: 700, boxShadow: "none" }}
            >
              {isNameSaving
                ? "Saving..."
                : dialog.kind === "rename"
                ? "Rename"
                : "Save"}
            </Button>
          </DialogActions>
        </Box>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={dialog.kind === "delete"}
        onClose={handleCloseDialog}
        fullWidth
        maxWidth="xs"
        aria-labelledby="delete-saved-search-title"
      >
        <DialogTitle id="delete-saved-search-title">Delete saved search</DialogTitle>
        <DialogContent>
          <DialogContentText>
            {dialog.kind === "delete"
              ? `Delete saved search "${dialog.target.name}"?`
              : ""}
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            onClick={handleCloseDialog}
            disabled={deleteMutation.isPending}
            sx={{ textTransform: "none", fontWeight: 600 }}
          >
            Cancel
          </Button>
          <Button
            color="error"
            variant="contained"
            disabled={deleteMutation.isPending}
            onClick={() => {
              if (dialog.kind === "delete") {
                deleteMutation.mutate(dialog.target.id);
              }
            }}
            sx={{ textTransform: "none", fontWeight: 700, boxShadow: "none" }}
          >
            {deleteMutation.isPending ? "Deleting..." : "Delete"}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
