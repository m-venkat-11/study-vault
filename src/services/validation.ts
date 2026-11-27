import type {
  AcademicYear,
  Resource,
  ResourceType,
  Semester,
  StudyTask,
  Subject,
  Tag,
} from '../types/models';

export const MAX_UPLOAD_SIZE_BYTES = 50 * 1024 * 1024; // 50 MB

const VALID_RESOURCE_TYPES: ReadonlySet<ResourceType> = new Set([
  'pdf',
  'image',
  'document',
  'presentation',
  'note',
  'youtube',
  'chatgpt',
  'gemini',
  'link',
]);

export function sanitizeText(value: string, maxLength: number): string {
  return value.trim().slice(0, maxLength);
}

export function validateAcademicYearInput(input: {
  name: string;
  startYear: number;
  endYear: number;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.name.trim()) errors.push('Academic year name is required.');
  if (input.name.trim().length > 80) errors.push('Academic year name must be 80 characters or fewer.');
  if (!Number.isInteger(input.startYear) || input.startYear < 2000 || input.startYear > 2100) {
    errors.push('Start year must be a valid year between 2000 and 2100.');
  }
  if (!Number.isInteger(input.endYear) || input.endYear < input.startYear || input.endYear > 2105) {
    errors.push('End year must be greater than or equal to start year.');
  }
  return { valid: errors.length === 0, errors };
}

export function validateSemesterInput(input: {
  name: string;
  academicYearId: string;
  semesterNumber: number;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.name.trim()) errors.push('Semester name is required.');
  if (!input.academicYearId.trim()) errors.push('Academic year is required.');
  if (!Number.isInteger(input.semesterNumber) || input.semesterNumber < 1 || input.semesterNumber > 20) {
    errors.push('Semester number must be between 1 and 20.');
  }
  return { valid: errors.length === 0, errors };
}

export function validateSubjectInput(input: {
  name: string;
  semesterId: string;
  academicYearId: string;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.name.trim()) errors.push('Subject name is required.');
  if (input.name.trim().length > 100) errors.push('Subject name must be 100 characters or fewer.');
  if (!input.semesterId.trim()) errors.push('Semester is required.');
  if (!input.academicYearId.trim()) errors.push('Academic year is required.');
  return { valid: errors.length === 0, errors };
}

export function validateResourceRecord(resource: Partial<Resource>): {
  valid: boolean;
  errors: string[];
} {
  const errors: string[] = [];
  if (!resource.title || !resource.title.trim()) {
    errors.push('Resource title is required.');
  }
  if (!resource.resourceType || !VALID_RESOURCE_TYPES.has(resource.resourceType)) {
    errors.push('Invalid resource type.');
  }
  if (
    resource.fileSize !== undefined &&
    resource.fileSize !== null &&
    resource.fileSize > MAX_UPLOAD_SIZE_BYTES
  ) {
    errors.push('File size exceeds the 50 MB limit.');
  }
  if (resource.externalUrl) {
    try {
      const parsed = new URL(resource.externalUrl);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        errors.push('External URL must start with http:// or https://.');
      }
    } catch {
      errors.push('External URL is invalid.');
    }
  }
  if (
    resource.unitNumber !== undefined &&
    resource.unitNumber !== null &&
    (!Number.isInteger(resource.unitNumber) || resource.unitNumber < 1 || resource.unitNumber > 50)
  ) {
    errors.push('Unit number must be an integer between 1 and 50.');
  }
  return { valid: errors.length === 0, errors };
}

export function validateTagInput(name: string): { valid: boolean; errors: string[] } {
  const trimmed = name.trim();
  if (!trimmed) return { valid: false, errors: ['Tag name is required.'] };
  if (trimmed.length > 40) return { valid: false, errors: ['Tag name must be 40 characters or fewer.'] };
  return { valid: true, errors: [] };
}

export function validateTaskInput(input: {
  title: string;
  subjectId: string;
}): { valid: boolean; errors: string[] } {
  const errors: string[] = [];
  if (!input.title.trim()) errors.push('Task title is required.');
  if (!input.subjectId.trim()) errors.push('Subject is required for a task.');
  return { valid: errors.length === 0, errors };
}

export function assertValidEntity<T extends AcademicYear | Semester | Subject | Resource | Tag | StudyTask>(
  kind: 'academicYear' | 'semester' | 'subject' | 'resource' | 'tag' | 'task',
  entity: T,
): void {
  let result: { valid: boolean; errors: string[] } = { valid: true, errors: [] };
  if (kind === 'academicYear') result = validateAcademicYearInput(entity as AcademicYear);
  else if (kind === 'semester') result = validateSemesterInput(entity as Semester);
  else if (kind === 'subject') result = validateSubjectInput(entity as Subject);
  else if (kind === 'resource') result = validateResourceRecord(entity as Resource);
  else if (kind === 'tag') result = validateTagInput((entity as Tag).name);
  else if (kind === 'task') result = validateTaskInput(entity as StudyTask);

  if (!result.valid) {
    throw new Error(result.errors.join(' '));
  }
}
