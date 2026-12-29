import { beforeEach, describe, expect, it, vi } from 'vitest';
import { localDb, resetDbConnectionForTests } from '../../db/indexedDb';
import { buildJsonBackup, buildResourcesCsv, parseBackupJson } from '../exportService';
import {
  classifyExternalUrl,
  detectFileResourceType,
  extractYouTubeVideoId,
  titleFromFilename,
} from '../resourceClassifier';
import { localSearchProvider } from '../searchService';
import {
  enqueueSyncMutation,
  formatSyncErrorMessage,
  mergeWithConflictDetection,
  processSyncQueue,
} from '../syncService';
import { firestoreRepo } from '../firestoreRepository';
import {
  MAX_UPLOAD_SIZE_BYTES,
  validateAcademicYearInput,
  validateResourceRecord,
  validateSubjectInput,
} from '../validation';
import type { AcademicYear, Resource, Semester, Subject } from '../../types/models';

describe('resourceClassifier', () => {
  it('detects file types from extensions and MIME types', () => {
    expect(detectFileResourceType('Lecture_01.PDF', 'application/pdf')).toBe('pdf');
    expect(detectFileResourceType('board.png', 'image/png')).toBe('image');
    expect(detectFileResourceType('slides.pptx', '')).toBe('presentation');
    expect(detectFileResourceType('notes.md', 'text/markdown')).toBe('note');
    expect(detectFileResourceType('assignment.docx', '')).toBe('document');
    expect(titleFromFilename('Unit_2-Java_Inheritance.pdf')).toBe('Unit 2 Java Inheritance');
  });

  it('classifies YouTube, ChatGPT, Gemini, and web links accurately', () => {
    expect(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    const yt = classifyExternalUrl('https://www.youtube.com/watch?v=abc123XYZ');
    expect(yt.resourceType).toBe('youtube');
    expect(yt.thumbnailUrl).toBe('https://i.ytimg.com/vi/abc123XYZ/hqdefault.jpg');

    const gpt = classifyExternalUrl('https://chatgpt.com/share/1234-5678');
    expect(gpt.resourceType).toBe('chatgpt');

    const gemini = classifyExternalUrl('https://gemini.google.com/share/abcdef');
    expect(gemini.resourceType).toBe('gemini');

    const web = classifyExternalUrl('developer.mozilla.org/en-US/docs/Web/API');
    expect(web.resourceType).toBe('link');
    expect(web.normalizedUrl).toBe('https://developer.mozilla.org/en-US/docs/Web/API');
  });
});

describe('validation', () => {
  it('validates academic structures and file constraints', () => {
    expect(validateAcademicYearInput({ name: '2026–2027', startYear: 2026, endYear: 2027 }).valid).toBe(true);
    expect(validateAcademicYearInput({ name: '', startYear: 2026, endYear: 2025 }).valid).toBe(false);
    expect(validateSubjectInput({ name: 'Java', semesterId: 's1', academicYearId: 'y1' }).valid).toBe(true);
    expect(
      validateResourceRecord({
        title: 'Oversized PDF',
        resourceType: 'pdf',
        fileSize: MAX_UPLOAD_SIZE_BYTES + 1,
      }).valid,
    ).toBe(false);
    expect(
      validateResourceRecord({
        title: 'Bad URL',
        resourceType: 'link',
        externalUrl: 'javascript:alert(1)',
      }).valid,
    ).toBe(false);
  });
});

describe('searchService & exportService', () => {
  const years: AcademicYear[] = [
    {
      id: 'y1',
      name: '2026–2027',
      startYear: 2026,
      endYear: 2027,
      isArchived: false,
      displayOrder: 0,
      createdAt: 1000,
      updatedAt: 1000,
    },
  ];
  const semesters: Semester[] = [
    {
      id: 'sem3',
      academicYearId: 'y1',
      name: 'Sem 3',
      semesterNumber: 3,
      startDate: null,
      endDate: null,
      displayOrder: 0,
      isArchived: false,
      createdAt: 1000,
      updatedAt: 1000,
    },
  ];
  const subjects: Subject[] = [
    {
      id: 'sub_java',
      name: 'Java',
      description: 'OOP',
      icon: 'code',
      color: 'blue',
      semesterId: 'sem3',
      academicYearId: 'y1',
      displayOrder: 0,
      isArchived: false,
      createdAt: 1000,
      updatedAt: 1000,
    },
  ];
  const resources: Resource[] = [
    {
      id: 'r1',
      title: 'OOP Lecture Slides',
      description: 'Midterm prep',
      resourceType: 'pdf',
      subjectId: 'sub_java',
      semesterId: 'sem3',
      academicYearId: 'y1',
      unitNumber: 2,
      tags: ['Exam Preparation'],
      isFavorite: true,
      displayOrder: 0,
      originalFilename: 'unit2.pdf',
      mimeType: 'application/pdf',
      fileSize: 2048,
      storagePath: null,
      externalUrl: null,
      externalDomain: null,
      thumbnailPath: null,
      thumbnailUrl: null,
      noteContent: null,
      extractedText: 'Polymorphism and Java inheritance basics',
      offlineAvailability: 'local-only',
      pinnedOffline: true,
      lastViewedAt: null,
      createdAt: 2000,
      updatedAt: 2000,
    },
    {
      id: 'r2',
      title: '=HYPERLINK("http://evil.com")',
      description: '',
      resourceType: 'note',
      subjectId: null,
      semesterId: null,
      academicYearId: null,
      unitNumber: null,
      tags: [],
      isFavorite: false,
      displayOrder: 1,
      originalFilename: null,
      mimeType: 'text/plain',
      fileSize: 100,
      storagePath: null,
      externalUrl: null,
      externalDomain: null,
      thumbnailPath: null,
      thumbnailUrl: null,
      noteContent: 'Quick formula reminder',
      extractedText: 'Quick formula reminder',
      offlineAvailability: 'local-only',
      pinnedOffline: true,
      lastViewedAt: null,
      createdAt: 3000,
      updatedAt: 3000,
    },
  ];

  it('finds resources across subject names and extracted PDF text', () => {
    const matches = localSearchProvider.search(
      { query: 'Java inheritance', favoritesOnly: true },
      { resources, subjects, semesters, academicYears: years },
    );
    expect(matches).toHaveLength(1);
    expect(matches[0].resource.id).toBe('r1');
    expect(matches[0].matchedFields).toContain('Extracted Text');

    const inboxMatches = localSearchProvider.search(
      { query: '', subjectId: '__inbox__' },
      { resources, subjects, semesters, academicYears: years },
    );
    expect(inboxMatches).toHaveLength(1);
    expect(inboxMatches[0].resource.id).toBe('r2');
  });

  it('exports JSON backups and safe CSV files', () => {
    const json = buildJsonBackup({
      academicYears: years,
      semesters,
      subjects,
      resources,
      tags: [],
      tasks: [],
    });
    const parsed = parseBackupJson(json);
    expect(parsed.resources).toHaveLength(2);

    const csv = buildResourcesCsv(resources, subjects, semesters, years);
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain('OOP Lecture Slides');
  });
});

describe('syncService conflict detection & IndexedDB', () => {
  beforeEach(() => {
    resetDbConnectionForTests();
  });

  it('flags conflicts instead of silently overwriting pending local updates', () => {
    const local = [{ id: 'r1', updatedAt: 100, title: 'Local Edit' }];
    const remote = [{ id: 'r1', updatedAt: 200, title: 'Remote Edit' }];
    const pending = new Set(['r1']);

    const res = mergeWithConflictDetection(local, remote, pending, 'resource');
    expect(res.conflicts).toHaveLength(1);
    expect(res.merged[0].title).toBe('Local Edit');
  });

  it('persists and clears scoped records and file blobs in IndexedDB', async () => {
    const uid = 'test-user';
    await localDb.putFileBlob({
      uid,
      resourceId: 'res1',
      blob: new Blob(['hello pdf'], { type: 'application/pdf' }),
      filename: 'test.pdf',
      mimeType: 'application/pdf',
      size: 9,
      updatedAt: 1000,
    });
    const fetched = await localDb.getFileBlob(uid, 'res1');
    expect(fetched?.filename).toBe('test.pdf');

    await localDb.clearAllUserData(uid);
    const afterClear = await localDb.getFileBlob(uid, 'res1');
    expect(afterClear).toBeUndefined();
  });

  it('formats permission, quota, and network sync errors clearly', () => {
    expect(formatSyncErrorMessage({ code: 'permission-denied', message: 'Missing permissions' })).toContain(
      'firebase/firestore.rules',
    );
    expect(formatSyncErrorMessage(new Error('RESOURCE_EXHAUSTED: Quota exceeded'))).toContain(
      '1 GiB total DB limit',
    );
    expect(formatSyncErrorMessage(new Error('client is offline'))).toContain('saved locally offline');
  });

  it('preserves latest local resource metadata during upload-file sync and captures friendly queue errors', async () => {
    const uid = 'sync-user-1';
    const initialRes: Resource = {
      id: 'res_pdf_1',
      title: 'Initial Name',
      description: '',
      resourceType: 'pdf',
      subjectId: null,
      semesterId: null,
      academicYearId: null,
      unitNumber: null,
      tags: [],
      isFavorite: false,
      displayOrder: 0,
      originalFilename: 'notes.pdf',
      mimeType: 'application/pdf',
      fileSize: 1024,
      storagePath: null,
      externalUrl: null,
      externalDomain: null,
      thumbnailPath: null,
      thumbnailUrl: null,
      noteContent: null,
      extractedText: '',
      offlineAvailability: 'pending-upload',
      pinnedOffline: true,
      lastViewedAt: null,
      createdAt: 1000,
      updatedAt: 1000,
    };

    await localDb.putScoped('resources', uid, initialRes);
    await localDb.putFileBlob({
      uid,
      resourceId: initialRes.id,
      blob: new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
      filename: 'notes.pdf',
      mimeType: 'application/pdf',
      size: 8,
      updatedAt: 1000,
    });
    await enqueueSyncMutation(uid, {
      id: `upload:${initialRes.id}`,
      entityType: 'resource',
      entityId: initialRes.id,
      operation: 'upload-file',
      payload: initialRes,
    });

    // Simulate user updating title & starring while still queued offline
    await localDb.putScoped('resources', uid, {
      ...initialRes,
      title: 'Renamed Notes',
      isFavorite: true,
      updatedAt: 2000,
    });

    const availSpy = vi.spyOn(firestoreRepo, 'isAvailable').mockReturnValue(true);
    const uploadSpy = vi
      .spyOn(firestoreRepo, 'uploadResourceBlob')
      .mockImplementationOnce(() => ({
        storagePath: `firestore://${uid}/resources/${initialRes.id}/notes.pdf`,
        task: { cancel: () => {} },
        promise: Promise.reject(Object.assign(new Error('Missing permissions'), { code: 'permission-denied' })),
      }))
      .mockImplementationOnce(() => ({
        storagePath: `firestore://${uid}/resources/${initialRes.id}/notes.pdf`,
        task: { cancel: () => {} },
        promise: Promise.resolve(`firestore://${uid}/resources/${initialRes.id}/notes.pdf`),
      }));
    const upsertSpy = vi.spyOn(firestoreRepo, 'upsertResource').mockResolvedValue();

    try {
      const failResult = await processSyncQueue(uid);
      expect(failResult.failed).toBe(1);
      expect(failResult.lastError).toContain('firebase/firestore.rules');

      const retryResult = await processSyncQueue(uid);
      expect(retryResult).toEqual({ processed: 1, failed: 0, lastError: null });
      expect(upsertSpy).toHaveBeenCalledWith(
        uid,
        expect.objectContaining({
          id: 'res_pdf_1',
          title: 'Renamed Notes',
          isFavorite: true,
          offlineAvailability: 'cached',
        }),
      );
      const updated = await localDb.getScoped<Resource>('resources', uid, 'res_pdf_1');
      expect(updated?.offlineAvailability).toBe('cached');
    } finally {
      availSpy.mockRestore();
      uploadSpy.mockRestore();
      upsertSpy.mockRestore();
      await localDb.clearAllUserData(uid);
    }
  });
});
