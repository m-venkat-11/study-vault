import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CloudOff,
  Copy,
  Download,
  ExternalLink,
  HardDrive,
  Pin,
  PinOff,
  Save,
  Star,
  Trash2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { loadPdfJs } from '../../services/mediaProcessor';
import { formatFileSize, getResourceTypeLabel } from '../../services/resourceClassifier';
import type { Resource } from '../../types/models';
import { ResourceTypeIcon } from '../common/SubjectIcon';

interface PdfRenderTask {
  cancel: () => void;
  promise: Promise<void>;
}

interface ResourceViewerModalProps {
  resource: Resource | null;
  onClose: () => void;
  onSelectResource: (resource: Resource) => void;
}

export function ResourceViewerModal({
  resource,
  onClose,
  onSelectResource,
}: ResourceViewerModalProps) {
  const {
    resources,
    subjects,
    getResourceBlob,
    toggleFavorite,
    markResourceViewed,
    updateResource,
    toggleOfflinePin,
    deleteResources,
    retryFileUpload,
  } = useWorkspace();
  const { showToast } = useToast();

  const [blobUrl, setBlobUrl] = useState<string | null>(null);
  const [blobError, setBlobError] = useState<string | null>(null);
  const [loadingBlob, setLoadingBlob] = useState(false);
  const [zoom, setZoom] = useState(1);

  // PDF state
  const pdfCanvasRef = useRef<HTMLCanvasElement>(null);
  const [pdfPage, setPdfPage] = useState(1);
  const [pdfNumPages, setPdfNumPages] = useState(0);
  const [pdfDoc, setPdfDoc] = useState<{
    numPages: number;
    getPage: (n: number) => Promise<{
      getViewport: (opts: { scale: number }) => { width: number; height: number };
      render: (ctx: {
        canvasContext: CanvasRenderingContext2D;
        viewport: { width: number; height: number };
      }) => { promise: Promise<void> };
    }>;
    destroy: () => Promise<void>;
  } | null>(null);

  // Editable Note & Metadata state
  const [noteDraft, setNoteDraft] = useState('');
  const [titleDraft, setTitleDraft] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const liveResource = useMemo(
    () => (resource ? resources.find((r) => r.id === resource.id) ?? resource : null),
    [resource, resources],
  );

  const siblingImages = useMemo(() => {
    if (!liveResource || liveResource.resourceType !== 'image') return [];
    return resources.filter(
      (r) => r.resourceType === 'image' && r.subjectId === liveResource.subjectId,
    );
  }, [liveResource, resources]);

  useEffect(() => {
    if (!liveResource) return;
    setTitleDraft(liveResource.title);
    setNoteDraft(liveResource.noteContent ?? '');
    setZoom(1);
    setPdfPage(1);
    setPdfNumPages(0);
    setConfirmDelete(false);
    void markResourceViewed(liveResource.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveResource?.id]);

  // Load local or cloud binary blob when viewing files
  useEffect(() => {
    if (!liveResource) return;
    if (
      liveResource.resourceType === 'youtube' ||
      liveResource.resourceType === 'chatgpt' ||
      liveResource.resourceType === 'gemini' ||
      liveResource.resourceType === 'link' ||
      (liveResource.resourceType === 'note' && !liveResource.originalFilename)
    ) {
      setBlobUrl(null);
      setBlobError(null);
      return;
    }

    let cancelled = false;
    let objectUrl: string | null = null;
    let activeLoadingTask: { destroy: () => Promise<void> } | null = null;
    setLoadingBlob(true);
    setBlobError(null);

    void (async () => {
      try {
        const blob = await getResourceBlob(liveResource);
        if (cancelled) return;
        if (!blob) {
          setBlobError(
            navigator.onLine
              ? 'File binary not found in cache or cloud storage.'
              : 'This file is not cached offline on this device.',
          );
          return;
        }
        objectUrl = URL.createObjectURL(blob);
        setBlobUrl(objectUrl);

        if (liveResource.resourceType === 'pdf') {
          const pdfjs = await loadPdfJs();
          const buffer = await blob.arrayBuffer();
          const loadingTask = pdfjs.getDocument({ data: buffer });
          activeLoadingTask = loadingTask;
          const doc = await loadingTask.promise;
          if (cancelled) {
            await loadingTask.destroy();
            return;
          }
          setPdfDoc(doc as unknown as typeof pdfDoc);
          setPdfNumPages(doc.numPages);
        }
      } catch (err) {
        if (!cancelled) {
          setBlobError(err instanceof Error ? err.message : 'Unable to load file preview.');
        }
      } finally {
        if (!cancelled) setLoadingBlob(false);
      }
    })();

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
      if (activeLoadingTask) void activeLoadingTask.destroy();
      setPdfDoc(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [liveResource?.id]);

  // Render active PDF page onto canvas with cancellation guard
  useEffect(() => {
    if (!pdfDoc || !pdfCanvasRef.current) return;
    let active = true;
    let renderTask: PdfRenderTask | null = null;

    void (async () => {
      try {
        const page = await pdfDoc.getPage(pdfPage);
        if (!active || !pdfCanvasRef.current) return;
        const viewport = page.getViewport({ scale: 1.25 * zoom });
        const canvas = pdfCanvasRef.current;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        renderTask = page.render({ canvasContext: ctx, viewport }) as unknown as PdfRenderTask;
        if (renderTask) {
          await renderTask.promise;
        }
      } catch (err: unknown) {
        if (
          err &&
          typeof err === 'object' &&
          'name' in err &&
          err.name === 'RenderingCancelledException'
        ) {
          // Normal cancellation on rapid page turn or zoom
          return;
        }
      }
    })();

    return () => {
      active = false;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [pdfDoc, pdfPage, zoom]);

  if (!liveResource) return null;

  const subjectName = liveResource.subjectId
    ? subjects.find((s) => s.id === liveResource.subjectId)?.name ?? 'Subject'
    : 'Universal Inbox';

  const isExternalLink =
    liveResource.resourceType === 'youtube' ||
    liveResource.resourceType === 'chatgpt' ||
    liveResource.resourceType === 'gemini' ||
    liveResource.resourceType === 'link';

  const handleDownload = async () => {
    const blob = await getResourceBlob(liveResource);
    if (!blob) {
      showToast({ kind: 'error', title: 'File unavailable offline for download' });
      return;
    }
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = liveResource.originalFilename || `${liveResource.title}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleSaveNoteAndTitle = async () => {
    await updateResource(liveResource.id, {
      title: titleDraft.trim() || liveResource.title,
      noteContent: liveResource.resourceType === 'note' ? noteDraft : liveResource.noteContent,
    });
    showToast({ kind: 'success', title: 'Saved changes' });
  };

  const handleDelete = async () => {
    await deleteResources([liveResource.id]);
    showToast({ kind: 'info', title: 'Resource deleted' });
    onClose();
  };

  const currentImgIdx = siblingImages.findIndex((i) => i.id === liveResource.id);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-2 backdrop-blur-sm sm:p-5">
      <div className="sv-modal-panel sv-backdrop flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-3xl shadow-2xl">
        {/* Top Viewer Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sv-border-glass)] px-5 py-3.5">
          <div className="flex min-w-0 flex-1 items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10">
              <ResourceTypeIcon type={liveResource.resourceType} />
            </div>
            <div className="min-w-0 flex-1">
              <input
                type="text"
                value={titleDraft}
                onChange={(e) => setTitleDraft(e.target.value)}
                onBlur={() => {
                  if (titleDraft.trim() && titleDraft !== liveResource.title) {
                    void handleSaveNoteAndTitle();
                  }
                }}
                aria-label="Resource title"
                className="w-full bg-transparent text-sm font-semibold focus:outline-none"
              />
              <p className="text-xs text-[var(--sv-text-muted)]">
                {getResourceTypeLabel(liveResource.resourceType)} • {subjectName}
                {liveResource.fileSize ? ` • ${formatFileSize(liveResource.fileSize)}` : ''}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <span className="inline-flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-[11px]">
              {isExternalLink ? (
                <>
                  <CloudOff className="h-3 w-3 text-amber-300" />
                  <span>Online link</span>
                </>
              ) : (
                <>
                  <HardDrive className="h-3 w-3 text-emerald-300" />
                  <span>{liveResource.offlineAvailability}</span>
                </>
              )}
            </span>

            {!isExternalLink && liveResource.resourceType !== 'note' && (
              <button
                type="button"
                onClick={() => void toggleOfflinePin(liveResource.id)}
                title={liveResource.pinnedOffline ? 'Cached offline' : 'Save for offline access'}
                className="rounded-xl border border-[var(--sv-border-glass)] bg-white/5 p-2 hover:bg-white/10"
              >
                {liveResource.pinnedOffline ? (
                  <Pin className="h-3.5 w-3.5 text-emerald-300" />
                ) : (
                  <PinOff className="h-3.5 w-3.5 text-[var(--sv-text-muted)]" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => void toggleFavorite(liveResource.id)}
              title="Toggle favorite"
              className={`rounded-xl border border-[var(--sv-border-glass)] bg-white/5 p-2 ${
                liveResource.isFavorite ? 'text-amber-300' : 'text-[var(--sv-text-muted)]'
              }`}
            >
              <Star className="h-3.5 w-3.5" fill={liveResource.isFavorite ? 'currentColor' : 'none'} />
            </button>

            {blobUrl && (
              <button
                type="button"
                onClick={() => void handleDownload()}
                className="inline-flex items-center gap-1 rounded-xl border border-[var(--sv-border-glass)] bg-white/5 px-3 py-1.5 hover:bg-white/10"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Download</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              title="Delete resource"
              className="rounded-xl border border-[var(--sv-border-glass)] bg-white/5 p-2 text-[var(--sv-text-muted)] hover:text-rose-300"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close viewer"
              className="rounded-xl p-2 text-[var(--sv-text-muted)] hover:bg-white/10 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Viewer Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {liveResource.offlineAvailability === 'upload-error' && (
            <div className="mb-4 flex items-center justify-between rounded-2xl border border-rose-400/35 bg-rose-500/15 px-4 py-2.5 text-xs">
              <span>Cloud upload failed. Your local file copy is safely preserved.</span>
              <button
                type="button"
                onClick={() => void retryFileUpload(liveResource.id)}
                className="rounded-lg bg-rose-500/30 px-3 py-1 font-semibold text-white hover:bg-rose-500/50"
              >
                Retry Upload
              </button>
            </div>
          )}

          {loadingBlob && (
            <p className="py-12 text-center text-sm text-[var(--sv-text-secondary)]">
              Loading preview...
            </p>
          )}

          {blobError && (
            <div className="rounded-2xl border border-amber-400/30 bg-amber-500/10 p-6 text-center text-sm text-amber-100">
              {blobError}
            </div>
          )}

          {/* Image Viewer */}
          {liveResource.resourceType === 'image' && blobUrl && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                    className="rounded-xl bg-white/10 p-2 hover:bg-white/15"
                    aria-label="Zoom out"
                  >
                    <ZoomOut className="h-4 w-4" />
                  </button>
                  <span className="text-xs text-[var(--sv-text-secondary)]">
                    {Math.round(zoom * 100)}%
                  </span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                    className="rounded-xl bg-white/10 p-2 hover:bg-white/15"
                    aria-label="Zoom in"
                  >
                    <ZoomIn className="h-4 w-4" />
                  </button>
                </div>

                {siblingImages.length > 1 && (
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      disabled={currentImgIdx <= 0}
                      onClick={() => onSelectResource(siblingImages[currentImgIdx - 1])}
                      className="rounded-xl bg-white/10 p-1.5 disabled:opacity-30"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span>
                      {currentImgIdx + 1} / {siblingImages.length}
                    </span>
                    <button
                      type="button"
                      disabled={currentImgIdx >= siblingImages.length - 1}
                      onClick={() => onSelectResource(siblingImages[currentImgIdx + 1])}
                      className="rounded-xl bg-white/10 p-1.5 disabled:opacity-30"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              <div className="flex max-h-[60vh] justify-center overflow-auto rounded-2xl bg-black/30 p-3">
                <img
                  src={blobUrl}
                  alt={liveResource.title}
                  style={{ transform: `scale(${zoom})`, transformOrigin: 'top center' }}
                  className="max-w-full rounded-lg object-contain transition-transform"
                />
              </div>
            </div>
          )}

          {/* PDF Viewer */}
          {liveResource.resourceType === 'pdf' && pdfDoc && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/5 px-3.5 py-2 text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={pdfPage <= 1}
                    onClick={() => setPdfPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg bg-white/10 px-2.5 py-1 disabled:opacity-35"
                  >
                    Prev
                  </button>
                  <span>
                    Page {pdfPage} of {pdfNumPages}
                  </span>
                  <button
                    type="button"
                    disabled={pdfPage >= pdfNumPages}
                    onClick={() => setPdfPage((p) => Math.min(pdfNumPages, p + 1))}
                    className="rounded-lg bg-white/10 px-2.5 py-1 disabled:opacity-35"
                  >
                    Next
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.max(0.6, Number((z - 0.2).toFixed(2))))}
                    className="rounded-lg bg-white/10 p-1.5"
                  >
                    <ZoomOut className="h-3.5 w-3.5" />
                  </button>
                  <span>{Math.round(zoom * 100)}%</span>
                  <button
                    type="button"
                    onClick={() => setZoom((z) => Math.min(2.5, Number((z + 0.2).toFixed(2))))}
                    className="rounded-lg bg-white/10 p-1.5"
                  >
                    <ZoomIn className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div className="flex max-h-[60vh] justify-center overflow-auto rounded-2xl bg-black/35 p-3">
                <canvas ref={pdfCanvasRef} className="rounded shadow-xl" />
              </div>
            </div>
          )}

          {/* Text Note Reader & Editor */}
          {liveResource.resourceType === 'note' && (
            <div className="space-y-3">
              <textarea
                rows={12}
                value={noteDraft}
                onChange={(e) => setNoteDraft(e.target.value)}
                className="w-full rounded-2xl border border-[var(--sv-border-glass)] p-4 text-sm leading-relaxed focus:outline-none"
                style={{ background: 'var(--sv-input-bg)' }}
              />
              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => void handleSaveNoteAndTitle()}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white"
                  style={{ background: 'var(--sv-cta-gradient)' }}
                >
                  <Save className="h-3.5 w-3.5" />
                  <span>Save Note</span>
                </button>
              </div>
            </div>
          )}

          {/* External / YouTube / AI Conversation Link */}
          {isExternalLink && (
            <div className="space-y-4 rounded-2xl border border-[var(--sv-border-glass)] bg-white/5 p-5">
              {liveResource.thumbnailUrl && (
                <img
                  src={liveResource.thumbnailUrl}
                  alt={liveResource.title}
                  className="max-h-64 w-full rounded-2xl object-cover"
                />
              )}
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]">
                  {liveResource.externalDomain || getResourceTypeLabel(liveResource.resourceType)}
                </p>
                <h3 className="mt-1 text-lg font-bold">{liveResource.title}</h3>
                {liveResource.description && (
                  <p className="mt-1.5 text-sm text-[var(--sv-text-secondary)]">
                    {liveResource.description}
                  </p>
                )}
                {(liveResource.resourceType === 'chatgpt' ||
                  liveResource.resourceType === 'gemini') && (
                  <p className="mt-2 text-xs text-[var(--sv-text-muted)]">
                    Saved shared conversation link (requires internet connection to open the full
                    thread).
                  </p>
                )}
              </div>
              {liveResource.externalUrl && (
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={liveResource.externalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white hover:brightness-110"
                    style={{ background: 'var(--sv-cta-gradient)' }}
                  >
                    <ExternalLink className="h-4 w-4" />
                    <span>
                      {liveResource.resourceType === 'chatgpt' ||
                      liveResource.resourceType === 'gemini'
                        ? 'Open Conversation'
                        : 'Open External Link'}
                    </span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      if (liveResource.externalUrl) {
                        void navigator.clipboard.writeText(liveResource.externalUrl);
                        setCopiedUrl(true);
                        showToast({ kind: 'success', title: 'Link copied to clipboard' });
                        setTimeout(() => setCopiedUrl(false), 2000);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--sv-border-glass)] bg-white/10 px-4 py-2.5 text-xs font-medium text-white hover:bg-white/15"
                  >
                    {copiedUrl ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Other Documents / Presentations fallback preview */}
          {(liveResource.resourceType === 'document' ||
            liveResource.resourceType === 'presentation') &&
            blobUrl && (
              <div className="rounded-2xl border border-[var(--sv-border-glass)] bg-white/5 p-8 text-center">
                <ResourceTypeIcon
                  type={liveResource.resourceType}
                  className="mx-auto h-12 w-12"
                />
                <p className="mt-3 text-sm font-medium">{liveResource.originalFilename}</p>
                <p className="mt-1 text-xs text-[var(--sv-text-muted)]">
                  {formatFileSize(liveResource.fileSize)} • Ready to download and open locally
                </p>
                <button
                  type="button"
                  onClick={() => void handleDownload()}
                  className="mt-4 inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold text-white"
                  style={{ background: 'var(--sv-cta-gradient)' }}
                >
                  <Download className="h-4 w-4" />
                  <span>Download Original File</span>
                </button>
              </div>
            )}
        </div>

        {/* Delete confirmation overlay */}
        {confirmDelete && (
          <div className="border-t border-rose-400/30 bg-rose-950/70 px-5 py-3.5 text-xs flex flex-wrap items-center justify-between gap-2">
            <span>Permanently delete &ldquo;{liveResource.title}&rdquo;?</span>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="rounded-lg border border-white/20 px-3 py-1.5"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleDelete()}
                className="rounded-lg bg-rose-600 px-3 py-1.5 font-semibold text-white"
              >
                Confirm Delete
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
