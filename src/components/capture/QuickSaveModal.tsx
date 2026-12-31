import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FileUp, Link2, StickyNote, Upload, X, Zap } from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import {
  classifyExternalUrl,
  detectFileResourceType,
  formatFileSize,
  getResourceTypeLabel,
} from '../../services/resourceClassifier';
import { ResourceTypeIcon } from '../common/SubjectIcon';

type CaptureTab = 'file' | 'link' | 'note';

export interface QuickSavePrefill {
  tab?: CaptureTab;
  files?: File[];
  url?: string;
  title?: string;
  noteContent?: string;
  defaultSubjectId?: string | null;
}

interface QuickSaveModalProps {
  open: boolean;
  prefill?: QuickSavePrefill | null;
  onClose: () => void;
}

export function QuickSaveModal({ open, prefill, onClose }: QuickSaveModalProps) {
  const { user } = useAuth();
  const { subjects, semesters, tags, resources, uploadFiles, saveLinkResource, saveNoteResource, createTag } =
    useWorkspace();
  const { showToast } = useToast();

  const fileInputRef = useRef<HTMLInputElement>(null);

  const [tab, setTab] = useState<CaptureTab>('file');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [urlInput, setUrlInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [noteContent, setNoteContent] = useState('');
  const [description, setDescription] = useState('');
  const [subjectId, setSubjectId] = useState<string>('');
  const [unitNumber, setUnitNumber] = useState<string>('');
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [newTagInput, setNewTagInput] = useState('');
  const [isDragging, setIsDragging] = useState(false);
  const [saving, setSaving] = useState(false);

  // Initialize defaults when opened and reset cleanly when closed
  useEffect(() => {
    if (!open) {
      setSelectedFiles([]);
      setUrlInput('');
      setTitleInput('');
      setNoteContent('');
      setDescription('');
      setUnitNumber('');
      setSelectedTags([]);
      return;
    }
    const preferredSubj =
      prefill?.defaultSubjectId !== undefined
        ? prefill.defaultSubjectId ?? ''
        : user?.preferences.lastUsedSubjectId &&
            subjects.some((s) => s.id === user.preferences.lastUsedSubjectId)
          ? user.preferences.lastUsedSubjectId
          : '';
    setSubjectId(preferredSubj);
    setTab(prefill?.tab ?? (prefill?.url ? 'link' : prefill?.noteContent ? 'note' : 'file'));
    setSelectedFiles(prefill?.files ?? []);
    setUrlInput(prefill?.url ?? '');
    setTitleInput(prefill?.title ?? '');
    setNoteContent(prefill?.noteContent ?? '');
    setDescription('');
    setUnitNumber('');
    setSelectedTags([]);
  }, [open, prefill, subjects, user?.preferences.lastUsedSubjectId]);

  const urlPreview = useMemo(() => {
    if (!urlInput.trim()) return null;
    try {
      return classifyExternalUrl(urlInput);
    } catch {
      return null;
    }
  }, [urlInput]);

  const semesterNameMap = useMemo(
    () => new Map(semesters.map((s) => [s.id, s.name])),
    [semesters],
  );

  const duplicateFilenames = useMemo(() => {
    if (selectedFiles.length === 0) return [];
    const targetSubj = subjectId || null;
    const existingSet = new Set(
      resources
        .filter((r) => r.subjectId === targetSubj && r.originalFilename)
        .map((r) => r.originalFilename!.toLowerCase()),
    );
    return selectedFiles
      .filter((f) => existingSet.has(f.name.toLowerCase()))
      .map((f) => f.name);
  }, [resources, selectedFiles, subjectId]);

  if (!open) return null;

  const handleFilesAdded = (incoming: FileList | File[]) => {
    const arr = Array.from(incoming);
    if (arr.length === 0) return;
    setSelectedFiles((prev) => [...prev, ...arr]);
    setTab('file');
  };

  const toggleTag = (tagName: string) => {
    setSelectedTags((prev) =>
      prev.includes(tagName) ? prev.filter((t) => t !== tagName) : [...prev, tagName],
    );
  };

  const handleAddTag = async () => {
    const trimmed = newTagInput.trim();
    if (!trimmed) return;
    const tag = await createTag(trimmed);
    setSelectedTags((prev) => (prev.includes(tag.name) ? prev : [...prev, tag.name]));
    setNewTagInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    const destSubjectId = subjectId || null;
    const parsedUnit = unitNumber.trim() ? Number(unitNumber) : null;

    try {
      if (tab === 'file') {
        if (selectedFiles.length === 0) {
          throw new Error('Please choose at least one file to save.');
        }
        await uploadFiles(selectedFiles, {
          subjectId: destSubjectId,
          unitNumber: parsedUnit,
          tags: selectedTags,
          description,
          customTitle: selectedFiles.length === 1 ? titleInput : undefined,
        });
        showToast({
          kind: 'success',
          title:
            selectedFiles.length === 1
              ? 'Resource saved'
              : `Saved ${selectedFiles.length} files`,
          description: destSubjectId
            ? `Added to ${subjects.find((s) => s.id === destSubjectId)?.name ?? 'subject'}.`
            : 'Saved to Universal Inbox.',
        });
      } else if (tab === 'link') {
        if (!urlInput.trim()) throw new Error('Please paste a URL.');
        await saveLinkResource({
          url: urlInput,
          title: titleInput,
          description,
          subjectId: destSubjectId,
          unitNumber: parsedUnit,
          tags: selectedTags,
        });
        showToast({
          kind: 'success',
          title: 'Link saved',
          description: destSubjectId ? 'Saved to subject.' : 'Saved to Universal Inbox.',
        });
      } else {
        if (!noteContent.trim() && !titleInput.trim()) {
          throw new Error('Enter a title or content for your note.');
        }
        await saveNoteResource({
          title: titleInput || 'Quick Note',
          noteContent,
          description,
          subjectId: destSubjectId,
          unitNumber: parsedUnit,
          tags: selectedTags,
        });
        showToast({
          kind: 'success',
          title: 'Note saved',
          description: destSubjectId ? 'Saved to subject.' : 'Saved to Universal Inbox.',
        });
      }
      onClose();
    } catch (err) {
      showToast({
        kind: 'error',
        title: 'Save failed',
        description: err instanceof Error ? err.message : 'Unable to save resource.',
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4">
      <div className="sv-modal-panel sv-backdrop max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl p-5 shadow-2xl sm:rounded-3xl sm:p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div
              className="flex h-8 w-8 items-center justify-center rounded-xl text-white"
              style={{ background: 'var(--sv-cta-gradient)' }}
            >
              <Zap className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-base font-bold">Quick Save</h2>
              <p className="text-[11px] text-[var(--sv-text-muted)]">
                Capture first — organize now or later in Inbox
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Quick Save"
            className="rounded-xl p-1.5 text-[var(--sv-text-muted)] hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Switcher Tabs */}
        <div className="mt-4 grid grid-cols-3 gap-1.5 rounded-2xl border border-[var(--sv-border-glass)] bg-white/5 p-1 text-xs font-medium">
          {[
            { id: 'file' as const, label: 'Files', icon: FileUp },
            { id: 'link' as const, label: 'Link / AI Chat', icon: Link2 },
            { id: 'note' as const, label: 'Text Note', icon: StickyNote },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`sv-transition flex items-center justify-center gap-1.5 rounded-xl py-2 ${
                  active
                    ? 'text-white shadow'
                    : 'text-[var(--sv-text-secondary)] hover:bg-white/5'
                }`}
                style={active ? { background: 'var(--sv-accent-pill)' } : undefined}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4 text-sm">
          {tab === 'file' && (
            <div>
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  handleFilesAdded(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`sv-transition cursor-pointer rounded-2xl border-2 border-dashed p-5 text-center ${
                  isDragging
                    ? 'border-indigo-400 bg-indigo-500/15'
                    : 'border-[var(--sv-border-glass)] bg-white/5 hover:border-[var(--sv-border-strong)]'
                }`}
              >
                <Upload className="mx-auto h-6 w-6 text-indigo-300" />
                <p className="mt-2 text-xs font-medium">
                  Drop PDFs, photos, slides, or notes here, or tap to browse
                </p>
                <p className="mt-0.5 text-[11px] text-[var(--sv-text-muted)]">
                  Multi-file bulk upload supported (up to 50 MB per file)
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    if (e.target.files) handleFilesAdded(e.target.files);
                    e.target.value = '';
                  }}
                />
              </div>

              {selectedFiles.length > 0 && (
                <div className="mt-3 max-h-36 space-y-1.5 overflow-y-auto">
                  {selectedFiles.map((f, idx) => {
                    const detected = detectFileResourceType(f.name, f.type);
                    return (
                      <div
                        key={`${f.name}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-[var(--sv-border-glass)] bg-white/5 px-3 py-2 text-xs"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <ResourceTypeIcon type={detected} />
                          <span className="truncate font-medium">{f.name}</span>
                          <span className="shrink-0 text-[11px] text-[var(--sv-text-muted)]">
                            {getResourceTypeLabel(detected)} • {formatFileSize(f.size)}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedFiles((prev) => prev.filter((_, i) => i !== idx))
                          }
                          aria-label={`Remove ${f.name}`}
                          className="rounded p-1 text-[var(--sv-text-muted)] hover:text-rose-300"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}

              {duplicateFilenames.length > 0 && (
                <p className="mt-2 rounded-xl border border-amber-400/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-100">
                  Already saved in this destination:{' '}
                  <strong className="font-semibold">
                    {duplicateFilenames.slice(0, 2).join(', ')}
                    {duplicateFilenames.length > 2 ? ` (+${duplicateFilenames.length - 2} more)` : ''}
                  </strong>
                  . Saving will keep another copy.
                </p>
              )}

              {selectedFiles.length === 1 && (
                <div className="mt-3">
                  <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                    Title (optional — defaults to filename)
                  </label>
                  <input
                    type="text"
                    value={titleInput}
                    onChange={(e) => setTitleInput(e.target.value)}
                    placeholder={selectedFiles[0].name}
                    className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3.5 py-2 text-sm focus:outline-none"
                    style={{ background: 'var(--sv-input-bg)' }}
                  />
                </div>
              )}
            </div>
          )}

          {tab === 'link' && (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                  Paste URL (YouTube, ChatGPT, Gemini, or any website)
                </label>
                <input
                  type="text"
                  required
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  placeholder="https://youtube.com/... or https://chatgpt.com/share/..."
                  className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3.5 py-2.5 text-sm focus:outline-none"
                  style={{ background: 'var(--sv-input-bg)' }}
                />
                {urlPreview && (
                  <div className="mt-2 flex items-center gap-2 rounded-xl border border-[var(--sv-border-glass)] bg-white/5 px-3 py-2 text-xs">
                    <ResourceTypeIcon type={urlPreview.resourceType} />
                    <span className="font-medium">
                      Detected: {getResourceTypeLabel(urlPreview.resourceType)}
                    </span>
                    <span className="text-[var(--sv-text-muted)]">({urlPreview.domain})</span>
                  </div>
                )}
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                  Title (optional)
                </label>
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder={urlPreview?.suggestedTitle || 'Resource title'}
                  className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3.5 py-2 text-sm focus:outline-none"
                  style={{ background: 'var(--sv-input-bg)' }}
                />
              </div>
            </div>
          )}

          {tab === 'note' && (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                  Note Title
                </label>
                <input
                  type="text"
                  value={titleInput}
                  onChange={(e) => setTitleInput(e.target.value)}
                  placeholder="e.g., Java Inheritance Key Points"
                  className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3.5 py-2 text-sm focus:outline-none"
                  style={{ background: 'var(--sv-input-bg)' }}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                  Note Content
                </label>
                <textarea
                  rows={4}
                  value={noteContent}
                  onChange={(e) => setNoteContent(e.target.value)}
                  placeholder="Write or paste formulas, lecture summaries, or exam reminders..."
                  className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3.5 py-2.5 text-sm focus:outline-none"
                  style={{ background: 'var(--sv-input-bg)' }}
                />
              </div>
            </div>
          )}

          {/* Destination Subject & Optional Unit */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="qs-destination"
                className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]"
              >
                Save Destination
              </label>
              <select
                id="qs-destination"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3.5 py-2.5 text-sm focus:outline-none"
                style={{ background: 'var(--sv-input-bg)' }}
              >
                <option value="">Universal Inbox (Organize later)</option>
                {subjects
                  .filter((s) => !s.isArchived)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({semesterNameMap.get(s.semesterId) || 'Sem'})
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                Unit (optional)
              </label>
              <input
                type="number"
                min={1}
                max={50}
                value={unitNumber}
                onChange={(e) => setUnitNumber(e.target.value)}
                placeholder="e.g., 1"
                className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3.5 py-2.5 text-sm focus:outline-none"
                style={{ background: 'var(--sv-input-bg)' }}
              />
            </div>
          </div>

          {/* Tags */}
          <div>
            <span className="mb-1.5 block text-xs font-medium text-[var(--sv-text-secondary)]">
              Tags (optional)
            </span>
            <div className="flex flex-wrap gap-1.5">
              {tags.map((t) => {
                const active = selectedTags.includes(t.name);
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => toggleTag(t.name)}
                    className={`rounded-full border px-2.5 py-1 text-xs ${
                      active
                        ? 'border-indigo-400 bg-indigo-500/30 text-white'
                        : 'border-[var(--sv-border-glass)] bg-white/5 text-[var(--sv-text-secondary)]'
                    }`}
                  >
                    {t.name}
                  </button>
                );
              })}
            </div>
            <div className="mt-2 flex gap-2">
              <input
                type="text"
                value={newTagInput}
                onChange={(e) => setNewTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddTag();
                  }
                }}
                placeholder="Create custom tag..."
                className="flex-1 rounded-xl border border-[var(--sv-border-glass)] px-3 py-1.5 text-xs focus:outline-none"
                style={{ background: 'var(--sv-input-bg)' }}
              />
              <button
                type="button"
                onClick={() => void handleAddTag()}
                className="rounded-xl border border-[var(--sv-border-glass)] bg-white/5 px-3 py-1.5 text-xs font-medium hover:bg-white/10"
              >
                Add Tag
              </button>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
              Note / Context (optional)
            </label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g., Shared by Prof. Sharma for midterm"
              className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3.5 py-2 text-sm focus:outline-none"
              style={{ background: 'var(--sv-input-bg)' }}
            />
          </div>

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--sv-border-glass)] px-4 py-2.5 text-xs font-medium text-[var(--sv-text-secondary)] hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-semibold text-white shadow-lg hover:brightness-110 disabled:opacity-60"
              style={{ background: 'var(--sv-cta-gradient)' }}
            >
              <Zap className="h-3.5 w-3.5" />
              <span>{saving ? 'Saving...' : 'Save Resource'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
