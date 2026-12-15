"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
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
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import Collapse from "@mui/material/Collapse";
import { alpha } from "@mui/material/styles";

import AutoAwesomeRoundedIcon from "@mui/icons-material/AutoAwesomeRounded";
import ContentCopyRoundedIcon from "@mui/icons-material/ContentCopyRounded";
import LaunchRoundedIcon from "@mui/icons-material/LaunchRounded";
import ChatBubbleOutlineRoundedIcon from "@mui/icons-material/ChatBubbleOutlineRounded";
import StopRoundedIcon from "@mui/icons-material/StopRounded";
import ExpandMoreRoundedIcon from "@mui/icons-material/ExpandMoreRounded";
import ExpandLessRoundedIcon from "@mui/icons-material/ExpandLessRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import OpenInNewRoundedIcon from "@mui/icons-material/OpenInNewRounded";

import { ApiError, streamApi } from "@/lib/api";
import { NoticeSeverity } from "@/components/documents/types";
import { SearchResultItem } from "./types";

export interface MayumiAiSynthesisCardProps {
  searchQuery: string;
  results: SearchResultItem[];
  onPreviewDocument: (item: SearchResultItem) => void;
  onAskAi: (item: SearchResultItem) => void;
  onNotify?: (message: string, severity?: NoticeSeverity) => void;
}

type StreamPhase = "idle" | "streaming" | "done" | "error";

const cleanAiText = (text: string): string =>
  text.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim();

export default function MayumiAiSynthesisCard({
  searchQuery,
  results,
  onPreviewDocument,
  onAskAi,
  onNotify,
}: MayumiAiSynthesisCardProps) {
  // Ground synthesis strictly on backend-indexed documents (max 3 sources)
  const indexedSources = useMemo(
    () => results.filter((r) => r.processingStatus === "Indexed").slice(0, 3),
    [results]
  );
  const sourceKey = useMemo(
    () => `${searchQuery.trim().toLowerCase()}::${indexedSources.map((d) => d.id).join(",")}`,
    [searchQuery, indexedSources]
  );

  // Client UI presentation state (keyed to sourceKey so it resets cleanly without an effect)
  const [expandedState, setExpandedState] = useState<{ key: string; expanded: boolean }>({
    key: sourceKey,
    expanded: true,
  });
  const isExpanded = expandedState.key === sourceKey ? expandedState.expanded : true;

  // Backend AI streaming state (keyed to sourceKey so query/source changes derive idle cleanly)
  const [streamData, setStreamData] = useState<{
    key: string;
    phase: StreamPhase;
    status: string;
    text: string;
    error: string | null;
  }>({
    key: sourceKey,
    phase: "idle",
    status: "",
    text: "",
    error: null,
  });

  const isCurrentKey = streamData.key === sourceKey;
  const streamPhase: StreamPhase = isCurrentKey ? streamData.phase : "idle";
  const streamStatus = isCurrentKey ? streamData.status : "";
  const synthesisText = isCurrentKey ? streamData.text : "";
  const errorMessage = isCurrentKey ? streamData.error : null;

  const abortRef = useRef<AbortController | null>(null);

  // Abort any in-flight SSE stream when query/sources change or on unmount
  useEffect(() => {
    return () => {
      abortRef.current?.abort();
      abortRef.current = null;
    };
  }, [sourceKey]);

  if (!searchQuery.trim() || results.length === 0) {
    return null;
  }

  const primaryDoc = indexedSources[0];

  const handleStop = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setStreamData((prev) =>
      prev.key === sourceKey && prev.phase === "streaming"
        ? { ...prev, phase: prev.text ? "done" : "idle", status: "" }
        : prev
    );
  };

  const handleGenerateSynthesis = async () => {
    if (indexedSources.length === 0) return;

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    const runKey = sourceKey;
    setExpandedState({ key: runKey, expanded: true });
    setStreamData({
      key: runKey,
      phase: "streaming",
      status: "Connecting to Mayumi...",
      text: "",
      error: null,
    });

    let rawAi = "";

    const prompt = [
      `Provide a concise, factual executive synthesis answering the archive search query: "${searchQuery.trim()}".`,
      "Ground your summary strictly in the attached indexed documents, cite document titles or order numbers, and state clearly if any part of the query is not covered by the attached records.",
    ].join(" ");

    try {
      await streamApi(
        "/chat/talk/stream",
        {
          content: prompt,
          conversation_id: null,
          attachment_ids: indexedSources.map((doc) => doc.id),
        },
        (event, data) => {
          if (controller.signal.aborted) return;

          switch (event) {
            case "status":
              setStreamData((prev) =>
                prev.key === runKey
                  ? {
                      ...prev,
                      status: typeof data?.text === "string" ? data.text : "Analyzing sources...",
                    }
                  : prev
              );
              break;
            case "reset":
              rawAi = "";
              setStreamData((prev) => (prev.key === runKey ? { ...prev, text: "" } : prev));
              break;
            case "token": {
              rawAi += typeof data?.text === "string" ? data.text : "";
              const visible = cleanAiText(rawAi);
              if (visible) {
                setStreamData((prev) => (prev.key === runKey ? { ...prev, text: visible } : prev));
              }
              break;
            }
            case "error":
              setStreamData((prev) =>
                prev.key === runKey
                  ? {
                      ...prev,
                      phase: "error",
                      status: "",
                      error:
                        typeof data?.message === "string"
                          ? data.message
                          : "Mayumi could not complete the synthesis.",
                    }
                  : prev
              );
              break;
            case "done": {
              const savedContent = data?.assistant_message?.content;
              const finalText =
                typeof savedContent === "string" && savedContent.trim()
                  ? cleanAiText(savedContent)
                  : cleanAiText(rawAi);
              setStreamData((prev) =>
                prev.key === runKey
                  ? { ...prev, phase: "done", status: "", text: finalText || prev.text }
                  : prev
              );
              break;
            }
          }
        },
        controller.signal
      );

      if (!controller.signal.aborted) {
        setStreamData((prev) =>
          prev.key === runKey && prev.phase === "streaming"
            ? { ...prev, phase: "done", status: "" }
            : prev
        );
      }
    } catch (err: unknown) {
      if (controller.signal.aborted || (err as Error)?.name === "AbortError") {
        return;
      }
      const message =
        err instanceof ApiError
          ? err.message
          : "AI synthesis service is currently unavailable. Document results remain available below.";
      setStreamData((prev) =>
        prev.key === runKey ? { ...prev, phase: "error", status: "", error: message } : prev
      );
    } finally {
      if (abortRef.current === controller) {
        abortRef.current = null;
      }
    }
  };

  const handleCopy = async () => {
    if (!synthesisText) return;
    const citationsBlock = indexedSources
      .map(
        (doc, idx) =>
          `[${idx + 1}] ${doc.orderNo || `DOC-${doc.id}`} — ${doc.title} (${doc.seriesYear || "N/A"})`
      )
      .join("\n");
    const payload = `Mayumi AI Synthesis for "${searchQuery}":\n\n${synthesisText}\n\nSource Records:\n${citationsBlock}`;

    if (!navigator.clipboard) {
      onNotify?.("Clipboard is unavailable in this browser.", "error");
      return;
    }
    try {
      await navigator.clipboard.writeText(payload);
      onNotify?.("Synthesis and source references copied to clipboard.", "success");
    } catch {
      onNotify?.("Could not copy synthesis to clipboard.", "error");
    }
  };

  return (
    <Paper
      component="section"
      aria-label="Mayumi AI Grounded Synthesis"
      elevation={0}
      variant="outlined"
      sx={(theme) => ({
        p: { xs: 2, sm: 2.25 },
        mb: 2.5,
        borderRadius: 2,
        borderColor: alpha(theme.palette.primary.main, 0.35),
        bgcolor: alpha(theme.palette.primary.main, theme.palette.mode === "dark" ? 0.08 : 0.03),
      })}
    >
      {/* Header Row */}
      <Box
        sx={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 1.25,
        }}
      >
        <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", minWidth: 0 }}>
          <Box
            sx={(theme) => ({
              width: 30,
              height: 30,
              borderRadius: 1.25,
              bgcolor: alpha(theme.palette.primary.main, 0.14),
              color: "primary.main",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              flexShrink: 0,
            })}
          >
            <AutoAwesomeRoundedIcon sx={{ fontSize: 17 }} aria-hidden="true" />
          </Box>

          <Box sx={{ minWidth: 0 }}>
            <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700, fontSize: "0.9rem" }}>
                Mayumi AI Synthesis
              </Typography>
              <Chip
                label={
                  indexedSources.length > 0
                    ? `${indexedSources.length} indexed ${indexedSources.length === 1 ? "source" : "sources"}`
                    : "Awaiting indexing"
                }
                size="small"
                color={indexedSources.length > 0 ? "primary" : "default"}
                variant="outlined"
                sx={{ height: 20, fontSize: "0.68rem", fontWeight: 600, borderRadius: 1 }}
              />
            </Stack>
            {streamPhase === "idle" && (
              <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                {indexedSources.length > 0
                  ? "Generate a grounded summary from the top indexed matches for this query."
                  : "Matched documents are still processing in the backend and cannot be synthesized yet."}
              </Typography>
            )}
          </Box>
        </Stack>

        {/* Actions */}
        <Stack direction="row" spacing={1} sx={{ alignItems: "center", flexWrap: "wrap" }}>
          {streamPhase === "idle" && (
            <>
              <Button
                size="small"
                variant="contained"
                color="primary"
                disabled={indexedSources.length === 0}
                onClick={handleGenerateSynthesis}
                startIcon={<AutoAwesomeRoundedIcon sx={{ fontSize: 16 }} />}
                sx={{
                  borderRadius: 1.25,
                  textTransform: "none",
                  fontWeight: 700,
                  fontSize: "0.8rem",
                  minHeight: 34,
                  boxShadow: "none",
                }}
              >
                Generate Synthesis
              </Button>
              <Button
                component={Link}
                href="/chat"
                size="small"
                variant="outlined"
                endIcon={<OpenInNewRoundedIcon sx={{ fontSize: 14 }} />}
                sx={{
                  borderRadius: 1.25,
                  textTransform: "none",
                  fontWeight: 600,
                  fontSize: "0.78rem",
                  minHeight: 34,
                }}
              >
                Open AI Chat
              </Button>
            </>
          )}

          {streamPhase === "streaming" && (
            <Button
              size="small"
              variant="outlined"
              color="error"
              onClick={handleStop}
              startIcon={<StopRoundedIcon sx={{ fontSize: 16 }} />}
              sx={{
                borderRadius: 1.25,
                textTransform: "none",
                fontWeight: 600,
                fontSize: "0.78rem",
                minHeight: 34,
              }}
            >
              Stop
            </Button>
          )}

          {(streamPhase === "done" || streamPhase === "error") && (
            <>
              {synthesisText && (
                <Tooltip title="Copy synthesis with source references">
                  <IconButton
                    size="small"
                    onClick={handleCopy}
                    aria-label="Copy synthesis with source references"
                    sx={{
                      borderRadius: 1.25,
                      border: "1px solid",
                      borderColor: "divider",
                      bgcolor: "background.paper",
                      minWidth: 34,
                      minHeight: 34,
                    }}
                  >
                    <ContentCopyRoundedIcon sx={{ fontSize: 16 }} />
                  </IconButton>
                </Tooltip>
              )}

              <Tooltip title="Regenerate synthesis">
                <IconButton
                  size="small"
                  onClick={handleGenerateSynthesis}
                  aria-label="Regenerate synthesis"
                  sx={{
                    borderRadius: 1.25,
                    border: "1px solid",
                    borderColor: "divider",
                    bgcolor: "background.paper",
                    minWidth: 34,
                    minHeight: 34,
                  }}
                >
                  <RefreshRoundedIcon sx={{ fontSize: 16 }} />
                </IconButton>
              </Tooltip>

              {primaryDoc && (
                <Button
                  size="small"
                  variant="outlined"
                  onClick={() => onAskAi(primaryDoc)}
                  startIcon={<ChatBubbleOutlineRoundedIcon sx={{ fontSize: 15 }} />}
                  sx={{
                    borderRadius: 1.25,
                    textTransform: "none",
                    fontWeight: 600,
                    fontSize: "0.78rem",
                    bgcolor: "background.paper",
                    minHeight: 34,
                  }}
                >
                  Ask Follow-up
                </Button>
              )}

              <IconButton
                size="small"
                onClick={() =>
                  setExpandedState({ key: sourceKey, expanded: !isExpanded })
                }
                aria-label={isExpanded ? "Collapse synthesis" : "Expand synthesis"}
                aria-expanded={isExpanded}
                sx={{ minWidth: 34, minHeight: 34 }}
              >
                {isExpanded ? <ExpandLessRoundedIcon /> : <ExpandMoreRoundedIcon />}
              </IconButton>
            </>
          )}
        </Stack>
      </Box>

      {/* Streaming / Result / Error Body */}
      <Collapse in={streamPhase !== "idle" && isExpanded}>
        <Box sx={{ mt: 2 }}>
          {streamPhase === "streaming" && (
            <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", mb: synthesisText ? 1.5 : 0 }}>
              <CircularProgress size={16} color="primary" />
              <Typography
                variant="caption"
                aria-live="polite"
                sx={{ color: "text.secondary", fontWeight: 600 }}
              >
                {streamStatus || "Synthesizing grounded answer..."}
              </Typography>
            </Stack>
          )}

          {errorMessage && (
            <Alert
              severity="warning"
              variant="outlined"
              action={
                <Button
                  color="inherit"
                  size="small"
                  onClick={handleGenerateSynthesis}
                  sx={{ textTransform: "none", fontWeight: 600 }}
                >
                  Retry
                </Button>
              }
              sx={{ mb: synthesisText ? 1.5 : 0, borderRadius: 1.5, fontSize: "0.82rem" }}
            >
              {errorMessage}
            </Alert>
          )}

          {synthesisText && (
            <Box
              sx={{
                color: "text.primary",
                fontSize: "0.88rem",
                lineHeight: 1.65,
                "& p": { mt: 0, mb: 1.25 },
                "& p:last-child": { mb: 0 },
                "& ul, & ol": { mt: 0, mb: 1.25, pl: 2.5 },
                "& li": { mb: 0.5 },
                "& code": {
                  fontFamily: "monospace",
                  fontSize: "0.82rem",
                  px: 0.5,
                  py: 0.15,
                  borderRadius: 0.75,
                  bgcolor: "action.hover",
                },
              }}
            >
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{synthesisText}</ReactMarkdown>
            </Box>
          )}

          {/* Grounded Source Chips & Disclaimer */}
          {indexedSources.length > 0 && (synthesisText || streamPhase === "streaming") && (
            <Box
              sx={{
                mt: 2,
                pt: 1.5,
                borderTop: "1px solid",
                borderColor: "divider",
              }}
            >
              <Typography
                variant="caption"
                sx={{
                  fontWeight: 700,
                  color: "text.secondary",
                  textTransform: "uppercase",
                  letterSpacing: "0.04em",
                  display: "block",
                  mb: 1,
                }}
              >
                Attached Source Records
              </Typography>

              <Stack direction="row" spacing={1} sx={{ flexWrap: "wrap", gap: 0.75, mb: 1.25 }}>
                {indexedSources.map((doc, idx) => (
                  <Chip
                    key={doc.id}
                    icon={<LaunchRoundedIcon sx={{ fontSize: "14px !important" }} />}
                    label={`[${idx + 1}] ${doc.orderNo || `DOC-${doc.id}`} — ${
                      doc.title.length > 36 ? `${doc.title.slice(0, 36)}…` : doc.title
                    }`}
                    size="small"
                    variant="outlined"
                    onClick={() => onPreviewDocument(doc)}
                    sx={{
                      maxWidth: "100%",
                      borderRadius: 1.25,
                      minHeight: 30,
                      fontSize: "0.75rem",
                      fontWeight: 600,
                      bgcolor: "background.paper",
                      cursor: "pointer",
                    }}
                  />
                ))}
              </Stack>

              <Typography variant="caption" sx={{ color: "text.secondary", display: "block" }}>
                AI-generated summary grounded in the attached indexed records. Always verify statutory
                details against the source directives above.
              </Typography>
            </Box>
          )}
        </Box>
      </Collapse>
    </Paper>
  );
}
