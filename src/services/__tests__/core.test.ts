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
  formatDateGroupLabel,
  formatLocalDateKey,
  getResourceCategoryCounts,
  organizeResources,
} from '../resourcePresentation';
import {
  aggregateProjectStorageUsage,
  computeAccountStorageUsage,
  SPARK_TOTAL_QUOTA_BYTES,
} from '../storageMetrics';
import {
  MAX_UPLOAD_SIZE_BYTES,
  validateAcademicYearInput,
  validateResourceRecord,
  validateSubjectInput,
} from '../validation';
import type { AcademicYear, Resource, Semester, Subject, VaultSharingConfig } from '../../types/models';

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

describe('resourcePresentation sorting, pinning & date-wise grouping', () => {
  const now = new Date(2026, 11, 31, 14, 0, 0).getTime(); // Dec 31, 2026 14:00 local
  const todayMorning = new Date(2026, 11, 31, 9, 30, 0).getTime();
  const yesterdayEvening = new Date(2026, 11, 30, 20, 0, 0).getTime();
  const olderDay = new Date(2026, 11, 25, 11, 0, 0).getTime();

  const mkRes = (overrides: Partial<Resource>): Resource => ({
    id: 'r',
    title: 'Sample',
    description: '',
    resourceType: 'pdf',
    subjectId: 'sub1',
    semesterId: 'sem1',
    academicYearId: 'yr1',
    unitNumber: null,
    tags: [],
    isFavorite: false,
    isPinned: false,
    pinnedAt: null,
    displayOrder: 0,
    originalFilename: 'sample.pdf',
    mimeType: 'application/pdf',
    fileSize: 1024,
    storagePath: null,
    externalUrl: null,
    externalDomain: null,
    thumbnailPath: null,
    thumbnailUrl: null,
    noteContent: null,
    extractedText: '',
    offlineAvailability: 'local-only',
    pinnedOffline: true,
    lastViewedAt: null,
    createdAt: now,
    updatedAt: now,
    ...overrides,
  });

  const sampleList: Resource[] = [
    mkRes({ id: 'first', title: 'Lecture 1 Intro', createdAt: olderDay }),
    mkRes({
      id: 'pinned_mid',
      title: 'Syllabus Formula Sheet',
      createdAt: yesterdayEvening,
      isPinned: true,
      pinnedAt: yesterdayEvening + 5000,
    }),
    mkRes({ id: 'middle', title: 'Lecture 2 Trees', createdAt: yesterdayEvening, resourceType: 'note' }),
    mkRes({ id: 'latest', title: 'Lecture 3 Graphs', createdAt: todayMorning }),
  ];

  it('orders first-added vs last-added while keeping pinned resources at top', () => {
    const lastAdded = organizeResources(sampleList, { sortMode: 'last-added', nowMs: now });
    expect(lastAdded.pinned.map((r) => r.id)).toEqual(['pinned_mid']);
    expect(lastAdded.unpinned.map((r) => r.id)).toEqual(['latest', 'middle', 'first']);

    const firstAdded = organizeResources(sampleList, { sortMode: 'first-added', nowMs: now });
    expect(firstAdded.pinned.map((r) => r.id)).toEqual(['pinned_mid']);
    expect(firstAdded.unpinned.map((r) => r.id)).toEqual(['first', 'middle', 'latest']);

    const alpha = organizeResources(sampleList, { sortMode: 'a-to-z', nowMs: now });
    expect(alpha.unpinned.map((r) => r.title)).toEqual([
      'Lecture 1 Intro',
      'Lecture 2 Trees',
      'Lecture 3 Graphs',
    ]);
  });

  it('groups resources cleanly date-wise with Today/Yesterday labels and supports ascending/descending date order & filtering', () => {
    expect(formatDateGroupLabel(formatLocalDateKey(todayMorning), now)).toContain('Today');
    expect(formatDateGroupLabel(formatLocalDateKey(yesterdayEvening), now)).toContain('Yesterday');

    const descGroups = organizeResources(sampleList, {
      sortMode: 'date-wise',
      dateDirection: 'desc',
      nowMs: now,
    });
    expect(descGroups.pinned).toHaveLength(1);
    expect(descGroups.dateGroups.map((g) => g.items[0].id)).toEqual(['latest', 'middle', 'first']);
    expect(descGroups.availableDates).toHaveLength(3);

    const ascGroups = organizeResources(sampleList, {
      sortMode: 'date-wise',
      dateDirection: 'asc',
      nowMs: now,
    });
    expect(ascGroups.dateGroups.map((g) => g.items[0].id)).toEqual(['first', 'middle', 'latest']);

    const filteredByDay = organizeResources(sampleList, {
      sortMode: 'date-wise',
      dateFilter: formatLocalDateKey(yesterdayEvening),
      nowMs: now,
    });
    expect(filteredByDay.totalFiltered).toBe(2);

    const counts = getResourceCategoryCounts(sampleList);
    expect(counts.all).toBe(4);
    expect(counts.pinned).toBe(1);
    expect(counts.pdf).toBe(3);
    expect(counts.note).toBe(1);
  });
});

describe('storageMetrics shared Firebase project quota aggregation', () => {
  const mkCloudResource = (id: string, fileSize: number, synced = true): Resource => ({
    id,
    title: id,
    description: '',
    resourceType: 'pdf',
    subjectId: 'sub1',
    semesterId: 'sem1',
    academicYearId: 'yr1',
    unitNumber: null,
    tags: [],
    isFavorite: false,
    displayOrder: 0,
    originalFilename: `${id}.pdf`,
    mimeType: 'application/pdf',
    fileSize,
    storagePath: synced ? `firestore://uid/resources/${id}/${id}.pdf` : null,
    externalUrl: null,
    externalDomain: null,
    thumbnailPath: null,
    thumbnailUrl: null,
    noteContent: null,
    extractedText: '',
    offlineAvailability: synced ? 'cached' : 'pending-upload',
    pinnedOffline: true,
    lastViewedAt: null,
    createdAt: 1000,
    updatedAt: 1000,
  });

  it('aggregates storage across multiple Gmail accounts into the single 1 GB Spark pool without double counting', () => {
    const mb = 1024 * 1024;
    const mail1Uid = 'uid_mail_1';
    const mail2Uid = 'uid_mail_2';

    const mail2ActiveResources = [
      mkCloudResource('m2_pdf', 30 * mb, true),
      mkCloudResource('m2_pending', 10 * mb, false),
    ];

    const mail1LocalCached = [mkCloudResource('m1_pdf', 110 * mb, true)];

    const cloudVaults: VaultSharingConfig[] = [
      {
        vaultId: mail1Uid,
        ownerUid: mail1Uid,
        ownerEmail: 'first@gmail.com',
        ownerName: 'First',
        collaborators: [],
        passcode: 'SV-111111',
        updatedAt: 1000,
      },
      {
        vaultId: mail2Uid,
        ownerUid: mail2Uid,
        ownerEmail: 'second@gmail.com',
        ownerName: 'Second',
        collaborators: [],
        passcode: 'SV-222222',
        storageUsage: {
          rawBytes: 30 * mb,
          encodedBytes: Math.ceil((30 * mb * 4) / 3),
          resourceCount: 1,
          updatedAt: 1000,
        },
        updatedAt: 1000,
      },
    ];

    const localMap = new Map<string, Resource[]>([
      [mail1Uid, mail1LocalCached],
      [mail2Uid, mail2ActiveResources],
    ]);

    const summary = aggregateProjectStorageUsage({
      myUid: mail2Uid,
      activeUid: mail2Uid,
      activeResources: mail2ActiveResources,
      cloudVaults,
      localResourcesByUid: localMap,
    });

    expect(summary.currentAccountRawBytes).toBe(30 * mb);
    expect(summary.otherAccountsRawBytes).toBe(110 * mb);
    expect(summary.totalProjectRawBytes).toBe(140 * mb);
    expect(summary.otherAccountCount).toBe(1);
    expect(summary.currentAccountBreakdown.pendingLocalBytes).toBe(10 * mb);
    expect(summary.totalProjectEncodedBytes).toBe(
      Math.ceil((30 * mb * 4) / 3) + Math.ceil((110 * mb * 4) / 3),
    );
    expect(summary.remainingEncodedBytes).toBe(
      SPARK_TOTAL_QUOTA_BYTES - summary.totalProjectEncodedBytes,
    );

    const ownStats = computeAccountStorageUsage(mail2ActiveResources);
    expect(ownStats.syncedResourceCount).toBe(1);
    expect(ownStats.pendingCount).toBe(1);
    expect(ownStats.pdfBytes).toBe(40 * mb);
  });
});
