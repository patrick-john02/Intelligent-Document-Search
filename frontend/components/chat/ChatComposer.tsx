"use client";

import React, { useRef, useState, useEffect, useCallback } from "react";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import InputBase from "@mui/material/InputBase";
import IconButton from "@mui/material/IconButton";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Tooltip from "@mui/material/Tooltip";
import ClickAwayListener from "@mui/material/ClickAwayListener";
import { alpha } from "@mui/material/styles";

// Icons
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import StopRoundedIcon from "@mui/icons-material/StopRounded";
import AlternateEmailRoundedIcon from "@mui/icons-material/AlternateEmailRounded";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import ClearRoundedIcon from "@mui/icons-material/ClearRounded";

// Subcomponents
import DocumentMentionDropdown from "@/components/chat/DocumentMentionDropdown";
import { MentionableDocument, searchMentionableDocuments } from "@/lib/chatApi";

const MAX_TARGETS = 3;

interface ChatComposerProps {
  onSendMessage: (text: string, targetedDocs: MentionableDocument[]) => void;
  isGenerating: boolean;
  onStopGenerating?: () => void;
  initialText?: string;
}

export default function ChatComposer({
  onSendMessage,
  isGenerating,
  onStopGenerating,
  initialText = "",
}: ChatComposerProps) {
  const [inputText, setInputText] = useState<string>(initialText);
  const [showMentionMenu, setShowMentionMenu] = useState<boolean>(false);
  const [mentionQuery, setMentionQuery] = useState<string>("");
  const [mentionSelectedIndex, setMentionSelectedIndex] = useState<number>(0);
  const [targetedDocs, setTargetedDocs] = useState<MentionableDocument[]>([]);
  const [results, setResults] = useState<MentionableDocument[]>([]);
  const [resultsLoading, setResultsLoading] = useState<boolean>(false);

  const inputRef = useRef<HTMLInputElement | HTMLTextAreaElement | null>(null);
  const openedViaButtonRef = useRef<boolean>(false);

  const [prevInitialText, setPrevInitialText] = useState(initialText);
  if (initialText !== prevInitialText) {
    setPrevInitialText(initialText);
    if (initialText) setInputText(initialText);
  }
  useEffect(() => {
    if (!initialText) return;
    const t = setTimeout(() => inputRef.current?.focus(), 50);
    return () => clearTimeout(t);
  }, [initialText]);

  useEffect(() => {
    if (!showMentionMenu) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setResultsLoading(true);
      searchMentionableDocuments(mentionQuery, 8, controller.signal)
        .then((docs) => {
          setResults(docs);
          setMentionSelectedIndex(0);
        })
        .catch((err) => {
          if ((err as Error)?.name !== "AbortError") setResults([]);
        })
        .finally(() => {
          if (!controller.signal.aborted) setResultsLoading(false);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [showMentionMenu, mentionQuery]);

  const closeMentionMenu = useCallback(() => {
    if (!showMentionMenu) return;
    setShowMentionMenu(false);
    // Clean up a trailing bare "@" inserted solely by the Target button.
    if (openedViaButtonRef.current) {
      openedViaButtonRef.current = false;
      setInputText((prev) => prev.replace(/(^|\s)@$/, ""));
    }
  }, [showMentionMenu]);

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const value = e.target.value;
    setInputText(value);

    const cursor = e.target.selectionStart ?? value.length;
    const textBeforeCursor = value.slice(0, cursor);
    const atMatch = textBeforeCursor.match(/@([a-zA-Z0-9\-_.]*)$/);

    if (atMatch) {
      setMentionQuery(atMatch[1]);
      setShowMentionMenu(true);
      setMentionSelectedIndex(0);
    } else {
      openedViaButtonRef.current = false;
      setShowMentionMenu(false);
    }
  };

  const handleSelectMention = (doc: MentionableDocument) => {
    if (targetedDocs.some((d) => d.id === doc.id) || targetedDocs.length >= MAX_TARGETS) {
      closeMentionMenu();
      return;
    }

    // Strip the typed "@query" trigger so chips remain the single clean source of targeted documents.
    const cursor = inputRef.current?.selectionStart ?? inputText.length;
    const textBeforeCursor = inputText.slice(0, cursor);
    const textAfterCursor = inputText.slice(cursor);
    const strippedBefore = textBeforeCursor.replace(/(^|\s)@([a-zA-Z0-9\-_.]*)$/, "$1");
    const nextText =
      strippedBefore.endsWith(" ") && textAfterCursor.startsWith(" ")
        ? strippedBefore + textAfterCursor.slice(1)
        : strippedBefore + textAfterCursor;

    setInputText(nextText);
    setTargetedDocs((prev) =>
      prev.some((d) => d.id === doc.id) || prev.length >= MAX_TARGETS ? prev : [...prev, doc]
    );
    openedViaButtonRef.current = false;
    setShowMentionMenu(false);

    setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
  };

  const handleTriggerMention = () => {
    if (targetedDocs.length >= MAX_TARGETS) return;
    if (showMentionMenu) {
      closeMentionMenu();
      return;
    }
    openedViaButtonRef.current = true;
    setInputText((prev) => (prev.endsWith(" ") || prev === "" ? `${prev}@` : `${prev} @`));
    setMentionQuery("");
    setShowMentionMenu(true);
    setMentionSelectedIndex(0);
    setTimeout(() => {
      inputRef.current?.focus();
    }, 50);
  };

  const handleClearInput = () => {
    openedViaButtonRef.current = false;
    setInputText("");
    setTargetedDocs([]);
    setShowMentionMenu(false);
    inputRef.current?.focus();
  };

  const handleSubmit = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!inputText.trim() || isGenerating) return;

    const activeDocs = targetedDocs;
    const prompt = inputText;
    openedViaButtonRef.current = false;
    setInputText("");
    setTargetedDocs([]);
    setShowMentionMenu(false);

    onSendMessage(prompt, activeDocs);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (showMentionMenu) {
      const filtered = results;

      if (e.key === "ArrowDown") {
        e.preventDefault();
        if (filtered.length > 0) {
          setMentionSelectedIndex((prev) => (prev + 1) % filtered.length);
        }
        return;
      }
      if (e.key === "ArrowUp") {
        e.preventDefault();
        if (filtered.length > 0) {
          setMentionSelectedIndex((prev) => (prev - 1 + filtered.length) % filtered.length);
        }
        return;
      }
      if ((e.key === "Enter" || e.key === "Tab") && !e.shiftKey) {
        e.preventDefault();
        if (filtered.length > 0 && filtered[mentionSelectedIndex]) {
          handleSelectMention(filtered[mentionSelectedIndex]);
        }
        return;
      }
      if (e.key === "Escape") {
        e.preventDefault();
        closeMentionMenu();
        return;
      }
    }

    if (e.key === "Escape" && isGenerating && onStopGenerating) {
      e.preventDefault();
      onStopGenerating();
      return;
    }

    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const maxTargetsReached = targetedDocs.length >= MAX_TARGETS;
  const selectedDocIds = targetedDocs.map((doc) => doc.id);
  const activeOptionId =
    showMentionMenu && results[mentionSelectedIndex]
      ? `mention-option-${results[mentionSelectedIndex].id}`
      : undefined;

  return (
    <ClickAwayListener onClickAway={closeMentionMenu}>
      <Box sx={{ position: "relative", width: "100%", flexShrink: 0 }}>
        {/* Floating Mention Autocomplete Popover */}
        <DocumentMentionDropdown
          open={showMentionMenu}
          query={mentionQuery}
          docs={results}
          loading={resultsLoading}
          selectedIndex={mentionSelectedIndex}
          selectedDocIds={selectedDocIds}
          maxTargetsReached={maxTargetsReached}
          onSelect={handleSelectMention}
        />

        {/* Single-Surface Composer Card */}
        <Paper
          elevation={0}
          variant="outlined"
          sx={(theme) => ({
            px: { xs: 1.25, sm: 1.75 },
            py: { xs: 1, sm: 1.25 },
            borderRadius: 2.5,
            bgcolor: "background.paper",
            borderColor: showMentionMenu ? "primary.main" : "divider",
            boxShadow: `0 2px 10px ${alpha(theme.palette.common.black, 0.04)}`,
            transition: "border-color 0.18s ease, box-shadow 0.18s ease",
            "&:focus-within": {
              borderColor: "primary.main",
              boxShadow: `0 0 0 3px ${alpha(theme.palette.primary.main, 0.1)}`,
            },
          })}
        >
          {/* Active Targeted Documents Strip */}
          {targetedDocs.length > 0 && (
            <Box
              sx={{
                display: "flex",
                alignItems: "center",
                gap: 0.75,
                mb: 1,
                pb: 0.75,
                borderBottom: "1px solid",
                borderColor: (theme) => alpha(theme.palette.divider, 0.6),
                flexWrap: "wrap",
              }}
            >
              {targetedDocs.map((doc) => (
                <Chip
                  key={doc.id}
                  icon={<DescriptionOutlinedIcon sx={{ fontSize: "14px !important" }} />}
                  label={doc.title}
                  title={doc.shelfLocation ? `${doc.title} · ${doc.shelfLocation}` : doc.title}
                  color="primary"
                  variant="outlined"
                  size="small"
                  onDelete={() => setTargetedDocs((prev) => prev.filter((d) => d.id !== doc.id))}
                  deleteIcon={<CloseRoundedIcon sx={{ fontSize: "14px !important" }} />}
                  sx={{
                    fontWeight: 600,
                    borderRadius: 1.5,
                    fontSize: "0.74rem",
                    maxWidth: { xs: 220, sm: 320 },
                    "& .MuiChip-label": {
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    },
                  }}
                />
              ))}
              <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.7rem" }}>
                Scoped to {targetedDocs.length} of {MAX_TARGETS} {targetedDocs.length === 1 ? "document" : "documents"}
              </Typography>
            </Box>
          )}

          <form onSubmit={handleSubmit}>
            {/* Borderless Multiline Input */}
            <InputBase
              fullWidth
              multiline
              inputRef={inputRef}
              minRows={1}
              maxRows={6}
              value={inputText}
              onChange={handleInputChange}
              onKeyDown={handleKeyDown}
              placeholder="Ask about directives, policies, or type @ to target a document…"
              inputProps={{
                "aria-label": "Chat prompt input",
                "aria-expanded": showMentionMenu,
                "aria-activedescendant": activeOptionId,
              }}
              sx={{
                fontSize: "0.92rem",
                lineHeight: 1.55,
                px: 0.25,
                py: 0.25,
                color: "text.primary",
              }}
            />

            {/* Streamlined Bottom Action Row */}
            <Box
              sx={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                mt: 0.75,
                gap: 1,
              }}
            >
              {/* Left Toolbar Actions */}
              <Stack direction="row" spacing={0.5} sx={{ alignItems: "center" }}>
                <Tooltip
                  title={
                    maxTargetsReached
                      ? `Maximum ${MAX_TARGETS} documents per message`
                      : "Target a specific archive document (@)"
                  }
                >
                  <span>
                    <Button
                      size="small"
                      startIcon={<AlternateEmailRoundedIcon sx={{ fontSize: 15 }} />}
                      onClick={handleTriggerMention}
                      disabled={maxTargetsReached}
                      variant={showMentionMenu ? "contained" : "outlined"}
                      color="primary"
                      sx={{
                        fontSize: "0.76rem",
                        textTransform: "none",
                        borderRadius: 1.5,
                        px: { xs: 1, sm: 1.25 },
                        minHeight: 34,
                        fontWeight: 600,
                      }}
                    >
                      <Box component="span" sx={{ display: { xs: "inline", sm: "none" } }}>
                        Target
                      </Box>
                      <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
                        Target document
                      </Box>
                    </Button>
                  </span>
                </Tooltip>

                {(inputText.length > 0 || targetedDocs.length > 0) && (
                  <Tooltip title="Clear draft">
                    <IconButton
                      size="small"
                      onClick={handleClearInput}
                      sx={{
                        width: 34,
                        height: 34,
                        color: "text.secondary",
                        "&:hover": { color: "text.primary" },
                      }}
                      aria-label="Clear draft"
                    >
                      <ClearRoundedIcon sx={{ fontSize: 16 }} />
                    </IconButton>
                  </Tooltip>
                )}
              </Stack>

              {/* Right Toolbar Actions: Subtle Key Hint & Send/Stop */}
              <Stack direction="row" spacing={1.25} sx={{ alignItems: "center" }}>
                <Typography
                  variant="caption"
                  sx={{
                    color: "text.disabled",
                    fontSize: "0.7rem",
                    display: { xs: "none", sm: "inline-block" },
                    userSelect: "none",
                  }}
                >
                  Shift + ↵ for newline
                </Typography>

                {isGenerating ? (
                  <Tooltip title="Stop generating (Esc)">
                    <IconButton
                      onClick={onStopGenerating}
                      color="error"
                      sx={{
                        borderRadius: 2,
                        bgcolor: "error.main",
                        color: "error.contrastText",
                        width: { xs: 40, sm: 36 },
                        height: { xs: 40, sm: 36 },
                        flexShrink: 0,
                        "&:hover": {
                          bgcolor: "error.dark",
                        },
                      }}
                      aria-label="Stop generation"
                    >
                      <StopRoundedIcon sx={{ fontSize: 18 }} />
                    </IconButton>
                  </Tooltip>
                ) : (
                  <Tooltip title="Send message (Enter)">
                    <span>
                      <IconButton
                        type="submit"
                        color="primary"
                        disabled={!inputText.trim()}
                        sx={{
                          borderRadius: 2,
                          bgcolor: "primary.main",
                          color: "primary.contrastText",
                          width: { xs: 40, sm: 36 },
                          height: { xs: 40, sm: 36 },
                          flexShrink: 0,
                          "&:hover": {
                            bgcolor: "primary.dark",
                          },
                          "&.Mui-disabled": {
                            bgcolor: "action.disabledBackground",
                            color: "action.disabled",
                          },
                        }}
                        aria-label="Send message"
                      >
                        <SendRoundedIcon sx={{ fontSize: 16 }} />
                      </IconButton>
                    </span>
                  </Tooltip>
                )}
              </Stack>
            </Box>
          </form>
        </Paper>
      </Box>
    </ClickAwayListener>
  );
}
