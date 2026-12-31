import type {
  AcademicYear,
  Resource,
  Semester,
  StudyTask,
  Subject,
  Tag,
} from '../types/models';

export interface StudyVaultBackupPayload {
  version: 1;
  exportedAt: string;
  academicYears: AcademicYear[];
  semesters: Semester[];
  subjects: Subject[];
  resources: Resource[];
  tags: Tag[];
  tasks: StudyTask[];
}

export function buildJsonBackup(data: Omit<StudyVaultBackupPayload, 'version' | 'exportedAt'>): string {
  const payload: StudyVaultBackupPayload = {
    version: 1,
    exportedAt: new Date().toISOString(),
    ...data,
  };
  return JSON.stringify(payload, null, 2);
}

function escapeCsvCell(value: string | number | boolean | null | undefined): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = /^[=+\-@]/.test(raw) ? `'${raw}` : raw;
  if (/[",\r\n]/.test(safe)) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildResourcesCsv(
  resources: Resource[],
  subjects: Subject[],
  semesters: Semester[],
  academicYears: AcademicYear[],
): string {
  const subjectMap = new Map(subjects.map((s) => [s.id, s.name]));
  const semesterMap = new Map(semesters.map((s) => [s.id, s.name]));
  const yearMap = new Map(academicYears.map((y) => [y.id, y.name]));

  const headers = [
    'ID',
    'Title',
    'Type',
    'Subject',
    'Semester',
    'Academic Year',
    'Unit',
    'Tags',
    'Pinned',
    'Favorite',
    'Original Filename',
    'MIME Type',
    'File Size (Bytes)',
    'External URL',
    'Storage Path',
    'Offline Availability',
    'Created At',
    'Updated At',
  ];

  const rows = resources.map((r) => [
    r.id,
    r.title,
    r.resourceType,
    r.subjectId ? subjectMap.get(r.subjectId) ?? 'Unknown' : 'Universal Inbox',
    r.semesterId ? semesterMap.get(r.semesterId) ?? '' : '',
    r.academicYearId ? yearMap.get(r.academicYearId) ?? '' : '',
    r.unitNumber ?? '',
    r.tags.join('; '),
    r.isPinned ? 'Yes' : 'No',
    r.isFavorite ? 'Yes' : 'No',
    r.originalFilename ?? '',
    r.mimeType ?? '',
    r.fileSize ?? '',
    r.externalUrl ?? '',
    r.storagePath ?? '',
    r.offlineAvailability,
    new Date(r.createdAt).toISOString(),
    new Date(r.updatedAt).toISOString(),
  ]);

  return [headers, ...rows].map((row) => row.map(escapeCsvCell).join(',')).join('\r\n');
}

export function parseBackupJson(rawJson: string): StudyVaultBackupPayload {
  const parsed = JSON.parse(rawJson) as Partial<StudyVaultBackupPayload>;
  if (!parsed || parsed.version !== 1 || !Array.isArray(parsed.resources)) {
    throw new Error('Invalid StudyVault backup JSON format.');
  }
  return {
    version: 1,
    exportedAt: parsed.exportedAt ?? new Date().toISOString(),
    academicYears: Array.isArray(parsed.academicYears) ? parsed.academicYears : [],
    semesters: Array.isArray(parsed.semesters) ? parsed.semesters : [],
    subjects: Array.isArray(parsed.subjects) ? parsed.subjects : [],
    resources: parsed.resources,
    tags: Array.isArray(parsed.tags) ? parsed.tags : [],
    tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
  };
}

export function triggerTextDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
