import type { Resource } from '../types/models';

export type ResourceSortMode = 'last-added' | 'first-added' | 'date-wise' | 'a-to-z';
export type DateSortDirection = 'desc' | 'asc';
export type ResourceCategoryFilter =
  | 'all'
  | 'pinned'
  | 'favorites'
  | 'pdf'
  | 'docs'
  | 'image'
  | 'note'
  | 'link';

export interface ResourceDateGroup {
  dateKey: string;
  label: string;
  items: Resource[];
}

export interface AvailableDateOption {
  dateKey: string;
  label: string;
  count: number;
}

export interface OrganizedResourcesResult {
  pinned: Resource[];
  unpinned: Resource[];
  dateGroups: ResourceDateGroup[];
  availableDates: AvailableDateOption[];
  totalFiltered: number;
}

export interface ResourceCategoryCounts {
  all: number;
  pinned: number;
  favorites: number;
  pdf: number;
  docs: number;
  image: number;
  note: number;
  link: number;
}

const VALID_SORT_MODES = new Set<ResourceSortMode>([
  'last-added',
  'first-added',
  'date-wise',
  'a-to-z',
]);

export function loadSavedSortPreference(
  storageKey: string,
  fallback: ResourceSortMode = 'last-added',
): ResourceSortMode {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(storageKey) as ResourceSortMode | null;
    return raw && VALID_SORT_MODES.has(raw) ? raw : fallback;
  } catch {
    return fallback;
  }
}

export function saveSortPreference(storageKey: string, mode: ResourceSortMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(storageKey, mode);
  } catch {
    // ignore private browsing / quota errors
  }
}

function pad2(n: number): string {
  return n < 10 ? `0${n}` : String(n);
}

/**
 * Formats an epoch timestamp into local calendar YYYY-MM-DD so date grouping
 * respects the user's actual local timezone day boundaries.
 */
export function formatLocalDateKey(timestampMs: number): string {
  const safeTs = Number.isFinite(timestampMs) && timestampMs > 0 ? timestampMs : 0;
  const d = new Date(safeTs);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function formatDateGroupLabel(dateKey: string, nowMs: number = Date.now()): string {
  const todayKey = formatLocalDateKey(nowMs);
  const nowDate = new Date(nowMs);
  const yesterdayDate = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate() - 1,
  );
  const yesterdayKey = formatLocalDateKey(yesterdayDate.getTime());

  const [yStr, mStr, dStr] = dateKey.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);

  if (!year || !month || !day) return dateKey;

  const targetDate = new Date(year, month - 1, day);
  const shortDate = targetDate.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });

  if (dateKey === todayKey) return `Today • ${shortDate}`;
  if (dateKey === yesterdayKey) return `Yesterday • ${shortDate}`;

  if (year === nowDate.getFullYear()) {
    return targetDate.toLocaleDateString(undefined, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
  }

  return targetDate.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatAddedMetaLabel(timestampMs: number, nowMs: number = Date.now()): string {
  if (!Number.isFinite(timestampMs) || timestampMs <= 0) return '';
  const dateKey = formatLocalDateKey(timestampMs);
  const todayKey = formatLocalDateKey(nowMs);
  const nowDate = new Date(nowMs);
  const yesterdayDate = new Date(
    nowDate.getFullYear(),
    nowDate.getMonth(),
    nowDate.getDate() - 1,
  );
  const yesterdayKey = formatLocalDateKey(yesterdayDate.getTime());
  const d = new Date(timestampMs);

  if (dateKey === todayKey) {
    const timeStr = d.toLocaleTimeString(undefined, {
      hour: 'numeric',
      minute: '2-digit',
    });
    return `Today, ${timeStr}`;
  }
  if (dateKey === yesterdayKey) {
    return 'Yesterday';
  }
  if (d.getFullYear() === nowDate.getFullYear()) {
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  }
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function isLinkResource(resource: Resource): boolean {
  return (
    resource.resourceType === 'youtube' ||
    resource.resourceType === 'chatgpt' ||
    resource.resourceType === 'gemini' ||
    resource.resourceType === 'link'
  );
}

export function matchesCategoryFilter(
  resource: Resource,
  category: ResourceCategoryFilter,
): boolean {
  switch (category) {
    case 'all':
      return true;
    case 'pinned':
      return Boolean(resource.isPinned);
    case 'favorites':
      return resource.isFavorite;
    case 'pdf':
      return resource.resourceType === 'pdf';
    case 'docs':
      return (
        resource.resourceType === 'document' || resource.resourceType === 'presentation'
      );
    case 'image':
      return resource.resourceType === 'image';
    case 'note':
      return resource.resourceType === 'note';
    case 'link':
      return isLinkResource(resource);
  }
}

export function getResourceCategoryCounts(resources: Resource[]): ResourceCategoryCounts {
  let pinned = 0;
  let favorites = 0;
  let pdf = 0;
  let docs = 0;
  let image = 0;
  let note = 0;
  let link = 0;

  for (const r of resources) {
    if (r.isPinned) pinned++;
    if (r.isFavorite) favorites++;
    if (r.resourceType === 'pdf') pdf++;
    else if (r.resourceType === 'document' || r.resourceType === 'presentation') docs++;
    else if (r.resourceType === 'image') image++;
    else if (r.resourceType === 'note') note++;
    else if (isLinkResource(r)) link++;
  }

  return {
    all: resources.length,
    pinned,
    favorites,
    pdf,
    docs,
    image,
    note,
    link,
  };
}

export function compareResources(
  a: Resource,
  b: Resource,
  sortMode: ResourceSortMode,
  dateDirection: DateSortDirection = 'desc',
): number {
  if (sortMode === 'first-added') {
    return a.createdAt - b.createdAt || (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
  }
  if (sortMode === 'a-to-z') {
    return (
      a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }) ||
      b.createdAt - a.createdAt
    );
  }
  if (sortMode === 'date-wise' && dateDirection === 'asc') {
    return a.createdAt - b.createdAt || (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
  }
  // 'last-added' and 'date-wise' (desc default)
  return b.createdAt - a.createdAt || (a.displayOrder ?? 0) - (b.displayOrder ?? 0);
}

function comparePinnedResources(
  a: Resource,
  b: Resource,
  sortMode: ResourceSortMode,
): number {
  if (sortMode === 'a-to-z' || sortMode === 'first-added') {
    return compareResources(a, b, sortMode);
  }
  const pinA = a.pinnedAt ?? a.updatedAt ?? a.createdAt;
  const pinB = b.pinnedAt ?? b.updatedAt ?? b.createdAt;
  return pinB - pinA || b.createdAt - a.createdAt;
}

function matchesSearchText(resource: Resource, query: string): boolean {
  const tokens = query
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean);
  if (tokens.length === 0) return true;

  const haystack = [
    resource.title,
    resource.originalFilename ?? '',
    resource.description,
    resource.tags.join(' '),
    resource.noteContent ?? '',
    resource.extractedText,
    resource.externalUrl ?? '',
  ]
    .join(' ')
    .toLowerCase();

  return tokens.every((tok) => haystack.includes(tok));
}

export function organizeResources(
  resources: Resource[],
  options: {
    sortMode: ResourceSortMode;
    category?: ResourceCategoryFilter;
    query?: string;
    dateFilter?: string | null;
    dateDirection?: DateSortDirection;
    nowMs?: number;
  },
): OrganizedResourcesResult {
  const {
    sortMode,
    category = 'all',
    query = '',
    dateFilter = null,
    dateDirection = 'desc',
    nowMs = Date.now(),
  } = options;

  // Compute available calendar dates from category + search matched subset before dateFilter
  const preDateFiltered = resources.filter(
    (r) => matchesCategoryFilter(r, category) && matchesSearchText(r, query),
  );

  const dateCountMap = new Map<string, number>();
  for (const r of preDateFiltered) {
    const key = formatLocalDateKey(r.createdAt);
    dateCountMap.set(key, (dateCountMap.get(key) ?? 0) + 1);
  }

  const availableDates: AvailableDateOption[] = Array.from(dateCountMap.entries())
    .sort(([kA], [kB]) => kB.localeCompare(kA))
    .map(([dateKey, count]) => ({
      dateKey,
      label: formatDateGroupLabel(dateKey, nowMs),
      count,
    }));

  const filtered = dateFilter
    ? preDateFiltered.filter((r) => formatLocalDateKey(r.createdAt) === dateFilter)
    : preDateFiltered;

  const pinned = filtered
    .filter((r) => Boolean(r.isPinned))
    .sort((a, b) => comparePinnedResources(a, b, sortMode));

  const unpinned = filtered
    .filter((r) => !r.isPinned)
    .sort((a, b) => compareResources(a, b, sortMode, dateDirection));

  const groupedMap = new Map<string, Resource[]>();
  const groupSource = category === 'pinned' ? pinned : unpinned;
  for (const r of groupSource) {
    const key = formatLocalDateKey(r.createdAt);
    const bucket = groupedMap.get(key);
    if (bucket) {
      bucket.push(r);
    } else {
      groupedMap.set(key, [r]);
    }
  }

  const dateGroups: ResourceDateGroup[] = Array.from(groupedMap.entries())
    .sort(([kA], [kB]) =>
      dateDirection === 'asc' ? kA.localeCompare(kB) : kB.localeCompare(kA),
    )
    .map(([dateKey, items]) => ({
      dateKey,
      label: formatDateGroupLabel(dateKey, nowMs),
      items,
    }));

  return {
    pinned,
    unpinned,
    dateGroups,
    availableDates,
    totalFiltered: filtered.length,
  };
}
