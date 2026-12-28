"use client";

import React, { useState } from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Divider from "@mui/material/Divider";
import Menu from "@mui/material/Menu";
import MenuItem from "@mui/material/MenuItem";
import List from "@mui/material/List";
import ListItem from "@mui/material/ListItem";
import ListItemButton from "@mui/material/ListItemButton";
import ListItemIcon from "@mui/material/ListItemIcon";
import ListItemText from "@mui/material/ListItemText";
import Drawer from "@mui/material/Drawer";
import Dialog from "@mui/material/Dialog";
import DialogTitle from "@mui/material/DialogTitle";
import DialogContent from "@mui/material/DialogContent";
import DialogContentText from "@mui/material/DialogContentText";
import DialogActions from "@mui/material/DialogActions";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import { alpha } from "@mui/material/styles";

// Icons
import EditNoteRoundedIcon from "@mui/icons-material/EditNoteRounded";
import MoreHorizRoundedIcon from "@mui/icons-material/MoreHorizRounded";
import DriveFileRenameOutlineRoundedIcon from "@mui/icons-material/DriveFileRenameOutlineRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";

export interface ConversationItem {
  id: string;
  isRestricted?: boolean;
  title: string;
  date: string;
}

interface ConversationSidebarProps {
  conversations: ConversationItem[];
  activeId: string;
  onSelect: (id: string) => void;
  onNewChat: () => void;
  onRename?: (id: string, newTitle: string) => Promise<void> | void;
  onDelete?: (id: string) => Promise<void> | void;
  mobileOpen?: boolean;
  onMobileClose?: () => void;
}

export default function ConversationSidebar({
  conversations,
  activeId,
  onSelect,
  onNewChat,
  onRename,
  onDelete,
  mobileOpen = false,
  onMobileClose,
}: ConversationSidebarProps) {
  // Context Menu State
  const [menuAnchorEl, setMenuAnchorEl] = useState<HTMLElement | null>(null);
  const [selectedConv, setSelectedConv] = useState<ConversationItem | null>(null);

  // Rename Dialog State
  const [isRenameOpen, setIsRenameOpen] = useState<boolean>(false);
  const [renameTitle, setRenameTitle] = useState<string>("");
  const [isSubmittingRename, setIsSubmittingRename] = useState<boolean>(false);

  // Delete Confirmation State
  const [isDeleteOpen, setIsDeleteOpen] = useState<boolean>(false);
  const [isSubmittingDelete, setIsSubmittingDelete] = useState<boolean>(false);

  const isMenuOpen = Boolean(menuAnchorEl);

  const handleOpenMenu = (e: React.MouseEvent<HTMLElement>, conv: ConversationItem) => {
    e.stopPropagation();
    setMenuAnchorEl(e.currentTarget);
    setSelectedConv(conv);
  };

  const handleCloseMenu = () => {
    setMenuAnchorEl(null);
  };

  // --- Rename Handlers ---
  const handleOpenRename = () => {
    if (!selectedConv) return;
    setRenameTitle(selectedConv.title);
    setIsRenameOpen(true);
    handleCloseMenu();
  };

  const handleCloseRename = () => {
    if (isSubmittingRename) return;
    setIsRenameOpen(false);
    setRenameTitle("");
    setSelectedConv(null);
  };

  const handleConfirmRename = async () => {
    if (!selectedConv || !renameTitle.trim() || !onRename) return;
    if (renameTitle.trim() === selectedConv.title) {
      handleCloseRename();
      return;
    }
    setIsSubmittingRename(true);
    try {
      await onRename(selectedConv.id, renameTitle.trim());
      handleCloseRename();
    } catch (err) {
      console.error("Failed to rename conversation", err);
    } finally {
      setIsSubmittingRename(false);
    }
  };

  // --- Delete Handlers ---
  const handleOpenDelete = () => {
    if (!selectedConv) return;
    setIsDeleteOpen(true);
    handleCloseMenu();
  };

  const handleCloseDelete = () => {
    if (isSubmittingDelete) return;
    setIsDeleteOpen(false);
    setSelectedConv(null);
  };

  const handleConfirmDelete = async () => {
    if (!selectedConv || !onDelete) return;
    setIsSubmittingDelete(true);
    try {
      await onDelete(selectedConv.id);
      handleCloseDelete();
    } catch (err) {
      console.error("Failed to delete conversation", err);
    } finally {
      setIsSubmittingDelete(false);
    }
  };

  const handleSelectItem = (id: string) => {
    onSelect(id);
    onMobileClose?.();
  };

  const handleStartNewChat = () => {
    onNewChat();
    onMobileClose?.();
  };

  const renderSidebarBody = (showCloseButton: boolean) => (
    <>
      {/* 1. Header with Title and New Chat action */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          px: 0.5,
          mb: 1.25,
          gap: 1,
        }}
      >
        <Typography
          variant="subtitle2"
          sx={{
            fontWeight: 700,
            fontSize: "0.86rem",
            color: "text.primary",
            letterSpacing: "-0.01em",
          }}
        >
          Conversations
        </Typography>

        {showCloseButton && onMobileClose && (
          <IconButton
            onClick={onMobileClose}
            size="small"
            aria-label="Close conversations drawer"
            sx={{ color: "text.secondary" }}
          >
            <CloseRoundedIcon sx={{ fontSize: 18 }} />
          </IconButton>
        )}
      </Box>

      <Button
        variant="outlined"
        fullWidth
        size="small"
        startIcon={<EditNoteRoundedIcon sx={{ fontSize: 18 }} />}
        onClick={handleStartNewChat}
        sx={{
          justifyContent: "flex-start",
          borderRadius: 1.5,
          py: 0.75,
          px: 1.25,
          mb: 1.25,
          fontSize: "0.82rem",
          fontWeight: 600,
          textTransform: "none",
          color: "text.primary",
          borderColor: "divider",
          "&:hover": {
            borderColor: "primary.main",
            bgcolor: "action.hover",
          },
        }}
      >
        New Chat
      </Button>

      <Divider sx={{ mb: 1 }} />

      {/* 2. Semantic Conversation List */}
      <Box
        sx={{
          flex: 1,
          minHeight: 0,
          overflowY: "auto",
          pr: 0.25,
        }}
      >
        {conversations.length > 0 ? (
          <List dense disablePadding sx={{ display: "flex", flexDirection: "column", gap: 0.5 }}>
            {conversations.map((conv) => {
              const isSelected = conv.id === activeId;
              const isItemMenuOpen = selectedConv?.id === conv.id && isMenuOpen;

              return (
                <ListItem
                  key={conv.id}
                  disablePadding
                  secondaryAction={
                    !conv.isRestricted && (onRename || onDelete) && (
                      <Tooltip title="Conversation options">
                        <IconButton
                          edge="end"
                          size="small"
                          className="conv-actions"
                          onClick={(e) => handleOpenMenu(e, conv)}
                          sx={{
                            p: 0.5,
                            borderRadius: 1,
                            color: isItemMenuOpen ? "primary.main" : "text.secondary",
                            bgcolor: isItemMenuOpen ? "action.selected" : "transparent",
                            "&:hover": {
                              bgcolor: "action.hover",
                              color: "text.primary",
                            },
                          }}
                          aria-label={`Options for ${conv.title}`}
                        >
                          <MoreHorizRoundedIcon sx={{ fontSize: 16 }} />
                        </IconButton>
                      </Tooltip>
                    )
                  }
                  sx={{
                    "& .conv-actions": {
                      opacity: { xs: 1, md: isItemMenuOpen || isSelected ? 1 : 0 },
                      transition: "opacity 0.15s ease",
                    },
                    "&:hover .conv-actions, &:focus-within .conv-actions": {
                      opacity: 1,
                    },
                  }}
                >
                  <ListItemButton
                    selected={isSelected}
                    aria-current={isSelected ? "page" : undefined}
                    onClick={() => handleSelectItem(conv.id)}
                    sx={(theme) => ({
                      px: 1.25,
                      py: 0.85,
                      pr: onRename || onDelete ? 4.5 : 1.25,
                      borderRadius: 1.25,
                      border: "1px solid",
                      borderColor: isSelected ? alpha(theme.palette.primary.main, 0.22) : "transparent",
                      borderLeft: "3px solid",
                      borderLeftColor: isSelected ? "primary.main" : "transparent",
                      "&.Mui-selected": {
                        bgcolor: alpha(theme.palette.primary.main, 0.07),
                        "&:hover": {
                          bgcolor: alpha(theme.palette.primary.main, 0.11),
                        },
                      },
                    })}
                  >
                    <ListItemText
                      primary={conv.title}
                      secondary={conv.date}
                      slotProps={{
                        primary: {
                          variant: "body2",
                          noWrap: true,
                          sx: {
                            fontWeight: isSelected ? 700 : 500,
                            color: isSelected ? "primary.main" : "text.primary",
                            fontSize: "0.82rem",
                            lineHeight: 1.35,
                          },
                        },
                        secondary: {
                          variant: "caption",
                          noWrap: true,
                          sx: {
                            color: "text.secondary",
                            fontSize: "0.68rem",
                            display: "block",
                          },
                        },
                      }}
                    />
                  </ListItemButton>
                </ListItem>
              );
            })}
          </List>
        ) : (
          <Box sx={{ p: 2, textAlign: "center", my: "auto" }}>
            <ChatBubbleOutlineRoundedIcon sx={{ fontSize: 24, color: "text.disabled", mb: 0.5 }} />
            <Typography variant="caption" sx={{ color: "text.secondary", display: "block", fontWeight: 600 }}>
              No conversations yet
            </Typography>
            <Typography variant="caption" sx={{ color: "text.disabled", fontSize: "0.7rem", display: "block", mt: 0.25 }}>
              Start a new chat to begin
            </Typography>
          </Box>
        )}
      </Box>
    </>
  );

  return (
    <>
      {/* Desktop persistent rail */}
      <Paper
        variant="outlined"
        sx={{
          width: 260,
          borderRadius: 2,
          bgcolor: "background.paper",
          borderColor: "divider",
          p: 1.5,
          height: "100%",
          display: { xs: "none", md: "flex" },
          flexDirection: "column",
          flexShrink: 0,
          overflow: "hidden",
        }}
      >
        {renderSidebarBody(false)}
      </Paper>

      {/* Mobile temporary drawer */}
      <Drawer
        variant="temporary"
        open={mobileOpen}
        onClose={onMobileClose}
        ModalProps={{ keepMounted: true }}
        sx={{
          display: { xs: "block", md: "none" },
          zIndex: (theme) => theme.zIndex.drawer + 2,
          "& .MuiDrawer-paper": {
            width: 280,
            maxWidth: "85vw",
            p: 1.5,
            display: "flex",
            flexDirection: "column",
            bgcolor: "background.paper",
          },
        }}
      >
        {renderSidebarBody(true)}
      </Drawer>

      {/* 3-Dots Context Menu */}
      <Menu
        anchorEl={menuAnchorEl}
        open={isMenuOpen}
        onClose={handleCloseMenu}
        transformOrigin={{ horizontal: "right", vertical: "top" }}
        anchorOrigin={{ horizontal: "right", vertical: "bottom" }}
        slotProps={{
          paper: {
            elevation: 4,
            sx: {
              borderRadius: 1.5,
              minWidth: 140,
              py: 0.5,
              border: "1px solid",
              borderColor: "divider",
            },
          },
        }}
      >
        {onRename && (
          <MenuItem onClick={handleOpenRename} sx={{ py: 0.75, px: 1.5 }}>
            <ListItemIcon sx={{ minWidth: 28, color: "text.secondary" }}>
              <DriveFileRenameOutlineRoundedIcon sx={{ fontSize: 18 }} />
            </ListItemIcon>
            <Typography variant="body2" sx={{ fontSize: "0.82rem", fontWeight: 600 }}>
              Rename
            </Typography>
          </MenuItem>
        )}

        {onDelete && (
          <MenuItem onClick={handleOpenDelete} sx={{ py: 0.75, px: 1.5, color: "error.main" }}>
            <ListItemIcon sx={{ minWidth: 28, color: "error.main" }}>
              <DeleteOutlineRoundedIcon sx={{ fontSize: 18 }} />
            </ListItemIcon>
            <Typography variant="body2" sx={{ fontSize: "0.82rem", fontWeight: 600, color: "error.main" }}>
              Delete
            </Typography>
          </MenuItem>
        )}
      </Menu>

      {/* Rename Dialog */}
      <Dialog
        open={isRenameOpen}
        onClose={handleCloseRename}
        maxWidth="xs"
        fullWidth
        slotProps={{
          paper: {
            sx: { borderRadius: 2, p: 0.5 },
          },
        }}
      >
        <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem", pb: 1 }}>
          Rename Conversation
        </DialogTitle>
        <DialogContent sx={{ pb: 1 }}>
          <TextField
            autoFocus
            fullWidth
            size="small"
            label="Inquiry Title"
            value={renameTitle}
            onChange={(e) => setRenameTitle(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                handleConfirmRename();
              }
            }}
            disabled={isSubmittingRename}
            sx={{ mt: 1 }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            size="small"
            onClick={handleCloseRename}
            disabled={isSubmittingRename}
            sx={{ textTransform: "none", color: "text.secondary" }}
          >
            Cancel
          </Button>
          <Button
            size="small"
            variant="contained"
            onClick={handleConfirmRename}
            disabled={!renameTitle.trim() || isSubmittingRename}
            sx={{ textTransform: "none", fontWeight: 700, borderRadius: 1.25 }}
          >
            {isSubmittingRename ? "Saving..." : "Save"}
          </Button>
        </DialogActions>
      </Dialog>

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={isDeleteOpen}
        onClose={handleCloseDelete}
        maxWidth="xs"
        fullWidth
        slotProps={{
          paper: {
            sx: { borderRadius: 2, p: 0.5 },
          },
        }}
      >
        <DialogTitle sx={{ fontWeight: 700, fontSize: "1rem", pb: 1 }}>
          Delete Conversation?
        </DialogTitle>
        <DialogContent sx={{ pb: 1 }}>
          <DialogContentText sx={{ fontSize: "0.85rem", color: "text.secondary" }}>
            Are you sure you want to delete{" "}
            <strong>&ldquo;{selectedConv?.title}&rdquo;</strong>? All associated messages and cited excerpts will be permanently removed.
          </DialogContentText>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button
            size="small"
            onClick={handleCloseDelete}
            disabled={isSubmittingDelete}
            sx={{ textTransform: "none", color: "text.secondary" }}
          >
            Cancel
          </Button>
          <Button
            size="small"
            variant="contained"
            color="error"
            onClick={handleConfirmDelete}
            disabled={isSubmittingDelete}
            sx={{ textTransform: "none", fontWeight: 700, borderRadius: 1.25 }}
          >
            {isSubmittingDelete ? "Deleting..." : "Delete"}
          </Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
