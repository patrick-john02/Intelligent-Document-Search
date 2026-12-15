"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import Box from "@mui/material/Box";
import Drawer from "@mui/material/Drawer";
import Typography from "@mui/material/Typography";
import Stack from "@mui/material/Stack";
import IconButton from "@mui/material/IconButton";
import TextField from "@mui/material/TextField";
import Button from "@mui/material/Button";
import Chip from "@mui/material/Chip";
import Paper from "@mui/material/Paper";
import Tooltip from "@mui/material/Tooltip";
import CircularProgress from "@mui/material/CircularProgress";
import InputAdornment from "@mui/material/InputAdornment";
import Avatar from "@mui/material/Avatar";
import Tabs from "@mui/material/Tabs";
import Tab from "@mui/material/Tab";
import Alert from "@mui/material/Alert";
import Grid from "@mui/material/Grid";
import { alpha } from "@mui/material/styles";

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
import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import PlaceOutlinedIcon from "@mui/icons-material/PlaceOutlined";
import SecurityOutlinedIcon from "@mui/icons-material/SecurityOutlined";
import CalendarTodayOutlinedIcon from "@mui/icons-material/CalendarTodayOutlined";
import Inventory2OutlinedIcon from "@mui/icons-material/Inventory2Outlined";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";

import { ApiError, streamApi } from "@/lib/api";
import { ArchiveDocument, ArchiveFolder, NoticeSeverity } from "./types";
import { SearchProcessingStatus, SearchResultItem } from "@/components/search/types";

export interface DocumentAiTarget {
  id: string | number;
  title: string;
  orderNo: string;
  seriesYear: number | string;
  shelfLocation: string;
  clearance?: string;
  summary?: string;
  folder?: string;
  fileType?: string;
  fileExtension?: string;
  fileName?: string;
  fileSize?: string;
  ingestedDate?: string;
  processingStatus?: SearchProcessingStatus;
  status?: ArchiveDocument["status"];
  ingestionStage?: string;
  ingestionStatus?: string;
  uploadedBy?: {
    name: string;
    division?: string;
    position?: string;
  };
}

interface DrawerMessage {
  id: string;
  sender: "user" | "assistant";
  text: string;
  timestamp: string;
  isError?: boolean;
}

export interface DocumentAiDrawerProps {
  open: boolean;
  onClose: () => void;
  document?: DocumentAiTarget | ArchiveDocument | SearchResultItem | null;
  currentFolder?: ArchiveFolder | null;
  onNotify?: (message: string, severity?: NoticeSeverity) => void;
}

const cleanAiText = (text: string): string =>
  text.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim();

function nowLabel(): string {
  return new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function resolveBackendStatus(
  doc?: DocumentAiTarget | ArchiveDocument | SearchResultItem | null
): SearchProcessingStatus {
  if (!doc) return "Indexed";
  if ("processingStatus" in doc && doc.processingStatus) return doc.processingStatus;
  if ("status" in doc && doc.status) {
    if (doc.status === "Indexed" || doc.status === "Archived") return "Indexed";
    if (doc.status === "Failed") return "Failed";
    return "Processing";
  }
  return "Indexed";
}

function resolveNumericId(id: string | number | undefined): number | null {
  if (typeof id === "number" && Number.isFinite(id)) return id;
  if (typeof id === "string" && /^\d+$/.test(id.trim())) return Number(id.trim());
  return null;
}

export default function DocumentAiDrawer(props: DocumentAiDrawerProps) {
  const { open, onClose, document } = props;
  const [isExpanded, setIsExpanded] = useState<boolean>(false);

  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={onClose}
      slotProps={{
        paper: {
          sx: {
            width: {
              xs: "100%",
              sm: isExpanded ? "85vw" : 540,
              md: isExpanded ? 820 : 620,
              lg: isExpanded ? 920 : 680,
            },
            transition: "width 0.2s ease",
            bgcolor: "background.paper",
            display: "flex",
            flexDirection: "column",
            height: "100%",
          },
        },
      }}
    >
      {open && (
        <DocumentAiDrawerContent
          key={String(document?.id ?? "repository")}
          {...props}
          isExpanded={isExpanded}
          onToggleExpand={() => setIsExpanded((prev) => !prev)}
        />
      )}
    </Drawer>
  );
}

interface DocumentAiDrawerContentProps extends DocumentAiDrawerProps {
  isExpanded: boolean;
  onToggleExpand: () => void;
}

function DocumentAiDrawerContent({
  onClose,
  document,
  currentFolder,
  onNotify,
  isExpanded,
  onToggleExpand,
}: DocumentAiDrawerContentProps) {
  // Client UI state
  const [activeTab, setActiveTab] = useState<number>(0);
  const [inputText, setInputText] = useState("");
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Backend conversation & streaming state (strictly separated from UI controls)
  const [conversationId, setConversationId] = useState<number | null>(null);
  const [messages, setMessages] = useState<DrawerMessage[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamStatus, setStreamStatus] = useState<string>("");

  const abortRef = useRef<AbortController | null>(null);
  const msgSeqRef = useRef<number>(0);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const numericDocId = resolveNumericId(document?.id);
  const backendStatus = resolveBackendStatus(document);
  const canQueryDocument = !document || (numericDocId !== null && backendStatus === "Indexed");

  const quickPrompts = document
    ? [
        "Summarize the key directives and scope of this record",
        "What offices or entities are covered?",
        "List key dates, deadlines, or compliance requirements",
        "Explain any statutory or legal basis cited",
      ]
    : [
        "Summarize recently archived assessment regulations",
        "Explain standard municipal records retention rules",
        "Which directives cover revenue collection procedures?",
      ];

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (activeTab === 0 && messages.length > 0) {
      messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages, activeTab]);

  const nextMessageId = (prefix: string) => {
    msgSeqRef.current += 1;
    return `${prefix}-${msgSeqRef.current}`;
  };

  const handleStopStream = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setStreamStatus("");
  };

  const handleSendMessage = async (textToSend?: string) => {
    const prompt = (textToSend ?? inputText).trim();
    if (!prompt || isStreaming || !canQueryDocument) return;

    const userMsg: DrawerMessage = {
      id: nextMessageId("user"),
      sender: "user",
      timestamp: nowLabel(),
      text: prompt,
    };
    const aiTempId = nextMessageId("ai");

    setMessages((prev) => [...prev, userMsg]);
    setInputText("");
    setIsStreaming(true);
    setStreamStatus("Connecting to Mayumi...");

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    let rawAi = "";

    const upsertAssistant = (text: string) => {
      setMessages((prev) =>
        prev.some((m) => m.id === aiTempId)
          ? prev.map((m) => (m.id === aiTempId ? { ...m, text } : m))
          : [...prev, { id: aiTempId, sender: "assistant", timestamp: nowLabel(), text }]
      );
    };

    try {
      await streamApi(
        "/chat/talk/stream",
        {
          content: prompt,
          conversation_id: conversationId,
          attachment_ids: numericDocId !== null ? [numericDocId] : [],
        },
        (event, data) => {
          if (controller.signal.aborted) return;

          switch (event) {
            case "meta":
              if (typeof data?.conversation_id === "number") {
                setConversationId(data.conversation_id);
              }
              break;
            case "status":
              setStreamStatus(typeof data?.text === "string" ? data.text : "Analyzing document...");
              break;
            case "reset":
              rawAi = "";
              setMessages((prev) => prev.filter((m) => m.id !== aiTempId));
              break;
            case "token": {
              rawAi += typeof data?.text === "string" ? data.text : "";
              const visible = cleanAiText(rawAi);
              if (visible) upsertAssistant(visible);
              break;
            }
            case "error": {
              const errMsg =
                typeof data?.message === "string"
                  ? data.message
                  : "Mayumi could not complete this request.";
              setMessages((prev) => [
                ...prev.filter((m) => m.id !== aiTempId),
                {
                  id: nextMessageId("err"),
                  sender: "assistant",
                  timestamp: nowLabel(),
                  text: errMsg,
                  isError: true,
                },
              ]);
              break;
            }
            case "done": {
              const finalText = cleanAiText(data?.assistant_message?.content || rawAi);
              if (finalText) upsertAssistant(finalText);
              break;
            }
          }
        },
        controller.signal
      );
    } catch (err: unknown) {
      if (controller.signal.aborted || (err as Error)?.name === "AbortError") {
        return;
      }
      const message =
        err instanceof ApiError
          ? err.message
          : "Could not reach the AI assistant service. Please try again.";
      // Preserve user's typed text on recoverable network failure if it came from the input box
      if (!textToSend) {
        setInputText(prompt);
      }
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== aiTempId),
        {
          id: nextMessageId("err"),
          sender: "assistant",
          timestamp: nowLabel(),
          text: message,
          isError: true,
        },
      ]);
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
      setIsStreaming(false);
      setStreamStatus("");
    }
  };

  const handleCopyText = async (id: string, text: string) => {
    if (!navigator.clipboard) {
      onNotify?.("Clipboard is unavailable in this browser.", "error");
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      onNotify?.("Could not copy text to clipboard.", "error");
    }
  };

  const handleCopyCitation = async () => {
    if (!document) return;
    const citation = [
      document.orderNo,
      document.title,
      document.seriesYear ? `Series ${document.seriesYear}` : "",
      document.shelfLocation ? `Physical Location: ${document.shelfLocation}` : "",
    ]
      .filter(Boolean)
      .join(" — ");

    if (!navigator.clipboard) {
      onNotify?.("Clipboard is unavailable in this browser.", "error");
      return;
    }
    try {
      await navigator.clipboard.writeText(citation);
      onNotify?.("Archival citation copied to clipboard.", "success");
    } catch {
      onNotify?.("Could not copy archival citation.", "error");
    }
  };

  const handleResetChat = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setIsStreaming(false);
    setStreamStatus("");
    setConversationId(null);
    setMessages([]);
    setInputText("");
  };

  const fileExtensionLabel = (
    (document && "fileExtension" in document && document.fileExtension) ||
    document?.fileType ||
    "FILE"
  ).toUpperCase();

  const ingestionStage =
    (document && "ingestionStage" in document && document.ingestionStage) ||
    (document && "ingestionStatus" in document && document.ingestionStatus) ||
    undefined;

  return (
    <>
      {/* 1. Drawer Header */}
      <Box
        sx={(theme) => ({
          px: { xs: 2, sm: 3 },
          py: 2,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          gap: 1.5,
          borderBottom: "1px solid",
          borderColor: "divider",
          bgcolor: alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.08 : 0.04),
        })}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 1.5, minWidth: 0 }}>
          <Avatar
            src="/mayumi.png"
            alt="Mayumi AI Assistant"
            sx={{
              width: 42,
              height: 42,
              border: "2px solid",
              borderColor: "primary.main",
              flexShrink: 0,
            }}
          />

          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 0.25 }}>
              <Typography variant="subtitle1" sx={{ fontWeight: 800, fontSize: "0.98rem", lineHeight: 1.2 }}>
                Mayumi
              </Typography>
              <Chip
                icon={<AutoAwesomeRoundedIcon sx={{ fontSize: "13px !important" }} />}
                label="Grounded Assistant"
                size="small"
                color="primary"
                variant="outlined"
                sx={{ height: 22, fontSize: "0.68rem", fontWeight: 700, borderRadius: 1 }}
              />
            </Stack>

            <Box sx={{ display: "flex", alignItems: "center", gap: 0.75, minWidth: 0 }}>
              {document ? (
                <>
                  <DescriptionOutlinedIcon
                    sx={{ fontSize: 14, color: "text.secondary", flexShrink: 0 }}
                    aria-hidden="true"
                  />
                  <Typography
                    variant="caption"
                    noWrap
                    sx={{ fontWeight: 600, color: "text.secondary", fontSize: "0.76rem" }}
                  >
                    {document.orderNo ? `${document.orderNo} • ` : ""}
                    {document.title}
                  </Typography>
                </>
              ) : (
                <>
                  <FolderOutlinedIcon
                    sx={{ fontSize: 14, color: "text.secondary", flexShrink: 0 }}
                    aria-hidden="true"
                  />
                  <Typography variant="caption" sx={{ fontWeight: 600, color: "text.secondary" }}>
                    {currentFolder ? currentFolder.name : "Document Archive"}
                  </Typography>
                </>
              )}
            </Box>
          </Box>
        </Box>

        <Stack direction="row" spacing={0.5} sx={{ alignItems: "center", flexShrink: 0 }}>
          <Tooltip title="New conversation">
            <IconButton
              size="small"
              onClick={handleResetChat}
              aria-label="Start a new conversation"
              sx={{ color: "text.secondary", minWidth: 36, minHeight: 36 }}
            >
              <RestartAltRoundedIcon fontSize="small" />
            </IconButton>
          </Tooltip>

          <Tooltip title={isExpanded ? "Standard drawer width" : "Expand drawer width"}>
            <IconButton
              size="small"
              onClick={onToggleExpand}
              aria-label={isExpanded ? "Collapse drawer width" : "Expand drawer width"}
              sx={{
                color: "text.secondary",
                display: { xs: "none", sm: "inline-flex" },
                minWidth: 36,
                minHeight: 36,
              }}
            >
              {isExpanded ? (
                <CloseFullscreenRoundedIcon fontSize="small" />
              ) : (
                <OpenInFullRoundedIcon fontSize="small" />
              )}
            </IconButton>
          </Tooltip>

          <Tooltip title="Close drawer">
            <IconButton
              size="small"
              onClick={onClose}
              aria-label="Close Mayumi drawer"
              sx={{ color: "text.secondary", minWidth: 36, minHeight: 36 }}
            >
              <CloseRoundedIcon fontSize="small" />
            </IconButton>
          </Tooltip>
        </Stack>
      </Box>

      {/* 2. Tabs */}
      <Box sx={{ borderBottom: "1px solid", borderColor: "divider", px: 2 }}>
        <Tabs
          value={activeTab}
          onChange={(_, val: number) => setActiveTab(val)}
          variant="fullWidth"
          aria-label="Document assistant sections"
          sx={{
            minHeight: 44,
            "& .MuiTab-root": {
              minHeight: 44,
              fontSize: "0.82rem",
              fontWeight: 700,
              textTransform: "none",
            },
          }}
        >
          <Tab
            icon={<ChatBubbleOutlineRoundedIcon sx={{ fontSize: 17 }} />}
            iconPosition="start"
            label="Ask Mayumi"
          />
          <Tab
            icon={<DescriptionOutlinedIcon sx={{ fontSize: 17 }} />}
            iconPosition="start"
            label="Record Dossier"
          />
        </Tabs>
      </Box>

      {/* TAB 0: Grounded Live Chat */}
      {activeTab === 0 && (
        <Box sx={{ display: "flex", flexDirection: "column", flex: 1, minHeight: 0 }}>
          {/* Explicit Backend Processing Status Gate */}
          {document && !canQueryDocument && (
            <Alert
              severity={backendStatus === "Failed" ? "error" : "info"}
              variant="outlined"
              sx={{ m: 2, mb: 0, borderRadius: 1.5, fontSize: "0.82rem" }}
            >
              {backendStatus === "Failed"
                ? `This document failed backend ingestion (${ingestionStage || "unknown error"}). Mayumi can only analyze indexed documents.`
                : `This document is currently being processed by the backend (${ingestionStage || "in progress"}). AI inquiries will unlock once indexing completes.`}
            </Alert>
          )}

          {/* Quick Prompts */}
          <Box
            sx={{
              px: 2,
              py: 1.25,
              borderBottom: "1px solid",
              borderColor: "divider",
              bgcolor: "action.hover",
              display: "flex",
              gap: 0.75,
              overflowX: "auto",
              whiteSpace: "nowrap",
            }}
          >
            {quickPrompts.map((prompt) => (
              <Chip
                key={prompt}
                label={prompt}
                size="small"
                variant="outlined"
                onClick={() => handleSendMessage(prompt)}
                disabled={isStreaming || !canQueryDocument}
                sx={{
                  fontSize: "0.74rem",
                  minHeight: 30,
                  borderRadius: 1.25,
                  bgcolor: "background.paper",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              />
            ))}
          </Box>

          {/* Messages Stream */}
          <Box
            sx={{
              flex: 1,
              overflowY: "auto",
              p: 2.5,
              display: "flex",
              flexDirection: "column",
              gap: 2,
            }}
          >
            {messages.length === 0 ? (
              <Paper
                variant="outlined"
                sx={{ p: 2.5, borderRadius: 2, borderColor: "divider", bgcolor: "background.default" }}
              >
                <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 0.75 }}>
                  {document ? `Scoped to ${document.orderNo || document.title}` : "Archive Assistant"}
                </Typography>
                <Typography variant="body2" sx={{ color: "text.secondary", lineHeight: 1.6, mb: 1.5 }}>
                  {document
                    ? "Ask a question below or pick a quick prompt. Responses are streamed live from the backend RAG pipeline strictly scoped to this indexed record and your clearance level."
                    : "Ask a question about archived directives and procedures."}
                </Typography>
                <Button
                  component={Link}
                  href="/chat"
                  size="small"
                  variant="text"
                  endIcon={<OpenInNewRoundedIcon sx={{ fontSize: 14 }} />}
                  sx={{ textTransform: "none", fontWeight: 600, px: 0 }}
                >
                  Open full AI Chat workspace
                </Button>
              </Paper>
            ) : (
              messages.map((msg) => {
                const isUser = msg.sender === "user";
                return (
                  <Box
                    key={msg.id}
                    sx={{
                      display: "flex",
                      flexDirection: "column",
                      alignItems: isUser ? "flex-end" : "flex-start",
                    }}
                  >
                    <Stack direction="row" spacing={0.75} sx={{ alignItems: "center", mb: 0.5, px: 0.5 }}>
                      <Typography variant="caption" sx={{ fontWeight: 700, color: "text.secondary" }}>
                        {isUser ? "You" : "Mayumi"}
                      </Typography>
                      <Typography variant="caption" sx={{ color: "text.disabled", fontSize: "0.7rem" }}>
                        {msg.timestamp}
                      </Typography>
                    </Stack>

                    <Paper
                      elevation={0}
                      variant="outlined"
                      sx={{
                        p: 2,
                        borderRadius: 2,
                        maxWidth: isUser ? "86%" : "100%",
                        bgcolor: isUser
                          ? "primary.main"
                          : msg.isError
                          ? "background.paper"
                          : "background.paper",
                        color: isUser ? "primary.contrastText" : "text.primary",
                        borderColor: isUser
                          ? "primary.main"
                          : msg.isError
                          ? "error.main"
                          : "divider",
                      }}
                    >
                      {isUser ? (
                        <Typography variant="body2" sx={{ whiteSpace: "pre-wrap", lineHeight: 1.6 }}>
                          {msg.text}
                        </Typography>
                      ) : (
                        <Box
                          sx={{
                            fontSize: "0.86rem",
                            lineHeight: 1.65,
                            color: msg.isError ? "error.main" : "text.primary",
                            "& p": { mt: 0, mb: 1 },
                            "& p:last-child": { mb: 0 },
                            "& ul, & ol": { mt: 0, mb: 1, pl: 2.5 },
                          }}
                        >
                          <ReactMarkdown remarkPlugins={[remarkGfm]}>{msg.text}</ReactMarkdown>
                        </Box>
                      )}

                      {!isUser && !msg.isError && (
                        <Box
                          sx={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            mt: 1.25,
                            pt: 1,
                            borderTop: "1px solid",
                            borderColor: "divider",
                            gap: 1,
                          }}
                        >
                          <Typography variant="caption" sx={{ color: "text.secondary", fontSize: "0.7rem" }}>
                            AI-generated — verify against source document
                          </Typography>
                          <Tooltip title="Copy response">
                            <IconButton
                              size="small"
                              onClick={() => handleCopyText(msg.id, msg.text)}
                              aria-label="Copy assistant response"
                            >
                              {copiedId === msg.id ? (
                                <CheckRoundedIcon sx={{ fontSize: 15, color: "success.main" }} />
                              ) : (
                                <ContentCopyRoundedIcon sx={{ fontSize: 15 }} />
                              )}
                            </IconButton>
                          </Tooltip>
                        </Box>
                      )}
                    </Paper>
                  </Box>
                );
              })
            )}

            {isStreaming && (
              <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", px: 0.5 }}>
                <CircularProgress size={16} color="primary" />
                <Typography
                  variant="caption"
                  aria-live="polite"
                  sx={{ color: "text.secondary", fontWeight: 600 }}
                >
                  {streamStatus || "Mayumi is analyzing the document..."}
                </Typography>
              </Stack>
            )}

            <div ref={messagesEndRef} />
          </Box>

          {/* Chat Composer */}
          <Box
            component="form"
            onSubmit={(e) => {
              e.preventDefault();
              handleSendMessage();
            }}
            sx={{
              p: 2,
              borderTop: "1px solid",
              borderColor: "divider",
              bgcolor: "background.paper",
            }}
          >
            <TextField
              fullWidth
              size="small"
              placeholder={
                !canQueryDocument
                  ? "Waiting for document indexing to complete..."
                  : document
                  ? `Ask Mayumi about ${document.orderNo || "this document"}...`
                  : "Ask Mayumi about archived directives..."
              }
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              disabled={isStreaming || !canQueryDocument}
              slotProps={{
                htmlInput: { "aria-label": "Message Mayumi about this document" },
                input: {
                  endAdornment: (
                    <InputAdornment position="end">
                      {isStreaming ? (
                        <Tooltip title="Stop generating">
                          <IconButton
                            size="small"
                            color="error"
                            onClick={handleStopStream}
                            aria-label="Stop generating response"
                          >
                            <StopRoundedIcon sx={{ fontSize: 18 }} />
                          </IconButton>
                        </Tooltip>
                      ) : (
                        <IconButton
                          type="submit"
                          color="primary"
                          disabled={!inputText.trim() || !canQueryDocument}
                          size="small"
                          aria-label="Send message"
                        >
                          <SendRoundedIcon sx={{ fontSize: 18 }} />
                        </IconButton>
                      )}
                    </InputAdornment>
                  ),
                },
              }}
              sx={{
                "& .MuiOutlinedInput-root": {
                  borderRadius: 1.5,
                  fontSize: "0.86rem",
                  minHeight: 42,
                },
              }}
            />
          </Box>
        </Box>
      )}

      {/* TAB 1: Honest Record Dossier (authoritative backend fields only) */}
      {activeTab === 1 && (
        <Box sx={{ flex: 1, overflowY: "auto", p: 2.5, display: "flex", flexDirection: "column", gap: 2 }}>
          {document ? (
            <>
              <Paper variant="outlined" sx={{ p: 2.25, borderRadius: 2 }}>
                <Stack direction="row" spacing={0.75} sx={{ flexWrap: "wrap", gap: 0.75, mb: 1.25 }}>
                  {document.orderNo && (
                    <Chip
                      label={document.orderNo}
                      size="small"
                      color="primary"
                      sx={{ fontWeight: 700, borderRadius: 1, fontFamily: "monospace" }}
                    />
                  )}
                  {document.seriesYear && (
                    <Chip
                      label={`Series ${document.seriesYear}`}
                      size="small"
                      variant="outlined"
                      sx={{ fontWeight: 600, borderRadius: 1 }}
                    />
                  )}
                  <Chip
                    label={document.clearance || "Public"}
                    size="small"
                    variant="outlined"
                    color={
                      document.clearance === "Confidential"
                        ? "error"
                        : document.clearance === "Restricted"
                        ? "warning"
                        : document.clearance === "Internal"
                        ? "info"
                        : "success"
                    }
                    sx={{ fontWeight: 700, borderRadius: 1 }}
                  />
                  <Chip
                    label={backendStatus}
                    size="small"
                    variant="outlined"
                    color={
                      backendStatus === "Indexed"
                        ? "success"
                        : backendStatus === "Failed"
                        ? "error"
                        : "info"
                    }
                    sx={{ fontWeight: 700, borderRadius: 1 }}
                  />
                </Stack>

                <Typography variant="h6" sx={{ fontWeight: 800, fontSize: "1rem", lineHeight: 1.35, mb: 1 }}>
                  {document.title}
                </Typography>

                {document.summary && (
                  <Typography variant="body2" sx={{ color: "text.secondary", lineHeight: 1.6 }}>
                    {document.summary}
                  </Typography>
                )}
              </Paper>

              <Grid container spacing={1.5}>
                <Grid size={{ xs: 12, sm: 6 }}>
                  <Paper variant="outlined" sx={{ p: 2, borderRadius: 1.5, height: "100%" }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 0.75 }}>
                      <PlaceOutlinedIcon sx={{ fontSize: 18, color: "primary.main" }} aria-hidden="true" />
                      <Typography variant="caption" sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary" }}>
                        Physical Shelf Location
                      </Typography>
                    </Stack>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                      {document.shelfLocation || "Not assigned"}
                    </Typography>
                  </Paper>
                </Grid>

                <Grid size={{ xs: 12, sm: 6 }}>
                  <Paper variant="outlined" sx={{ p: 2, borderRadius: 1.5, height: "100%" }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 0.75 }}>
                      <SecurityOutlinedIcon sx={{ fontSize: 18, color: "success.main" }} aria-hidden="true" />
                      <Typography variant="caption" sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary" }}>
                        Clearance Tier
                      </Typography>
                    </Stack>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                      {document.clearance || "Public"}
                    </Typography>
                  </Paper>
                </Grid>

                <Grid size={{ xs: 12, sm: 6 }}>
                  <Paper variant="outlined" sx={{ p: 2, borderRadius: 1.5, height: "100%" }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 0.75 }}>
                      <CalendarTodayOutlinedIcon sx={{ fontSize: 18, color: "info.main" }} aria-hidden="true" />
                      <Typography variant="caption" sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary" }}>
                        Uploaded Date
                      </Typography>
                    </Stack>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                      {document.ingestedDate || "Not recorded"}
                    </Typography>
                  </Paper>
                </Grid>

                <Grid size={{ xs: 12, sm: 6 }}>
                  <Paper variant="outlined" sx={{ p: 2, borderRadius: 1.5, height: "100%" }}>
                    <Stack direction="row" spacing={1} sx={{ alignItems: "center", mb: 0.75 }}>
                      <Inventory2OutlinedIcon sx={{ fontSize: 18, color: "text.secondary" }} aria-hidden="true" />
                      <Typography variant="caption" sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary" }}>
                        File Format &amp; Size
                      </Typography>
                    </Stack>
                    <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                      {fileExtensionLabel}
                      {document.fileSize ? ` • ${document.fileSize}` : ""}
                    </Typography>
                    {ingestionStage && (
                      <Typography variant="caption" sx={{ color: "text.secondary" }}>
                        Pipeline state: {ingestionStage}
                      </Typography>
                    )}
                  </Paper>
                </Grid>
              </Grid>

              {document.uploadedBy && (
                <Paper variant="outlined" sx={{ p: 2, borderRadius: 1.5 }}>
                  <Typography
                    variant="caption"
                    sx={{ fontWeight: 700, textTransform: "uppercase", color: "text.secondary", display: "block", mb: 0.5 }}
                  >
                    Custodian / Uploaded By
                  </Typography>
                  <Typography variant="body2" sx={{ fontWeight: 700 }}>
                    {document.uploadedBy.name}
                  </Typography>
                  {document.uploadedBy.division && (
                    <Typography variant="caption" sx={{ color: "text.secondary" }}>
                      {document.uploadedBy.division}
                    </Typography>
                  )}
                </Paper>
              )}

              <Button
                variant="outlined"
                onClick={handleCopyCitation}
                startIcon={<ContentCopyRoundedIcon sx={{ fontSize: 16 }} />}
                sx={{
                  alignSelf: "flex-start",
                  borderRadius: 1.5,
                  textTransform: "none",
                  fontWeight: 600,
                }}
              >
                Copy Archival Citation
              </Button>
            </>
          ) : (
            <Paper variant="outlined" sx={{ p: 3, textAlign: "center", borderRadius: 2 }}>
              <Typography variant="body2" sx={{ color: "text.secondary" }}>
                Select a document from search results to view its archival dossier.
              </Typography>
            </Paper>
          )}
        </Box>
      )}
    </>
  );
}
