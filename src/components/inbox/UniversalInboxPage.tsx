import { useMemo, useState } from 'react';
import {
  ArrowDownAZ,
  ArrowUpDown,
  Calendar,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  FolderInput,
  History,
  Inbox,
  Pin,
  Square,
  Trash2,
  Zap,
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { formatFileSize, getResourceTypeLabel } from '../../services/resourceClassifier';
import {
  formatAddedMetaLabel,
  loadSavedSortPreference,
  organizeResources,
  saveSortPreference,
  type DateSortDirection,
  type ResourceSortMode,
} from '../../services/resourcePresentation';
import type { Resource } from '../../types/models';
import { ResourceTypeIcon } from '../common/SubjectIcon';

interface UniversalInboxPageProps {
  onOpenQuickSave: () => void;
  onOpenResource: (resource: Resource) => void;
}

const INBOX_SORT_STORAGE_KEY = 'studyvault_inbox_sort_mode';

export function UniversalInboxPage({ onOpenQuickSave, onOpenResource }: UniversalInboxPageProps) {
  const { resources, subjects, semesters, moveResources, deleteResources, updateResource, togglePin } =
    useWorkspace();
  const { showToast } = useToast();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [targetSubjectId, setTargetSubjectId] = useState<string>('');
  const [targetUnit, setTargetUnit] = useState<string>('');
  const [confirmDeleteIds, setConfirmDeleteIds] = useState<string[] | null>(null);
  const [sortMode, setSortMode] = useState<ResourceSortMode>(() =>
    loadSavedSortPreference(INBOX_SORT_STORAGE_KEY, 'last-added'),
  );
  const [dateDirection, setDateDirection] = useState<DateSortDirection>('desc');
  const [collapsedDates, setCollapsedDates] = useState<Record<string, boolean>>({});

  const inboxItems = useMemo(
    () => resources.filter((r) => r.subjectId === null),
    [resources],
  );

  const organizedInbox = useMemo(
    () =>
      organizeResources(inboxItems, {
        sortMode,
        dateDirection,
      }),
    [inboxItems, sortMode, dateDirection],
  );

  const semesterMap = useMemo(
    () => new Map(semesters.map((s) => [s.id, s.name])),
    [semesters],
  );

  const handleSortModeChange = (mode: ResourceSortMode) => {
    setSortMode(mode);
    saveSortPreference(INBOX_SORT_STORAGE_KEY, mode);
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleResourceClick = (res: Resource) => {
    if (
      res.externalUrl &&
      (res.resourceType === 'link' ||
        res.resourceType === 'youtube' ||
        res.resourceType === 'chatgpt' ||
        res.resourceType === 'gemini')
    ) {
      window.open(res.externalUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    onOpenResource(res);
  };

  const toggleAll = () => {
    if (selectedIds.length === inboxItems.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(inboxItems.map((r) => r.id));
    }
  };

  const handleBulkAssign = async () => {
    if (selectedIds.length === 0 || !targetSubjectId) {
      showToast({
        kind: 'warning',
        title: 'Select resources and a target subject',
      });
      return;
    }
    const unit = targetUnit.trim() ? Number(targetUnit) : null;
    await moveResources(selectedIds, { subjectId: targetSubjectId, unitNumber: unit });
    showToast({
      kind: 'success',
      title: `Moved ${selectedIds.length} resource(s)`,
      description: `Organized into ${subjects.find((s) => s.id === targetSubjectId)?.name ?? 'subject'}.`,
    });
    setSelectedIds([]);
    setTargetUnit('');
  };

  const handleQuickAssignOne = async (resourceId: string, subjectId: string) => {
    if (!subjectId) return;
    await moveResources([resourceId], { subjectId });
    showToast({ kind: 'success', title: 'Moved to subject' });
  };

  const handleConfirmDelete = async () => {
    if (!confirmDeleteIds || confirmDeleteIds.length === 0) return;
    await deleteResources(confirmDeleteIds);
    showToast({
      kind: 'info',
      title: `Deleted ${confirmDeleteIds.length} resource(s)`,
    });
    setSelectedIds((prev) => prev.filter((id) => !confirmDeleteIds.includes(id)));
    setConfirmDeleteIds(null);
  };

  const renderInboxRow = (res: Resource) => {
    const checked = selectedIds.includes(res.id);
    const addedLabel = formatAddedMetaLabel(res.createdAt);

    return (
      <div
        key={res.id}
        className={`flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-white/[0.03] ${
          res.isPinned ? 'bg-sky-500/[0.05]' : ''
        }`}
      >
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <button
            type="button"
            onClick={() => toggleSelect(res.id)}
            aria-label={`Select ${res.title}`}
            className="shrink-0 text-[var(--sv-text-secondary)] hover:text-white"
          >
            {checked ? (
              <CheckSquare className="h-4 w-4 text-indigo-300" />
            ) : (
              <Square className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            onClick={() => handleResourceClick(res)}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10">
              <ResourceTypeIcon type={res.resourceType} className="h-4 w-4" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 min-w-0">
                <p className="truncate text-sm font-medium">{res.title}</p>
                {res.isPinned && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-medium text-sky-200">
                    <Pin className="h-2.5 w-2.5" fill="currentColor" />
                    <span className="hidden sm:inline">Pinned</span>
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-[var(--sv-text-muted)]">
                {getResourceTypeLabel(res.resourceType)}
                {res.fileSize ? ` • ${formatFileSize(res.fileSize)}` : ''}
                {addedLabel ? ` • Added ${addedLabel}` : ''} • Unassigned
              </p>
            </div>
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <select
            aria-label={`Assign subject for ${res.title}`}
            defaultValue=""
            onChange={(e) => void handleQuickAssignOne(res.id, e.target.value)}
            className="rounded-xl border border-[var(--sv-border-glass)] px-2.5 py-1.5 text-xs focus:outline-none"
            style={{ background: 'var(--sv-input-bg)' }}
          >
            <option value="">Move to subject...</option>
            {subjects
              .filter((s) => !s.isArchived)
              .map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
          </select>

          <button
            type="button"
            onClick={() => void togglePin(res.id)}
            aria-label={res.isPinned ? `Unpin ${res.title}` : `Pin ${res.title}`}
            title={res.isPinned ? 'Unpin from top' : 'Pin to top'}
            className={`rounded-lg p-1.5 ${
              res.isPinned
                ? 'text-sky-300'
                : 'text-[var(--sv-text-muted)] hover:bg-white/10 hover:text-white'
            }`}
          >
            <Pin className="h-4 w-4" fill={res.isPinned ? 'currentColor' : 'none'} />
          </button>

          <button
            type="button"
            onClick={() => void updateResource(res.id, { isFavorite: !res.isFavorite })}
            title={res.isFavorite ? 'Remove favorite' : 'Mark favorite'}
            className={`rounded-lg px-2 py-1.5 text-xs ${
              res.isFavorite
                ? 'text-amber-300'
                : 'text-[var(--sv-text-muted)] hover:bg-white/10'
            }`}
          >
            ★
          </button>

          <button
            type="button"
            onClick={() => setConfirmDeleteIds([res.id])}
            aria-label={`Delete ${res.title}`}
            className="rounded-lg p-1.5 text-[var(--sv-text-muted)] hover:bg-rose-500/15 hover:text-rose-300"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2.5 text-2xl font-bold">
            <Inbox className="h-6 w-6 text-rose-300" />
            <span>Universal Inbox</span>
            <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-sm font-medium text-[var(--sv-text-secondary)]">
              {inboxItems.length}
            </span>
          </h1>
          <p className="mt-1 text-sm text-[var(--sv-text-secondary)]">
            Resources saved without a subject wait safely here until you file them.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenQuickSave}
          className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white shadow-lg hover:brightness-110"
          style={{ background: 'var(--sv-cta-gradient)' }}
        >
          <Zap className="h-4 w-4" />
          <span>Quick Save</span>
        </button>
      </div>

      {/* Bulk Organization Toolbar + Sort Bar */}
      {inboxItems.length > 0 && (
        <div className="sv-glass sv-backdrop space-y-3 rounded-2xl p-4 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={toggleAll}
              className="flex items-center gap-1.5 rounded-xl border border-[var(--sv-border-glass)] bg-white/5 px-3 py-2 font-medium hover:bg-white/10"
            >
              {selectedIds.length === inboxItems.length && inboxItems.length > 0 ? (
                <CheckSquare className="h-4 w-4 text-indigo-300" />
              ) : (
                <Square className="h-4 w-4 text-[var(--sv-text-muted)]" />
              )}
              <span>
                {selectedIds.length > 0 ? `${selectedIds.length} selected` : 'Select all'}
              </span>
            </button>

            <select
              value={targetSubjectId}
              onChange={(e) => setTargetSubjectId(e.target.value)}
              aria-label="Target subject for bulk move"
              className="min-w-[180px] flex-1 rounded-xl border border-[var(--sv-border-glass)] px-3 py-2 text-xs focus:outline-none"
              style={{ background: 'var(--sv-input-bg)' }}
            >
              <option value="">Choose target subject...</option>
              {subjects
                .filter((s) => !s.isArchived)
                .map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} ({semesterMap.get(s.semesterId) || 'Sem'})
                  </option>
                ))}
            </select>

            <input
              type="number"
              min={1}
              max={50}
              value={targetUnit}
              onChange={(e) => setTargetUnit(e.target.value)}
              placeholder="Unit #"
              aria-label="Optional unit number"
              className="w-20 rounded-xl border border-[var(--sv-border-glass)] px-3 py-2 text-xs focus:outline-none"
              style={{ background: 'var(--sv-input-bg)' }}
            />

            <button
              type="button"
              disabled={selectedIds.length === 0 || !targetSubjectId}
              onClick={() => void handleBulkAssign()}
              className="flex items-center gap-1.5 rounded-xl px-4 py-2 font-semibold text-white disabled:opacity-40"
              style={{ background: 'var(--sv-accent-pill)' }}
            >
              <FolderInput className="h-3.5 w-3.5" />
              <span>Assign Selected</span>
            </button>

            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => setConfirmDeleteIds(selectedIds)}
                className="flex items-center gap-1.5 rounded-xl border border-rose-400/30 bg-rose-500/15 px-3 py-2 font-medium text-rose-200 hover:bg-rose-500/25"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            )}
          </div>

          {/* Sort Mode Row */}
          <div className="flex flex-wrap items-center gap-1.5 border-t border-[var(--sv-border-glass)] pt-3">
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
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-sky-400/35 bg-sky-500/15 px-2.5 py-1 text-[11px] font-medium text-sky-200 hover:bg-sky-500/25"
              >
                <ArrowUpDown className="h-3 w-3" />
                <span>{dateDirection === 'desc' ? 'Newest dates' : 'Oldest dates'}</span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Inbox Resource List */}
      {inboxItems.length === 0 ? (
        <div className="sv-list-panel sv-backdrop rounded-3xl p-10 text-center">
          <Inbox className="mx-auto h-10 w-10 text-[var(--sv-text-muted)]" />
          <h2 className="mt-3 text-base font-semibold">Inbox Zero</h2>
          <p className="mt-1 text-sm text-[var(--sv-text-secondary)]">
            Every saved resource is organized into a subject.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {organizedInbox.pinned.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 px-1 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                <Pin className="h-3.5 w-3.5" fill="currentColor" />
                <span>Pinned ({organizedInbox.pinned.length})</span>
              </div>
              <div className="sv-list-panel sv-backdrop divide-y divide-[var(--sv-border-glass)] rounded-2xl">
                {organizedInbox.pinned.map(renderInboxRow)}
              </div>
            </div>
          )}

          {sortMode === 'date-wise' ? (
            <div className="space-y-3">
              {organizedInbox.dateGroups.map((group) => {
                const isCollapsed = Boolean(collapsedDates[group.dateKey]);
                return (
                  <section key={group.dateKey} className="space-y-2">
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedDates((prev) => ({
                          ...prev,
                          [group.dateKey]: !prev[group.dateKey],
                        }))
                      }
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
                      <div className="sv-list-panel sv-backdrop divide-y divide-[var(--sv-border-glass)] rounded-2xl">
                        {group.items.map(renderInboxRow)}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          ) : (
            organizedInbox.unpinned.length > 0 && (
              <div className="sv-list-panel sv-backdrop divide-y divide-[var(--sv-border-glass)] rounded-2xl">
                {organizedInbox.unpinned.map(renderInboxRow)}
              </div>
            )
          )}
        </div>
      )}

      {/* Confirmation Dialog */}
      {confirmDeleteIds && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div className="sv-modal-panel sv-backdrop w-full max-w-sm rounded-3xl p-6 shadow-2xl">
            <h2 className="text-base font-semibold">Delete Resource(s)?</h2>
            <p className="mt-2 text-xs text-[var(--sv-text-secondary)]">
              This will permanently remove {confirmDeleteIds.length} resource(s) from your Inbox and
              clean up any local or cloud file copies.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteIds(null)}
                className="rounded-xl border border-[var(--sv-border-glass)] px-4 py-2 text-xs font-medium hover:bg-white/10"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmDelete()}
                className="rounded-xl bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500"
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
