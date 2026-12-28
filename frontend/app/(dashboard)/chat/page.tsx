"use client";

import React, { useState, useRef, useEffect, useLayoutEffect, useCallback } from "react";
import Box from "@mui/material/Box";
import Button from "@mui/material/Button";
import Typography from "@mui/material/Typography";
import Chip from "@mui/material/Chip";
import CssBaseline from "@mui/material/CssBaseline";
import Fade from "@mui/material/Fade";
import Alert from "@mui/material/Alert";
import CircularProgress from "@mui/material/CircularProgress";
import Stack from "@mui/material/Stack";
import { alpha } from "@mui/material/styles";
import KeyboardArrowDownRoundedIcon from "@mui/icons-material/KeyboardArrowDownRounded";
import HistoryRoundedIcon from "@mui/icons-material/HistoryRounded";
import RefreshRoundedIcon from "@mui/icons-material/RefreshRounded";
import ForumOutlinedIcon from "@mui/icons-material/ForumOutlined";

// Layout & Customizations
import SideMenu from "@/components/SideMenu";
import DashboardNavbar from "@/components/DashboardNavbar";
import AppTheme from "@/shared-theme/AppTheme";
import { useAuth } from "@/context/AuthContext";
import { getDefaultRole } from "@/components/dashboard/types";
import { api, ApiError, streamApi } from "@/lib/api";

// Chat Subcomponents
import ConversationSidebar, { ConversationItem } from "@/components/chat/ConversationSidebar";
import ChatComposer from "@/components/chat/ChatComposer";
import ChatMessageItem, { ChatMessage, ReferencedDoc } from "@/components/chat/ChatMessageItem";
import ChatEmptyState from "@/components/chat/ChatEmptyState";
import ChatThinkingIndicator from "@/components/chat/ChatThinkingIndicator";
import ChatSkeleton from "@/components/chat/ChatSkeleton";
import ChatCitationPreview from "@/components/chat/ChatCitationPreview";
import type { ChatCitation, MentionableDocument } from "@/lib/chatApi";

export type { ReferencedDoc, ChatMessage };

// ---------- Backend response shapes (/api/chat) ----------
const RESTRICTED_NOTICE =
  "Previous conversations are restricted following a security update. You can start a new conversation to continue.";

interface ApiConversation {
  is_restricted?: boolean;
  id: number;
  title: string;
  user_id: number;
  created_at: string;
}

interface ApiChatMessage {
  id: number;
  sender_type: string;
  content: string;
  task_type?: string | null;
  created_at?: string | null;
  is_helpful?: boolean | null;
  citations?: ChatCitation[];
}

interface PaginatedChatMessagesResponse {
  is_restricted?: boolean;
  items: ApiChatMessage[];
  has_more: boolean;
  next_cursor: number | null;
}

interface PrependScrollAnchor {
  messageId: string;
  offsetFromViewportTop: number;
}

interface TalkResponse {
  message: string;
  conversation_id: number;
  chat: ApiChatMessage;
  assistant_message: ApiChatMessage;
}

// Backend stores naive UTC timestamps (no "Z"), so mark them as UTC before parsing.
const parseUtc = (iso?: string | null): Date | null => {
  if (!iso) return null;
  const hasZone = /Z$|[+-]\d{2}:?\d{2}$/.test(iso);
  const d = new Date(hasZone ? iso : `${iso}Z`);
  return isNaN(d.getTime()) ? null : d;
};

const formatTime = (iso?: string | null): string => {
  const d = parseUtc(iso);
  return d ? d.toLocaleTimeString([], { hour: "numeric", minute: "2-digit" }) : "";
};

const formatConvDate = (iso: string): string => {
  const d = parseUtc(iso);
  if (!d) return "";
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return `Today, ${formatTime(iso)}`;
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" });
};

// qwen3 can leak its <think>...</think> reasoning into the reply; hide it.
const cleanAiText = (text: string): string =>
  text.replace(/<think>[\s\S]*?(<\/think>|$)/g, "").trim();

const toConversationItem = (c: ApiConversation): ConversationItem => ({
  id: String(c.id),
  isRestricted: c.is_restricted,
  title: c.title,
  date: formatConvDate(c.created_at),
});

const toChatMessage = (m: ApiChatMessage): ChatMessage => {
  const isUser = m.sender_type === "user";
  return {
    id: String(m.id),
    sender: isUser ? "user" : "assistant",
    timestamp: formatTime(m.created_at),
    text: isUser ? m.content : cleanAiText(m.content),
    citations: m.citations,
    feedback: m.is_helpful === true ? "liked" : m.is_helpful === false ? "disliked" : null,
  };
};

const errorText = (err: unknown): string =>
  err instanceof ApiError ? err.message : "Could not reach the server. Is the backend running?";

const BOTTOM_THRESHOLD_PX = 96;

type ScrollIntent = "instant" | "smooth" | "follow" | null;

const isSavedMessage = (msgId: string) => /^\d+$/.test(msgId);

export default function ChatPage(props: { disableCustomTheme?: boolean }) {
  const { user } = useAuth();
  const effectiveRole = getDefaultRole(user);

  // States
  const [conversations, setConversations] = useState<ConversationItem[]>([]);
  const [activeConvId, setActiveConvId] = useState<string>(""); // "" = new, unsaved chat
  // History and write conflicts can reveal a restriction before the sidebar refreshes.
  const [restrictedIds, setRestrictedIds] = useState<ReadonlySet<string>>(new Set());
  const markRestricted = useCallback((id: string) => {
    setRestrictedIds((prev) => prev.has(id) ? prev : new Set(prev).add(id));
  }, []);
  const sidebarConversations = React.useMemo(() => conversations.map((item) =>
    restrictedIds.has(item.id) && !item.isRestricted
      ? { ...item, isRestricted: true, title: "Restricted conversation" }
      : item
  ), [conversations, restrictedIds]);
  const activeConversation = sidebarConversations.find((item) => item.id === activeConvId);
  const isRestricted = restrictedIds.has(activeConvId) || !!activeConversation?.isRestricted;
  const [isSidebarOpen, setIsSidebarOpen] = useState<boolean>(false);
  const [activeCitation, setActiveCitation] = useState<ChatCitation | null>(null);
  const citationTriggerRef = useRef<HTMLElement | null>(null);
  const handleOpenCitation = useCallback((citation: ChatCitation) => {
    citationTriggerRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setActiveCitation(citation);
  }, []);
  const closeCitationPreview = useCallback(() => {
    setActiveCitation(null);
    const triggerEl = citationTriggerRef.current;
    citationTriggerRef.current = null;
    // Restore focus explicitly after the loading->viewer dialog swap without scrolling the chat.
    if (triggerEl && triggerEl.isConnected) {
      requestAnimationFrame(() => {
        if (triggerEl.isConnected) {
          triggerEl.focus({ preventScroll: true });
        }
      });
    }
  }, []);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [hasMoreHistory, setHasMoreHistory] = useState<boolean>(false);
  const [isLoadingOlderHistory, setIsLoadingOlderHistory] = useState<boolean>(false);
  const [olderHistoryError, setOlderHistoryError] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [streamStatus, setStreamStatus] = useState<string | undefined>(undefined); // live agent status while streaming
  const [showScrollToBottom, setShowScrollToBottom] = useState<boolean>(false);
  const [hasUnreadWhileScrolledUp, setHasUnreadWhileScrolledUp] = useState<boolean>(false);

  // Scroll & request lifecycle refs
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const topSentinelRef = useRef<HTMLDivElement | null>(null);
  const scrollIntentRef = useRef<ScrollIntent>(null);
  const isPinnedToBottomRef = useRef<boolean>(true);
  const isSmoothScrollingToBottomRef = useRef<boolean>(false);
  const lastScrollTopRef = useRef<number>(0);
  const prependAnchorRef = useRef<PrependScrollAnchor | null>(null);
  const overflowAnchorFrameRef = useRef<number | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const historyAbortRef = useRef<AbortController | null>(null);
  const olderHistoryAbortRef = useRef<AbortController | null>(null);
  const isLoadingHistoryRef = useRef<boolean>(false);
  const hasMoreHistoryRef = useRef<boolean>(false);
  const nextHistoryCursorRef = useRef<number | null>(null);

  const restoreOverflowAnchor = useCallback(() => {
    if (overflowAnchorFrameRef.current !== null) {
      cancelAnimationFrame(overflowAnchorFrameRef.current);
      overflowAnchorFrameRef.current = null;
    }
    if (scrollContainerRef.current) {
      scrollContainerRef.current.style.overflowAnchor = "";
    }
  }, []);

  const scheduleRestoreOverflowAnchor = useCallback(() => {
    if (overflowAnchorFrameRef.current !== null) {
      cancelAnimationFrame(overflowAnchorFrameRef.current);
    }
    overflowAnchorFrameRef.current = requestAnimationFrame(() => {
      overflowAnchorFrameRef.current = null;
      if (scrollContainerRef.current) {
        scrollContainerRef.current.style.overflowAnchor = "";
      }
    });
  }, []);

  const capturePrependAnchor = useCallback((): PrependScrollAnchor | null => {
    const el = scrollContainerRef.current;
    if (!el) return null;
    const containerTop = el.getBoundingClientRect().top;
    const rows = el.querySelectorAll<HTMLElement>("[data-message-id]");
    if (rows.length === 0) return null;

    let anchorRow: HTMLElement = rows[0];
    for (const row of rows) {
      if (row.getBoundingClientRect().bottom > containerTop) {
        anchorRow = row;
        break;
      }
    }

    const messageId = anchorRow.dataset.messageId;
    if (!messageId) return null;
    return {
      messageId,
      offsetFromViewportTop: anchorRow.getBoundingClientRect().top - containerTop,
    };
  }, []);

  const handleMessagesScroll = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    const distanceFromBottom = el.scrollHeight - el.scrollTop - el.clientHeight;
    const atBottom = distanceFromBottom <= BOTTOM_THRESHOLD_PX;
    const scrolledUp = el.scrollTop < lastScrollTopRef.current - 2;
    lastScrollTopRef.current = el.scrollTop;

    if (atBottom) {
      isSmoothScrollingToBottomRef.current = false;
      isPinnedToBottomRef.current = true;
      setShowScrollToBottom(false);
      setHasUnreadWhileScrolledUp(false);
      return;
    }

    if (scrolledUp) {
      isSmoothScrollingToBottomRef.current = false;
    }

    if (!isSmoothScrollingToBottomRef.current) {
      isPinnedToBottomRef.current = false;
      setShowScrollToBottom(true);
    }
  }, []);

  const scrollToBottomWithMotion = useCallback((el: HTMLDivElement) => {
    const alreadyAtBottom = el.scrollHeight - el.scrollTop - el.clientHeight <= 1;
    const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (alreadyAtBottom || prefersReducedMotion) {
      isSmoothScrollingToBottomRef.current = false;
      el.scrollTop = el.scrollHeight;
      lastScrollTopRef.current = el.scrollTop;
    } else {
      isSmoothScrollingToBottomRef.current = true;
      el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
    }
  }, []);

  const handleJumpToLatest = useCallback(() => {
    const el = scrollContainerRef.current;
    if (!el) return;

    isPinnedToBottomRef.current = true;
    setShowScrollToBottom(false);
    setHasUnreadWhileScrolledUp(false);
    scrollToBottomWithMotion(el);
  }, [scrollToBottomWithMotion]);

  // Prepend restoration takes precedence over streaming follow on the same render.
  useLayoutEffect(() => {
    const el = scrollContainerRef.current;
    if (!el || isLoadingHistory) return;

    const anchor = prependAnchorRef.current;
    if (anchor) {
      prependAnchorRef.current = null;
      if (scrollIntentRef.current === "follow") {
        scrollIntentRef.current = null;
      }

      const anchorEl = Array.from(el.querySelectorAll<HTMLElement>("[data-message-id]")).find(
        (node) => node.dataset.messageId === anchor.messageId
      );
      if (anchorEl) {
        const currentOffset = anchorEl.getBoundingClientRect().top - el.getBoundingClientRect().top;
        const delta = currentOffset - anchor.offsetFromViewportTop;
        if (Math.abs(delta) > 0.5) {
          el.scrollTop += delta;
        }
        lastScrollTopRef.current = el.scrollTop;
      }
      scheduleRestoreOverflowAnchor();
      return;
    }

    const intent = scrollIntentRef.current;
    if (!intent) return;
    scrollIntentRef.current = null;

    if (intent === "instant" || intent === "follow") {
      if (intent === "follow" && !isPinnedToBottomRef.current) return;
      isSmoothScrollingToBottomRef.current = false;
      el.scrollTop = el.scrollHeight;
      lastScrollTopRef.current = el.scrollTop;
      return;
    }

    scrollToBottomWithMotion(el);
  }, [
    messages,
    isGenerating,
    streamStatus,
    isLoadingHistory,
    isLoadingOlderHistory,
    scheduleRestoreOverflowAnchor,
    scrollToBottomWithMotion,
  ]);

  const activeConvRef = useRef<string>("");

  const messagesRef = useRef<ChatMessage[]>([]);
  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  const isGeneratingRef = useRef<boolean>(false);
  useEffect(() => {
    isGeneratingRef.current = isGenerating;
  }, [isGenerating]);

  useEffect(() => {
    return () => {
      historyAbortRef.current?.abort();
      olderHistoryAbortRef.current?.abort();
      abortControllerRef.current?.abort();
      if (overflowAnchorFrameRef.current !== null) {
        cancelAnimationFrame(overflowAnchorFrameRef.current);
      }
    };
  }, []);

  const resetPaginationState = useCallback(() => {
    hasMoreHistoryRef.current = false;
    nextHistoryCursorRef.current = null;
    setHasMoreHistory(false);
    setIsLoadingOlderHistory(false);
    setHistoryError(null);
    setOlderHistoryError(null);
  }, []);

  const abortHistoryRequests = useCallback(() => {
    historyAbortRef.current?.abort();
    historyAbortRef.current = null;
    olderHistoryAbortRef.current?.abort();
    olderHistoryAbortRef.current = null;
    prependAnchorRef.current = null;
    restoreOverflowAnchor();
  }, [restoreOverflowAnchor]);

  const listRequest = useRef(0);
  const loadConversations = useCallback(async () => {
    const request = ++listRequest.current;
    try {
      const data = await api.get<ApiConversation[]>("/chat/list");
      if (request !== listRequest.current) return;
      setConversations(data.map(toConversationItem));
    } catch (err) {
      console.error("Failed to load conversations", err);
    }
  }, []);

  useEffect(() => {
    loadConversations();
  }, [loadConversations]);

  const loadConversationHistory = useCallback(
    async (id: string) => {
      abortControllerRef.current?.abort();
      abortHistoryRequests();

      const historyController = new AbortController();
      historyAbortRef.current = historyController;

      activeConvRef.current = id;
      setActiveConvId(id);
      setActiveCitation(null);
      citationTriggerRef.current = null;
      setMessages([]);
      resetPaginationState();
      isLoadingHistoryRef.current = true;
      setIsLoadingHistory(true);
      isPinnedToBottomRef.current = true;
      isSmoothScrollingToBottomRef.current = false;
      scrollIntentRef.current = null;
      setShowScrollToBottom(false);
      setHasUnreadWhileScrolledUp(false);

      try {
        const data = await api.get<PaginatedChatMessagesResponse>(`/chat/${id}/messages`, {
          signal: historyController.signal,
        });
        // Request identity also guards switching away and back to the same conversation.
        if (historyAbortRef.current === historyController) {
          if (data.is_restricted) markRestricted(id);
          const hasMore = Boolean(data.has_more && data.next_cursor !== null);
          const cursor = hasMore ? data.next_cursor : null;
          hasMoreHistoryRef.current = hasMore;
          nextHistoryCursorRef.current = cursor;
          setHasMoreHistory(hasMore);
          scrollIntentRef.current = "instant";
          setMessages(data.items.map(toChatMessage));
        }
      } catch (err: unknown) {
        if ((err as Error)?.name === "AbortError") {
          return;
        }
        if (historyAbortRef.current === historyController) {
          setHistoryError(errorText(err));
        }
      } finally {
        if (historyAbortRef.current === historyController) {
          historyAbortRef.current = null;
          isLoadingHistoryRef.current = false;
          setIsLoadingHistory(false);
        }
      }
    },
    [abortHistoryRequests, resetPaginationState, markRestricted]
  );

  const refreshRestrictedConversation = useCallback((id: string) => {
    markRestricted(id);
    void loadConversations();
    if (activeConvRef.current === id && id) {
      void loadConversationHistory(id);
    }
  }, [loadConversationHistory, loadConversations, markRestricted]);

  const handleSelectConversation = (id: string) => {
    if (id === activeConvRef.current) return;
    void loadConversationHistory(id);
  };

  const handleRetryHistory = () => {
    if (!activeConvRef.current) return;
    void loadConversationHistory(activeConvRef.current);
  };

  const loadOlderMessages = useCallback(async () => {
    const convId = activeConvRef.current;
    const cursor = nextHistoryCursorRef.current;
    if (!convId || isLoadingHistoryRef.current || historyAbortRef.current || olderHistoryAbortRef.current) {
      return;
    }
    if (!hasMoreHistoryRef.current || cursor === null) {
      return;
    }

    const controller = new AbortController();
    olderHistoryAbortRef.current = controller;
    setIsLoadingOlderHistory(true);
    setOlderHistoryError(null);

    try {
      const params = new URLSearchParams({ before_id: String(cursor) });
      const data = await api.get<PaginatedChatMessagesResponse>(
        `/chat/${convId}/messages?${params.toString()}`,
        { signal: controller.signal }
      );
      if (olderHistoryAbortRef.current !== controller || activeConvRef.current !== convId) {
        return;
      }

      if (data.is_restricted && !isRestricted) {
        refreshRestrictedConversation(convId);
        return;
      }
      const olderMessages = data.items.map(toChatMessage);
      const hasMore = Boolean(data.has_more && data.next_cursor !== null);
      const nextCursor = hasMore ? data.next_cursor : null;

      if (olderMessages.length > 0 || !hasMore) {
        const anchor = capturePrependAnchor();
        if (anchor) {
          // Suspend CSS scroll anchoring during prepend so only our layout restoration adjusts scrollTop.
          if (scrollContainerRef.current) {
            scrollContainerRef.current.style.overflowAnchor = "none";
          }
          prependAnchorRef.current = anchor;
        }
      }

      hasMoreHistoryRef.current = hasMore;
      nextHistoryCursorRef.current = nextCursor;
      setHasMoreHistory(hasMore);
      setMessages((prev) => {
        if (olderMessages.length === 0) return prev;
        const existingIds = new Set(prev.map((m) => m.id));
        const uniqueOlder = olderMessages.filter((m) => !existingIds.has(m.id));
        return uniqueOlder.length > 0 ? [...uniqueOlder, ...prev] : prev;
      });
    } catch (err: unknown) {
      if ((err as Error)?.name === "AbortError") {
        return;
      }
      if (olderHistoryAbortRef.current === controller && activeConvRef.current === convId) {
        setOlderHistoryError(errorText(err));
      }
    } finally {
      if (olderHistoryAbortRef.current === controller) {
        olderHistoryAbortRef.current = null;
        setIsLoadingOlderHistory(false);
      }
    }
  }, [capturePrependAnchor, refreshRestrictedConversation, isRestricted]);

  useEffect(() => {
    const root = scrollContainerRef.current;
    const sentinel = topSentinelRef.current;
    if (!root || !sentinel || !hasMoreHistory || isLoadingHistory || historyError || olderHistoryError) {
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        // Only auto-load when the list overflows so short pages rely on the explicit button.
        if (entries.some((entry) => entry.isIntersecting) && root.scrollHeight > root.clientHeight) {
          void loadOlderMessages();
        }
      },
      { root, rootMargin: "0px", threshold: 0.1 }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMoreHistory, isLoadingHistory, historyError, olderHistoryError, activeConvId, loadOlderMessages]);

  const handleNewChat = () => {
    abortControllerRef.current?.abort();
    abortHistoryRequests();
    resetPaginationState();
    isLoadingHistoryRef.current = false;
    activeConvRef.current = "";
    setActiveConvId("");
    setRestrictedIds((prev) => {
      if (!prev.has("")) return prev;
      const next = new Set(prev);
      next.delete("");
      return next;
    });
    setActiveCitation(null);
    citationTriggerRef.current = null;
    setMessages([]);
    setIsLoadingHistory(false);
    isPinnedToBottomRef.current = true;
    isSmoothScrollingToBottomRef.current = false;
    scrollIntentRef.current = null;
    setShowScrollToBottom(false);
    setHasUnreadWhileScrolledUp(false);
  };

  const handleRenameConversation = async (id: string, newTitle: string) => {
    const previous = conversations;
    setConversations((prev) =>
      prev.map((c) => (c.id === id ? { ...c, title: newTitle } : c))
    );

    try {
      await api.patch(`/chat/${id}`, { title: newTitle });
    } catch (err) {
      setConversations(previous);
      if (err instanceof ApiError && err.status === 409) return refreshRestrictedConversation(id);
      console.error("Failed to rename conversation", err);
    }
  };

  const handleDeleteConversation = async (id: string) => {
    const previous = conversations;
    setConversations((prev) => prev.filter((c) => c.id !== id));

    if (activeConvRef.current === id) {
      handleNewChat();
    }

    try {
      await api.delete(`/chat/delete/${id}`);
    } catch (err) {
      setConversations(previous);
      if (err instanceof ApiError && err.status === 409) return refreshRestrictedConversation(id);
      console.error("Failed to delete conversation", err);
    }
  };

  const handleStopGenerating = () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsGenerating(false);
    setStreamStatus(undefined);
  };

  // Streams the supervisor's reply (POST /chat/talk/stream): live status, then the answer word by word
  const sendPrompt = async (prompt: string, activeDocs: MentionableDocument[] = []) => {
    if (historyAbortRef.current || isRestricted || isGenerating) return;
    setHistoryError(null);
    const targetedDocs = activeDocs.length > 0 ? activeDocs : undefined; // for the UI chips
    const sentConvId = activeConvRef.current;
    const tempId = `temp-${Date.now()}`;
    const aiTempId = `ai-${Date.now()}`;
    let convId = sentConvId;
    let rawAi = "";

    isPinnedToBottomRef.current = true;
    setShowScrollToBottom(false);
    setHasUnreadWhileScrolledUp(false);
    scrollIntentRef.current = "smooth";

    setMessages((prev) => [
      ...prev,
      { id: tempId, sender: "user", timestamp: "Just now", text: prompt, targetedDocs },
    ]);
    setIsGenerating(true);
    setStreamStatus(undefined);

    const controller = new AbortController();
    abortControllerRef.current = controller;

    const stillHere = () => !controller.signal.aborted && activeConvRef.current === convId;

    const notifyOrFollow = () => {
      if (isPinnedToBottomRef.current) {
        scrollIntentRef.current = "follow";
      } else {
        setHasUnreadWhileScrolledUp(true);
      }
    };

    // Create the assistant bubble on the first visible text, then keep updating it
    const showAiText = (text: string) => {
      notifyOrFollow();
      setMessages((prev) =>
        prev.some((m) => m.id === aiTempId)
          ? prev.map((m) => (m.id === aiTempId ? { ...m, text } : m))
          : [...prev, { id: aiTempId, sender: "assistant", timestamp: "Just now", text, feedback: null, targetedDocs }]
      );
    };

    try {
      await streamApi(
        "/chat/talk/stream",
        {
          content: prompt,
          conversation_id: sentConvId ? Number(sentConvId) : null,
          attachment_ids: activeDocs.map((d) => d.id), // documents targeted with @ (validated by clearance on the server)
        },
        (event, data) => {
          if (event === "meta") {
            convId = String(data.conversation_id);
            if (controller.signal.aborted || activeConvRef.current !== sentConvId) return;
            const userMsg = { ...toChatMessage(data.chat), targetedDocs };
            setMessages((prev) => prev.map((m) => (m.id === tempId ? userMsg : m)));
            if (!sentConvId) {
              activeConvRef.current = convId;
              setActiveConvId(convId);
              loadConversations(); // show the new conversation in the sidebar
            }
            return;
          }
          if (!stillHere()) return;

          switch (event) {
            case "status": // e.g. "Searching the archive…"
              if (isPinnedToBottomRef.current) scrollIntentRef.current = "follow";
              setStreamStatus(data.text);
              break;
            case "reset": // supervisor decided to call a specialist: drop any partial text
              rawAi = "";
              setMessages((prev) => prev.filter((m) => m.id !== aiTempId));
              break;
            case "token": {
              rawAi += data.text;
              const visible = cleanAiText(rawAi);
              if (visible) showAiText(visible);
              break;
            }
            case "error": // backend couldn't save the reply
              notifyOrFollow();
              setMessages((prev) => [
                ...prev.filter((m) => m.id !== aiTempId),
                { id: `err-${Date.now()}`, sender: "assistant", timestamp: "Just now", text: `⚠️ ${data.message}`, feedback: null },
              ]);
              break;
            case "done": {
              // swap the temporary bubble for the saved message (real id -> feedback works)
              const aiMsg = { ...toChatMessage(data.assistant_message), targetedDocs };
              notifyOrFollow();
              setMessages((prev) =>
                prev.some((m) => m.id === aiTempId)
                  ? prev.map((m) => (m.id === aiTempId ? aiMsg : m))
                  : [...prev, aiMsg] // e.g. error fallback: no tokens were streamed
              );
              break;
            }
          }
        },
        controller.signal
      );
    } catch (err: unknown) {
      if ((err as Error)?.name === "AbortError") {
        return;
      }
      if (!stillHere()) return;
      if (err instanceof ApiError && err.status === 409) {
        if (!sentConvId) setMessages([]);
        refreshRestrictedConversation(sentConvId);
        return;
      }
      notifyOrFollow();
      setMessages((prev) => [
        ...prev.filter((m) => m.id !== aiTempId),
        { id: `err-${Date.now()}`, sender: "assistant", timestamp: "Just now", text: `⚠️ ${errorText(err)}`, feedback: null },
      ]);
    } finally {
      if (abortControllerRef.current === controller) {
        setIsGenerating(false);
        setStreamStatus(undefined);
        abortControllerRef.current = null;
      }
    }
  };

  const sendPromptRef = useRef(sendPrompt);
  useEffect(() => {
    sendPromptRef.current = sendPrompt;
  });

  // Response Feedback Actions: Like, Dislike, Regenerate
  const handleFeedback = useCallback(async (msgId: string, type: "liked" | "disliked") => {
    if (!isSavedMessage(msgId)) return;
    const id = activeConvRef.current;
    const current = messagesRef.current.find((m) => m.id === msgId)?.feedback;
    if (current === type) return; // backend can't clear a rating, so no un-toggle

    setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, feedback: type } : m)));
    try {
      await api.patch(`/chat/messages/${msgId}/feedback`, { is_helpful: type === "liked" });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) return refreshRestrictedConversation(id);
      console.error("Failed to save feedback", err);
      setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, feedback: current ?? null } : m)));
    }
  }, [refreshRestrictedConversation]);

  // Re-asks the question that produced this answer (adds a new Q&A pair)
  const handleRegenerate = useCallback((msgId: string) => {
    if (isGeneratingRef.current) return;
    const currentMessages = messagesRef.current;
    const idx = currentMessages.findIndex((m) => m.id === msgId);
    if (idx <= 0) return;
    const question = [...currentMessages.slice(0, idx)].reverse().find((m) => m.sender === "user");
    if (question) sendPromptRef.current(question.text, question.targetedDocs ?? []);
  }, []);

  const firstUserMessageIndex = messages.findIndex((m) => m.sender === "user");
  const activeConversationTitle = activeConversation?.title ?? (isRestricted ? "Restricted conversation" : "New Chat");

  return (
    <AppTheme {...props}>
      <CssBaseline enableColorScheme />
      <Box
        sx={{
          display: "flex",
          height: "100vh",
          "@supports (height: 100dvh)": { height: "100dvh" },
          width: "100%",
          overflow: "hidden",
        }}
      >
        <SideMenu currentRole={effectiveRole} />

        {/* Main Work Area - Strictly Fixed Height with Independent Scroll */}
        <Box
          component="main"
          sx={(theme) => ({
            flexGrow: 1,
            height: "100vh",
            "@supports (height: 100dvh)": { height: "100dvh" },
            backgroundColor: theme.vars
              ? `rgba(${theme.vars.palette.background.defaultChannel} / 1)`
              : alpha(theme.palette.background.default, 1),
            display: "flex",
            flexDirection: "column",
            overflow: "hidden",
            px: { xs: 1.25, sm: 3 },
            pb: { xs: "max(12px, env(safe-area-inset-bottom))", sm: 2 },
            pt: { xs: 7.5, md: 1.5 },
          })}
        >
          {/* Unified Navbar */}
          <Box sx={{ flexShrink: 0, mb: { xs: 0, md: 0.5 } }}>
            <DashboardNavbar currentRole={effectiveRole} />
          </Box>

          {/* Title Bar */}
          <Box
            sx={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              py: { xs: 0.75, md: 1.25 },
              borderBottom: "1px solid",
              borderColor: "divider",
              gap: 1.25,
              flexShrink: 0,
              minWidth: 0,
            }}
          >
            <Box sx={{ display: "flex", alignItems: "center", gap: 1.25, minWidth: 0, flex: 1 }}>
              <Button
                size="small"
                variant="outlined"
                onClick={() => setIsSidebarOpen(true)}
                startIcon={<ForumOutlinedIcon sx={{ fontSize: 16 }} />}
                aria-label="Open conversations"
                sx={{
                  display: { xs: "inline-flex", md: "none" },
                  borderRadius: 1.5,
                  textTransform: "none",
                  fontWeight: 600,
                  fontSize: "0.78rem",
                  px: 1.25,
                  minHeight: 34,
                  flexShrink: 0,
                  borderColor: "divider",
                  color: "text.primary",
                }}
              >
                Chats
              </Button>
              <Typography
                variant="subtitle2"
                noWrap
                sx={{
                  display: { xs: "block", md: "none" },
                  fontWeight: 600,
                  color: "text.secondary",
                  minWidth: 0,
                }}
              >
                {activeConversationTitle}
              </Typography>
              <Typography variant="h6" sx={{ display: { xs: "none", md: "block" }, fontWeight: 700 }}>
                AI Assistant
              </Typography>
              <Chip
                label="Document Intelligence"
                size="small"
                color="primary"
                variant="outlined"
                sx={{
                  height: 20,
                  fontSize: "0.68rem",
                  fontWeight: 700,
                  borderRadius: 1,
                  display: { xs: "none", md: "inline-flex" },
                }}
              />
            </Box>
          </Box>

          {/* 2-Pane Container (Conversations Left, Messages Right) */}
          <Box
            sx={{
              display: "flex",
              gap: 2,
              flex: 1,
              minHeight: 0,
              overflow: "hidden",
              pt: 1.5,
              width: "100%",
            }}
          >
            {/* Left Pane: Conversations Sidebar (persistent on md+, Drawer on xs/sm) */}
            <ConversationSidebar
              conversations={sidebarConversations}
              activeId={activeConvId}
              onSelect={handleSelectConversation}
              onNewChat={handleNewChat}
              onRename={handleRenameConversation}
              onDelete={handleDeleteConversation}
              mobileOpen={isSidebarOpen}
              onMobileClose={() => setIsSidebarOpen(false)}
            />

            {/* Right Pane: Chat Console (Header fixed, Input fixed, only Messages scroll) */}
            <Box
              sx={{
                flex: 1,
                minWidth: 0,
                display: "flex",
                flexDirection: "column",
                height: "100%",
                overflow: "hidden",
              }}
            >
              {/* Messages Stream Wrapper (hosts scrollable viewport + floating Jump to Latest button) */}
              <Box
                sx={{
                  position: "relative",
                  flex: 1,
                  minHeight: 0,
                  display: "flex",
                  flexDirection: "column",
                }}
              >
                {/* Messages Stream - ONLY THIS CONTAINER SCROLLS */}
                <Box
                  ref={scrollContainerRef}
                  onScroll={handleMessagesScroll}
                  sx={{
                    flex: 1,
                    minHeight: 0,
                    overflowY: "auto",
                    overflowAnchor: "auto",
                    px: { xs: 0.25, sm: 1 },
                    pb: 1.5,
                  }}
                >
                  <Box
                    sx={{
                      width: "100%",
                      maxWidth: 860,
                      mx: "auto",
                      minHeight: "100%",
                      display: "flex",
                      flexDirection: "column",
                      gap: 2,
                    }}
                  >
                  {isLoadingHistory ? (
                    <ChatSkeleton />
                  ) : historyError ? (
                    <Box sx={{ my: "auto", mx: "auto", width: "100%", maxWidth: 520, py: 4 }}>
                      <Alert
                        severity="error"
                        variant="outlined"
                        action={
                          <Button
                            color="inherit"
                            size="small"
                            onClick={handleRetryHistory}
                            startIcon={<RefreshRoundedIcon sx={{ fontSize: 16 }} />}
                            sx={{ textTransform: "none", fontWeight: 600 }}
                          >
                            Retry
                          </Button>
                        }
                        sx={{
                          alignItems: "center",
                          flexWrap: "wrap",
                          rowGap: 1,
                          "& .MuiAlert-message": { minWidth: 0, flex: "1 1 180px" },
                          "& .MuiAlert-action": { pt: 0, pl: { xs: 0, sm: 2 } },
                        }}
                      >
                        {historyError}
                      </Alert>
                    </Box>
                  ) : messages.length > 0 ? (
                    <>
                      {hasMoreHistory && (
                        <Box
                          ref={topSentinelRef}
                          sx={{
                            display: "flex",
                            flexDirection: "column",
                            alignItems: "center",
                            gap: 0.75,
                            py: 0.75,
                            overflowAnchor: "none",
                          }}
                        >
                          <Stack
                            direction="row"
                            spacing={1}
                            sx={{
                              alignItems: "center",
                              justifyContent: "center",
                              flexWrap: "wrap",
                              rowGap: 0.75,
                            }}
                          >
                            <Button
                              size="small"
                              variant="outlined"
                              onClick={() => void loadOlderMessages()}
                              disabled={isLoadingOlderHistory}
                              aria-busy={isLoadingOlderHistory}
                              startIcon={
                                isLoadingOlderHistory ? (
                                  <CircularProgress size={14} color="inherit" />
                                ) : (
                                  <HistoryRoundedIcon sx={{ fontSize: 16 }} />
                                )
                              }
                              sx={{
                                borderRadius: 999,
                                textTransform: "none",
                                fontWeight: 600,
                                fontSize: "0.78rem",
                                px: 1.75,
                                minHeight: 32,
                              }}
                            >
                              {isLoadingOlderHistory ? "Loading older messages…" : "Load older messages"}
                            </Button>
                            {olderHistoryError && (
                              <Button
                                size="small"
                                variant="text"
                                color="error"
                                onClick={() => void loadOlderMessages()}
                                disabled={isLoadingOlderHistory}
                                startIcon={<RefreshRoundedIcon sx={{ fontSize: 16 }} />}
                                sx={{
                                  textTransform: "none",
                                  fontWeight: 600,
                                  fontSize: "0.78rem",
                                  minHeight: 32,
                                }}
                              >
                                Retry
                              </Button>
                            )}
                          </Stack>
                          {olderHistoryError && (
                            <Typography
                              role="alert"
                              variant="caption"
                              color="error"
                              sx={{ textAlign: "center", maxWidth: 460 }}
                            >
                              {olderHistoryError}
                            </Typography>
                          )}
                        </Box>
                      )}
                      {messages.map((msg, index) => {
                        const hasPrecedingPrompt =
                          firstUserMessageIndex !== -1 && index > firstUserMessageIndex;
                        const canRegenerate = msg.sender === "user" || hasPrecedingPrompt;
                        const regenerateDisabledReason =
                          msg.sender === "assistant" && !hasPrecedingPrompt
                            ? hasMoreHistory
                              ? "Load older messages to regenerate this response"
                              : "No preceding prompt to regenerate"
                            : undefined;

                        return (
                          <ChatMessageItem
                            key={msg.id}
                            message={msg}
                            onFeedback={handleFeedback}
                            onRegenerate={handleRegenerate}
                            onOpenCitation={handleOpenCitation}
                            isGenerating={isGenerating}
                            isRestricted={isRestricted}
                            canRegenerate={!isRestricted && canRegenerate}
                            regenerateDisabledReason={regenerateDisabledReason}
                          />
                        );
                      })}
                    </>
                  ) : isRestricted ? null : (
                    /* Modern Empty State with Suggested Prompts Grid */
                    <ChatEmptyState
                      onSelectPrompt={(prompt) => sendPrompt(prompt)}
                    />
                  )}

                  {/* Loading indicator when assistant is synthesizing */}
                  {isGenerating && !messages.some((m) => m.id.startsWith("ai-")) && (
                    <ChatThinkingIndicator label={streamStatus} />
                  )}
                  </Box>
                </Box>

                {/* Floating Jump-to-Latest Control when user scrolls up */}
                <Fade in={showScrollToBottom && !isLoadingHistory && !historyError && messages.length > 0} unmountOnExit>
                  <Box
                    sx={{
                      position: "absolute",
                      bottom: 12,
                      left: "50%",
                      transform: "translateX(-50%)",
                      zIndex: 2,
                      pointerEvents: "none",
                    }}
                  >
                    <Button
                      size="small"
                      variant={hasUnreadWhileScrolledUp ? "contained" : "outlined"}
                      color={hasUnreadWhileScrolledUp ? "primary" : "inherit"}
                      onClick={handleJumpToLatest}
                      startIcon={<KeyboardArrowDownRoundedIcon sx={{ fontSize: 18 }} />}
                      aria-label={hasUnreadWhileScrolledUp ? "Jump to new messages" : "Jump to latest message"}
                      sx={(theme) => ({
                        pointerEvents: "auto",
                        borderRadius: 999,
                        minHeight: 36,
                        px: 1.75,
                        textTransform: "none",
                        fontWeight: 600,
                        fontSize: "0.78rem",
                        boxShadow: theme.shadows[3],
                        bgcolor: hasUnreadWhileScrolledUp
                          ? "primary.main"
                          : "background.paper",
                        borderColor: hasUnreadWhileScrolledUp
                          ? "primary.main"
                          : "divider",
                        color: hasUnreadWhileScrolledUp
                          ? "primary.contrastText"
                          : "text.primary",
                        "&:hover": {
                          bgcolor: hasUnreadWhileScrolledUp
                            ? "primary.dark"
                            : "action.hover",
                          borderColor: hasUnreadWhileScrolledUp
                            ? "primary.dark"
                            : "text.secondary",
                        },
                      })}
                    >
                      {hasUnreadWhileScrolledUp ? "New messages" : "Jump to latest"}
                    </Button>
                  </Box>
                </Fade>
              </Box>

              {/* Chat Composer Bar (Pinned at Bottom, aligned with the reading column) */}
              {isRestricted && (
                <Alert
                  severity="info"
                  action={
                    <>
                      {isGenerating && <Button color="inherit" size="small" onClick={handleStopGenerating}>Stop</Button>}
                      <Button color="inherit" size="small" onClick={handleNewChat}>New Chat</Button>
                    </>
                  }
                  sx={{
                    mx: "auto", width: "100%", maxWidth: 860, flexWrap: "wrap", alignItems: "center",
                    "& .MuiAlert-message": { minWidth: 0, flex: "1 1 180px" },
                    "& .MuiAlert-action": { pt: 0, pl: { xs: 0, sm: 2 } },
                  }}
                >
                  {RESTRICTED_NOTICE}
                </Alert>
              )}
              <Box
                component="fieldset"
                disabled={isLoadingHistory || isRestricted}
                sx={{
                  border: 0,
                  m: 0,
                  mx: "auto",
                  p: 0,
                  pt: 1.25,
                  width: "100%",
                  maxWidth: 860,
                  minWidth: 0,
                  flexShrink: 0,
                }}
              >
                <ChatComposer
                  onSendMessage={sendPrompt}
                  isGenerating={isGenerating}
                  onStopGenerating={handleStopGenerating}
                />
              </Box>
            </Box>
          </Box>
        </Box>
      </Box>
      {activeCitation && (
        <ChatCitationPreview
          key={activeCitation.id}
          citation={activeCitation}
          onClose={closeCitationPreview}
        />
      )}
    </AppTheme>
  );
}
