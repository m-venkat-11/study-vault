import React, { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  Circle,
  FileText,
  FolderInput,
  GripVertical,
  Image as ImageIcon,
  LayoutGrid,
  Link2,
  List,
  Plus,
  Search,
  Star,
  StickyNote,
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

type SortKey = 'newest' | 'updated' | 'alpha' | 'type';
type ResourceTypeFilter = 'all' | 'pdf' | 'image' | 'link' | 'note';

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
    tasks,
    tags,
    updateResource,
    moveResources,
    toggleFavorite,
    createTask,
    toggleTask,
    deleteTask,
  } = useWorkspace();
  const { showToast } = useToast();

  const subject = subjects.find((s) => s.id === subjectId);
  const semester = subject ? semesters.find((s) => s.id === subject.semesterId) : undefined;
  const academicYear = subject
    ? academicYears.find((y) => y.id === subject.academicYearId)
    : undefined;

  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [groupByUnit, setGroupByUnit] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('newest');
  const [typeFilter, setTypeFilter] = useState<ResourceTypeFilter>('all');
  const [unitFilter, setUnitFilter] = useState<string>('all');
  const [tagFilter, setTagFilter] = useState<string>('all');
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [moveTarget, setMoveTarget] = useState<Resource | null>(null);
  const [moveDestSubjectId, setMoveDestSubjectId] = useState<string>('');
  const [moveDestUnit, setMoveDestUnit] = useState<string>('');
  const [draggingId, setDraggingId] = useState<string | null>(null);

  // Tasks state
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDue, setTaskDue] = useState('');

  const typeCounts = useMemo(() => {
    if (!subject) return { all: 0, pdf: 0, image: 0, link: 0, note: 0 };
    const allForSubject = resources.filter((r) => r.subjectId === subject.id);
    return {
      all: allForSubject.length,
      pdf: allForSubject.filter((r) => r.resourceType === 'pdf').length,
      image: allForSubject.filter((r) => r.resourceType === 'image').length,
      link: allForSubject.filter((r) =>
        ['youtube', 'chatgpt', 'gemini', 'link'].includes(r.resourceType),
      ).length,
      note: allForSubject.filter((r) => r.resourceType === 'note').length,
    };
  }, [resources, subject]);

  const subjectResources = useMemo(() => {
    if (!subject) return [];
    const q = searchQuery.trim().toLowerCase();
    const filtered = resources.filter((r) => {
      if (r.subjectId !== subject.id) return false;
      if (favoritesOnly && !r.isFavorite) return false;
      if (tagFilter !== 'all' && !r.tags.includes(tagFilter)) return false;
      if (unitFilter === 'unassigned' && r.unitNumber !== null) return false;
      if (unitFilter !== 'all' && unitFilter !== 'unassigned' && r.unitNumber !== Number(unitFilter)) {
        return false;
      }
      if (typeFilter === 'pdf' && r.resourceType !== 'pdf') return false;
      if (typeFilter === 'image' && r.resourceType !== 'image') return false;
      if (
        typeFilter === 'link' &&
        !['youtube', 'chatgpt', 'gemini', 'link'].includes(r.resourceType)
      ) {
        return false;
      }
      if (typeFilter === 'note' && r.resourceType !== 'note') return false;
      if (q) {
        const hay = `${r.title} ${r.originalFilename ?? ''} ${r.description} ${r.tags.join(' ')} ${r.extractedText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    filtered.sort((a, b) => {
      switch (sortBy) {
        case 'alpha':
          return a.title.localeCompare(b.title);
        case 'updated':
          return b.updatedAt - a.updatedAt;
        case 'type':
          return a.resourceType.localeCompare(b.resourceType);
        case 'newest':
        default:
          return (a.displayOrder ?? 0) - (b.displayOrder ?? 0) || b.createdAt - a.createdAt;
      }
    });
    return filtered;
  }, [favoritesOnly, resources, searchQuery, sortBy, subject, tagFilter, typeFilter, unitFilter]);

  const availableUnits = useMemo(() => {
    const nums = new Set<number>();
    for (const r of resources) {
      if (r.subjectId === subject?.id && r.unitNumber !== null) nums.add(r.unitNumber);
    }
    return Array.from(nums).sort((a, b) => a - b);
  }, [resources, subject?.id]);

  const groupedSections = useMemo(() => {
    if (!groupByUnit) {
      return [{ key: 'all', title: 'All Resources', items: subjectResources }];
    }
    const unitMap = new Map<number, Resource[]>();
    const unassigned: Resource[] = [];
    for (const r of subjectResources) {
      if (r.unitNumber !== null) {
        const arr = unitMap.get(r.unitNumber) ?? [];
        arr.push(r);
        unitMap.set(r.unitNumber, arr);
      } else {
        unassigned.push(r);
      }
    }
    const sections: Array<{ key: string; title: string; items: Resource[]; unit: number | null }> =
      Array.from(unitMap.entries())
        .sort(([a], [b]) => a - b)
        .map(([unit, items]) => ({
          key: `unit-${unit}`,
          title: `Unit ${unit}`,
          items,
          unit,
        }));
    if (unassigned.length > 0 || sections.length === 0) {
      sections.push({
        key: 'unassigned',
        title: 'Unassigned Unit',
        items: unassigned,
        unit: null,
      });
    }
    return sections;
  }, [groupByUnit, subjectResources]);

  const subjectTasks = useMemo(
    () => tasks.filter((t) => t.subjectId === subject?.id),
    [subject?.id, tasks],
  );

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

  const handleDropOnSection = async (targetUnit: number | null) => {
    if (!draggingId) return;
    await updateResource(draggingId, { unitNumber: targetUnit });
    setDraggingId(null);
    showToast({
      kind: 'success',
      title: targetUnit ? `Moved to Unit ${targetUnit}` : 'Moved to Unassigned',
    });
  };

  const handleMoveSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!moveTarget) return;
    await moveResources([moveTarget.id], {
      subjectId: moveDestSubjectId || null,
      unitNumber: moveDestUnit.trim() ? Number(moveDestUnit) : null,
    });
    showToast({ kind: 'success', title: 'Resource moved' });
    setMoveTarget(null);
  };

  const handleCreateTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim()) return;
    await createTask({
      title: taskTitle,
      subjectId: subject.id,
      dueDate: taskDue || null,
    });
    setTaskTitle('');
    setTaskDue('');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="sv-glass sv-backdrop flex flex-wrap items-center justify-between gap-4 rounded-3xl p-5">
        <div className="flex items-center gap-3.5">
          <button
            type="button"
            onClick={() => navigate(-1)}
            aria-label="Go back"
            className="rounded-xl border border-[var(--sv-border-glass)] bg-white/5 p-2 text-[var(--sv-text-secondary)] hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div
            className="flex h-12 w-12 items-center justify-center rounded-2xl"
            style={{ background: accent.softBg, color: accent.hex }}
          >
            <SubjectIcon icon={subject.icon} className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold md:text-2xl">{subject.name}</h1>
              {semester && (
                <span className="rounded-full bg-white/10 px-2.5 py-0.5 text-xs text-[var(--sv-text-secondary)]">
                  {semester.name}
                  {academicYear ? ` • ${academicYear.name}` : ''}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-[var(--sv-text-muted)]">
              {subjectResources.length} resource{subjectResources.length === 1 ? '' : 's'} shown
              {subject.description ? ` • ${subject.description}` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenQuickSaveForSubject(subject.id)}
          className="flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold text-white shadow-lg hover:brightness-110"
          style={{ background: 'var(--sv-cta-gradient)' }}
        >
          <Plus className="h-4 w-4" />
          <span>Add Resource</span>
        </button>
      </div>

      {/* Quick Resource Type Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {[
          { id: 'all' as const, label: 'All Resources', count: typeCounts.all, icon: null },
          { id: 'pdf' as const, label: 'PDFs & Books', count: typeCounts.pdf, icon: FileText },
          { id: 'image' as const, label: 'Photos & Slides', count: typeCounts.image, icon: ImageIcon },
          { id: 'link' as const, label: 'Links & AI Chats', count: typeCounts.link, icon: Link2 },
          { id: 'note' as const, label: 'Revision Notes', count: typeCounts.note, icon: StickyNote },
        ].map((item) => {
          const Icon = item.icon;
          const active = typeFilter === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTypeFilter(item.id)}
              className={`sv-transition flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium border ${
                active
                  ? 'border-white/50 bg-white/20 text-white shadow-sm font-semibold'
                  : 'border-[var(--sv-border-glass)] bg-white/5 text-[var(--sv-text-secondary)] hover:bg-white/10 hover:text-white'
              }`}
            >
              {Icon && <Icon className="h-3.5 w-3.5" />}
              <span>{item.label}</span>
              <span
                className={`ml-1 rounded-full px-1.5 py-0.2 text-[10px] ${
                  active ? 'bg-white/30 text-white font-bold' : 'bg-white/10 text-[var(--sv-text-muted)]'
                }`}
              >
                {item.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Controls Bar */}
      <div className="sv-glass sv-backdrop flex flex-wrap items-center gap-2.5 rounded-2xl p-3.5 text-xs">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--sv-text-muted)]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Search in ${subject.name}...`}
            className="w-full rounded-xl border border-[var(--sv-border-glass)] py-2 pl-8 pr-3 text-xs focus:outline-none"
            style={{ background: 'var(--sv-input-bg)' }}
          />
        </div>

        <select
          aria-label="Filter by unit"
          value={unitFilter}
          onChange={(e) => setUnitFilter(e.target.value)}
          className="rounded-xl border border-[var(--sv-border-glass)] px-3 py-2 text-xs focus:outline-none"
          style={{ background: 'var(--sv-input-bg)' }}
        >
          <option value="all">All Units</option>
          {availableUnits.map((u) => (
            <option key={u} value={String(u)}>
              Unit {u}
            </option>
          ))}
          <option value="unassigned">Unassigned</option>
        </select>

        <select
          aria-label="Filter by tag"
          value={tagFilter}
          onChange={(e) => setTagFilter(e.target.value)}
          className="rounded-xl border border-[var(--sv-border-glass)] px-3 py-2 text-xs focus:outline-none"
          style={{ background: 'var(--sv-input-bg)' }}
        >
          <option value="all">All Tags</option>
          {tags.map((t) => (
            <option key={t.id} value={t.name}>
              {t.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Sort resources"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value as SortKey)}
          className="rounded-xl border border-[var(--sv-border-glass)] px-3 py-2 text-xs focus:outline-none"
          style={{ background: 'var(--sv-input-bg)' }}
        >
          <option value="newest">Recently Added</option>
          <option value="updated">Recently Updated</option>
          <option value="alpha">Alphabetical</option>
          <option value="type">Resource Type</option>
        </select>

        <button
          type="button"
          onClick={() => setFavoritesOnly((v) => !v)}
          className={`rounded-xl border px-3 py-2 font-medium ${
            favoritesOnly
              ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
              : 'border-[var(--sv-border-glass)] bg-white/5 text-[var(--sv-text-secondary)]'
          }`}
        >
          ★ Favorites
        </button>

        <button
          type="button"
          onClick={() => setGroupByUnit((v) => !v)}
          className={`rounded-xl border px-3 py-2 font-medium ${
            groupByUnit
              ? 'border-indigo-400/50 bg-indigo-500/20 text-indigo-200'
              : 'border-[var(--sv-border-glass)] bg-white/5 text-[var(--sv-text-secondary)]'
          }`}
        >
          Group by Unit
        </button>

        <div className="flex overflow-hidden rounded-xl border border-[var(--sv-border-glass)]">
          <button
            type="button"
            onClick={() => setViewMode('list')}
            aria-label="List view"
            className={`p-2 ${viewMode === 'list' ? 'bg-white/15 text-white' : 'text-[var(--sv-text-muted)]'}`}
          >
            <List className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            aria-label="Grid view"
            className={`p-2 ${viewMode === 'grid' ? 'bg-white/15 text-white' : 'text-[var(--sv-text-muted)]'}`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Main Resource Sections + Secondary Tasks Sidebar */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        <div className="space-y-5 lg:col-span-3">
          {groupedSections.map((section) => (
            <div
              key={section.key}
              onDragOver={(e) => {
                if (groupByUnit) e.preventDefault();
              }}
              onDrop={() => {
                if (groupByUnit && 'unit' in section) {
                  void handleDropOnSection(section.unit);
                }
              }}
              className="sv-list-panel sv-backdrop rounded-2xl p-4"
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold">{section.title}</h2>
                <span className="text-xs text-[var(--sv-text-muted)]">
                  {section.items.length} item{section.items.length === 1 ? '' : 's'}
                </span>
              </div>

              {section.items.length === 0 ? (
                <p className="py-4 text-center text-xs text-[var(--sv-text-muted)]">
                  No resources in this section yet.
                </p>
              ) : viewMode === 'list' ? (
                <div className="divide-y divide-[var(--sv-border-glass)]">
                  {section.items.map((res) => (
                    <div
                      key={res.id}
                      draggable
                      onDragStart={() => setDraggingId(res.id)}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <GripVertical className="hidden h-4 w-4 shrink-0 cursor-grab text-[var(--sv-text-muted)] sm:block" />
                        <button
                          type="button"
                          onClick={() => onOpenResource(res)}
                          className="flex min-w-0 flex-1 items-center gap-3 text-left"
                        >
                          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10">
                            <ResourceTypeIcon type={res.resourceType} />
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium">{res.title}</p>
                            <p className="mt-0.5 truncate text-xs text-[var(--sv-text-muted)]">
                              {getResourceTypeLabel(res.resourceType)}
                              {res.originalFilename ? ` • ${res.originalFilename}` : ''}
                              {res.fileSize ? ` • ${formatFileSize(res.fileSize)}` : ''}
                              {res.tags.length > 0 ? ` • ${res.tags.join(', ')}` : ''}
                            </p>
                          </div>
                        </button>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void toggleFavorite(res.id)}
                          aria-label="Toggle favorite"
                          className={`rounded-lg p-1.5 ${
                            res.isFavorite
                              ? 'text-amber-300'
                              : 'text-[var(--sv-text-muted)] hover:bg-white/10'
                          }`}
                        >
                          <Star className="h-4 w-4" fill={res.isFavorite ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setMoveTarget(res);
                            setMoveDestSubjectId(res.subjectId ?? '');
                            setMoveDestUnit(res.unitNumber ? String(res.unitNumber) : '');
                          }}
                          title="Move resource"
                          className="rounded-lg p-1.5 text-[var(--sv-text-muted)] hover:bg-white/10 hover:text-white"
                        >
                          <FolderInput className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 md:grid-cols-3">
                  {section.items.map((res) => (
                    <div
                      key={res.id}
                      draggable
                      onDragStart={() => setDraggingId(res.id)}
                      className="sv-transition flex flex-col justify-between rounded-2xl border border-[var(--sv-border-glass)] bg-white/5 p-3.5 hover:bg-white/10"
                    >
                      <button
                        type="button"
                        onClick={() => onOpenResource(res)}
                        className="text-left"
                      >
                        {res.thumbnailUrl ? (
                          <img
                            src={res.thumbnailUrl}
                            alt={res.title}
                            className="mb-2.5 h-28 w-full rounded-xl object-cover"
                          />
                        ) : (
                          <div className="mb-2.5 flex h-20 w-full items-center justify-center rounded-xl bg-white/5">
                            <ResourceTypeIcon type={res.resourceType} className="h-7 w-7" />
                          </div>
                        )}
                        <p className="line-clamp-2 text-sm font-medium">{res.title}</p>
                        <p className="mt-1 text-[11px] text-[var(--sv-text-muted)]">
                          {getResourceTypeLabel(res.resourceType)}
                          {res.fileSize ? ` • ${formatFileSize(res.fileSize)}` : ''}
                        </p>
                      </button>

                      <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2">
                        <span className="text-[10px] text-[var(--sv-text-muted)]">
                          {res.unitNumber ? `Unit ${res.unitNumber}` : 'Unassigned'}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => void toggleFavorite(res.id)}
                            className={`rounded p-1 ${
                              res.isFavorite ? 'text-amber-300' : 'text-[var(--sv-text-muted)]'
                            }`}
                          >
                            <Star
                              className="h-3.5 w-3.5"
                              fill={res.isFavorite ? 'currentColor' : 'none'}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setMoveTarget(res);
                              setMoveDestSubjectId(res.subjectId ?? '');
                              setMoveDestUnit(res.unitNumber ? String(res.unitNumber) : '');
                            }}
                            className="rounded p-1 text-[var(--sv-text-muted)] hover:text-white"
                          >
                            <FolderInput className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>

        {/* Secondary Revision / Study Tasks Panel */}
        <aside className="sv-glass sv-backdrop h-fit rounded-2xl p-4">
          <h2 className="text-sm font-semibold">Revision & Tasks</h2>
          <p className="mt-0.5 text-[11px] text-[var(--sv-text-muted)]">
            Track assignments and revision items for {subject.name}
          </p>

          <form onSubmit={handleCreateTask} className="mt-3 space-y-2">
            <input
              type="text"
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              placeholder="Add task or revision topic..."
              className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3 py-2 text-xs focus:outline-none"
              style={{ background: 'var(--sv-input-bg)' }}
            />
            <div className="flex gap-2">
              <input
                type="date"
                value={taskDue}
                onChange={(e) => setTaskDue(e.target.value)}
                className="flex-1 rounded-xl border border-[var(--sv-border-glass)] px-2.5 py-1.5 text-xs focus:outline-none"
                style={{ background: 'var(--sv-input-bg)' }}
              />
              <button
                type="submit"
                className="rounded-xl px-3 py-1.5 text-xs font-semibold text-white"
                style={{ background: 'var(--sv-accent-pill)' }}
              >
                Add
              </button>
            </div>
          </form>

          <div className="mt-4 space-y-2">
            {subjectTasks.length === 0 ? (
              <p className="text-xs text-[var(--sv-text-muted)]">No tasks yet.</p>
            ) : (
              subjectTasks.map((t) => (
                <div
                  key={t.id}
                  className="flex items-start justify-between gap-2 rounded-xl bg-white/5 px-2.5 py-2 text-xs"
                >
                  <button
                    type="button"
                    onClick={() => void toggleTask(t.id)}
                    className="flex min-w-0 flex-1 items-start gap-2 text-left"
                  >
                    {t.completed ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                    ) : (
                      <Circle className="mt-0.5 h-4 w-4 shrink-0 text-[var(--sv-text-muted)]" />
                    )}
                    <div className="min-w-0">
                      <p className={t.completed ? 'line-through text-[var(--sv-text-muted)]' : ''}>
                        {t.title}
                      </p>
                      {t.dueDate && (
                        <p className="text-[10px] text-[var(--sv-text-muted)]">Due {t.dueDate}</p>
                      )}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteTask(t.id)}
                    aria-label="Delete task"
                    className="rounded p-1 text-[var(--sv-text-muted)] hover:text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </aside>
      </div>

      {/* Move Resource Modal */}
      {moveTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-sm">
          <div className="sv-modal-panel sv-backdrop w-full max-w-md rounded-3xl p-6 shadow-2xl">
            <h2 className="text-base font-semibold">Move &ldquo;{moveTarget.title}&rdquo;</h2>
            <form onSubmit={handleMoveSubmit} className="mt-4 space-y-3 text-sm">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                  Destination Subject
                </label>
                <select
                  value={moveDestSubjectId}
                  onChange={(e) => setMoveDestSubjectId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3 py-2.5 text-sm focus:outline-none"
                  style={{ background: 'var(--sv-input-bg)' }}
                >
                  <option value="">Universal Inbox</option>
                  {subjects
                    .filter((s) => !s.isArchived)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                  Unit Number (optional)
                </label>
                <input
                  type="number"
                  min={1}
                  max={50}
                  value={moveDestUnit}
                  onChange={(e) => setMoveDestUnit(e.target.value)}
                  placeholder="Leave blank for unassigned"
                  className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3 py-2 text-sm focus:outline-none"
                  style={{ background: 'var(--sv-input-bg)' }}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMoveTarget(null)}
                  className="rounded-xl border border-[var(--sv-border-glass)] px-4 py-2 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="rounded-xl px-4 py-2 text-xs font-semibold text-white"
                  style={{ background: 'var(--sv-cta-gradient)' }}
                >
                  Move
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
