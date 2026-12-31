import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  ArrowUpDown,
  Calendar,
  ChevronDown,
  ChevronRight,
  Filter,
  Pin,
  Search,
  Star,
  X,
} from 'lucide-react';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { getResourceTypeLabel } from '../../services/resourceClassifier';
import {
  compareResources,
  formatAddedMetaLabel,
  formatDateGroupLabel,
  formatLocalDateKey,
  type DateSortDirection,
  type ResourceSortMode,
} from '../../services/resourcePresentation';
import { getSearchSuggestions, localSearchProvider, type SearchResultItem } from '../../services/searchService';
import type { Resource, ResourceType } from '../../types/models';
import { ResourceTypeIcon } from '../common/SubjectIcon';

interface GlobalSearchPageProps {
  onOpenResource: (resource: Resource) => void;
}

type SearchSortMode = 'relevance' | ResourceSortMode;

export function GlobalSearchPage({ onOpenResource }: GlobalSearchPageProps) {
  const [searchParams, setSearchParams] = useSearchParams();
  const { academicYears, semesters, subjects, resources, tags, togglePin } = useWorkspace();

  const [query, setQuery] = useState(searchParams.get('q') ?? '');
  const [yearId, setYearId] = useState<string>('');
  const [semesterId, setSemesterId] = useState<string>('');
  const [subjectId, setSubjectId] = useState<string>('');
  const [resourceType, setResourceType] = useState<ResourceType | 'all'>(
    (searchParams.get('type') as ResourceType) || 'all',
  );
  const [selectedTag, setSelectedTag] = useState<string>('');
  const [favoritesOnly, setFavoritesOnly] = useState(searchParams.get('favorites') === '1');
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [sortMode, setSortMode] = useState<SearchSortMode>(() =>
    searchParams.get('sort') === 'recent' ? 'last-added' : 'relevance',
  );
  const [dateDirection, setDateDirection] = useState<DateSortDirection>('desc');
  const [collapsedDates, setCollapsedDates] = useState<Record<string, boolean>>({});

  useEffect(() => {
    const paramQ = searchParams.get('q');
    if (paramQ !== null && paramQ !== query) {
      setQuery(paramQ);
    }
    const paramType = searchParams.get('type');
    if (paramType) setResourceType(paramType as ResourceType);
    if (searchParams.get('favorites') === '1') setFavoritesOnly(true);
    if (searchParams.get('sort') === 'recent') setSortMode('last-added');
  }, [searchParams]);

  const rawResults = useMemo(
    () =>
      localSearchProvider.search(
        {
          query,
          academicYearId: yearId || null,
          semesterId: semesterId || null,
          subjectId: subjectId || null,
          resourceType,
          tag: selectedTag || null,
          favoritesOnly,
          dateFrom: dateFrom || null,
          dateTo: dateTo || null,
        },
        { resources, subjects, semesters, academicYears },
      ),
    [
      academicYears,
      dateFrom,
      dateTo,
      favoritesOnly,
      query,
      resourceType,
      resources,
      selectedTag,
      semesterId,
      subjectId,
      subjects,
      semesters,
    ],
  );

  const filteredResults = useMemo(() => {
    const list = pinnedOnly ? rawResults.filter((item) => Boolean(item.resource.isPinned)) : rawResults;
    if (sortMode === 'relevance') {
      // Keep relevance sort when user entered a search query, but float pinned items gently when browsing
      if (query.trim()) return list;
      return [...list].sort((a, b) => {
        const pinDiff = Number(Boolean(b.resource.isPinned)) - Number(Boolean(a.resource.isPinned));
        if (pinDiff !== 0) return pinDiff;
        return b.resource.createdAt - a.resource.createdAt;
      });
    }
    return [...list].sort((a, b) => {
      const pinDiff = Number(Boolean(b.resource.isPinned)) - Number(Boolean(a.resource.isPinned));
      if (pinDiff !== 0) return pinDiff;
      return compareResources(a.resource, b.resource, sortMode, dateDirection);
    });
  }, [rawResults, pinnedOnly, sortMode, query, dateDirection]);

  const pinnedResults = useMemo(
    () => filteredResults.filter((item) => Boolean(item.resource.isPinned)),
    [filteredResults],
  );

  const dateGroupedResults = useMemo(() => {
    if (sortMode !== 'date-wise') return [];
    const source = pinnedOnly
      ? filteredResults
      : filteredResults.filter((item) => !item.resource.isPinned);
    const map = new Map<string, SearchResultItem[]>();
    for (const item of source) {
      const key = formatLocalDateKey(item.resource.createdAt);
      const bucket = map.get(key);
      if (bucket) bucket.push(item);
      else map.set(key, [item]);
    }
    return Array.from(map.entries())
      .sort(([kA], [kB]) =>
        dateDirection === 'asc' ? kA.localeCompare(kB) : kB.localeCompare(kA),
      )
      .map(([dateKey, items]) => ({
        dateKey,
        label: formatDateGroupLabel(dateKey),
        items,
      }));
  }, [sortMode, filteredResults, pinnedOnly, dateDirection]);

  const suggestions = useMemo(
    () =>
      getSearchSuggestions(
        resources,
        subjects,
        tags.map((t) => t.name),
      ),
    [resources, subjects, tags],
  );

  const handleResourceClick = (resource: Resource) => {
    if (
      resource.externalUrl &&
      (resource.resourceType === 'link' ||
        resource.resourceType === 'youtube' ||
        resource.resourceType === 'chatgpt' ||
        resource.resourceType === 'gemini')
    ) {
      window.open(resource.externalUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    onOpenResource(resource);
  };

  const resetFilters = () => {
    setQuery('');
    setYearId('');
    setSemesterId('');
    setSubjectId('');
    setResourceType('all');
    setSelectedTag('');
    setFavoritesOnly(false);
    setPinnedOnly(false);
    setDateFrom('');
    setDateTo('');
    setSortMode('relevance');
    setSearchParams({});
  };

  const renderSearchResultRow = ({
    resource,
    subjectName,
    semesterName,
    matchedFields,
  }: SearchResultItem) => (
    <div
      key={resource.id}
      className="flex w-full items-center justify-between gap-2 py-3 hover:bg-white/[0.03]"
    >
      <button
        type="button"
        onClick={() => handleResourceClick(resource)}
        className="flex min-w-0 flex-1 items-center gap-3 text-left"
      >
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white/10">
          <ResourceTypeIcon type={resource.resourceType} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <p className="truncate text-sm font-medium">{resource.title}</p>
            {resource.isPinned && (
              <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-medium text-sky-200">
                <Pin className="h-2.5 w-2.5" fill="currentColor" />
              </span>
            )}
          </div>
          <p className="mt-0.5 truncate text-xs text-[var(--sv-text-muted)]">
            {getResourceTypeLabel(resource.resourceType)} • {subjectName}
            {semesterName ? ` (${semesterName})` : ''}
            {resource.unitNumber ? ` • Unit ${resource.unitNumber}` : ''}
            {` • ${formatAddedMetaLabel(resource.createdAt)}`}
          </p>
        </div>
      </button>

      <div className="flex shrink-0 items-center gap-1.5">
        <div className="hidden items-center gap-1.5 sm:flex">
          {matchedFields.slice(0, 3).map((f) => (
            <span
              key={f}
              className="rounded-full bg-indigo-500/20 px-2 py-0.5 text-[10px] text-indigo-200"
            >
              {f}
            </span>
          ))}
        </div>
        {resource.isFavorite && (
          <Star className="h-3.5 w-3.5 text-amber-300" fill="currentColor" />
        )}
        <button
          type="button"
          onClick={() => void togglePin(resource.id)}
          aria-label={resource.isPinned ? `Unpin ${resource.title}` : `Pin ${resource.title}`}
          title={resource.isPinned ? 'Unpin from top' : 'Pin to top'}
          className={`rounded-lg p-1.5 ${
            resource.isPinned
              ? 'text-sky-300'
              : 'text-[var(--sv-text-muted)] hover:bg-white/10 hover:text-white'
          }`}
        >
          <Pin className="h-3.5 w-3.5" fill={resource.isPinned ? 'currentColor' : 'none'} />
        </button>
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold">Global Search</h1>
        <p className="mt-1 text-sm text-[var(--sv-text-secondary)]">
          Search across titles, filenames, subjects, semesters, tags, notes, and extracted PDF text
          — online or offline.
        </p>
      </div>

      {/* Search & Filter Panel */}
      <div className="sv-glass sv-backdrop space-y-3 rounded-2xl p-4">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--sv-text-muted)]" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder='Try searching "Java inheritance", "Midterm", "YouTube", or a tag...'
            className="w-full rounded-xl border border-[var(--sv-border-glass)] py-2.5 pl-10 pr-4 text-sm focus:border-[var(--sv-border-strong)] focus:outline-none"
            style={{ background: 'var(--sv-input-bg)' }}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-3 lg:grid-cols-6">
          <select
            aria-label="Academic Year filter"
            value={yearId}
            onChange={(e) => setYearId(e.target.value)}
            className="rounded-xl border border-[var(--sv-border-glass)] px-2.5 py-2 focus:outline-none"
            style={{ background: 'var(--sv-input-bg)' }}
          >
            <option value="">All Years</option>
            {academicYears.map((y) => (
              <option key={y.id} value={y.id}>
                {y.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Semester filter"
            value={semesterId}
            onChange={(e) => setSemesterId(e.target.value)}
            className="rounded-xl border border-[var(--sv-border-glass)] px-2.5 py-2 focus:outline-none"
            style={{ background: 'var(--sv-input-bg)' }}
          >
            <option value="">All Semesters</option>
            {semesters.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Subject filter"
            value={subjectId}
            onChange={(e) => setSubjectId(e.target.value)}
            className="rounded-xl border border-[var(--sv-border-glass)] px-2.5 py-2 focus:outline-none"
            style={{ background: 'var(--sv-input-bg)' }}
          >
            <option value="">All Subjects</option>
            <option value="__inbox__">Universal Inbox</option>
            {subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>

          <select
            aria-label="Resource Type filter"
            value={resourceType}
            onChange={(e) => setResourceType(e.target.value as ResourceType | 'all')}
            className="rounded-xl border border-[var(--sv-border-glass)] px-2.5 py-2 focus:outline-none"
            style={{ background: 'var(--sv-input-bg)' }}
          >
            <option value="all">All Types</option>
            <option value="pdf">PDF</option>
            <option value="image">Image</option>
            <option value="note">Text Note</option>
            <option value="youtube">YouTube</option>
            <option value="chatgpt">ChatGPT Link</option>
            <option value="gemini">Gemini Link</option>
            <option value="link">Web Link</option>
            <option value="document">Document</option>
            <option value="presentation">Slides</option>
          </select>

          <select
            aria-label="Tag filter"
            value={selectedTag}
            onChange={(e) => setSelectedTag(e.target.value)}
            className="rounded-xl border border-[var(--sv-border-glass)] px-2.5 py-2 focus:outline-none"
            style={{ background: 'var(--sv-input-bg)' }}
          >
            <option value="">All Tags</option>
            {tags.map((t) => (
              <option key={t.id} value={t.name}>
                {t.name}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => setFavoritesOnly((v) => !v)}
            className={`flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2 font-medium ${
              favoritesOnly
                ? 'border-amber-400/50 bg-amber-500/20 text-amber-200'
                : 'border-[var(--sv-border-glass)] bg-white/5 text-[var(--sv-text-secondary)]'
            }`}
          >
            <Star className="h-3.5 w-3.5" fill={favoritesOnly ? 'currentColor' : 'none'} />
            <span>Favorites</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[var(--sv-text-muted)]">Date range:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Added after date"
              className="rounded-lg border border-[var(--sv-border-glass)] px-2 py-1 text-xs"
              style={{ background: 'var(--sv-input-bg)' }}
            />
            <span className="text-[var(--sv-text-muted)]">to</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Added before date"
              className="rounded-lg border border-[var(--sv-border-glass)] px-2 py-1 text-xs"
              style={{ background: 'var(--sv-input-bg)' }}
            />

            <select
              aria-label="Sort results by"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as SearchSortMode)}
              className="rounded-lg border border-[var(--sv-border-glass)] px-2.5 py-1 text-xs"
              style={{ background: 'var(--sv-input-bg)' }}
            >
              <option value="relevance">Sort: Best Match</option>
              <option value="last-added">Sort: Last Added</option>
              <option value="first-added">Sort: First Added</option>
              <option value="date-wise">Sort: Date Wise</option>
              <option value="a-to-z">Sort: A–Z</option>
            </select>

            {sortMode === 'date-wise' && (
              <button
                type="button"
                onClick={() => setDateDirection((d) => (d === 'desc' ? 'asc' : 'desc'))}
                className="inline-flex items-center gap-1 rounded-lg border border-sky-400/35 bg-sky-500/15 px-2 py-1 text-[11px] font-medium text-sky-200"
              >
                <ArrowUpDown className="h-3 w-3" />
                <span>{dateDirection === 'desc' ? 'Newest dates' : 'Oldest dates'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setPinnedOnly((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                pinnedOnly
                  ? 'border-sky-400/50 bg-sky-500/20 text-sky-200'
                  : 'border-[var(--sv-border-glass)] bg-white/5 text-[var(--sv-text-secondary)]'
              }`}
            >
              <Pin className="h-3 w-3" fill={pinnedOnly ? 'currentColor' : 'none'} />
              <span>Pinned</span>
            </button>
          </div>

          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1 text-[var(--sv-text-muted)] hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
            <span>Clear filters</span>
          </button>
        </div>

        {!query && suggestions.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="text-[11px] text-[var(--sv-text-muted)]">Suggestions:</span>
            {suggestions.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setQuery(s)}
                className="rounded-full border border-[var(--sv-border-glass)] bg-white/5 px-2.5 py-0.5 text-[11px] text-[var(--sv-text-secondary)] hover:bg-white/10"
              >
                {s}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Results List */}
      <div className="sv-list-panel sv-backdrop rounded-2xl p-4">
        <div className="mb-3 flex items-center justify-between text-xs text-[var(--sv-text-muted)]">
          <span className="flex items-center gap-1.5">
            <Filter className="h-3.5 w-3.5" />
            <span>
              {filteredResults.length} matching resource{filteredResults.length === 1 ? '' : 's'}
            </span>
          </span>
        </div>

        {filteredResults.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm font-medium text-[var(--sv-text-secondary)]">
              No matching resources found
            </p>
            <p className="mt-1 text-xs text-[var(--sv-text-muted)]">
              Try fewer keywords or clear active filters.
            </p>
          </div>
        ) : sortMode === 'date-wise' ? (
          <div className="space-y-4">
            {!pinnedOnly && pinnedResults.length > 0 && (
              <div>
                <div className="mb-1 flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-300">
                  <Pin className="h-3 w-3" fill="currentColor" />
                  <span>Pinned ({pinnedResults.length})</span>
                </div>
                <div className="divide-y divide-[var(--sv-border-glass)]">
                  {pinnedResults.map(renderSearchResultRow)}
                </div>
              </div>
            )}

            {dateGroupedResults.map((group) => {
              const isCollapsed = Boolean(collapsedDates[group.dateKey]);
              return (
                <section key={group.dateKey} className="space-y-1">
                  <button
                    type="button"
                    onClick={() =>
                      setCollapsedDates((prev) => ({
                        ...prev,
                        [group.dateKey]: !prev[group.dateKey],
                      }))
                    }
                    className="flex w-full items-center justify-between rounded-xl bg-white/5 px-3 py-2 text-left text-xs font-semibold text-[var(--sv-text-secondary)] hover:text-white"
                  >
                    <span className="flex items-center gap-2">
                      <Calendar className="h-3.5 w-3.5 text-indigo-300" />
                      <span>{group.label}</span>
                    </span>
                    <span className="flex items-center gap-1.5 text-[11px] text-[var(--sv-text-muted)]">
                      <span>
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
                    <div className="divide-y divide-[var(--sv-border-glass)]">
                      {group.items.map(renderSearchResultRow)}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-[var(--sv-border-glass)]">
            {filteredResults.map(renderSearchResultRow)}
          </div>
        )}
      </div>
    </div>
  );
}
