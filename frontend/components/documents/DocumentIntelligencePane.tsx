"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import Box from "@mui/material/Box";
import Paper from "@mui/material/Paper";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import Chip from "@mui/material/Chip";
import Button from "@mui/material/Button";
import IconButton from "@mui/material/IconButton";
import Tooltip from "@mui/material/Tooltip";
import Divider from "@mui/material/Divider";
import TextField from "@mui/material/TextField";
import InputAdornment from "@mui/material/InputAdornment";
import Avatar from "@mui/material/Avatar";
import Badge from "@mui/material/Badge";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import LinearProgress from "@mui/material/LinearProgress";
import Alert from "@mui/material/Alert";
import Drawer from "@mui/material/Drawer";
import Skeleton from "@mui/material/Skeleton";
import CircularProgress from "@mui/material/CircularProgress";
import useMediaQuery from "@mui/material/useMediaQuery";
import { useTheme, alpha } from "@mui/material/styles";

// Icons
import CloseRoundedIcon from "@mui/icons-material/CloseRounded";
import OpenInFullRoundedIcon from "@mui/icons-material/OpenInFullRounded";
import CloseFullscreenRoundedIcon from "@mui/icons-material/CloseFullscreenRounded";
import RestartAltRoundedIcon from "@mui/icons-material/RestartAltRounded";
import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import SendRoundedIcon from "@mui/icons-material/SendRounded";
import StopRoundedIcon from "@mui/icons-material/StopRounded";
import DescriptionOutlinedIcon from "@mui/icons-material/DescriptionOutlined";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import CheckRoundedIcon from "@mui/icons-material/CheckRounded";
import FolderOutlinedIcon from "@mui/icons-material/FolderOutlined";
import FactCheckOutlinedIcon from "@mui/icons-material/FactCheckOutlined";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import PictureAsPdfRoundedIcon from "@mui/icons-material/PictureAsPdfRounded";
import TableChartRoundedIcon from "@mui/icons-material/TableChartRounded";
import ArticleRoundedIcon from "@mui/icons-material/ArticleRounded";
import DeleteOutlineRoundedIcon from "@mui/icons-material/DeleteOutlineRounded";
import RestoreFromTrashRoundedIcon from "@mui/icons-material/RestoreFromTrashRounded";
import DownloadRoundedIcon from "@mui/icons-material/DownloadRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";
import MenuBookOutlinedIcon from "@mui/icons-material/MenuBookOutlined";

import { ArchiveDocument } from "./types";
import {
  formatFileFormatLabel,
  formatOrderNo,
  getClearanceChipColor,
} from "./documentsUtils";
import { ApiError, streamApi } from "@/lib/api";
import type { ChatCitation } from "@/lib/chatApi";
import { getLatestForVersion } from "@/lib/archiveReviewApi";
import { SYSTEM_AGENTS } from "@/lib/agentsConfig";

export type IntelligenceTab = "dossier" | "mayumi" | "audit";

interface PaneMessage {
  id: string;
  sender: "user" | "assistant";
  text: string;
  timestamp: string;
  citations?: ChatCitation[];
  isError?: boolean;
}

interface DocumentIntelligencePaneProps {
  open: boolean;
  onClose: () => void;
  document: ArchiveDocument | null;
  activeScopeLabel?: string;
  activeTab: IntelligenceTab;
  onTabChange: (tab: IntelligenceTab) => void;
  onOpenDocument?: (doc: ArchiveDocument) => void;
  onDownloadDocument?: (doc: ArchiveDocument) => void;
  onDeleteDocument?: (doc: ArchiveDocument) => void;
  onRestoreDocument?: (doc: ArchiveDocument) => void;
  canDeleteDocument?: (doc: ArchiveDocument) => boolean;
  isMutatingDocument?: boolean;
}

const MAYUMI_ACCENT =
  SYSTEM_AGENTS.find((a) => a.id === "mayumi")?.accentColor ?? "#EC4899";

// Strip leaked <think>...</think> blocks from reasoning models
const cleanAiText = (text: string): string =>
  text.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim();

const formatNow = () =>
  new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

let paneMessageSeq = 0;
const nextPaneMessageId = (prefix: string) => `${prefix}-${++paneMessageSeq}`;

interface ScopedChatState {
  scopeKey: string;
  conversationId: number | null;
  messages: PaneMessage[];
  isStreaming: boolean;
  streamStatus: string | null;
}

export default function DocumentIntelligencePane({
  open,
  onClose,
  document,
  activeScopeLabel,
  activeTab,
  onTabChange,
  onOpenDocument,
  onDownloadDocument,
  onDeleteDocument,
  onRestoreDocument,
  canDeleteDocument,
  isMutatingDocument = false,
}: DocumentIntelligencePaneProps) {
  const theme = useTheme();
  const isMobile = useMediaQuery(theme.breakpoints.down("lg"));

  const scopeKey = `${open ? "open" : "closed"}:${document ? String(document.id) : "archive"}`;

  const [isExpanded, setIsExpanded] = useState<boolean>(false);
  const [chatState, setChatState] = useState<ScopedChatState>({
    scopeKey,
    conversationId: null,
    messages: [],
    isStreaming: false,
    streamStatus: null,
  });
  const [inputText, setInputText] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [notification, setNotification] = useState<string | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Derive scoped chat values so switching documents/closing resets cleanly without setState in useEffect
  const isCurrentScope = chatState.scopeKey === scopeKey;
  const messages = isCurrentScope ? chatState.messages : [];
  const conversationId = isCurrentScope ? chatState.conversationId : null;
  const isStreaming = isCurrentScope ? chatState.isStreaming : false;
  const streamStatus = isCurrentScope ? chatState.streamStatus : null;

  const updateScopedChat = useCallback(
    (targetScope: string, updater: (prev: ScopedChatState) => ScopedChatState) => {
      setChatState((prev) => {
        const base: ScopedChatState =
          prev.scopeKey === targetScope
            ? prev
            : {
                scopeKey: targetScope,
                conversationId: null,
                messages: [],
                isStreaming: false,
                streamStatus: null,
              };
        return updater(base);
      });
    },
    []
  );

  const cancelStream = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    updateScopedChat(scopeKey, (prev) => ({
      ...prev,
      isStreaming: false,
      streamStatus: null,
    }));
  }, [scopeKey, updateScopedChat]);

  // Abort any active SSE stream when switching documents, closing, or unmounting
  useEffect(() => {
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
    };
  }, [scopeKey]);

  // Auto-scroll Mayumi chat on new tokens
  useEffect(() => {
    if (activeTab === "mayumi") {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, streamStatus, activeTab]);

  // Fetch real Alon archive proposal when inspecting the Custody tab
  const proposalVersionId = document?.currentVersionId;
  const proposalQuery = useQuery({
    queryKey: ["archive-proposal", "version", proposalVersionId],
    queryFn: async () => {
      if (!proposalVersionId) return null;
      try {
        return await getLatestForVersion(proposalVersionId);
      } catch (err) {
        if (err instanceof ApiError && err.status === 404) return null;
        throw err;
      }
    },
    enabled: open && activeTab === "audit" && Boolean(proposalVersionId),
    staleTime: 30_000,
    retry: false,
  });

  const quickPrompts = document
    ? [
        "Summarize the key directives in this document",
        "List the main requirements and deadlines",
        "Who are the target offices or entities?",
        "What statutory basis or references are cited?",
      ]
    : [
        "Summarize recent indexed directives",
        "Find records related to assessment guidelines",
        "Which archived documents cover retention rules?",
      ];

  const handleSendMessage = async (textToSend?: string) => {
    const prompt = (textToSend ?? inputText).trim();
    if (!prompt || isStreaming) return;

    const targetScope = scopeKey;
    const userMsg: PaneMessage = {
      id: nextPaneMessageId("user"),
      sender: "user",
      timestamp: formatNow(),
      text: prompt,
    };
    const aiTempId = nextPaneMessageId("ai");

    updateScopedChat(targetScope, (prev) => ({
      ...prev,
      messages: [...prev.messages, userMsg],
      isStreaming: true,
      streamStatus: "Connecting to archive assistant…",
    }));
    setInputText("");

    const controller = new AbortController();
    abortControllerRef.current = controller;

    let rawAi = "";
    const attachmentIds = typeof document?.id === "number" ? [document.id] : [];

    try {
      await streamApi(
        "/chat/talk/stream",
        {
          content: prompt,
          conversation_id: conversationId,
          attachment_ids: attachmentIds,
        },
        (event, data) => {
          if (controller.signal.aborted) return;

          if (event === "meta" && typeof data?.conversation_id === "number") {
            updateScopedChat(targetScope, (prev) => ({
              ...prev,
              conversationId: data.conversation_id,
            }));
            return;
          }
          if (event === "status" && typeof data?.text === "string") {
            updateScopedChat(targetScope, (prev) => ({
              ...prev,
              streamStatus: data.text,
            }));
            return;
          }
          if (event === "reset") {
            rawAi = "";
            updateScopedChat(targetScope, (prev) => ({
              ...prev,
              messages: prev.messages.filter((m) => m.id !== aiTempId),
            }));
            return;
          }
          if (event === "token" && typeof data?.text === "string") {
            rawAi += data.text;
            const visible = cleanAiText(rawAi);
            if (!visible) return;
            updateScopedChat(targetScope, (prev) => {
              const exists = prev.messages.some((m) => m.id === aiTempId);
              return {
                ...prev,
                messages: exists
                  ? prev.messages.map((m) => (m.id === aiTempId ? { ...m, text: visible } : m))
                  : [
                      ...prev.messages,
                      { id: aiTempId, sender: "assistant", timestamp: formatNow(), text: visible },
                    ],
              };
            });
            return;
          }
          if (event === "error") {
            const errMsg = typeof data?.message === "string" ? data.message : "Assistant error.";
            updateScopedChat(targetScope, (prev) => ({
              ...prev,
              messages: [
                ...prev.messages.filter((m) => m.id !== aiTempId),
                {
                  id: nextPaneMessageId("err"),
                  sender: "assistant",
                  timestamp: formatNow(),
                  text: errMsg,
                  isError: true,
                },
              ],
            }));
            return;
          }
          if (event === "done") {
            const assistantMessage = data?.assistant_message;
            const finalText = cleanAiText(assistantMessage?.content || rawAi || "No response returned.");
            const citations: ChatCitation[] = Array.isArray(assistantMessage?.citations)
              ? assistantMessage.citations
              : [];
            const finalMsg: PaneMessage = {
              id: assistantMessage?.id ? String(assistantMessage.id) : aiTempId,
              sender: "assistant",
              timestamp: formatNow(),
              text: finalText,
              citations,
            };
            updateScopedChat(targetScope, (prev) => ({
              ...prev,
              messages: prev.messages.some((m) => m.id === aiTempId)
                ? prev.messages.map((m) => (m.id === aiTempId ? finalMsg : m))
                : [...prev.messages, finalMsg],
            }));
          }
        },
        controller.signal
      );
    } catch (err) {
      if ((err as Error)?.name === "AbortError") return;
      const msg =
        err instanceof ApiError
          ? err.message
          : "Could not reach the AI service. Please verify the backend is running.";
      updateScopedChat(targetScope, (prev) => ({
        ...prev,
        messages: [
          ...prev.messages.filter((m) => m.id !== aiTempId),
          {
            id: nextPaneMessageId("err"),
            sender: "assistant",
            timestamp: formatNow(),
            text: msg,
            isError: true,
          },
        ],
      }));
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
        updateScopedChat(targetScope, (prev) => ({
          ...prev,
          isStreaming: false,
          streamStatus: null,
        }));
      }
    }
  };

  const handleCopyText = async (id: string, text: string) => {
    if (!navigator.clipboard) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      /* ignore clipboard denial */
    }
  };

  const handleCopyCitation = async () => {
    if (!document || !navigator.clipboard) return;
    const issuer = document.uploadedBy?.office || document.uploadedBy?.division || "Archival Records";
    const orderPart = formatOrderNo(document.orderNo) ? `Issuance No. ${formatOrderNo(document.orderNo)}, ` : "";
    const seriesPart = document.seriesYear ? `Series ${document.seriesYear}. ` : "";
    const shelfPart = document.shelfLocation ? `Physical Location: ${document.shelfLocation}.` : "";
    const citation = `${issuer}, "${document.title}", ${orderPart}${seriesPart}${shelfPart}`.trim();
    try {
      await navigator.clipboard.writeText(citation);
      setNotification("Archival citation copied to clipboard.");
      setTimeout(() => setNotification(null), 3000);
    } catch {
      /* ignore clipboard denial */
    }
  };

  if (!open) return null;

  const displayOrderNo = formatOrderNo(document?.orderNo);

  const panelContent = (
    <Box sx={{ display: "flex", flexDirection: "column", height: "100%", overflow: "hidden" }}>
      {/* 1. Unified Intelligence Header */}
      <Box
        sx={{
          px: 2,
          py: 1.5,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          borderBottom: "1px solid",
          borderColor: "divider",
          bgcolor:
            activeTab === "mayumi"
              ? alpha(MAYUMI_ACCENT, 0.05)
              : theme.palette.mode === "dark"
              ? alpha(theme.palette.common.white, 0.02)
              : alpha(theme.palette.common.black, 0.015),
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, minWidth: 0 }}>
          {activeTab === "mayumi" ? (
            <Badge
              overlap="circular"
              anchorOrigin={{ vertical: "bottom", horizontal: "right" }}
              variant="dot"
              sx={{
                "& .MuiBadge-badge": {
                  bgcolor: "success.main",
                  boxShadow: `0 0 0 2px ${theme.palette.background.paper}`,
                  width: 9,
                  height: 9,
                  borderRadius: "50%",
                },
              }}
            >
              <Avatar
                src="/mayumi.png"
                alt="Mayumi"
                sx={{
                  width: 36,
                  height: 36,
                  border: `2px solid ${MAYUMI_ACCENT}`,
                }}
              />
            </Badge>
          ) : activeTab === "audit" ? (
            <Avatar sx={{ width: 36, height: 36, bgcolor: alpha(theme.palette.info.main, 0.12), color: "info.main" }}>
              <FactCheckOutlinedIcon sx={{ fontSize: 20 }} />
            </Avatar>
          ) : (
            <Avatar sx={{ width: 36, height: 36, bgcolor: alpha(theme.palette.primary.main, 0.1), color: "primary.main" }}>
              <DescriptionOutlinedIcon sx={{ fontSize: 20 }} />
            </Avatar>
          )}

          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={0.75} sx={{ alignItems: "center" }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 800, fontSize: "0.9rem", lineHeight: 1.2 }}>
                {activeTab === "mayumi"
                  ? "Mayumi AI"
                  : activeTab === "audit"
                  ? "Processing & Custody"
                  : "Document Dossier"}
              </Typography>
              {activeTab === "mayumi" && (
                <Chip
                  label={document ? "Scoped" : "Archive"}
                  size="small"
                  sx={{
                    height: 18,
                    fontSize: "0.65rem",
                    fontWeight: 700,
                    bgcolor: alpha(MAYUMI_ACCENT, 0.14),
                    color: MAYUMI_ACCENT,
                    borderRadius: 1,
                  }}
                />
              )}
            </Stack>

            <Typography
              variant="caption"
              noWrap
              sx={{
                display: "block",
                color: "text.secondary",
                fontSize: "0.72rem",
                fontWeight: 600,
                maxWidth: { xs: 190, sm: 250, lg: isExpanded ? 360 : 210 },
              }}
            >
              {document
                ? [displayOrderNo, document.title].filter(Boolean).join(" · ")
                : activeScopeLabel || "Digital Archive Custody"}
            </Typography>
          </Box>
        </Box>

        <Stack direction="row" spacing={0.25} sx={{ alignItems: "center", flexShrink: 0 }}>
          {activeTab === "mayumi" && (
            <Tooltip title="New conversation">
              <IconButton
                size="small"
                aria-label="Reset conversation"
                onClick={() => {
                  cancelStream();
                  setChatState({
                    scopeKey,
                    conversationId: null,
                    messages: [],
                    isStreaming: false,
                    streamStatus: null,
                  });
                }}
                sx={{ color: "text.secondary" }}
              >
                <RestartAltRoundedIcon fontSize="small" />
              </IconButton>
            </Tooltip>
          )}

          {!isMobile && (
            <Tooltip title={isExpanded ? "Standard width" : "Expand pane"}>
              <IconButton
                size="small"
                aria-label={isExpanded ? "Restore standard pane width" : "Expand pane width"}
                onClick={() => setIsExpanded(!isExpanded)}
                sx={{ color: "text.secondary" }}
              >
                {isExpanded ? (
                  <CloseFullscreenRoundedIcon fontSize="small" />
                ) : (
                  <OpenInFullRoundedIcon fontSize="small" />
                )}
              </IconButton>
            </Tooltip>
          )}

          <Tooltip title="Close panel">
            <IconButton
              size="small"
              aria-label="Close intelligence pane"
              onClick={onClose}
              sx={{ color: "text.secondary" }}
            >
              <CloseRoundedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
      </Box>

      {/* 2. Navigation Tabs */}
      <Box sx={{ borderBottom: "1px solid", borderColor: "divider", bgcolor: "background.paper" }}>
        <Tabs
          value={activeTab}
          onChange={(_, val: IntelligenceTab) => onTabChange(val)}
          variant="fullWidth"
          aria-label="Document inspector sections"
          sx={{
            minHeight: 40,
            "& .MuiTab-root": {
              minHeight: 40,
              fontSize: "0.78rem",
              fontWeight: 700,
              textTransform: "none",
              py: 0.75,
              gap: 0.5,
            },
          }}
        >
          <Tab
            id="intel-tab-dossier"
            aria-controls="intel-panel-dossier"
            value="dossier"
            icon={<DescriptionOutlinedIcon sx={{ fontSize: 16 }} />}
            iconPosition="start"
            label="Dossier"
          />
          <Tab
            id="intel-tab-mayumi"
            aria-controls="intel-panel-mayumi"
            value="mayumi"
            icon={
              <AutoAwesomeRoundedIcon
                sx={{ fontSize: 16, color: activeTab === "mayumi" ? MAYUMI_ACCENT : "inherit" }}
              />
            }
            iconPosition="start"
            label="Mayumi"
          />
          <Tab
            id="intel-tab-audit"
            aria-controls="intel-panel-audit"
            value="audit"
            icon={<FactCheckOutlinedIcon sx={{ fontSize: 16 }} />}
            iconPosition="start"
            label="Custody"
          />
        </Tabs>
      </Box>

      {notification && (
        <Alert
          severity="success"
          variant="filled"
          onClose={() => setNotification(null)}
          sx={{ m: 1, py: 0.25, borderRadius: 1.5, fontSize: "0.76rem" }}
        >
          {notification}
        </Alert>
      )}

      {/* 3. TAB 1: DOSSIER */}
      {activeTab === "dossier" && (
        <Box
          id="intel-panel-dossier"
          role="tabpanel"
          aria-labelledby="intel-tab-dossier"
          sx={{ flex: 1, overflowY: "auto", p: 2.25, display: "flex", flexDirection: "column", gap: 2 }}
        >
          {document ? (
            <>
              <Box>
                <Typography variant="subtitle1" sx={{ fontWeight: 800, lineHeight: 1.3, mb: 1, color: "text.primary" }}>
                  {document.title}
                </Typography>
                <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
                  {displayOrderNo && (
                    <Chip
                      label={displayOrderNo}
                      size="small"
                      color="primary"
                      sx={{ fontWeight: 700, height: 22, fontSize: "0.72rem", borderRadius: 1 }}
                    />
                  )}
                  <Chip
                    label={document.clearance}
                    size="small"
                    color={getClearanceChipColor(document.clearance)}
                    sx={{ fontWeight: 700, height: 22, fontSize: "0.72rem", borderRadius: 1 }}
                  />
                  <Chip
                    label={document.category}
                    size="small"
                    variant="outlined"
                    sx={{ fontWeight: 600, height: 22, fontSize: "0.72rem", borderRadius: 1 }}
                  />
                  <Chip
                    label={document.isDeleted ? "In Retention Vault" : document.status}
                    size="small"
                    variant="outlined"
                    color={
                      document.isDeleted
                        ? "warning"
                        : document.status === "Indexed"
                        ? "success"
                        : document.status === "Failed"
                        ? "error"
                        : "info"
                    }
                    sx={{ fontWeight: 600, height: 22, fontSize: "0.72rem", borderRadius: 1 }}
                  />
                </Stack>
              </Box>

              {/* Archival Registry & Physical Custody */}
              <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 1.5, bgcolor: "action.hover" }}>
                <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 1 }}>
                  <PlaceOutlinedIcon sx={{ fontSize: 17, color: "primary.main" }} />
                  <Typography variant="caption" sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary" }}>
                    Archival Registry & Custody
                  </Typography>
                </Stack>
                <Stack spacing={0.75}>
                  <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>Order No.:</Typography>
                    <Typography variant="caption" sx={{ fontWeight: 700, textAlign: "right" }}>
                      {formatOrderNo(document.orderNo, "Pending extraction")}
                    </Typography>
                  </Box>
                  <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>Series Year:</Typography>
                    <Typography variant="caption" sx={{ fontWeight: 600 }}>
                      {document.seriesYear || "—"}
                    </Typography>
                  </Box>
                  <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>Shelf Coordinates:</Typography>
                    <Typography variant="caption" sx={{ fontWeight: 700, textAlign: "right" }}>
                      {document.shelfLocation || "Not assigned"}
                    </Typography>
                  </Box>
                  <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>Uploaded By:</Typography>
                    <Typography variant="caption" sx={{ fontWeight: 600, textAlign: "right" }}>
                      {[document.uploadedBy?.name, document.uploadedBy?.division].filter(Boolean).join(" · ") || "Unknown"}
                    </Typography>
                  </Box>
                  {document.isDeleted && document.deletedAt && (
                    <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                      <Typography variant="caption" sx={{ color: "warning.dark" }}>Vaulted On:</Typography>
                      <Typography variant="caption" sx={{ fontWeight: 600, color: "warning.dark" }}>
                        {document.deletedAt}
                      </Typography>
                    </Box>
                  )}
                </Stack>
              </Paper>

              {document.summary && (
                <Box>
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary", display: "block", mb: 0.75 }}
                  >
                    Status Note
                  </Typography>
                  <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 1.5 }}>
                    <Typography variant="body2" sx={{ fontSize: "0.82rem", lineHeight: 1.6, color: "text.secondary" }}>
                      {document.summary}
                    </Typography>
                  </Paper>
                </Box>
              )}

              {document.tags && document.tags.length > 0 && (
                <Box>
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary", display: "block", mb: 0.75 }}
                  >
                    Indexed Subject Topics
                  </Typography>
                  <Stack direction="row" spacing={0.75} useFlexGap sx={{ flexWrap: "wrap" }}>
                    {document.tags.map((tag, idx) => (
                      <Chip
                        key={idx}
                        label={tag.name}
                        size="small"
                        variant="outlined"
                        sx={{ fontSize: "0.7rem", height: 22, borderRadius: 1 }}
                      />
                    ))}
                  </Stack>
                </Box>
              )}

              {/* File Specifications */}
              <Box>
                <Typography
                  variant="caption"
                  sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary", display: "block", mb: 0.75 }}
                >
                  File Specifications
                </Typography>
                <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 1.5 }}>
                  <Stack spacing={0.75}>
                    <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                      <Typography variant="caption" sx={{ color: "text.secondary" }}>Format:</Typography>
                      <Typography variant="caption" sx={{ fontWeight: 700, color: "text.primary" }}>
                        {formatFileFormatLabel(document.fileExtension, document.fileType)}
                      </Typography>
                    </Box>
                    {document.fileName && (
                      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                        <Typography variant="caption" sx={{ color: "text.secondary" }}>File Name:</Typography>
                        <Typography variant="caption" noWrap sx={{ fontWeight: 600, maxWidth: 200 }}>
                          {document.fileName}
                        </Typography>
                      </Box>
                    )}
                    <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                      <Typography variant="caption" sx={{ color: "text.secondary" }}>Size & Version:</Typography>
                      <Typography variant="caption" sx={{ fontWeight: 600 }}>
                        {document.fileSize} · {document.version}
                        {document.pageCount > 0 ? ` · ${document.pageCount} pages` : ""}
                      </Typography>
                    </Box>
                    <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                      <Typography variant="caption" sx={{ color: "text.secondary" }}>Date Added:</Typography>
                      <Typography variant="caption" sx={{ fontWeight: 600 }}>
                        {document.ingestedDate || "—"}
                      </Typography>
                    </Box>
                    {document.ocrAccuracy > 0 && (
                      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                        <Typography variant="caption" sx={{ color: "text.secondary" }}>OCR Accuracy:</Typography>
                        <Typography variant="caption" sx={{ fontWeight: 700, color: "success.main" }}>
                          {document.ocrAccuracy}%
                        </Typography>
                      </Box>
                    )}
                  </Stack>
                </Paper>
              </Box>

              {/* Action Buttons */}
              <Stack spacing={1} sx={{ mt: "auto", pt: 1.5, borderTop: "1px solid", borderColor: "divider" }}>
                <Button
                  variant="contained"
                  color="primary"
                  fullWidth
                  size="small"
                  onClick={() => onOpenDocument?.(document)}
                  startIcon={
                    document.fileType === "xlsx" ? (
                      <TableChartRoundedIcon sx={{ fontSize: 17 }} />
                    ) : document.fileType === "docx" ? (
                      <ArticleRoundedIcon sx={{ fontSize: 17 }} />
                    ) : (
                      <PictureAsPdfRoundedIcon sx={{ fontSize: 17 }} />
                    )
                  }
                  sx={{ py: 0.8 }}
                >
                  Open Document File
                </Button>

                {onDownloadDocument && document.currentVersionId && (
                  <Button
                    variant="outlined"
                    fullWidth
                    size="small"
                    onClick={() => onDownloadDocument(document)}
                    startIcon={<DownloadRoundedIcon sx={{ fontSize: 16 }} />}
                  >
                    Download Original
                  </Button>
                )}

                <Button
                  onClick={() => onTabChange("mayumi")}
                  variant="outlined"
                  color="secondary"
                  fullWidth
                  size="small"
                  startIcon={<AutoAwesomeRoundedIcon sx={{ fontSize: 16 }} />}
                >
                  Ask Mayumi About This Record
                </Button>

                <Button
                  onClick={() => void handleCopyCitation()}
                  variant="text"
                  fullWidth
                  size="small"
                  startIcon={<ContentCopyRoundedIcon sx={{ fontSize: 15 }} />}
                  sx={{ fontSize: "0.75rem", color: "text.secondary" }}
                >
                  Copy Archival Citation
                </Button>

                {document.isDeleted && onRestoreDocument ? (
                  <Button
                    variant="outlined"
                    color="warning"
                    fullWidth
                    size="small"
                    disabled={isMutatingDocument || (canDeleteDocument ? !canDeleteDocument(document) : false)}
                    onClick={() => onRestoreDocument(document)}
                    startIcon={<RestoreFromTrashRoundedIcon sx={{ fontSize: 16 }} />}
                  >
                    Restore Record
                  </Button>
                ) : (
                  !document.isDeleted &&
                  onDeleteDocument && (
                    <Tooltip
                      title={
                        canDeleteDocument && !canDeleteDocument(document)
                          ? "Only the uploader or an authorized administrator can move this record to the Retention Vault"
                          : ""
                      }
                    >
                      <span>
                        <Button
                          variant="outlined"
                          color="error"
                          fullWidth
                          size="small"
                          disabled={
                            isMutatingDocument ||
                            typeof document.id !== "number" ||
                            (canDeleteDocument ? !canDeleteDocument(document) : false)
                          }
                          onClick={() => onDeleteDocument(document)}
                          startIcon={<DeleteOutlineRoundedIcon sx={{ fontSize: 16 }} />}
                        >
                          Move to Retention Vault
                        </Button>
                      </span>
                    </Tooltip>
                  )
                )}
              </Stack>
            </>
          ) : (
            <Paper variant="outlined" sx={{ p: 3, textAlign: "center", borderRadius: 2 }}>
              <FolderOutlinedIcon sx={{ fontSize: 44, color: "text.secondary", mb: 1 }} />
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                No Document Selected
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mt: 0.5, mb: 2 }}>
                Select any record in the archive to inspect its dossier, physical shelf location, and processing status.
              </Typography>
              <Button
                variant="outlined"
                size="small"
                onClick={() => onTabChange("mayumi")}
                startIcon={<AutoAwesomeRoundedIcon sx={{ fontSize: 15, color: MAYUMI_ACCENT }} />}
                sx={{ borderRadius: 1.5, textTransform: "none", fontWeight: 600, fontSize: "0.76rem" }}
              >
                Ask Mayumi AI
              </Button>
            </Paper>
          )}
        </Box>
      )}

      {/* 4. TAB 2: MAYUMI AI (Real /chat/talk/stream RAG integration) */}
      {activeTab === "mayumi" && (
        <Box
          id="intel-panel-mayumi"
          role="tabpanel"
          aria-labelledby="intel-tab-mayumi"
          sx={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}
        >
          {/* Context Banner + Quick Prompts */}
          <Box
            sx={{
              px: 2,
              py: 1,
              bgcolor: alpha(theme.palette.text.primary, 0.02),
              borderBottom: "1px solid",
              borderColor: "divider",
              display: "flex",
              flexDirection: "column",
              gap: 0.75,
            }}
          >
            <Stack direction="row" sx={{ alignItems: "center", justifyContent: "space-between", gap: 1 }}>
              <Typography variant="caption" noWrap sx={{ color: "text.secondary", fontWeight: 600 }}>
                {document
                  ? `Scoped to: ${document.title}`
                  : "Searching across your authorized archive"}
              </Typography>
              <Button
                component={Link}
                href="/chat"
                size="small"
                endIcon={<OpenInNewRoundedIcon sx={{ fontSize: 13 }} />}
                sx={{ fontSize: "0.7rem", py: 0.25, px: 0.75, flexShrink: 0 }}
              >
                Full Chat
              </Button>
            </Stack>

            <Box
              sx={{
                display: "flex",
                gap: 0.75,
                overflowX: "auto",
                whiteSpace: "nowrap",
                pb: 0.25,
                "&::-webkit-scrollbar": { display: "none" },
              }}
            >
              {quickPrompts.map((prompt) => (
                <Chip
                  key={prompt}
                  label={prompt}
                  size="small"
                  onClick={() => void handleSendMessage(prompt)}
                  disabled={isStreaming}
                  sx={{
                    fontSize: "0.71rem",
                    height: 24,
                    borderRadius: 1.5,
                    bgcolor: "background.paper",
                    border: "1px solid",
                    borderColor: "divider",
                    cursor: "pointer",
                    fontWeight: 600,
                    "&:hover": {
                      bgcolor: alpha(MAYUMI_ACCENT, 0.08),
                      borderColor: MAYUMI_ACCENT,
                    },
                  }}
                />
              ))}
            </Box>
          </Box>

          {/* Messages Stream */}
          <Box
            aria-live="polite"
            aria-label="AI assistant conversation"
            sx={{
              flex: 1,
              overflowY: "auto",
              p: 2,
              display: "flex",
              flexDirection: "column",
              gap: 2,
            }}
          >
            {messages.length === 0 && !isStreaming && (
              <Paper variant="outlined" sx={{ p: 2, borderRadius: 2, bgcolor: "background.default" }}>
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.5 }}>
                  {document ? "Ask about this document" : "Ask about your archive"}
                </Typography>
                <Typography variant="body2" sx={{ fontSize: "0.8rem", color: "text.secondary", lineHeight: 1.55 }}>
                  {document
                    ? `Questions are grounded in "${document.title}" using your active access permissions. Answers include verified source citations when available.`
                    : "Select a document to scope questions to a single record, or ask a question across all records you are authorized to access."}
                </Typography>
              </Paper>
            )}

            {messages.map((msg) => {
              const isUser = msg.sender === "user";
              return (
                <Box
                  key={msg.id}
                  sx={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: isUser ? "flex-end" : "flex-start",
                    maxWidth: "100%",
                  }}
                >
                  <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, mb: 0.5, px: 0.5 }}>
                    {!isUser && (
                      <Avatar
                        src="/mayumi.png"
                        alt="Mayumi"
                        sx={{ width: 16, height: 16, border: `1px solid ${MAYUMI_ACCENT}` }}
                      />
                    )}
                    <Typography variant="caption" sx={{ fontWeight: 700, fontSize: "0.7rem", color: "text.secondary" }}>
                      {isUser ? "You" : "AI Assistant"}
                    </Typography>
                    <Typography variant="caption" sx={{ fontSize: "0.66rem", color: "text.disabled" }}>
                      {msg.timestamp}
                    </Typography>
                  </Box>

                  {msg.isError ? (
                    <Alert severity="error" sx={{ width: "100%", borderRadius: 1.5, fontSize: "0.8rem" }}>
                      {msg.text}
                    </Alert>
                  ) : (
                    <Paper
                      elevation={0}
                      variant="outlined"
                      sx={{
                        p: 1.5,
                        borderRadius: 2,
                        maxWidth: isUser ? "88%" : "100%",
                        bgcolor: isUser ? "primary.main" : "background.paper",
                        color: isUser ? "primary.contrastText" : "text.primary",
                        borderColor: isUser ? "primary.main" : "divider",
                      }}
                    >
                      {isUser ? (
                        <Typography variant="body2" sx={{ fontSize: "0.83rem", lineHeight: 1.55, whiteSpace: "pre-wrap" }}>
                          {msg.text}
                        </Typography>
                      ) : (
                        <Box
                          sx={{
                            fontSize: "0.82rem",
                            lineHeight: 1.6,
                            "& p": { m: 0, mb: 1, "&:last-child": { mb: 0 } },
                            "& ul, & ol": { pl: 2.25, my: 0.75 },
                            "& li": { mb: 0.35 },
                            "& code": {
                              px: 0.5,
                              py: 0.15,
                              borderRadius: 0.75,
                              bgcolor: "action.hover",
                              fontSize: "0.78rem",
                            },
                            "& table": {
                              width: "100%",
                              borderCollapse: "collapse",
                              my: 1,
                              fontSize: "0.76rem",
                            },
                            "& th, & td": {
                              border: "1px solid",
                              borderColor: "divider",
                              px: 1,
                              py: 0.5,
                            },
                          }}
                        >
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>
                        </Box>
                      )}

                      {!isUser && (
                        <Box
                          sx={{
                            mt: 1.25,
                            pt: 0.75,
                            borderTop: "1px solid",
                            borderColor: "divider",
                            display: "flex",
                            flexDirection: "column",
                            gap: 0.75,
                          }}
                        >
                          {msg.citations && msg.citations.length > 0 && (
                            <Stack direction="row" spacing={0.5} useFlexGap sx={{ flexWrap: "wrap", alignItems: "center" }}>
                              <MenuBookOutlinedIcon sx={{ fontSize: 13, color: "text.secondary" }} />
                              {msg.citations.map((cit) => (
                                <Chip
                                  key={`${cit.id}-${cit.page_number ?? "p"}`}
                                  size="small"
                                  variant="outlined"
                                  label={
                                    cit.page_number
                                      ? `${cit.title} (p. ${cit.page_number})`
                                      : cit.title
                                  }
                                  sx={{ height: 20, fontSize: "0.66rem", maxWidth: 220 }}
                                />
                              ))}
                            </Stack>
                          )}

                          <Box sx={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <Typography variant="caption" sx={{ fontSize: "0.66rem", color: "text.secondary" }}>
                              AI-generated response · verify against source document
                            </Typography>
                            <Tooltip title="Copy response">
                              <IconButton
                                size="small"
                                aria-label="Copy assistant response"
                                onClick={() => void handleCopyText(msg.id, msg.text)}
                                sx={{ color: "text.secondary" }}
                              >
                                {copiedId === msg.id ? (
                                  <CheckRoundedIcon sx={{ fontSize: 15, color: "success.main" }} />
                                ) : (
                                  <ContentCopyRoundedIcon sx={{ fontSize: 14 }} />
                                )}
                              </IconButton>
                            </Tooltip>
                          </Box>
                        </Box>
                      )}
                    </Paper>
                  )}
                </Box>
              );
            })}

            {isStreaming && (
              <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, px: 0.5, py: 0.5 }}>
                <CircularProgress size={15} sx={{ color: MAYUMI_ACCENT }} />
                <Typography variant="caption" sx={{ color: "text.secondary", fontStyle: "italic", fontSize: "0.76rem" }}>
                  {streamStatus || "Retrieving grounded archive context…"}
                </Typography>
              </Box>
            )}

            <div ref={messagesEndRef} />
          </Box>

          {/* Bottom Chat Input Form */}
          <Box
            component="form"
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendMessage();
            }}
            sx={{
              p: 1.5,
              borderTop: "1px solid",
              borderColor: "divider",
              bgcolor: "background.paper",
            }}
          >
            <TextField
              fullWidth
              size="small"
              placeholder={
                document
                  ? `Ask about ${displayOrderNo || document.title}…`
                  : "Ask about archived records…"
              }
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              disabled={isStreaming}
              slotProps={{
                htmlInput: { "aria-label": "Ask Mayumi AI a question" },
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      {isStreaming ? (
                        <Tooltip title="Stop generating">
                          <IconButton
                            size="small"
                            aria-label="Stop generating response"
                            onClick={cancelStream}
                            color="error"
                          >
                            <StopRoundedIcon sx={{ fontSize: 16 }} />
                          </IconButton>
                        </Tooltip>
                      ) : (
                        <IconButton
                          type="submit"
                          disabled={!inputText.trim()}
                          size="small"
                          aria-label="Send message"
                          color="primary"
                        >
                          <SendRoundedIcon sx={{ fontSize: 16 }} />
                        </IconButton>
                      )}
                    </InputAdornment>
                  ),
                },
              }}
              sx={{
                "& .MuiOutlinedInput-root": {
                  borderRadius: 1.5,
                  fontSize: "0.82rem",
                },
              }}
            />
          </Box>
        </Box>
      )}

      {/* 5. TAB 3: PROCESSING & CUSTODY (Real backend pipeline, proposal, and version data — ADR-DOC-02) */}
      {activeTab === "audit" && (
        <Box
          id="intel-panel-audit"
          role="tabpanel"
          aria-labelledby="intel-tab-audit"
          sx={{ flex: 1, overflowY: "auto", p: 2.25, display: "flex", flexDirection: "column", gap: 2 }}
        >
          {!document ? (
            <Paper variant="outlined" sx={{ p: 3, textAlign: "center", borderRadius: 2 }}>
              <FactCheckOutlinedIcon sx={{ fontSize: 40, color: "text.secondary", mb: 1 }} />
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                No Document Selected
              </Typography>
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block", mt: 0.5 }}>
                Select a document to inspect its ingestion status, Alon review proposal, and version history.
              </Typography>
            </Paper>
          ) : (
            <>
              {/* Ingestion & Pipeline Status */}
              <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 1.5 }}>
                <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", mb: 1.25 }}>
                  <Typography variant="caption" sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary" }}>
                    Ingestion Pipeline
                  </Typography>
                  <Chip
                    label={document.status}
                    size="small"
                    color={
                      document.status === "Indexed"
                        ? "success"
                        : document.status === "Failed"
                        ? "error"
                        : "info"
                    }
                    sx={{ height: 20, fontSize: "0.68rem", fontWeight: 700 }}
                  />
                </Stack>

                <Stack spacing={0.85}>
                  <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>Pipeline Stage:</Typography>
                    <Typography variant="caption" sx={{ fontWeight: 700, textAlign: "right" }}>
                      {document.ingestionStatus || "Not reported"}
                    </Typography>
                  </Box>
                  <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>Document Type:</Typography>
                    <Typography variant="caption" sx={{ fontWeight: 600 }}>
                      {document.docType || "Not classified yet"}
                    </Typography>
                  </Box>
                  {document.classificationStatus && (
                    <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                      <Typography variant="caption" sx={{ color: "text.secondary" }}>Classification:</Typography>
                      <Typography variant="caption" sx={{ fontWeight: 600 }}>
                        {document.classificationStatus}
                      </Typography>
                    </Box>
                  )}
                  <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>OCR Accuracy:</Typography>
                    <Typography
                      variant="caption"
                      sx={{ fontWeight: 700, color: document.ocrAccuracy > 0 ? "success.main" : "text.secondary" }}
                    >
                      {document.ocrAccuracy > 0 ? `${document.ocrAccuracy}%` : "Not reported"}
                    </Typography>
                  </Box>
                </Stack>

                {document.ocrAccuracy > 0 && (
                  <LinearProgress
                    variant="determinate"
                    value={Math.min(100, document.ocrAccuracy)}
                    color="success"
                    sx={{ height: 5, borderRadius: 1, mt: 1.25 }}
                  />
                )}
              </Paper>

              {/* Alon Archive Review Proposal */}
              <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 1.5 }}>
                <Typography
                  variant="caption"
                  sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary", display: "block", mb: 1 }}
                >
                  Alon Archive Review
                </Typography>

                {proposalQuery.isPending ? (
                  <Stack spacing={1}>
                    <Skeleton variant="text" width="60%" />
                    <Skeleton variant="rounded" height={32} />
                  </Stack>
                ) : proposalQuery.error ? (
                  <Alert severity="warning" sx={{ fontSize: "0.76rem" }}>
                    Could not load archive review status.
                  </Alert>
                ) : !proposalQuery.data ? (
                  <Typography variant="caption" sx={{ color: "text.secondary" }}>
                    No archive review proposal is recorded for this version yet.
                  </Typography>
                ) : (
                  <Stack spacing={1}>
                    <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center" }}>
                      <Typography variant="caption" sx={{ color: "text.secondary" }}>Review Status:</Typography>
                      <Chip
                        size="small"
                        label={proposalQuery.data.status}
                        color={
                          proposalQuery.data.status === "accepted" || proposalQuery.data.status === "edited"
                            ? "success"
                            : proposalQuery.data.status === "failed" || proposalQuery.data.status === "rejected"
                            ? "error"
                            : "warning"
                        }
                        sx={{ height: 20, fontSize: "0.68rem", fontWeight: 700, textTransform: "capitalize" }}
                      />
                    </Stack>

                    {proposalQuery.data.proposal?.document_type && (
                      <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                        <Typography variant="caption" sx={{ color: "text.secondary" }}>Proposed Type:</Typography>
                        <Typography variant="caption" sx={{ fontWeight: 600 }}>
                          {proposalQuery.data.proposal.document_type}
                        </Typography>
                      </Box>
                    )}

                    {proposalQuery.data.needs_human_review && (
                      <Alert severity="info" sx={{ py: 0.25, fontSize: "0.74rem" }}>
                        Flagged for human verification in Archive Review.
                      </Alert>
                    )}

                    <Button
                      component={Link}
                      href={`/archive-review?proposal=${proposalQuery.data.id}`}
                      variant="outlined"
                      size="small"
                      endIcon={<OpenInNewRoundedIcon sx={{ fontSize: 14 }} />}
                      fullWidth
                    >
                      Open in Archive Review
                    </Button>
                  </Stack>
                )}
              </Paper>

              {/* Version History */}
              <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 1.5 }}>
                <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", mb: 1.25 }}>
                  <HistoryRoundedIcon sx={{ fontSize: 16, color: "text.secondary" }} />
                  <Typography variant="caption" sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary" }}>
                    Version History ({document.versions?.length ?? 1})
                  </Typography>
                </Stack>

                {document.versions && document.versions.length > 0 ? (
                  <Stack spacing={1} divider={<Divider />}>
                    {document.versions.map((ver) => (
                      <Box key={ver.id}>
                        <Stack direction="row" sx={{ justifyContent: "space-between", alignItems: "center", gap: 1 }}>
                          <Typography variant="caption" noWrap sx={{ fontWeight: 700 }}>
                            v{ver.versionNumber}.0 · {ver.fileName}
                          </Typography>
                          {ver.isCurrent && (
                            <Chip label="Current" size="small" color="primary" sx={{ height: 18, fontSize: "0.64rem" }} />
                          )}
                        </Stack>
                        <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                          {ver.fileSize} · {ver.status}
                          {ver.uploadedByName ? ` · ${ver.uploadedByName}` : ""}
                        </Typography>
                      </Box>
                    ))}
                  </Stack>
                ) : (
                  <Typography variant="caption" sx={{ color: "text.secondary" }}>
                    {document.version} · {document.fileSize}
                  </Typography>
                )}
              </Paper>

              {/* Custody Metadata */}
              <Paper variant="outlined" sx={{ p: 1.75, borderRadius: 1.5 }}>
                <Typography
                  variant="caption"
                  sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary", display: "block", mb: 1 }}
                >
                  Custody & Retention
                </Typography>
                <Stack spacing={0.75}>
                  <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>Clearance Tier:</Typography>
                    <Typography variant="caption" sx={{ fontWeight: 700 }}>{document.clearance}</Typography>
                  </Box>
                  <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>Physical Location:</Typography>
                    <Typography variant="caption" sx={{ fontWeight: 600, textAlign: "right" }}>
                      {document.shelfLocation || "Not assigned"}
                    </Typography>
                  </Box>
                  <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>Date Added:</Typography>
                    <Typography variant="caption" sx={{ fontWeight: 600 }}>{document.ingestedDate || "—"}</Typography>
                  </Box>
                  {document.updatedAt && (
                    <Box sx={{ display: "flex", justifyContent: "space-between", gap: 1 }}>
                      <Typography variant="caption" sx={{ color: "text.secondary" }}>Last Updated:</Typography>
                      <Typography variant="caption" sx={{ fontWeight: 600 }}>{document.updatedAt}</Typography>
                    </Box>
                  )}
                </Stack>
              </Paper>
            </>
          )}
        </Box>
      )}
    </Box>
  );

  if (isMobile) {
    return (
      <Drawer
        anchor="right"
        open={open}
        onClose={onClose}
        slotProps={{
          paper: {
            sx: {
              width: { xs: "100%", sm: 460 },
              bgcolor: "background.paper",
            },
          },
        }}
      >
        {panelContent}
      </Drawer>
    );
  }

  return (
    <Paper
      variant="outlined"
      sx={{
        width: isExpanded ? { lg: "580px", xl: "640px" } : { lg: "380px", xl: "420px" },
        transition: "width 0.22s cubic-bezier(0.4, 0, 0.2, 1)",
        "@media (prefers-reduced-motion: reduce)": { transition: "none" },
        height: "100%",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        borderRadius: 1.5,
        bgcolor: "background.paper",
        borderColor: "divider",
        flexShrink: 0,
      }}
    >
      {panelContent}
    </Paper>
  );
}
