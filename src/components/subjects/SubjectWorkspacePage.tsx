import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Download,
  ExternalLink,
  Plus,
  Star,
  Trash2,
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { formatFileSize, getResourceTypeLabel } from '../../services/resourceClassifier';
import { ACCENT_MAP } from '../../styles/themeCatalog';
import type { Resource } from '../../types/models';
import { ResourceTypeIcon, SubjectIcon } from '../common/SubjectIcon';

interface SubjectWorkspacePageProps {
  onOpenQuickSaveForSubject: (subjectId: string) => void;
  onOpenResource: (resource: Resource) => void;
}

export function SubjectWorkspacePage({
  onOpenQuickSaveForSubject,
  onOpenResource,
}: SubjectWorkspacePageProps) {
  const { subjectId } = useParams<{ subjectId: string }>();
  const navigate = useNavigate();
  const {
    subjects,
    semesters,
    academicYears,
    resources,
    toggleFavorite,
    deleteResources,
    getResourceBlob,
  } = useWorkspace();
  const { showToast } = useToast();

  const [deletingId, setDeletingId] = useState<string | null>(null);

  const subject = subjects.find((s) => s.id === subjectId);
  const semester = subject ? semesters.find((s) => s.id === subject.semesterId) : undefined;
  const academicYear = subject
    ? academicYears.find((y) => y.id === subject.academicYearId)
    : undefined;

  // Filter resources exclusively belonging to this subject
  const subjectResources = resources
    .filter((r) => r.subjectId === subject?.id)
    .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0) || b.createdAt - a.createdAt);

  if (!subject) {
    return (
      <div className="sv-glass rounded-3xl p-8 text-center">
        <p className="text-sm text-[var(--sv-text-secondary)]">Subject not found.</p>
        <button
          type="button"
          onClick={() => navigate('/subjects')}
          className="mt-4 rounded-xl bg-white/10 px-4 py-2 text-xs font-medium"
        >
          Back to Subjects
        </button>
      </div>
    );
  }

  const accent = ACCENT_MAP[subject.color] ?? ACCENT_MAP.blue;

  /**
   * Direct, intelligent click handler:
   * 1. Links (YouTube, ChatGPT, Gemini, Web) -> Directly opens external app/tab
   * 2. Photos, PDFs, Documents, Notes -> Directly opens smooth full-screen reader/viewer
   */
  const handleResourceClick = (res: Resource) => {
    // 1. External Links -> Immediately launch in new tab / native app
    if (
      res.resourceType === 'link' ||
      res.resourceType === 'youtube' ||
      res.resourceType === 'chatgpt' ||
      res.resourceType === 'gemini'
    ) {
      if (res.externalUrl) {
        window.open(res.externalUrl, '_blank', 'noopener,noreferrer');
        return;
      }
    }

    // 2. Photos, PDFs, and Notes -> Directly open in smooth viewer!
    onOpenResource(res);
  };

  /**
   * Directly opens the PDF/file in a new browser tab or native device viewer
   */
  const handleOpenInTab = async (res: Resource) => {
    try {
      const blob = await getResourceBlob(res);
      if (!blob) {
        showToast({ kind: 'error', title: 'File not available' });
        return;
      }
      const fileUrl = URL.createObjectURL(blob);
      window.open(fileUrl, '_blank');
    } catch {
      showToast({ kind: 'error', title: 'Could not open file' });
    }
  };

  const handleDownload = async (res: Resource) => {
    try {
      const blob = await getResourceBlob(res);
      if (!blob) {
        showToast({ kind: 'error', title: 'File not available for download' });
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.originalFilename || `${res.title}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast({ kind: 'success', title: 'Download started' });
    } catch {
      showToast({ kind: 'error', title: 'Failed to download file' });
    }
  };

  const handleDeleteResource = async (resId: string) => {
    await deleteResources([resId]);
    showToast({ kind: 'info', title: 'Resource deleted' });
  };

  return (
    <div className="space-y-4">
      {/* Subject Header */}
      <div className="sv-glass sv-backdrop flex flex-wrap items-center justify-between gap-3 rounded-3xl p-4 sm:p-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigate('/subjects')}
            aria-label="Go back to subjects"
            className="rounded-xl border border-[var(--sv-border-glass)] bg-white/5 p-2 text-[var(--sv-text-secondary)] hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div
            className="flex h-11 w-11 items-center justify-center rounded-2xl"
            style={{ background: accent.softBg, color: accent.hex }}
          >
            <SubjectIcon icon={subject.icon} className="h-5 w-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold sm:text-xl">{subject.name}</h1>
              {semester && (
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-[11px] text-[var(--sv-text-secondary)]">
                  {semester.name}
                  {academicYear ? ` • ${academicYear.name}` : ''}
                </span>
              )}
            </div>
            <p className="text-xs text-[var(--sv-text-muted)]">
              {subjectResources.length} {subjectResources.length === 1 ? 'resource' : 'resources'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenQuickSaveForSubject(subject.id)}
          className="flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white shadow-lg hover:brightness-110"
          style={{ background: 'var(--sv-cta-gradient)' }}
        >
          <Plus className="h-4 w-4" />
          <span>Add Resource</span>
        </button>
      </div>

      {/* Direct Resources List (No Clutter, Clean & Smooth) */}
      {subjectResources.length === 0 ? (
        <div className="sv-glass sv-backdrop flex flex-col items-center justify-center rounded-3xl p-10 text-center">
          <div
            className="flex h-14 w-14 items-center justify-center rounded-2xl mb-3"
            style={{ background: accent.softBg, color: accent.hex }}
          >
            <SubjectIcon icon={subject.icon} className="h-7 w-7" />
          </div>
          <h2 className="text-base font-bold">No resources yet</h2>
          <p className="mt-1 max-w-sm text-xs text-[var(--sv-text-muted)]">
            Upload PDFs, board photos, revision notes, or paste YouTube and ChatGPT links for {subject.name}.
          </p>
          <button
            type="button"
            onClick={() => onOpenQuickSaveForSubject(subject.id)}
            className="mt-4 flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold text-white shadow-md hover:brightness-110"
            style={{ background: 'var(--sv-cta-gradient)' }}
          >
            <Plus className="h-4 w-4" />
            <span>Add your first resource</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {subjectResources.map((res) => (
            <div
              key={res.id}
              className="sv-glass sv-backdrop sv-transition flex items-center justify-between gap-3 rounded-2xl p-3.5 hover:border-[var(--sv-border-strong)]"
            >
              {/* Tappable Card Content: Directly opens into reader / app */}
              <button
                type="button"
                onClick={() => handleResourceClick(res)}
                className="flex min-w-0 flex-1 items-center gap-3 text-left"
              >
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/10">
                  <ResourceTypeIcon type={res.resourceType} className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-[var(--sv-text-primary)]">
                    {res.title}
                  </p>
                  <p className="mt-0.5 truncate text-xs text-[var(--sv-text-muted)]">
                    {getResourceTypeLabel(res.resourceType)}
                    {res.fileSize ? ` • ${formatFileSize(res.fileSize)}` : ''}
                    {res.originalFilename ? ` • ${res.originalFilename}` : ''}
                  </p>
                </div>
              </button>

              {/* Action Buttons */}
              <div className="flex items-center gap-1">
                {/* For links: external launch button */}
                {res.externalUrl && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (res.externalUrl) {
                        window.open(res.externalUrl, '_blank');
                      }
                    }}
                    title="Open link"
                    className="rounded-xl p-2 text-[var(--sv-text-secondary)] hover:bg-white/10 hover:text-white"
                  >
                    <ExternalLink className="h-4 w-4" />
                  </button>
                )}

                {/* For PDFs / documents: Open in Tab and Download */}
                {(res.resourceType === 'pdf' ||
                  res.resourceType === 'document' ||
                  res.resourceType === 'presentation') && (
                  <>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleOpenInTab(res);
                      }}
                      title="Open in Browser / Drive PDF Viewer"
                      className="rounded-xl p-2 text-indigo-300 hover:bg-white/10"
                    >
                      <ExternalLink className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void handleDownload(res);
                      }}
                      title="Download file"
                      className="rounded-xl p-2 text-emerald-300 hover:bg-white/10"
                    >
                      <Download className="h-4 w-4" />
                    </button>
                  </>
                )}

                {/* Favorite */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    void toggleFavorite(res.id);
                  }}
                  aria-label="Toggle favorite"
                  className={`rounded-xl p-2 ${
                    res.isFavorite
                      ? 'text-amber-300'
                      : 'text-[var(--sv-text-muted)] hover:bg-white/10'
                  }`}
                >
                  <Star className="h-4 w-4" fill={res.isFavorite ? 'currentColor' : 'none'} />
                </button>

                {/* Delete */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setDeletingId(res.id);
                  }}
                  title="Delete resource"
                  className="rounded-xl p-2 text-[var(--sv-text-muted)] hover:bg-rose-500/15 hover:text-rose-300"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Delete Confirmation Dialog */}
      {deletingId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="sv-modal-panel sv-backdrop w-full max-w-sm rounded-3xl p-5 shadow-2xl">
            <h3 className="text-sm font-bold text-white">Delete Resource?</h3>
            <p className="mt-1 text-xs text-[var(--sv-text-secondary)]">
              Are you sure you want to delete this resource? This cannot be undone.
            </p>
            <div className="mt-4 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setDeletingId(null)}
                className="rounded-xl border border-white/10 px-3.5 py-1.5 font-medium text-white hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  void handleDeleteResource(deletingId);
                  setDeletingId(null);
                }}
                className="rounded-xl bg-rose-600 px-3.5 py-1.5 font-semibold text-white hover:bg-rose-500"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
