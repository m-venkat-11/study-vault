import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDownAZ,
  ArrowLeft,
  ArrowUpDown,
  Calendar,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  History,
  Pin,
  Plus,
  RefreshCw,
  Search,
  Share2,
  Smartphone,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { formatFileSize, getResourceTypeLabel } from '../../services/resourceClassifier';
import {
  formatAddedMetaLabel,
  getResourceCategoryCounts,
  loadSavedSortPreference,
  organizeResources,
  saveSortPreference,
  type DateSortDirection,
  type ResourceCategoryFilter,
  type ResourceSortMode,
} from '../../services/resourcePresentation';
import { ACCENT_MAP } from '../../styles/themeCatalog';
import type { Resource } from '../../types/models';
import { ResourceTypeIcon, SubjectIcon } from '../common/SubjectIcon';

interface SubjectWorkspacePageProps {
  onOpenQuickSaveForSubject: (subjectId: string) => void;
  onOpenResource: (resource: Resource) => void;
}

const SUBJECT_SORT_STORAGE_KEY = 'studyvault_subject_sort_mode';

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
    activeUploads,
    toggleFavorite,
    togglePin,
    updateResource,
    deleteResources,
    getResourceBlob,
    retryFileUpload,
  } = useWorkspace();
  const { showToast } = useToast();

  const [docActionResource, setDocActionResource] = useState<Resource | null>(null);
  const [openingApp, setOpeningApp] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [renamingTarget, setRenamingTarget] = useState<{ id: string; title: string } | null>(null);

  const [sortMode, setSortMode] = useState<ResourceSortMode>(() =>
    loadSavedSortPreference(SUBJECT_SORT_STORAGE_KEY, 'last-added'),
  );
  const [dateDirection, setDateDirection] = useState<DateSortDirection>('desc');
  const [categoryFilter, setCategoryFilter] = useState<ResourceCategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDateKey, setSelectedDateKey] = useState<string>('');
  const [collapsedDates, setCollapsedDates] = useState<Record<string, boolean>>({});

  const subject = subjects.find((s) => s.id === subjectId);
  const semester = subject ? semesters.find((s) => s.id === subject.semesterId) : undefined;
  const academicYear = subject
    ? academicYears.find((y) => y.id === subject.academicYearId)
    : undefined;

  const subjectBaseResources = useMemo(
    () => (subject ? resources.filter((r) => r.subjectId === subject.id) : []),
    [resources, subject],
  );

  const categoryCounts = useMemo(
    () => getResourceCategoryCounts(subjectBaseResources),
    [subjectBaseResources],
  );

  const organized = useMemo(
    () =>
      organizeResources(subjectBaseResources, {
        sortMode,
        category: categoryFilter,
        query: searchQuery,
        dateFilter: selectedDateKey || null,
        dateDirection,
      }),
    [subjectBaseResources, sortMode, categoryFilter, searchQuery, selectedDateKey, dateDirection],
  );

  const handleSortModeChange = (mode: ResourceSortMode) => {
    setSortMode(mode);
    saveSortPreference(SUBJECT_SORT_STORAGE_KEY, mode);
  };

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
   * 2. Photos & Notes -> Directly opens full photo viewer / note reader
   * 3. PDFs & Docs -> Opens 3-option chooser: (1) Phone apps (Drive, Files), (2) StudyVault viewer, (3) Download
   */
  const handleResourceClick = (res: Resource) => {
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

    if (res.resourceType === 'image' || res.resourceType === 'note') {
      onOpenResource(res);
      return;
    }

    setDocActionResource(res);
  };

  const handleOpenWithApps = async (res: Resource) => {
    setOpeningApp(true);
    try {
      const blob = await getResourceBlob(res);
      if (!blob) {
        showToast({
          kind: 'error',
          title: 'File unavailable offline',
          description: 'Could not fetch file binary from storage.',
        });
        return;
      }

      const fileName = res.originalFilename || `${res.title}.pdf`;
      const mimeType = blob.type || 'application/pdf';
      const file = new File([blob], fileName, { type: mimeType });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        try {
          await navigator.share({
            files: [file],
            title: res.title,
          });
          setDocActionResource(null);
          return;
        } catch (err: unknown) {
          if (err instanceof Error && err.name === 'AbortError') {
            return;
          }
        }
      }

      const fileUrl = URL.createObjectURL(blob);
      window.open(fileUrl, '_blank');
      setDocActionResource(null);
    } catch {
      showToast({ kind: 'error', title: 'Could not open file in apps' });
    } finally {
      setOpeningApp(false);
    }
  };

  const handleOpenWithPhoneApps = async (res: Resource) => {
    try {
      const blob = await getResourceBlob(res);
      if (!blob) {
        showToast({ kind: 'error', title: 'File not available' });
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = res.originalFilename || `${res.title}.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 15000);
      setDocActionResource(null);
      showToast({
        kind: 'info',
        title: 'File ready!',
        description: 'Tap "Open" on the download banner below to view in Drive PDF Viewer or Files',
      });
    } catch {
      showToast({ kind: 'error', title: 'Could not open file in phone apps' });
    }
  };

  const handleOpenInTab = async (res: Resource) => {
    try {
      const blob = await getResourceBlob(res);
      if (!blob) {
        showToast({ kind: 'error', title: 'File not available' });
        return;
      }
      const pdfBlob =
        res.resourceType === 'pdf' && blob.type !== 'application/pdf'
          ? new Blob([blob], { type: 'application/pdf' })
          : blob;
      const fileUrl = URL.createObjectURL(pdfBlob);
      const a = document.createElement('a');
      a.href = fileUrl;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(fileUrl), 60000);
      setDocActionResource(null);
    } catch {
      showToast({ kind: 'error', title: 'Could not open file in browser' });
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
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      showToast({
        kind: 'success',
        title: 'Download started',
        description: 'Tap "Open" in your phone notification to view in Drive PDF Viewer or Files',
      });
    } catch {
      showToast({ kind: 'error', title: 'Failed to download file' });
    }
  };

  const handleTogglePin = async (res: Resource) => {
    const nextPinned = !res.isPinned;
    await togglePin(res.id);
    if (docActionResource?.id === res.id) {
      setDocActionResource({ ...res, isPinned: nextPinned });
    }
    showToast({
      kind: 'info',
      title: nextPinned ? 'Pinned to top' : 'Unpinned',
    });
  };

  const handleRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingTarget) return;
    const trimmed = renamingTarget.title.trim();
    if (!trimmed) return;
    await updateResource(renamingTarget.id, { title: trimmed });
    if (docActionResource?.id === renamingTarget.id) {
      setDocActionResource({ ...docActionResource, title: trimmed });
    }
    showToast({ kind: 'success', title: 'Resource renamed' });
    setRenamingTarget(null);
  };

  const handleDeleteResource = async (resId: string) => {
    await deleteResources([resId]);
    showToast({ kind: 'info', title: 'Resource deleted' });
  };

  const toggleDateCollapse = (dateKey: string) => {
    setCollapsedDates((prev) => ({ ...prev, [dateKey]: !prev[dateKey] }));
  };

  const clearAllFilters = () => {
    setCategoryFilter('all');
    setSearchQuery('');
    setSelectedDateKey('');
  };

  const hasActiveFilters =
    categoryFilter !== 'all' || Boolean(searchQuery.trim()) || Boolean(selectedDateKey);

  const categoryTabs: Array<{ id: ResourceCategoryFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: categoryCounts.all },
    ...(categoryCounts.pinned > 0
      ? [{ id: 'pinned' as const, label: 'Pinned', count: categoryCounts.pinned }]
      : []),
    ...(categoryCounts.favorites > 0
      ? [{ id: 'favorites' as const, label: 'Favorites', count: categoryCounts.favorites }]
      : []),
    ...(categoryCounts.pdf > 0
      ? [{ id: 'pdf' as const, label: 'PDFs', count: categoryCounts.pdf }]
      : []),
    ...(categoryCounts.docs > 0
      ? [{ id: 'docs' as const, label: 'Docs & Slides', count: categoryCounts.docs }]
      : []),
    ...(categoryCounts.image > 0
      ? [{ id: 'image' as const, label: 'Images', count: categoryCounts.image }]
      : []),
    ...(categoryCounts.note > 0
      ? [{ id: 'note' as const, label: 'Notes', count: categoryCounts.note }]
      : []),
    ...(categoryCounts.link > 0
      ? [{ id: 'link' as const, label: 'Links', count: categoryCounts.link }]
      : []),
  ];

  const renderResourceCard = (res: Resource) => {
    const activeUpload = activeUploads[res.id];
    const addedLabel = formatAddedMetaLabel(res.createdAt);

    return (
      <div
        key={res.id}
        className={`sv-glass sv-backdrop sv-transition flex items-center justify-between gap-2 sm:gap-3 rounded-2xl p-3 sm:p-3.5 hover:border-[var(--sv-border-strong)] ${
          res.isPinned ? 'border-sky-400/35 bg-sky-500/[0.06]' : ''
        }`}
      >
        {/* Tappable Card Content: Directly opens into reader / app */}
        <button
          type="button"
          onClick={() => handleResourceClick(res)}
          className="flex min-w-0 flex-1 items-center gap-2.5 sm:gap-3 text-left"
        >
          <div className="flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-2xl bg-white/10">
            <ResourceTypeIcon type={res.resourceType} className="h-5 w-5" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 min-w-0">
              <p className="truncate text-sm font-semibold text-[var(--sv-text-primary)]">
                {res.title}
              </p>
              {res.isPinned && (
                <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-medium text-sky-200">
                  <Pin className="h-2.5 w-2.5" fill="currentColor" />
                  <span className="hidden sm:inline">Pinned</span>
                </span>
              )}
              {res.unitNumber !== null && res.unitNumber !== undefined && (
                <span className="shrink-0 rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] text-[var(--sv-text-secondary)]">
                  U{res.unitNumber}
                </span>
              )}
            </div>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-[var(--sv-text-muted)]">
              <span className="truncate">
                {getResourceTypeLabel(res.resourceType)}
                {res.fileSize ? ` • ${formatFileSize(res.fileSize)}` : ''}
                {addedLabel ? ` • ${addedLabel}` : ''}
              </span>

              {activeUpload?.status === 'uploading' && (
                <span className="rounded-full bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-medium text-sky-200">
                  Uploading {activeUpload.progress}%
                </span>
              )}
              {!activeUpload && res.offlineAvailability === 'pending-upload' && (
                <span className="rounded-full bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-200">
                  Pending sync
                </span>
              )}
              {!activeUpload && res.offlineAvailability === 'upload-error' && (
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    void retryFileUpload(res.id);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      e.stopPropagation();
                      void retryFileUpload(res.id);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-rose-500/25 px-2 py-0.5 text-[10px] font-semibold text-rose-100 hover:bg-rose-500/40"
                >
                  <RefreshCw className="h-2.5 w-2.5" />
                  <span>Retry sync</span>
                </span>
              )}
            </div>
          </div>
        </button>

        {/* Action Buttons */}
        <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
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
              className="rounded-xl p-1.5 sm:p-2 text-[var(--sv-text-secondary)] hover:bg-white/10 hover:text-white"
            >
              <ExternalLink className="h-4 w-4" />
            </button>
          )}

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
                className="rounded-xl p-1.5 sm:p-2 text-indigo-300 hover:bg-white/10"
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
                className="rounded-xl p-1.5 sm:p-2 text-emerald-300 hover:bg-white/10"
              >
                <Download className="h-4 w-4" />
              </button>
            </>
          )}

          {/* Pin / Unpin to Top */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void handleTogglePin(res);
            }}
            aria-label={res.isPinned ? `Unpin ${res.title}` : `Pin ${res.title}`}
            title={res.isPinned ? 'Unpin from top' : 'Pin to top'}
            className={`rounded-xl p-1.5 sm:p-2 ${
              res.isPinned
                ? 'text-sky-300'
                : 'text-[var(--sv-text-muted)] hover:bg-white/10 hover:text-white'
            }`}
          >
            <Pin className="h-4 w-4" fill={res.isPinned ? 'currentColor' : 'none'} />
          </button>

          {/* Favorite */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void toggleFavorite(res.id);
            }}
            aria-label="Toggle favorite"
            className={`rounded-xl p-1.5 sm:p-2 ${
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
            className="rounded-xl p-1.5 sm:p-2 text-[var(--sv-text-muted)] hover:bg-rose-500/15 hover:text-rose-300"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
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
              {hasActiveFilters
                ? `${organized.totalFiltered} of ${subjectBaseResources.length} resources`
                : `${subjectBaseResources.length} ${subjectBaseResources.length === 1 ? 'resource' : 'resources'}`}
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

      {/* Compact Organize, Sort & Date-Wise Controls Bar */}
      {subjectBaseResources.length > 0 && (
        <div className="sv-glass sv-backdrop space-y-2.5 rounded-2xl p-3 text-xs">
          {/* Quick filter + Date jump */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[160px] flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sv-text-muted)]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={`Search in ${subject.name}...`}
                aria-label={`Search in ${subject.name}`}
                className="w-full rounded-xl border border-[var(--sv-border-glass)] py-1.5 pl-8 pr-7 text-xs focus:border-[var(--sv-border-strong)] focus:outline-none"
                style={{ background: 'var(--sv-input-bg)' }}
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear subject search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--sv-text-muted)] hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {organized.availableDates.length > 1 && (
              <div className="flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 shrink-0 text-[var(--sv-text-muted)]" />
                <select
                  aria-label="Filter by added date"
                  value={selectedDateKey}
                  onChange={(e) => setSelectedDateKey(e.target.value)}
                  className="max-w-[175px] rounded-xl border border-[var(--sv-border-glass)] px-2.5 py-1.5 text-xs focus:outline-none"
                  style={{ background: 'var(--sv-input-bg)' }}
                >
                  <option value="">All Dates</option>
                  {organized.availableDates.map((d) => (
                    <option key={d.dateKey} value={d.dateKey}>
                      {d.label} ({d.count})
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Sort Mode Pills */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Sort resources"
              className="flex items-center gap-1.5 overflow-x-auto pb-0.5"
            >
              {[
                { id: 'last-added' as const, label: 'Last added', icon: Clock },
                { id: 'first-added' as const, label: 'First added', icon: History },
                { id: 'date-wise' as const, label: 'Date wise', icon: Calendar },
                { id: 'a-to-z' as const, label: 'A–Z', icon: ArrowDownAZ },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = sortMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => handleSortModeChange(opt.id)}
                    className={`sv-transition inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-medium ${
                      active
                        ? 'border-indigo-400/60 bg-indigo-500/25 text-white shadow-sm'
                        : 'border-[var(--sv-border-glass)] bg-white/5 text-[var(--sv-text-secondary)] hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3 w-3" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}

              {sortMode === 'date-wise' && (
                <button
                  type="button"
                  onClick={() => setDateDirection((d) => (d === 'desc' ? 'asc' : 'desc'))}
                  title="Toggle date order (newest vs oldest days)"
                  className="inline-flex shrink-0 items-center gap-1 rounded-full border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25"
                >
                  <ArrowUpDown className="h-3 w-3" />
                  <span>{dateDirection === 'desc' ? 'Newest dates' : 'Oldest dates'}</span>
                </button>
              )}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={clearAllFilters}
                className="inline-flex items-center gap-1 text-[11px] text-amber-200 hover:underline"
              >
                <X className="h-3 w-3" />
                <span>Reset filters</span>
              </button>
            )}
          </div>

          {/* Compact Type & Pin Category Pills */}
          {categoryTabs.length > 2 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pt-0.5">
              {categoryTabs.map((tab) => {
                const active = categoryFilter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setCategoryFilter(tab.id)}
                    className={`sv-transition inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                      active
                        ? 'border-white/45 bg-white/20 text-white'
                        : 'border-[var(--sv-border-glass)] bg-white/[0.03] text-[var(--sv-text-muted)] hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="opacity-75">({tab.count})</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Resources Display */}
      {subjectBaseResources.length === 0 ? (
        <div className="sv-glass sv-backdrop flex flex-col items-center justify-center rounded-3xl p-10 text-center">
          <div
            className="flex h-14 w-14 items-center justify-center rounded-2xl mb-3"
            style={{ background: accent.softBg, color: accent.hex }}
          >
            <SubjectIcon icon={subject.icon} className="h-7 w-7" />
          </div>
          <h2 className="text-base font-bold">No resources yet</h2>
          <p className="mt-1 max-w-sm text-xs text-[var(--sv-text-muted)]">
            Upload PDFs, board photos, revision notes, or paste YouTube and ChatGPT links for{' '}
            {subject.name}.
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
      ) : organized.totalFiltered === 0 ? (
        <div className="sv-glass sv-backdrop rounded-3xl p-8 text-center">
          <p className="text-sm font-semibold text-[var(--sv-text-secondary)]">
            No resources match the active filters
          </p>
          <button
            type="button"
            onClick={clearAllFilters}
            className="mt-3 rounded-xl bg-white/10 px-4 py-2 text-xs font-medium text-white hover:bg-white/20"
          >
            Show all {subjectBaseResources.length} resources
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Pinned Section (Always stays at top regardless of sort order) */}
          {organized.pinned.length > 0 && !(sortMode === 'date-wise' && categoryFilter === 'pinned') && (
            <section aria-label="Pinned resources" className="space-y-2">
              <div className="flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                <Pin className="h-3.5 w-3.5" fill="currentColor" />
                <span>Pinned ({organized.pinned.length})</span>
              </div>
              <div className="space-y-2">{organized.pinned.map(renderResourceCard)}</div>
            </section>
          )}

          {/* Date-Wise Grouped View */}
          {sortMode === 'date-wise' ? (
            <div className="space-y-3.5">
              {organized.dateGroups.map((group) => {
                const isCollapsed = Boolean(collapsedDates[group.dateKey]);
                return (
                  <section key={group.dateKey} className="space-y-2">
                    <button
                      type="button"
                      onClick={() => toggleDateCollapse(group.dateKey)}
                      className="sv-glass sv-backdrop flex w-full items-center justify-between rounded-xl px-3.5 py-2 text-left text-xs font-semibold text-[var(--sv-text-secondary)] hover:text-white"
                    >
                      <span className="flex items-center gap-2">
                        <Calendar className="h-3.5 w-3.5 text-indigo-300" />
                        <span>{group.label}</span>
                      </span>
                      <span className="flex items-center gap-2 text-[11px] text-[var(--sv-text-muted)]">
                        <span className="rounded-full bg-white/10 px-2 py-0.5">
                          {group.items.length} {group.items.length === 1 ? 'item' : 'items'}
                        </span>
                        {isCollapsed ? (
                          <ChevronRight className="h-3.5 w-3.5" />
                        ) : (
                          <ChevronDown className="h-3.5 w-3.5" />
                        )}
                      </span>
                    </button>

                    {!isCollapsed && (
                      <div className="space-y-2">{group.items.map(renderResourceCard)}</div>
                    )}
                  </section>
                );
              })}
            </div>
          ) : (
            categoryFilter !== 'pinned' &&
            organized.unpinned.length > 0 && (
              <div className="space-y-2.5">
                {organized.pinned.length > 0 && (
                  <div className="px-1 text-[11px] font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]">
                    All Resources ({organized.unpinned.length})
                  </div>
                )}
                <div className="space-y-2.5">{organized.unpinned.map(renderResourceCard)}</div>
              </div>
            )
          )}
        </div>
      )}

      {/* 4-Option Action Sheet for Documents/PDFs + Quick Actions */}
      {docActionResource && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/75 p-0 sm:p-4 backdrop-blur-sm"
          onClick={() => setDocActionResource(null)}
        >
          <div
            className="sv-modal-panel sv-backdrop w-full max-w-md rounded-t-3xl sm:rounded-3xl p-5 shadow-2xl border border-[var(--sv-border-glass)]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between gap-3 border-b border-white/10 pb-3.5">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/10">
                  <ResourceTypeIcon type={docActionResource.resourceType} className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <h3 className="truncate text-sm font-bold text-white">
                    {docActionResource.title}
                  </h3>
                  <p className="truncate text-xs text-[var(--sv-text-muted)]">
                    {getResourceTypeLabel(docActionResource.resourceType)} •{' '}
                    {formatFileSize(docActionResource.fileSize) || 'Document'}
                    {docActionResource.createdAt
                      ? ` • ${formatAddedMetaLabel(docActionResource.createdAt)}`
                      : ''}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDocActionResource(null)}
                aria-label="Close"
                className="rounded-xl p-2 text-[var(--sv-text-muted)] hover:bg-white/10 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* The Options (Preserved 1-4) */}
            <div className="mt-4 space-y-2.5 text-xs">
              <button
                type="button"
                onClick={() => void handleOpenWithPhoneApps(docActionResource)}
                className="sv-transition flex w-full items-center gap-3.5 rounded-2xl border border-indigo-400/30 bg-indigo-500/15 p-3.5 text-left font-medium text-white hover:bg-indigo-500/25 active:scale-[0.99]"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/30 text-indigo-200">
                  <Smartphone className="h-5 w-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm text-indigo-100">
                    1. Open with Phone Apps
                  </p>
                  <p className="mt-0.5 text-[11px] text-indigo-200/80">
                    Opens native viewer: Google Drive, Files, Adobe Acrobat (to view, not upload)
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => {
                  onOpenResource(docActionResource);
                  setDocActionResource(null);
                }}
                className="sv-transition flex w-full items-center gap-3.5 rounded-2xl border border-[var(--sv-border-glass)] bg-white/5 p-3.5 text-left font-medium text-white hover:bg-white/10 active:scale-[0.99]"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-purple-500/20 text-purple-200">
                  <Eye className="h-5 w-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm text-white">
                    2. Preview in StudyVault
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--sv-text-muted)]">
                    Smooth continuous Google Drive-style reader with zoom & full-screen
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => void handleOpenInTab(docActionResource)}
                className="sv-transition flex w-full items-center gap-3.5 rounded-2xl border border-[var(--sv-border-glass)] bg-white/5 p-3.5 text-left font-medium text-white hover:bg-white/10 active:scale-[0.99]"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-200">
                  <ExternalLink className="h-5 w-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm text-white">
                    3. Open in Browser Tab
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--sv-text-muted)]">
                    Direct full-screen view in Chrome&apos;s built-in PDF viewer tab
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={openingApp}
                onClick={() => void handleOpenWithApps(docActionResource)}
                className="sv-transition flex w-full items-center gap-3.5 rounded-2xl border border-white/10 bg-white/5 p-3.5 text-left font-medium text-[var(--sv-text-secondary)] hover:bg-white/10 hover:text-white active:scale-[0.99]"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/10 text-white">
                  <Share2 className="h-5 w-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-semibold text-sm text-white">
                    {openingApp ? 'Opening Share Menu...' : '4. Share / Upload (WhatsApp, Drive)'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[var(--sv-text-muted)]">
                    Send file to WhatsApp chat or upload to your Google Drive account
                  </p>
                </div>
              </button>

              {/* Quick Organization Strip */}
              <div className="grid grid-cols-3 gap-2 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => void handleTogglePin(docActionResource)}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 font-medium ${
                    docActionResource.isPinned
                      ? 'border-sky-400/40 bg-sky-500/20 text-sky-200'
                      : 'border-[var(--sv-border-glass)] bg-white/5 text-[var(--sv-text-secondary)] hover:text-white'
                  }`}
                >
                  <Pin
                    className="h-3.5 w-3.5"
                    fill={docActionResource.isPinned ? 'currentColor' : 'none'}
                  />
                  <span>{docActionResource.isPinned ? 'Unpin' : 'Pin Top'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const nextFav = !docActionResource.isFavorite;
                    void toggleFavorite(docActionResource.id);
                    setDocActionResource({ ...docActionResource, isFavorite: nextFav });
                  }}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border py-2 font-medium ${
                    docActionResource.isFavorite
                      ? 'border-amber-400/40 bg-amber-500/20 text-amber-200'
                      : 'border-[var(--sv-border-glass)] bg-white/5 text-[var(--sv-text-secondary)] hover:text-white'
                  }`}
                >
                  <Star
                    className="h-3.5 w-3.5"
                    fill={docActionResource.isFavorite ? 'currentColor' : 'none'}
                  />
                  <span>{docActionResource.isFavorite ? 'Starred' : 'Star'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRenamingTarget({
                      id: docActionResource.id,
                      title: docActionResource.title,
                    });
                    setDocActionResource(null);
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-[var(--sv-border-glass)] bg-white/5 py-2 font-medium text-[var(--sv-text-secondary)] hover:text-white"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                  <span>Rename</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Rename Modal */}
      {renamingTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <form
            onSubmit={handleRenameSubmit}
            className="sv-modal-panel sv-backdrop w-full max-w-sm rounded-3xl p-5 shadow-2xl space-y-3"
          >
            <h3 className="text-sm font-bold text-white">Rename Resource</h3>
            <input
              type="text"
              autoFocus
              required
              maxLength={240}
              value={renamingTarget.title}
              onChange={(e) => setRenamingTarget({ ...renamingTarget, title: e.target.value })}
              className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3.5 py-2 text-sm text-white focus:border-indigo-400 focus:outline-none"
              style={{ background: 'var(--sv-input-bg)' }}
            />
            <div className="flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => setRenamingTarget(null)}
                className="rounded-xl border border-white/10 px-3.5 py-1.5 font-medium text-white hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-xl bg-indigo-600 px-3.5 py-1.5 font-semibold text-white hover:bg-indigo-500"
              >
                Save Name
              </button>
            </div>
          </form>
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
