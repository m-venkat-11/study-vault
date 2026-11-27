import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { useToast } from '../../contexts/ToastContext';
import { ACCENT_VARIANTS } from '../../styles/themeCatalog';
import type { AccentVariant, Subject, SubjectIconId } from '../../types/models';
import { SUBJECT_ICON_OPTIONS, SubjectIcon } from '../common/SubjectIcon';

export type AcademicModalMode =
  | { type: 'year' }
  | { type: 'semester'; defaultYearId?: string }
  | { type: 'subject'; defaultSemesterId?: string; editing?: Subject }
  | { type: 'onboarding' };

interface AcademicSetupModalProps {
  mode: AcademicModalMode;
  onClose: () => void;
}

export function AcademicSetupModal({ mode, onClose }: AcademicSetupModalProps) {
  const {
    academicYears,
    semesters,
    activeAcademicYearId,
    activeSemesterId,
    createAcademicYear,
    createSemester,
    createSubject,
    updateSubject,
  } = useWorkspace();
  const { showToast } = useToast();

  const currentYearNum = new Date().getFullYear();

  const [yearName, setYearName] = useState(`${currentYearNum}–${currentYearNum + 1}`);
  const [startYear, setStartYear] = useState(currentYearNum);
  const [endYear, setEndYear] = useState(currentYearNum + 1);

  const [selectedYearId, setSelectedYearId] = useState(
    (mode.type === 'semester' ? mode.defaultYearId : undefined) ||
      activeAcademicYearId ||
      academicYears[0]?.id ||
      '',
  );
  const [semName, setSemName] = useState('Semester 1');
  const [semNumber, setSemNumber] = useState(1);

  const [selectedSemId, setSelectedSemId] = useState(
    (mode.type === 'subject' ? mode.editing?.semesterId || mode.defaultSemesterId : undefined) ||
      activeSemesterId ||
      semesters[0]?.id ||
      '',
  );
  const [subjectName, setSubjectName] = useState(
    mode.type === 'subject' && mode.editing ? mode.editing.name : '',
  );
  const [subjectDesc, setSubjectDesc] = useState(
    mode.type === 'subject' && mode.editing ? mode.editing.description : '',
  );
  const [subjectIcon, setSubjectIcon] = useState<SubjectIconId>(
    mode.type === 'subject' && mode.editing ? mode.editing.icon : 'code',
  );
  const [subjectColor, setSubjectColor] = useState<AccentVariant>(
    mode.type === 'subject' && mode.editing ? mode.editing.color : 'blue',
  );
  const [firstSubjectsText, setFirstSubjectsText] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!selectedYearId && academicYears[0]?.id) {
      setSelectedYearId(academicYears[0].id);
    }
  }, [academicYears, selectedYearId]);

  useEffect(() => {
    if (!selectedSemId && semesters[0]?.id) {
      setSelectedSemId(semesters[0].id);
    }
  }, [selectedSemId, semesters]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      if (mode.type === 'onboarding') {
        const year = await createAcademicYear({
          name: yearName,
          startYear,
          endYear,
        });
        const sem = await createSemester({
          academicYearId: year.id,
          name: semName,
          semesterNumber: semNumber,
        });
        const names = firstSubjectsText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        const palette: AccentVariant[] = ['blue', 'violet', 'emerald', 'amber', 'cyan', 'pink'];
        const icons: SubjectIconId[] = ['code', 'database', 'sigma', 'network', 'book', 'cpu'];
        for (let i = 0; i < names.length; i++) {
          await createSubject({
            name: names[i],
            icon: icons[i % icons.length],
            color: palette[i % palette.length],
            semesterId: sem.id,
            academicYearId: year.id,
          });
        }
        showToast({
          kind: 'success',
          title: 'Academic workspace initialized',
          description: `Created ${year.name} → ${sem.name}${names.length ? ` with ${names.length} subject(s)` : ''}.`,
        });
      } else if (mode.type === 'year') {
        await createAcademicYear({ name: yearName, startYear, endYear });
        showToast({ kind: 'success', title: 'Academic year created' });
      } else if (mode.type === 'semester') {
        if (!selectedYearId) throw new Error('Please create an academic year first.');
        await createSemester({
          academicYearId: selectedYearId,
          name: semName,
          semesterNumber: semNumber,
        });
        showToast({ kind: 'success', title: 'Semester created' });
      } else if (mode.type === 'subject') {
        if (mode.editing) {
          await updateSubject(mode.editing.id, {
            name: subjectName,
            description: subjectDesc,
            icon: subjectIcon,
            color: subjectColor,
            semesterId: selectedSemId,
          });
          showToast({ kind: 'success', title: 'Subject updated' });
        } else {
          const sem = semesters.find((s) => s.id === selectedSemId);
          if (!sem) throw new Error('Please select or create a semester first.');
          await createSubject({
            name: subjectName,
            description: subjectDesc,
            icon: subjectIcon,
            color: subjectColor,
            semesterId: sem.id,
            academicYearId: sem.academicYearId,
          });
          showToast({ kind: 'success', title: 'Subject created' });
        }
      }
      onClose();
    } catch (err) {
      showToast({
        kind: 'error',
        title: 'Could not save',
        description: err instanceof Error ? err.message : 'Please check your input.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  const title =
    mode.type === 'onboarding'
      ? 'Set Up Academic Structure'
      : mode.type === 'year'
        ? 'Add Academic Year'
        : mode.type === 'semester'
          ? 'Add Semester'
          : mode.editing
            ? 'Edit Subject'
            : 'Add Subject';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm">
      <div className="sv-modal-panel sv-backdrop w-full max-w-lg rounded-3xl p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-xl p-1.5 text-[var(--sv-text-muted)] hover:bg-white/10"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4 text-sm">
          {(mode.type === 'year' || mode.type === 'onboarding') && (
            <div className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                  Academic Year Name
                </label>
                <input
                  type="text"
                  required
                  value={yearName}
                  onChange={(e) => setYearName(e.target.value)}
                  placeholder="e.g., 2026–2027"
                  className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3.5 py-2.5 text-sm focus:border-[var(--sv-border-strong)] focus:outline-none"
                  style={{ background: 'var(--sv-input-bg)' }}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                    Start Year
                  </label>
                  <input
                    type="number"
                    required
                    value={startYear}
                    onChange={(e) => setStartYear(Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3.5 py-2 text-sm focus:outline-none"
                    style={{ background: 'var(--sv-input-bg)' }}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                    End Year
                  </label>
                  <input
                    type="number"
                    required
                    value={endYear}
                    onChange={(e) => setEndYear(Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3.5 py-2 text-sm focus:outline-none"
                    style={{ background: 'var(--sv-input-bg)' }}
                  />
                </div>
              </div>
            </div>
          )}

          {(mode.type === 'semester' || mode.type === 'onboarding') && (
            <div className="space-y-3">
              {mode.type === 'semester' && (
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                    Academic Year
                  </label>
                  <select
                    value={selectedYearId}
                    onChange={(e) => setSelectedYearId(e.target.value)}
                    className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3.5 py-2.5 text-sm focus:outline-none"
                    style={{ background: 'var(--sv-input-bg)' }}
                  >
                    {academicYears.map((y) => (
                      <option key={y.id} value={y.id}>
                        {y.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                    Semester Name
                  </label>
                  <input
                    type="text"
                    required
                    value={semName}
                    onChange={(e) => setSemName(e.target.value)}
                    placeholder="e.g., Sem 3 or Semester 3"
                    className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3.5 py-2.5 text-sm focus:outline-none"
                    style={{ background: 'var(--sv-input-bg)' }}
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                    Number
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={20}
                    required
                    value={semNumber}
                    onChange={(e) => setSemNumber(Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3.5 py-2.5 text-sm focus:outline-none"
                    style={{ background: 'var(--sv-input-bg)' }}
                  />
                </div>
              </div>
            </div>
          )}

          {mode.type === 'onboarding' && (
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                Initial Subjects (optional, comma-separated)
              </label>
              <input
                type="text"
                value={firstSubjectsText}
                onChange={(e) => setFirstSubjectsText(e.target.value)}
                placeholder="e.g., Java, DBMS, Mathematics, DSA"
                className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3.5 py-2.5 text-sm focus:outline-none"
                style={{ background: 'var(--sv-input-bg)' }}
              />
            </div>
          )}

          {mode.type === 'subject' && (
            <div className="space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                  Semester
                </label>
                <select
                  required
                  value={selectedSemId}
                  onChange={(e) => setSelectedSemId(e.target.value)}
                  className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3.5 py-2.5 text-sm focus:outline-none"
                  style={{ background: 'var(--sv-input-bg)' }}
                >
                  {semesters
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
                  Subject Name
                </label>
                <input
                  type="text"
                  required
                  value={subjectName}
                  onChange={(e) => setSubjectName(e.target.value)}
                  placeholder="e.g., Java, DBMS, Operating Systems"
                  className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3.5 py-2.5 text-sm focus:outline-none"
                  style={{ background: 'var(--sv-input-bg)' }}
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-[var(--sv-text-secondary)]">
                  Description (optional)
                </label>
                <input
                  type="text"
                  value={subjectDesc}
                  onChange={(e) => setSubjectDesc(e.target.value)}
                  placeholder="Course code, professor, or syllabus note"
                  className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3.5 py-2 text-sm focus:outline-none"
                  style={{ background: 'var(--sv-input-bg)' }}
                />
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-medium text-[var(--sv-text-secondary)]">
                  Subject Icon
                </span>
                <div className="grid grid-cols-5 gap-2">
                  {SUBJECT_ICON_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      title={opt.label}
                      onClick={() => setSubjectIcon(opt.id)}
                      className={`flex items-center justify-center rounded-xl border py-2.5 ${
                        subjectIcon === opt.id
                          ? 'border-indigo-400 bg-indigo-500/25 text-white'
                          : 'border-[var(--sv-border-glass)] bg-white/5 text-[var(--sv-text-secondary)] hover:bg-white/10'
                      }`}
                    >
                      <SubjectIcon icon={opt.id} className="h-4 w-4" />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="mb-1.5 block text-xs font-medium text-[var(--sv-text-secondary)]">
                  Color Variant
                </span>
                <div className="flex flex-wrap gap-2.5">
                  {ACCENT_VARIANTS.map((v) => (
                    <button
                      key={v.id}
                      type="button"
                      onClick={() => setSubjectColor(v.id)}
                      title={v.label}
                      className={`flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs ${
                        subjectColor === v.id
                          ? 'border-white/70 bg-white/15 font-medium text-white'
                          : 'border-[var(--sv-border-glass)] bg-white/5 text-[var(--sv-text-secondary)]'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: v.hex }}
                      />
                      <span>{v.label}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--sv-border-glass)] px-4 py-2 text-xs font-medium text-[var(--sv-text-secondary)] hover:bg-white/10"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl px-5 py-2 text-xs font-semibold text-white shadow-md hover:brightness-110 disabled:opacity-60"
              style={{ background: 'var(--sv-cta-gradient)' }}
            >
              {submitting ? 'Saving...' : 'Save'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
