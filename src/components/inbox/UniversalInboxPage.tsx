import { useMemo, useState } from 'react';
import { CheckSquare, FolderInput, Inbox, Square, Trash2, Zap } from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { formatFileSize, getResourceTypeLabel } from '../../services/resourceClassifier';
import type { Resource } from '../../types/models';
import { ResourceTypeIcon } from '../common/SubjectIcon';

interface UniversalInboxPageProps {
  onOpenQuickSave: () => void;
  onOpenResource: (resource: Resource) => void;
}

export function UniversalInboxPage({ onOpenQuickSave, onOpenResource }: UniversalInboxPageProps) {
  const { resources, subjects, semesters, moveResources, deleteResources, updateResource } =
    useWorkspace();
  const { showToast } = useToast();

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [targetSubjectId, setTargetSubjectId] = useState<string>('');
  const [targetUnit, setTargetUnit] = useState<string>('');
  const [confirmDeleteIds, setConfirmDeleteIds] = useState<string[] | null>(null);

  const inboxItems = useMemo(
    () => resources.filter((r) => r.subjectId === null),
    [resources],
  );

  const semesterMap = useMemo(
    () => new Map(semesters.map((s) => [s.id, s.name])),
    [semesters],
  );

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

      {/* Bulk Organization Toolbar */}
      {inboxItems.length > 0 && (
        <div className="sv-glass sv-backdrop flex flex-wrap items-center gap-3 rounded-2xl p-4 text-xs">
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
        <div className="sv-list-panel sv-backdrop divide-y divide-[var(--sv-border-glass)] rounded-2xl">
          {inboxItems.map((res) => {
            const checked = selectedIds.includes(res.id);
            return (
              <div
                key={res.id}
                className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-white/[0.03]"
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
                      <p className="truncate text-sm font-medium">{res.title}</p>
                      <p className="mt-0.5 text-xs text-[var(--sv-text-muted)]">
                        {getResourceTypeLabel(res.resourceType)}
                        {res.fileSize ? ` • ${formatFileSize(res.fileSize)}` : ''}
                        {' • '}
                        Added {new Date(res.createdAt).toLocaleDateString()} • Unassigned
                      </p>
                    </div>
                  </button>
                </div>

                <div className="flex items-center gap-2">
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
                    onClick={() =>
                      void updateResource(res.id, { isFavorite: !res.isFavorite })
                    }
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
          })}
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
