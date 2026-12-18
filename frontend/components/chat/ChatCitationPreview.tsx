"use client";

import { useEffect, useState } from "react";
import Alert from "@mui/material/Alert";
import Button from "@mui/material/Button";
import CircularProgress from "@mui/material/CircularProgress";
import Dialog from "@mui/material/Dialog";
import DialogActions from "@mui/material/DialogActions";
import DialogContent from "@mui/material/DialogContent";
import DialogTitle from "@mui/material/DialogTitle";
import Stack from "@mui/material/Stack";
import Typography from "@mui/material/Typography";
import { apiDocumentVersionToArchive } from "@/components/documents/documentMapper";
import DocumentPreviewModal from "@/components/documents/preview/DocumentPreviewModal";
import type { ArchiveDocument } from "@/components/documents/types";
import { ApiError } from "@/lib/api";
import type { ChatCitation } from "@/lib/chatApi";
import { getDocument } from "@/lib/documentsApi";

export default function ChatCitationPreview({
  citation,
  onClose,
}: {
  citation: ChatCitation;
  onClose: () => void;
}) {
  const [document, setDocument] = useState<ArchiveDocument | null>(null);
  const [error, setError] = useState<string | null>(null);
  const { document_id: documentId, version_id: versionId } = citation;

  useEffect(() => {
    const controller = new AbortController();
    getDocument(documentId, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        const version = result.versions.find((item) => item.id === versionId);
        if (version) {
          setDocument(apiDocumentVersionToArchive(result, version));
        } else {
          setError("The cited version is no longer available.");
        }
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        const unavailable = err instanceof ApiError && [401, 403, 404].includes(err.status);
        setError(unavailable ? "The cited document is unavailable." : "Could not open the document preview.");
      });
    return () => controller.abort();
  }, [documentId, versionId]);

  if (document) {
    return <DocumentPreviewModal document={document} open onClose={onClose} />;
  }

  return (
    <Dialog
      open
      onClose={onClose}
      disableRestoreFocus
      aria-labelledby="chat-citation-preview-title"
      fullWidth
      maxWidth="sm"
    >
      <DialogTitle id="chat-citation-preview-title" sx={{ overflowWrap: "anywhere" }}>
        {citation.title}
      </DialogTitle>
      <DialogContent>
        {error ? (
          <Alert severity="error">{error}</Alert>
        ) : (
          <Stack direction="row" spacing={1.25} sx={{ alignItems: "center", py: 0.5 }}>
            <CircularProgress size={18} />
            <Typography role="status" variant="body2">
              Loading document preview…
            </Typography>
          </Stack>
        )}
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose}>Close</Button>
      </DialogActions>
    </Dialog>
  );
}
