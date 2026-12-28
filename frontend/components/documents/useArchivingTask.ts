"use client";

import { useState, useCallback, useEffect, useRef } from "react";
import { ArchiveDocument } from "./types";
import { uploadDocument, ClearanceLevelValue } from "@/lib/documentsApi";
import { ApiError } from "@/lib/api";
import { getLatestForVersion, ProposalStatus } from "@/lib/archiveReviewApi";
import { toDocumentFileType, toUiClearance } from "./documentMapper";

// Alon's review of one uploaded file (filled by polling GET /archive/version/{id}/latest)
export type AlonReview =
  | { state: "waiting" } // OCR / indexing / Alon still running
  | {
      state: "ready";
      proposalId: number;
      status: ProposalStatus;
      title?: string;
      documentType?: string;
      issueCount: number;
      needsReview: boolean;
    }
  | { state: "failed"; proposalId: number; error?: string } // Alon ran but failed (can be re-run)
  | { state: "timeout" }; // still not done after the polling window

export interface StagedUploadItem {
  file: File;
  customTitle?: string;
  customDepartmentOrder?: string;
  customSeriesDate?: string;
}

export interface QueuedFile {
  id: string;
  file: File;
  name: string;
  sizeFormatted: string;
  status: "pending" | "processing" | "completed" | "failed";
  error?: string;
  versionId?: number; // from the upload response, used to find Alon's proposal
  alon?: AlonReview;
  customTitle?: string;
  customDepartmentOrder?: string;
  customSeriesDate?: string;
}

export interface ArchivingCabinetConfig {
  cabinet: string;
  shelf: string;
  folder: string;
  categoryId: number;
  categoryName: string;
  clearanceLevel: ClearanceLevelValue;
  seriesDate?: string; // YYYY-MM-DD
  departmentOrder?: string;
}

// The real stages: upload here, the rest runs in background / Celery
const AGENT_PIPELINE_STEPS = [
  "Upload files",
  "OCR, classification & indexing (background)",
  "Alon's archive review (about 1–2 min per file)",
];

const POLL_EVERY_MS = 5000;
const POLL_MAX_MS = 5 * 60_000;

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

export function titleFromFileName(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, "").replace(/[_-]+/g, " ").trim() || fileName;
}

function toArchiveDocument(
  file: File,
  uploadedId: number,
  versionId: number | null,
  config: ArchivingCabinetConfig,
  overrides?: { title?: string; orderNo?: string; seriesDate?: string }
): ArchiveDocument {
  const ext = (file.name.split(".").pop() || "").toLowerCase();
  const shelfLocation = [config.cabinet, config.shelf, config.folder].filter(Boolean).join(" • ");
  const seriesYear = Number(
    (overrides?.seriesDate || config.seriesDate || new Date().toISOString()).slice(0, 4)
  );

  return {
    id: uploadedId,
    title: overrides?.title?.trim() || titleFromFileName(file.name),
    orderNo: overrides?.orderNo?.trim() || config.departmentOrder?.trim() || "",
    seriesYear: isNaN(seriesYear) ? new Date().getFullYear() : seriesYear,
    category: config.categoryName,
    clearance: toUiClearance(config.clearanceLevel),
    rawClearance: config.clearanceLevel,
    cabinet: config.cabinet,
    shelf: config.shelf,
    folder: config.folder,
    shelfLocation,
    ocrAccuracy: 0,
    fileSize: formatFileSize(file.size),
    pageCount: 0,
    fileType: toDocumentFileType(ext),
    fileExtension: ext,
    fileName: file.name,
    version: "v1.0",
    currentVersionId: versionId ?? undefined,
    ingestedDate: new Date().toISOString().split("T")[0],
    status: "Processing",
    ingestionStatus: "uploaded",
    tags: [],
    summary: `Uploaded ${file.name}. OCR, classification and indexing are running in the background.`,
  };
}

function errorText(err: unknown): string {
  if (err instanceof ApiError) {
    if (Array.isArray(err.data?.detail)) {
      return err.data.detail.map((d: { msg?: string }) => d.msg).filter(Boolean).join("; ");
    }
    return err.message;
  }
  return err instanceof Error ? err.message : "Upload failed";
}

export function useArchivingTask(
  onComplete?: (docs: ArchiveDocument[]) => void,
  onError?: (message: string) => void
) {
  const [isActive, setIsActive] = useState(false);
  const [isMinimized, setIsMinimized] = useState(true);
  const [progress, setProgress] = useState(0);
  const [stepIndex, setStepIndex] = useState(0);
  const [currentStep, setCurrentStep] = useState(AGENT_PIPELINE_STEPS[0]);
  const [queuedFiles, setQueuedFiles] = useState<QueuedFile[]>([]);
  const [processedDocs, setProcessedDocs] = useState<ArchiveDocument[]>([]);
  const [isFinished, setIsFinished] = useState(false);

  const lastConfigRef = useRef<ArchivingCabinetConfig | null>(null);
  const queuedFilesRef = useRef<QueuedFile[]>([]);
  useEffect(() => {
    queuedFilesRef.current = queuedFiles;
  }, [queuedFiles]);

  // Polling timer with in-flight overlap guard
  const pollTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const isPollTickRunning = useRef(false);
  const pendingPollsRef = useRef<{ fileId: string; versionId: number; startedAt: number }[]>([]);

  const stopPolling = useCallback(() => {
    if (pollTimer.current) clearInterval(pollTimer.current);
    pollTimer.current = null;
    isPollTickRunning.current = false;
  }, []);

  useEffect(() => stopPolling, [stopPolling]);

  const isReviewing = queuedFiles.some((q) => q.alon?.state === "waiting");

  const updateFile = useCallback((id: string, patch: Partial<QueuedFile>) => {
    setQueuedFiles((prev) => prev.map((q) => (q.id === id ? { ...q, ...patch } : q)));
  }, []);

  const ensurePolling = useCallback(
    (entries: { fileId: string; versionId: number }[]) => {
      if (entries.length === 0) return;
      const now = Date.now();
      const existingIds = new Set(pendingPollsRef.current.map((p) => p.fileId));
      entries.forEach((e) => {
        if (!existingIds.has(e.fileId)) {
          pendingPollsRef.current.push({ ...e, startedAt: now });
        }
      });

      if (pollTimer.current) return;

      pollTimer.current = setInterval(async () => {
        if (isPollTickRunning.current) return;
        isPollTickRunning.current = true;
        try {
          const batch = [...pendingPollsRef.current];
          const stillPending: typeof batch = [];

          for (const w of batch) {
            const timedOut = Date.now() - w.startedAt > POLL_MAX_MS;
            try {
              const p = await getLatestForVersion(w.versionId);
              setStepIndex(2);
              updateFile(w.fileId, {
                alon:
                  p.status === "failed" || !p.proposal
                    ? { state: "failed", proposalId: p.id, error: p.error_message ?? undefined }
                    : {
                        state: "ready",
                        proposalId: p.id,
                        status: p.status,
                        title: p.proposal.title,
                        documentType: p.proposal.document_type,
                        issueCount: p.proposal.issues.length,
                        needsReview: p.needs_human_review,
                      },
              });
            } catch (err) {
              if (timedOut) {
                updateFile(w.fileId, { alon: { state: "timeout" } });
              } else {
                stillPending.push(w);
              }
              if (!(err instanceof ApiError && err.status === 404)) {
                console.warn("[archiving] poll error", err);
              }
            }
          }

          pendingPollsRef.current = stillPending;
          if (stillPending.length === 0) {
            stopPolling();
            setStepIndex(AGENT_PIPELINE_STEPS.length);
            setCurrentStep("Alon finished. Proposals are ready for review.");
          }
        } finally {
          isPollTickRunning.current = false;
        }
      }, POLL_EVERY_MS);
    },
    [stopPolling, updateFile]
  );

  const startArchiving = useCallback(
    async (
      files: (File | StagedUploadItem)[],
      config: ArchivingCabinetConfig,
      options?: { startMinimized?: boolean }
    ) => {
      if (files.length === 0) return;

      // Stop any previous batch's polling immediately before starting a new batch
      stopPolling();
      pendingPollsRef.current = [];
      lastConfigRef.current = config;

      const queue: QueuedFile[] = files.map((item, i) => {
        const f = item instanceof File ? item : item.file;
        const customTitle = item instanceof File ? undefined : item.customTitle;
        const customDepartmentOrder = item instanceof File ? undefined : item.customDepartmentOrder;
        const customSeriesDate = item instanceof File ? undefined : item.customSeriesDate;

        return {
          id: `f-${Date.now()}-${i}`,
          file: f,
          name: f.name,
          sizeFormatted: formatFileSize(f.size),
          status: "pending",
          customTitle,
          customDepartmentOrder,
          customSeriesDate,
        };
      });

      setQueuedFiles(queue);
      setIsActive(true);
      setIsMinimized(options?.startMinimized ?? true);
      setProgress(5);
      setStepIndex(0);
      setCurrentStep(AGENT_PIPELINE_STEPS[0]);
      setIsFinished(false);

      const uploaded: ArchiveDocument[] = [];
      const failed: string[] = [];
      const waiting: { fileId: string; versionId: number }[] = [];
      const physicalShelfLocation = [config.cabinet, config.shelf, config.folder]
        .filter(Boolean)
        .join(" • ");

      for (let i = 0; i < queue.length; i++) {
        const q = queue[i];
        updateFile(q.id, { status: "processing", error: undefined });
        setCurrentStep(`Uploading ${q.name} (${i + 1}/${queue.length})`);

        const uploadTitle = q.customTitle?.trim() || titleFromFileName(q.name);
        const uploadDeptOrder =
          q.customDepartmentOrder?.trim() ||
          config.departmentOrder?.trim() ||
          "PENDING_EXTRACTION";
        const uploadSeriesDate =
          q.customSeriesDate?.trim() ||
          config.seriesDate?.trim() ||
          new Date().toISOString().split("T")[0];

        try {
          const res = await uploadDocument(q.file, {
            title: uploadTitle,
            departmentOrder: uploadDeptOrder,
            seriesDate: uploadSeriesDate,
            physicalShelfLocation,
            categoryId: config.categoryId,
            clearanceLevel: config.clearanceLevel,
          });
          uploaded.push(
            toArchiveDocument(q.file, res.id, res.version_id, config, {
              title: uploadTitle,
              orderNo: uploadDeptOrder,
              seriesDate: uploadSeriesDate,
            })
          );
          updateFile(q.id, {
            status: "completed",
            versionId: res.version_id ?? undefined,
            alon: res.version_id ? { state: "waiting" } : undefined,
          });
          if (res.version_id) waiting.push({ fileId: q.id, versionId: res.version_id });
        } catch (err) {
          const msg = errorText(err);
          failed.push(`${q.name}: ${msg}`);
          updateFile(q.id, { status: "failed", error: msg });
        }

        setProgress(Math.max(5, Math.round(((i + 1) / queue.length) * 100)));
      }

      setProgress(100);
      setStepIndex(waiting.length > 0 ? 1 : AGENT_PIPELINE_STEPS.length);
      setCurrentStep(
        failed.length === 0
          ? `${uploaded.length} file(s) uploaded — processing on server`
          : `${uploaded.length} uploaded, ${failed.length} failed`
      );

      ensurePolling(waiting);
      setProcessedDocs(uploaded);
      setIsFinished(true);

      if (uploaded.length > 0 && onComplete) onComplete(uploaded);
      if (failed.length > 0 && onError) {
        onError(`Upload failed for ${failed.length} file(s): ${failed.join(" | ")}`);
      }
    },
    [ensurePolling, onComplete, onError, stopPolling, updateFile]
  );

  // Retry a single failed file without re-uploading successful items in the batch
  const retryFile = useCallback(
    async (fileId: string) => {
      const config = lastConfigRef.current;
      const target = queuedFilesRef.current.find((q) => q.id === fileId);
      if (!config || !target || target.status !== "failed") return;

      updateFile(fileId, { status: "processing", error: undefined });
      setCurrentStep(`Retrying ${target.name}…`);

      const physicalShelfLocation = [config.cabinet, config.shelf, config.folder]
        .filter(Boolean)
        .join(" • ");
      const uploadTitle = target.customTitle?.trim() || titleFromFileName(target.name);
      const uploadDeptOrder =
        target.customDepartmentOrder?.trim() ||
        config.departmentOrder?.trim() ||
        "PENDING_EXTRACTION";
      const uploadSeriesDate =
        target.customSeriesDate?.trim() ||
        config.seriesDate?.trim() ||
        new Date().toISOString().split("T")[0];

      try {
        const res = await uploadDocument(target.file, {
          title: uploadTitle,
          departmentOrder: uploadDeptOrder,
          seriesDate: uploadSeriesDate,
          physicalShelfLocation,
          categoryId: config.categoryId,
          clearanceLevel: config.clearanceLevel,
        });
        const doc = toArchiveDocument(target.file, res.id, res.version_id, config, {
          title: uploadTitle,
          orderNo: uploadDeptOrder,
          seriesDate: uploadSeriesDate,
        });
        updateFile(fileId, {
          status: "completed",
          error: undefined,
          versionId: res.version_id ?? undefined,
          alon: res.version_id ? { state: "waiting" } : undefined,
        });
        setCurrentStep(`${target.name} uploaded — processing on server`);
        if (res.version_id) ensurePolling([{ fileId, versionId: res.version_id }]);
        if (onComplete) onComplete([doc]);
      } catch (err) {
        const msg = errorText(err);
        updateFile(fileId, { status: "failed", error: msg });
        if (onError) onError(`Retry failed for ${target.name}: ${msg}`);
      }
    },
    [ensurePolling, onComplete, onError, updateFile]
  );

  const minimize = useCallback(() => setIsMinimized(true), []);
  const maximize = useCallback(() => setIsMinimized(false), []);

  const dismiss = useCallback(() => {
    stopPolling();
    pendingPollsRef.current = [];
    setIsActive(false);
    setIsMinimized(true);
    setProgress(0);
    setIsFinished(false);
    setQueuedFiles([]);
  }, [stopPolling]);

  return {
    isActive,
    isMinimized,
    progress,
    stepIndex,
    currentStep,
    steps: AGENT_PIPELINE_STEPS,
    queuedFiles,
    processedDocs,
    isFinished,
    isReviewing,
    startArchiving,
    retryFile,
    minimize,
    maximize,
    dismiss,
  };
}
