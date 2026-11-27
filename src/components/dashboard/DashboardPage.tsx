import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  ChevronDown,
  Clock,
  FileText,
  FolderPlus,
  Inbox,
  Plus,
  Rocket,
  Sparkles,
  Star,
  Tag,
  Trophy,
  Zap,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { ACCENT_MAP, ACCENT_VARIANTS, COSMIC_THEMES, STUDY_QUOTES } from '../../styles/themeCatalog';
import { getResourceTypeLabel } from '../../services/resourceClassifier';
import type { AccentVariant, Resource } from '../../types/models';
import { AcademicSetupModal, type AcademicModalMode } from '../academic/AcademicSetupModal';
import { ResourceTypeIcon, SubjectIcon } from '../common/SubjectIcon';

interface DashboardPageProps {
  onOpenQuickSave: () => void;
  onOpenResource: (resource: Resource) => void;
}

const SUBJECT_WASH_MAP: Record<AccentVariant, string> = {
  violet: 'rgba(139, 92, 246, var(--sv-card-tint-alpha, 0.2))',
  blue: 'rgba(59, 130, 246, var(--sv-card-tint-alpha, 0.2))',
  pink: 'rgba(236, 72, 153, var(--sv-card-tint-alpha, 0.2))',
  cyan: 'rgba(6, 182, 212, var(--sv-card-tint-alpha, 0.2))',
  emerald: 'rgba(16, 185, 129, var(--sv-card-tint-alpha, 0.2))',
  amber: 'rgba(245, 158, 11, var(--sv-card-tint-alpha, 0.2))',
};

export function DashboardPage({ onOpenQuickSave, onOpenResource }: DashboardPageProps) {
  const { user } = useAuth();
  const { theme, setTheme, accentVariant, setAccentVariant, showMotivationCard, showQuoteStrip } =
    useTheme();
  const {
    academicYears,
    semesters,
    subjects,
    resources,
    tasks,
    activeAcademicYearId,
    activeSemesterId,
    setActiveSemesterId,
    loadingWorkspace,
    seedMockupData,
  } = useWorkspace();

  const navigate = useNavigate();
  const [setupMode, setSetupMode] = useState<AcademicModalMode | null>(null);
  const [semMenuOpen, setSemMenuOpen] = useState(false);

  const firstName = (user?.displayName || 'Student').split(/\s+/)[0];
  const activeYear = academicYears.find((y) => y.id === activeAcademicYearId) ?? null;
  const activeSem = semesters.find((s) => s.id === activeSemesterId) ?? null;

  const activeSemestersList = useMemo(
    () => semesters.filter((s) => !s.isArchived),
    [semesters],
  );

  const semesterSubjects = useMemo(
    () =>
      subjects
        .filter((s) => !s.isArchived && (!activeSemesterId || s.semesterId === activeSemesterId))
        .sort((a, b) => a.displayOrder - b.displayOrder),
    [activeSemesterId, subjects],
  );

  const resourceCountBySubject = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of resources) {
      if (r.subjectId) {
        map.set(r.subjectId, (map.get(r.subjectId) ?? 0) + 1);
      }
    }
    return map;
  }, [resources]);

  const subjectNameMap = useMemo(
    () => new Map(subjects.map((s) => [s.id, s.name])),
    [subjects],
  );

  const recentlyAdded = useMemo(() => resources.slice(0, 5), [resources]);
  const recentlyViewed = useMemo(
    () =>
      resources
        .filter((r) => r.lastViewedAt !== null)
        .sort((a, b) => (b.lastViewedAt ?? 0) - (a.lastViewedAt ?? 0))
        .slice(0, 5),
    [resources],
  );
  const favorites = useMemo(
    () => resources.filter((r) => r.isFavorite).slice(0, 5),
    [resources],
  );
  const inboxResources = useMemo(
    () => resources.filter((r) => r.subjectId === null),
    [resources],
  );

  const semesterTasks = useMemo(
    () => tasks.filter((t) => !activeSemesterId || t.semesterId === activeSemesterId),
    [activeSemesterId, tasks],
  );
  const completedTaskCount = semesterTasks.filter((t) => t.completed).length;

  const quoteIndex = Math.floor(Date.now() / (1000 * 60 * 60 * 24)) % STUDY_QUOTES.length;

  if (loadingWorkspace) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-16 rounded-3xl bg-white/5" />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-44 rounded-3xl bg-white/5" />
          ))}
        </div>
      </div>
    );
  }

  const needsOnboarding = academicYears.length === 0 || semesters.length === 0;

  return (
    <div className="space-y-6">
      {/* Greeting & Glass Pill Semester Selector */}
      <section className="flex flex-wrap items-center justify-between gap-4 pt-1">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Welcome back, {firstName}!
            </h1>
            {activeYear && (
              <span className="sv-glass sv-backdrop hidden rounded-full px-3 py-0.5 text-xs font-medium text-[var(--sv-text-secondary)] sm:inline-block">
                {activeYear.name}
              </span>
            )}
          </div>
          <p className="mt-1 flex items-center gap-1.5 text-sm text-[var(--sv-text-secondary)]">
            <span>Dream. Study. Achieve.</span>
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
          </p>
        </div>

        {/* Glass Pill Semester Selector */}
        <div className="relative">
          <button
            type="button"
            onClick={() => setSemMenuOpen((v) => !v)}
            className="sv-glass sv-backdrop sv-transition flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold hover:border-[var(--sv-border-strong)]"
          >
            <span>{activeSem ? activeSem.name : 'Select Semester'}</span>
            <ChevronDown className="h-4 w-4 text-[var(--sv-text-muted)]" />
          </button>

          {semMenuOpen && (
            <div className="sv-modal-panel sv-backdrop absolute right-0 top-12 z-40 w-60 rounded-2xl p-2 text-sm shadow-2xl">
              {activeSemestersList.length === 0 ? (
                <p className="px-3 py-2 text-xs text-[var(--sv-text-muted)]">
                  No semesters created yet.
                </p>
              ) : (
                <div className="max-h-60 space-y-1 overflow-y-auto">
                  {activeSemestersList.map((sem) => {
                    const yr = academicYears.find((y) => y.id === sem.academicYearId);
                    const isActive = sem.id === activeSemesterId;
                    return (
                      <button
                        key={sem.id}
                        type="button"
                        onClick={() => {
                          setActiveSemesterId(sem.id);
                          setSemMenuOpen(false);
                        }}
                        className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs ${
                          isActive
                            ? 'bg-indigo-500/25 font-semibold text-white'
                            : 'text-[var(--sv-text-secondary)] hover:bg-white/10'
                        }`}
                      >
                        <span>{sem.name}</span>
                        {yr && (
                          <span className="text-[10px] text-[var(--sv-text-muted)]">
                            {yr.name}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="mt-2 border-t border-[var(--sv-border-glass)] pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setSemMenuOpen(false);
                    setSetupMode(
                      academicYears.length === 0 ? { type: 'onboarding' } : { type: 'semester' },
                    );
                  }}
                  className="flex w-full items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-medium text-indigo-300 hover:bg-white/10"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Semester</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Onboarding Empty State */}
      {needsOnboarding ? (
        <section className="sv-glass sv-backdrop rounded-3xl p-7 md:p-9">
          <div className="flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-xl">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-medium text-indigo-200">
                <FolderPlus className="h-3.5 w-3.5" />
                <span>Get Started</span>
              </span>
              <h2 className="mt-3 text-xl font-bold">
                Create your first academic year and semester
              </h2>
              <p className="mt-1.5 text-sm text-[var(--sv-text-secondary)]">
                Set up your current semester and subjects (or save resources straight to your
                Universal Inbox and organize them later).
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => setSetupMode({ type: 'onboarding' })}
                className="sv-transition flex items-center gap-2 rounded-2xl px-5 py-3 text-sm font-semibold text-white shadow-lg hover:brightness-110"
                style={{ background: 'var(--sv-cta-gradient)' }}
              >
                <Plus className="h-4 w-4" />
                <span>Set Up Academic Structure</span>
              </button>
              <button
                type="button"
                onClick={() => void seedMockupData()}
                className="sv-glass sv-transition flex items-center gap-2 rounded-2xl border-indigo-400/40 bg-indigo-500/20 px-4 py-3 text-sm font-semibold text-indigo-100 hover:bg-indigo-500/30 hover:border-indigo-400"
              >
                <Sparkles className="h-4 w-4 text-amber-300" />
                <span>Load Cosmic Demo (Sem 3)</span>
              </button>
              <button
                type="button"
                onClick={onOpenQuickSave}
                className="sv-glass sv-transition flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-medium hover:bg-white/10"
              >
                <Zap className="h-4 w-4 text-amber-300" />
                <span>Quick Save to Inbox</span>
              </button>
            </div>
          </div>
        </section>
      ) : (
        /* Subject Cards Grid */
        <section aria-label="Subjects">
          <div className="mb-3.5 flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-[var(--sv-text-muted)]">
              {activeSem ? `${activeSem.name} Subjects` : 'Subjects'}
            </h2>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() =>
                  setSetupMode({ type: 'subject', defaultSemesterId: activeSemesterId ?? undefined })
                }
                className="sv-glass sv-backdrop sv-transition inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium hover:border-[var(--sv-border-strong)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Subject</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/subjects')}
                className="text-xs font-medium text-indigo-300 hover:underline"
              >
                Manage all
              </button>
            </div>
          </div>

          {semesterSubjects.length === 0 ? (
            <div className="sv-glass sv-backdrop rounded-3xl p-7 text-center">
              <p className="text-sm text-[var(--sv-text-secondary)]">
                No subjects in {activeSem?.name || 'this semester'} yet.
              </p>
              <button
                type="button"
                onClick={() =>
                  setSetupMode({ type: 'subject', defaultSemesterId: activeSemesterId ?? undefined })
                }
                className="mt-3 inline-flex items-center gap-1.5 rounded-2xl px-4 py-2 text-xs font-semibold text-white"
                style={{ background: 'var(--sv-cta-gradient)' }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Create First Subject</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {semesterSubjects.map((subject) => {
                const count = resourceCountBySubject.get(subject.id) ?? 0;
                const accent = ACCENT_MAP[subject.color] ?? ACCENT_MAP.blue;

                return (
                  <button
                    key={subject.id}
                    type="button"
                    onClick={() => navigate(`/subjects/${subject.id}`)}
                    style={
                      {
                        '--subject-border': accent.border,
                        '--subject-glow': accent.glow,
                        '--subject-wash': SUBJECT_WASH_MAP[subject.color] ?? SUBJECT_WASH_MAP.blue,
                        boxShadow: `0 14px 34px -6px ${accent.glow}, inset 0 1px 0 rgba(255, 255, 255, 0.35)`,
                        border: `1.5px solid ${accent.border}`,
                      } as React.CSSProperties
                    }
                    className="sv-subject-card sv-backdrop sv-transition group flex flex-col items-center justify-center rounded-3xl px-5 py-7 text-center hover:-translate-y-1 hover:brightness-105"
                  >
                    <div
                      className="flex h-16 w-16 items-center justify-center rounded-2xl shadow-md transition-transform duration-200 group-hover:scale-110"
                      style={{
                        background: accent.softBg,
                        color: accent.hex,
                        boxShadow: `0 8px 24px -4px ${accent.glow}`,
                      }}
                    >
                      <SubjectIcon icon={subject.icon} className="h-9 w-9" />
                    </div>
                    <h3 className="mt-4 text-xl font-extrabold tracking-tight text-white drop-shadow-sm">
                      {subject.name}
                    </h3>
                    <p className="mt-1 text-xs font-semibold text-white/70">
                      {count} {count === 1 ? 'resource' : 'resources'}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </section>
      )}

      {/* Quick Access Strip + Prominent Quick Save CTA Card */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="sv-glass sv-backdrop rounded-3xl p-4 sm:p-5 lg:col-span-8">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-widest text-[var(--sv-text-muted)]">
            Quick Access
          </h2>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { label: 'Notes', icon: FileText, to: '/search?type=note', tint: 'text-emerald-300' },
              { label: 'Favorites', icon: Star, to: '/search?favorites=1', tint: 'text-amber-300' },
              { label: 'Recent', icon: Clock, to: '/search?sort=recent', tint: 'text-sky-300' },
              { label: 'Tags', icon: Tag, to: '/search?showTags=1', tint: 'text-violet-300' },
            ].map((tile) => {
              const Icon = tile.icon;
              return (
                <button
                  key={tile.label}
                  type="button"
                  onClick={() => navigate(tile.to)}
                  className="sv-transition flex flex-col items-center justify-center gap-2 rounded-2xl border border-white/15 bg-white/[0.06] py-3.5 text-xs font-medium text-[var(--sv-text-secondary)] hover:-translate-y-0.5 hover:bg-white/15 hover:text-white"
                >
                  <Icon className={`h-4 w-4 ${tile.tint}`} />
                  <span>{tile.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          onClick={onOpenQuickSave}
          className="sv-transition group flex flex-col items-center justify-center rounded-3xl p-6 text-center text-white shadow-xl ring-1 ring-white/25 hover:-translate-y-0.5 hover:brightness-110 active:scale-[0.99] lg:col-span-4"
          style={{ background: 'var(--sv-cta-gradient)' }}
        >
          <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 shadow-inner">
            <Zap className="h-5 w-5" />
          </div>
          <span className="mt-2.5 font-display text-lg font-bold tracking-tight">Quick Save</span>
          <span className="mt-0.5 text-xs text-indigo-100/90">Save anything!</span>
        </button>
      </section>

      {/* Activity & Organization Sections */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {/* Universal Inbox Summary */}
        <div className="sv-list-panel sv-backdrop rounded-3xl p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Inbox className="h-4 w-4 text-rose-300" />
              <h2 className="text-sm font-semibold">Universal Inbox</h2>
              <span className="rounded-full bg-white/10 px-2 py-0.5 text-xs text-[var(--sv-text-secondary)]">
                {inboxResources.length}
              </span>
            </div>
            <button
              type="button"
              onClick={() => navigate('/inbox')}
              className="text-xs font-medium text-indigo-300 hover:underline"
            >
              Organize
            </button>
          </div>

          {inboxResources.length === 0 ? (
            <p className="mt-4 text-xs text-[var(--sv-text-muted)]">
              Your Inbox is clear. Unassigned Quick Saves appear here until you sort them into a
              subject.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {inboxResources.slice(0, 4).map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onOpenResource(r)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white/5 px-3.5 py-2.5 text-left text-xs hover:bg-white/10"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ResourceTypeIcon type={r.resourceType} />
                    <span className="truncate font-medium">{r.title}</span>
                  </div>
                  <span className="shrink-0 text-[11px] text-[var(--sv-text-muted)]">
                    {getResourceTypeLabel(r.resourceType)}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Recently Added */}
        <div className="sv-list-panel sv-backdrop rounded-3xl p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-sky-300" />
              <h2 className="text-sm font-semibold">Recently Added</h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/search')}
              className="text-xs font-medium text-indigo-300 hover:underline"
            >
              View all
            </button>
          </div>

          {recentlyAdded.length === 0 ? (
            <p className="mt-4 text-xs text-[var(--sv-text-muted)]">
              No resources saved yet. Use Quick Save to capture your first PDF, photo, link, or
              note.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {recentlyAdded.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onOpenResource(r)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white/5 px-3.5 py-2.5 text-left text-xs hover:bg-white/10"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ResourceTypeIcon type={r.resourceType} />
                    <span className="truncate font-medium">{r.title}</span>
                  </div>
                  <span className="shrink-0 text-[11px] text-[var(--sv-text-muted)]">
                    {r.subjectId ? subjectNameMap.get(r.subjectId) ?? 'Subject' : 'Inbox'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Recently Viewed */}
        <div className="sv-list-panel sv-backdrop rounded-3xl p-5">
          <h2 className="text-sm font-semibold">Recently Viewed</h2>
          {recentlyViewed.length === 0 ? (
            <p className="mt-3 text-xs text-[var(--sv-text-muted)]">
              Resources you open will appear here for fast revision.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {recentlyViewed.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onOpenResource(r)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white/5 px-3.5 py-2.5 text-left text-xs hover:bg-white/10"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ResourceTypeIcon type={r.resourceType} />
                    <span className="truncate font-medium">{r.title}</span>
                  </div>
                  <span className="shrink-0 text-[11px] text-[var(--sv-text-muted)]">
                    {r.subjectId ? subjectNameMap.get(r.subjectId) ?? 'Subject' : 'Inbox'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Favorites */}
        <div className="sv-list-panel sv-backdrop rounded-3xl p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Star className="h-4 w-4 text-amber-300" />
              <h2 className="text-sm font-semibold">Favorites</h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/search?favorites=1')}
              className="text-xs font-medium text-indigo-300 hover:underline"
            >
              See all
            </button>
          </div>
          {favorites.length === 0 ? (
            <p className="mt-3 text-xs text-[var(--sv-text-muted)]">
              Star important lecture notes, question banks, or references to pin them here.
            </p>
          ) : (
            <div className="mt-3 space-y-2">
              {favorites.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => onOpenResource(r)}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl bg-white/5 px-3.5 py-2.5 text-left text-xs hover:bg-white/10"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <ResourceTypeIcon type={r.resourceType} />
                    <span className="truncate font-medium">{r.title}</span>
                  </div>
                  <span className="shrink-0 text-[11px] text-[var(--sv-text-muted)]">
                    {r.subjectId ? subjectNameMap.get(r.subjectId) ?? 'Subject' : 'Inbox'}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Optional Real-Data Study Momentum & Study Quote Strip */}
      {(showMotivationCard || showQuoteStrip) && (
        <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {showMotivationCard && (
            <div className="sv-glass sv-backdrop flex items-center justify-between gap-4 rounded-3xl p-5">
              <div className="flex items-center gap-3.5">
                <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-amber-500/20 text-amber-300">
                  <Trophy className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-semibold">
                    {semesterTasks.length > 0
                      ? `${completedTaskCount} of ${semesterTasks.length} revision tasks complete`
                      : `${resources.length} saved study resource${resources.length === 1 ? '' : 's'}`}
                  </p>
                  <p className="text-xs text-[var(--sv-text-secondary)]">
                    {resources.length > 0 || completedTaskCount > 0
                      ? "Keep going! You're doing great this semester."
                      : 'Add subjects and save materials to track real semester progress.'}
                  </p>
                </div>
              </div>
              <div className="flex items-end gap-1.5" aria-hidden="true">
                {[30, 50, 70, 90].map((h, i) => {
                  const active =
                    semesterTasks.length > 0
                      ? (completedTaskCount / semesterTasks.length) * 100 >= h - 20
                      : resources.length > i;
                  return (
                    <span
                      key={h}
                      className={`w-2 rounded-full ${active ? 'bg-indigo-400' : 'bg-white/15'}`}
                      style={{ height: `${h * 0.3}px` }}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {showQuoteStrip && (
            <div className="sv-glass sv-backdrop flex items-center gap-3.5 rounded-3xl p-5">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-500/20 text-indigo-300">
                <Rocket className="h-5 w-5" />
              </div>
              <p className="text-sm italic text-[var(--sv-text-secondary)]">
                &ldquo;{STUDY_QUOTES[quoteIndex]}&rdquo;
              </p>
            </div>
          )}
        </section>
      )}

      {/* Cosmic Glass Themes Showcase & Switcher Strip (Matching Mockup) */}
      <section className="sv-glass sv-backdrop rounded-3xl p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-indigo-300">
              <Sparkles className="h-4 w-4 text-amber-300" />
              <span>Cosmic Glass Themes</span>
            </div>
            <p className="text-xs text-[var(--sv-text-muted)]">
              Click any theme to preview live with atmospheric backdrop
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            {COSMIC_THEMES.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTheme(item.id)}
                className={`sv-transition rounded-2xl px-3 py-1.5 text-xs font-medium ${
                  item.id === theme
                    ? 'bg-white/20 font-semibold text-white shadow-md ring-1 ring-white/50'
                    : 'bg-white/5 text-[var(--sv-text-secondary)] hover:bg-white/10 hover:text-white'
                }`}
              >
                {item.name}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 border-t border-white/10 pt-3 lg:border-t-0 lg:border-l lg:pl-4 lg:pt-0">
            <span className="text-[11px] font-medium text-[var(--sv-text-muted)] hidden sm:inline">Accent:</span>
            {ACCENT_VARIANTS.map((c) => (
              <button
                key={c.id}
                type="button"
                title={c.label}
                onClick={() => setAccentVariant(c.id)}
                className={`h-5 w-5 rounded-full transition-transform hover:scale-125 ${
                  accentVariant === c.id
                    ? 'ring-2 ring-white ring-offset-2 ring-offset-[#080d22] scale-110'
                    : 'opacity-70 hover:opacity-100'
                }`}
                style={{ background: c.hex, boxShadow: `0 0 10px ${c.glow}` }}
              />
            ))}
          </div>
        </div>
      </section>

      {setupMode && <AcademicSetupModal mode={setupMode} onClose={() => setSetupMode(null)} />}
    </div>
  );
}
