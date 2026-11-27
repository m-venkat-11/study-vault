import type {
  AcademicYear,
  Resource,
  ResourceType,
  Semester,
  Subject,
} from '../types/models';

export interface SearchFilters {
  query: string;
  academicYearId?: string | null;
  semesterId?: string | null;
  subjectId?: string | null;
  resourceType?: ResourceType | 'all';
  unitNumber?: number | 'unassigned' | null;
  tag?: string | null;
  favoritesOnly?: boolean;
  dateFrom?: string | null;
  dateTo?: string | null;
}

export interface SearchResultItem {
  resource: Resource;
  subjectName: string;
  semesterName: string;
  academicYearName: string;
  score: number;
  matchedFields: string[];
}

export interface SearchProvider {
  search(
    filters: SearchFilters,
    context: {
      resources: Resource[];
      subjects: Subject[];
      semesters: Semester[];
      academicYears: AcademicYear[];
    },
  ): SearchResultItem[];
}

export const localSearchProvider: SearchProvider = {
  search(filters, { resources, subjects, semesters, academicYears }) {
    const subjectMap = new Map(subjects.map((s) => [s.id, s]));
    const semesterMap = new Map(semesters.map((s) => [s.id, s]));
    const yearMap = new Map(academicYears.map((y) => [y.id, y]));

    const tokens = filters.query
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .filter(Boolean);

    const fromMs = filters.dateFrom ? new Date(filters.dateFrom).getTime() : null;
    const toMs = filters.dateTo
      ? new Date(filters.dateTo).getTime() + 24 * 60 * 60 * 1000 - 1
      : null;

    const results: SearchResultItem[] = [];

    for (const resource of resources) {
      if (filters.academicYearId && resource.academicYearId !== filters.academicYearId) continue;
      if (filters.semesterId && resource.semesterId !== filters.semesterId) continue;
      if (filters.subjectId) {
        if (filters.subjectId === '__inbox__') {
          if (resource.subjectId !== null) continue;
        } else if (resource.subjectId !== filters.subjectId) {
          continue;
        }
      }
      if (filters.resourceType && filters.resourceType !== 'all') {
        if (resource.resourceType !== filters.resourceType) continue;
      }
      if (filters.unitNumber === 'unassigned') {
        if (resource.unitNumber !== null) continue;
      } else if (typeof filters.unitNumber === 'number') {
        if (resource.unitNumber !== filters.unitNumber) continue;
      }
      if (filters.tag && !resource.tags.includes(filters.tag)) continue;
      if (filters.favoritesOnly && !resource.isFavorite) continue;
      if (fromMs && resource.createdAt < fromMs) continue;
      if (toMs && resource.createdAt > toMs) continue;

      const subject = resource.subjectId ? subjectMap.get(resource.subjectId) : undefined;
      const semester = resource.semesterId ? semesterMap.get(resource.semesterId) : undefined;
      const year = resource.academicYearId ? yearMap.get(resource.academicYearId) : undefined;

      const subjectName = subject?.name ?? 'Universal Inbox';
      const semesterName = semester?.name ?? '';
      const academicYearName = year?.name ?? '';

      if (tokens.length === 0) {
        results.push({
          resource,
          subjectName,
          semesterName,
          academicYearName,
          score: 1,
          matchedFields: [],
        });
        continue;
      }

      const fields: Array<{ label: string; text: string; weight: number }> = [
        { label: 'Title', text: resource.title.toLowerCase(), weight: 10 },
        {
          label: 'Filename',
          text: (resource.originalFilename ?? '').toLowerCase(),
          weight: 8,
        },
        { label: 'Subject', text: subjectName.toLowerCase(), weight: 7 },
        { label: 'Tags', text: resource.tags.join(' ').toLowerCase(), weight: 7 },
        { label: 'Semester', text: semesterName.toLowerCase(), weight: 5 },
        { label: 'Description', text: resource.description.toLowerCase(), weight: 4 },
        { label: 'Note', text: (resource.noteContent ?? '').toLowerCase(), weight: 4 },
        { label: 'Extracted Text', text: resource.extractedText.toLowerCase(), weight: 3 },
        { label: 'URL', text: (resource.externalUrl ?? '').toLowerCase(), weight: 2 },
      ];

      let allTokensMatched = true;
      let totalScore = 0;
      const matchedSet = new Set<string>();

      for (const token of tokens) {
        let tokenMatched = false;
        for (const field of fields) {
          if (field.text.includes(token)) {
            tokenMatched = true;
            totalScore += field.weight;
            matchedSet.add(field.label);
          }
        }
        if (!tokenMatched) {
          allTokensMatched = false;
          break;
        }
      }

      if (allTokensMatched) {
        results.push({
          resource,
          subjectName,
          semesterName,
          academicYearName,
          score: totalScore,
          matchedFields: Array.from(matchedSet),
        });
      }
    }

    results.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return b.resource.updatedAt - a.resource.updatedAt;
    });

    return results;
  },
};

export function getSearchSuggestions(
  resources: Resource[],
  subjects: Subject[],
  tags: string[],
): string[] {
  const candidates = new Set<string>();
  for (const s of subjects.slice(0, 6)) candidates.add(s.name);
  for (const t of tags.slice(0, 6)) candidates.add(t);
  for (const r of resources.slice(0, 8)) {
    if (r.title) candidates.add(r.title);
  }
  return Array.from(candidates).slice(0, 10);
}
