import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Archive,
  ArchiveRestore,
  ArrowDown,
  ArrowUp,
  Edit3,
  FolderPlus,
  Plus,
  Trash2,
} from 'lucide-react';
import { useToast } from '../../contexts/ToastContext';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { ACCENT_MAP } from '../../styles/themeCatalog';
import { AcademicSetupModal, type AcademicModalMode } from '../academic/AcademicSetupModal';
import { SubjectIcon } from '../common/SubjectIcon';

export function SubjectsManagerPage() {
  const {
    academicYears,
    semesters,
    subjects,
    resources,
    updateAcademicYear,
    updateSemester,
    reorderSubjects,
    deleteSubject,
  } = useWorkspace();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [modalMode, setModalMode] = useState<AcademicModalMode | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  const [editingName, setEditingName] = useState<{
    kind: 'year' | 'semester';
    id: string;
    value: string;
  } | null>(null);

  const countBySubject = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of resources) {
      if (r.subjectId) map.set(r.subjectId, (map.get(r.subjectId) ?? 0) + 1);
    }
    return map;
  }, [resources]);

  const handleRenameSave = async () => {
    if (!editingName || !editingName.value.trim()) return;
    if (editingName.kind === 'year') {
      await updateAcademicYear(editingName.id, { name: editingName.value.trim() });
    } else {
      await updateSemester(editingName.id, { name: editingName.value.trim() });
    }
    showToast({ kind: 'success', title: 'Renamed successfully' });
    setEditingName(null);
  };

  const moveSubject = async (semesterId: string, subjectId: string, direction: -1 | 1) => {
    const list = subjects
      .filter((s) => s.semesterId === semesterId)
      .sort((a, b) => a.displayOrder - b.displayOrder);
    const idx = list.findIndex((s) => s.id === subjectId);
    const targetIdx = idx + direction;
    if (idx === -1 || targetIdx < 0 || targetIdx >= list.length) return;
    const reordered = [...list];
    const [item] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, item);
    await reorderSubjects(reordered.map((s) => s.id));
  };

  const visibleYears = academicYears.filter((y) => showArchived || !y.isArchived);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Academic Structure & Subjects</h1>
          <p className="mt-1 text-sm text-[var(--sv-text-secondary)]">
            Organize academic years, semesters, and subjects. Archiving a semester preserves all
            its resources.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowArchived((v) => !v)}
            className="sv-glass rounded-xl px-3.5 py-2 text-xs font-medium text-[var(--sv-text-secondary)] hover:text-white"
          >
            {showArchived ? 'Hide Archived' : 'Show Archived'}
          </button>
          <button
            type="button"
            onClick={() => setModalMode({ type: 'year' })}
            className="sv-glass flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium hover:bg-white/10"
          >
            <FolderPlus className="h-3.5 w-3.5" />
            <span>Add Year</span>
          </button>
          <button
            type="button"
            onClick={() => setModalMode({ type: 'semester' })}
            className="sv-glass flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-medium hover:bg-white/10"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Semester</span>
          </button>
          <button
            type="button"
            onClick={() => setModalMode({ type: 'subject' })}
            className="flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-white"
            style={{ background: 'var(--sv-cta-gradient)' }}
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Subject</span>
          </button>
        </div>
      </div>

      {visibleYears.length === 0 ? (
        <div className="sv-glass rounded-3xl p-10 text-center">
          <p className="text-sm text-[var(--sv-text-secondary)]">
            No academic years yet. Create your first academic year and semester to begin.
          </p>
          <button
            type="button"
            onClick={() => setModalMode({ type: 'onboarding' })}
            className="mt-4 rounded-xl px-5 py-2.5 text-xs font-semibold text-white"
            style={{ background: 'var(--sv-cta-gradient)' }}
          >
            Quick Setup
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {visibleYears.map((year) => {
            const yearSemesters = semesters
              .filter((s) => s.academicYearId === year.id && (showArchived || !s.isArchived))
              .sort((a, b) => a.displayOrder - b.displayOrder);

            return (
              <section key={year.id} className="sv-glass sv-backdrop rounded-3xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--sv-border-glass)] pb-3">
                  <div className="flex items-center gap-2">
                    {editingName?.kind === 'year' && editingName.id === year.id ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editingName.value}
                          onChange={(e) =>
                            setEditingName({ ...editingName, value: e.target.value })
                          }
                          className="rounded-lg border border-indigo-400 bg-black/30 px-2.5 py-1 text-sm"
                        />
                        <button
                          type="button"
                          onClick={() => void handleRenameSave()}
                          className="rounded-lg bg-indigo-500 px-2.5 py-1 text-xs text-white"
                        >
                          Save
                        </button>
                      </div>
                    ) : (
                      <h2 className="text-lg font-bold">
                        {year.name}
                        {year.isArchived && (
                          <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-[11px] font-normal text-[var(--sv-text-muted)]">
                            Archived
                          </span>
                        )}
                      </h2>
                    )}
                  </div>

                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingName({ kind: 'year', id: year.id, value: year.name })
                      }
                      className="rounded-lg p-1.5 text-[var(--sv-text-muted)] hover:bg-white/10 hover:text-white"
                      title="Rename academic year"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void updateAcademicYear(year.id, { isArchived: !year.isArchived })
                      }
                      className="rounded-lg p-1.5 text-[var(--sv-text-muted)] hover:bg-white/10 hover:text-white"
                      title={year.isArchived ? 'Restore year' : 'Archive year'}
                    >
                      {year.isArchived ? (
                        <ArchiveRestore className="h-3.5 w-3.5" />
                      ) : (
                        <Archive className="h-3.5 w-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setModalMode({ type: 'semester', defaultYearId: year.id })
                      }
                      className="rounded-xl border border-[var(--sv-border-glass)] bg-white/5 px-3 py-1 hover:bg-white/10"
                    >
                      + Semester
                    </button>
                  </div>
                </div>

                {yearSemesters.length === 0 ? (
                  <p className="text-xs text-[var(--sv-text-muted)]">
                    No active semesters in this academic year.
                  </p>
                ) : (
                  <div className="space-y-4">
                    {yearSemesters.map((sem) => {
                      const semSubjects = subjects
                        .filter((s) => s.semesterId === sem.id)
                        .sort((a, b) => a.displayOrder - b.displayOrder);

                      return (
                        <div
                          key={sem.id}
                          className="rounded-2xl border border-[var(--sv-border-glass)] bg-black/15 p-4"
                        >
                          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                            {editingName?.kind === 'semester' && editingName.id === sem.id ? (
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={editingName.value}
                                  onChange={(e) =>
                                    setEditingName({ ...editingName, value: e.target.value })
                                  }
                                  className="rounded-lg border border-indigo-400 bg-black/30 px-2.5 py-1 text-sm"
                                />
                                <button
                                  type="button"
                                  onClick={() => void handleRenameSave()}
                                  className="rounded-lg bg-indigo-500 px-2.5 py-1 text-xs text-white"
                                >
                                  Save
                                </button>
                              </div>
                            ) : (
                              <h3 className="text-sm font-semibold">
                                {sem.name}
                                {sem.isArchived && (
                                  <span className="ml-2 rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-normal text-[var(--sv-text-muted)]">
                                    Archived
                                  </span>
                                )}
                              </h3>
                            )}

                            <div className="flex items-center gap-1.5 text-xs">
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingName({
                                    kind: 'semester',
                                    id: sem.id,
                                    value: sem.name,
                                  })
                                }
                                title="Rename semester"
                                className="rounded-lg p-1.5 text-[var(--sv-text-muted)] hover:bg-white/10 hover:text-white"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void updateSemester(sem.id, { isArchived: !sem.isArchived })
                                }
                                title={sem.isArchived ? 'Restore semester' : 'Archive semester'}
                                className="rounded-lg p-1.5 text-[var(--sv-text-muted)] hover:bg-white/10 hover:text-white"
                              >
                                {sem.isArchived ? (
                                  <ArchiveRestore className="h-3.5 w-3.5" />
                                ) : (
                                  <Archive className="h-3.5 w-3.5" />
                                )}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setModalMode({ type: 'subject', defaultSemesterId: sem.id })
                                }
                                className="rounded-lg bg-white/10 px-2.5 py-1 font-medium hover:bg-white/15"
                              >
                                + Subject
                              </button>
                            </div>
                          </div>

                          {semSubjects.length === 0 ? (
                            <p className="text-xs text-[var(--sv-text-muted)]">
                              No subjects in {sem.name}.
                            </p>
                          ) : (
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                              {semSubjects.map((subj, idx) => {
                                const accent = ACCENT_MAP[subj.color] ?? ACCENT_MAP.blue;
                                const count = countBySubject.get(subj.id) ?? 0;

                                return (
                                  <div
                                    key={subj.id}
                                    className="flex items-center justify-between gap-3 rounded-2xl border border-[var(--sv-border-glass)] bg-white/5 p-3.5"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => navigate(`/subjects/${subj.id}`)}
                                      className="flex min-w-0 flex-1 items-center gap-3 text-left"
                                    >
                                      <div
                                        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl"
                                        style={{ background: accent.softBg, color: accent.hex }}
                                      >
                                        <SubjectIcon icon={subj.icon} className="h-5 w-5" />
                                      </div>
                                      <div className="min-w-0">
                                        <p className="truncate text-sm font-semibold">{subj.name}</p>
                                        <p className="text-xs text-[var(--sv-text-muted)]">
                                          {count} {count === 1 ? 'resource' : 'resources'}
                                        </p>
                                      </div>
                                    </button>

                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        disabled={idx === 0}
                                        onClick={() => void moveSubject(sem.id, subj.id, -1)}
                                        title="Move up"
                                        className="rounded p-1 text-[var(--sv-text-muted)] hover:bg-white/10 disabled:opacity-30"
                                      >
                                        <ArrowUp className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        disabled={idx === semSubjects.length - 1}
                                        onClick={() => void moveSubject(sem.id, subj.id, 1)}
                                        title="Move down"
                                        className="rounded p-1 text-[var(--sv-text-muted)] hover:bg-white/10 disabled:opacity-30"
                                      >
                                        <ArrowDown className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setModalMode({ type: 'subject', editing: subj })
                                        }
                                        title="Edit subject"
                                        className="rounded p-1 text-[var(--sv-text-muted)] hover:bg-white/10"
                                      >
                                        <Edit3 className="h-3.5 w-3.5" />
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          if (
                                            window.confirm(
                                              `Delete "${subj.name}"? Its resources will move safely to the Universal Inbox.`,
                                            )
                                          ) {
                                            void deleteSubject(subj.id);
                                          }
                                        }}
                                        title="Delete subject"
                                        className="rounded p-1 text-[var(--sv-text-muted)] hover:text-rose-300"
                                      >
                                        <Trash2 className="h-3.5 w-3.5" />
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      {modalMode && <AcademicSetupModal mode={modalMode} onClose={() => setModalMode(null)} />}
    </div>
  );
}
