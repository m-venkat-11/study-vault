import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  writeBatch,
  type DocumentData,
} from 'firebase/firestore';
import {
  deleteObject,
  getBlob,
  ref,
} from 'firebase/storage';
import { db, storage } from '../lib/firebase';
import type {
  AcademicYear,
  Resource,
  Semester,
  StudyTask,
  Subject,
  Tag,
  UserProfile,
  VaultSharingConfig,
} from '../types/models';

function toEpochMillis(value: unknown, fallback = Date.now()): number {
  if (typeof value === 'number') return value;
  if (value instanceof Timestamp) return value.toMillis();
  if (value && typeof value === 'object' && 'toMillis' in value) {
    return (value as { toMillis: () => number }).toMillis();
  }
  return fallback;
}

function normalizeDoc<T extends { createdAt?: unknown; updatedAt?: unknown }>(
  raw: DocumentData,
): T {
  return {
    ...raw,
    createdAt: toEpochMillis(raw.createdAt),
    updatedAt: toEpochMillis(raw.updatedAt),
  } as T;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = reader.result as string;
      const base64 = result.includes(',') ? result.split(',')[1] : result;
      resolve(base64);
    };
    reader.onerror = reject;
    reader.readAsDataURL(blob);
  });
}

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binaryString = atob(base64);
  const bytes = new Uint8Array(binaryString.length);
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export const firestoreRepo = {
  isAvailable(): boolean {
    return Boolean(db);
  },

  async getUserProfile(uid: string): Promise<UserProfile | null> {
    if (!db) return null;
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    return normalizeDoc<UserProfile>(snap.data());
  },

  async saveUserProfile(profile: UserProfile): Promise<void> {
    if (!db) return;
    await setDoc(
      doc(db, 'users', profile.uid),
      {
        ...profile,
        serverUpdatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  },

  async fetchWorkspaceSnapshot(uid: string): Promise<{
    academicYears: AcademicYear[];
    semesters: Semester[];
    subjects: Subject[];
    resources: Resource[];
    tags: Tag[];
    tasks: StudyTask[];
  }> {
    if (!db) {
      return {
        academicYears: [],
        semesters: [],
        subjects: [],
        resources: [],
        tags: [],
        tasks: [],
      };
    }

    const yearsSnap = await getDocs(collection(db, 'users', uid, 'academicYears'));
    const academicYears = yearsSnap.docs.map((d) =>
      normalizeDoc<AcademicYear>({ id: d.id, ...d.data() }),
    );

    const semesterLists = await Promise.all(
      academicYears.map(async (year) => {
        const semSnap = await getDocs(
          collection(db!, 'users', uid, 'academicYears', year.id, 'semesters'),
        );
        return semSnap.docs.map((d) => normalizeDoc<Semester>({ id: d.id, ...d.data() }));
      }),
    );
    const semesters = semesterLists.flat();

    const [subjSnap, resSnap, tagSnap, taskSnap] = await Promise.all([
      getDocs(collection(db, 'users', uid, 'subjects')),
      getDocs(collection(db, 'users', uid, 'resources')),
      getDocs(collection(db, 'users', uid, 'tags')),
      getDocs(collection(db, 'users', uid, 'tasks')),
    ]);

    return {
      academicYears,
      semesters,
      subjects: subjSnap.docs.map((d) => normalizeDoc<Subject>({ id: d.id, ...d.data() })),
      resources: resSnap.docs.map((d) => normalizeDoc<Resource>({ id: d.id, ...d.data() })),
      tags: tagSnap.docs.map((d) => normalizeDoc<Tag>({ id: d.id, ...d.data() })),
      tasks: taskSnap.docs.map((d) => normalizeDoc<StudyTask>({ id: d.id, ...d.data() })),
    };
  },

  async upsertAcademicYear(uid: string, year: AcademicYear): Promise<void> {
    if (!db) return;
    await setDoc(
      doc(db, 'users', uid, 'academicYears', year.id),
      { ...year, serverUpdatedAt: serverTimestamp() },
      { merge: true },
    );
  },

  async deleteAcademicYear(uid: string, yearId: string): Promise<void> {
    if (!db) return;
    await deleteDoc(doc(db, 'users', uid, 'academicYears', yearId));
  },

  async upsertSemester(uid: string, semester: Semester): Promise<void> {
    if (!db) return;
    await setDoc(
      doc(db, 'users', uid, 'academicYears', semester.academicYearId, 'semesters', semester.id),
      { ...semester, serverUpdatedAt: serverTimestamp() },
      { merge: true },
    );
  },

  async deleteSemester(uid: string, academicYearId: string, semesterId: string): Promise<void> {
    if (!db) return;
    await deleteDoc(
      doc(db, 'users', uid, 'academicYears', academicYearId, 'semesters', semesterId),
    );
  },

  async upsertSubject(uid: string, subject: Subject): Promise<void> {
    if (!db) return;
    await setDoc(
      doc(db, 'users', uid, 'subjects', subject.id),
      { ...subject, serverUpdatedAt: serverTimestamp() },
      { merge: true },
    );
  },

  async deleteSubject(uid: string, subjectId: string): Promise<void> {
    if (!db) return;
    await deleteDoc(doc(db, 'users', uid, 'subjects', subjectId));
  },

  async upsertResource(uid: string, resource: Resource): Promise<void> {
    if (!db) return;
    await setDoc(
      doc(db, 'users', uid, 'resources', resource.id),
      { ...resource, serverUpdatedAt: serverTimestamp() },
      { merge: true },
    );
  },

  async deleteResourceDoc(uid: string, resourceId: string): Promise<void> {
    if (!db) return;
    await deleteDoc(doc(db, 'users', uid, 'resources', resourceId));
  },

  async upsertTag(uid: string, tag: Tag): Promise<void> {
    if (!db) return;
    await setDoc(
      doc(db, 'users', uid, 'tags', tag.id),
      { ...tag, serverUpdatedAt: serverTimestamp() },
      { merge: true },
    );
  },

  async deleteTag(uid: string, tagId: string): Promise<void> {
    if (!db) return;
    await deleteDoc(doc(db, 'users', uid, 'tags', tagId));
  },

  async upsertTask(uid: string, task: StudyTask): Promise<void> {
    if (!db) return;
    await setDoc(
      doc(db, 'users', uid, 'tasks', task.id),
      { ...task, serverUpdatedAt: serverTimestamp() },
      { merge: true },
    );
  },

  async deleteTask(uid: string, taskId: string): Promise<void> {
    if (!db) return;
    await deleteDoc(doc(db, 'users', uid, 'tasks', taskId));
  },

  uploadResourceBlob(
    uid: string,
    resourceId: string,
    filename: string,
    blob: Blob,
    mimeType: string,
    onProgress?: (percent: number) => void,
  ): {
    storagePath: string;
    task: { cancel: () => void };
    promise: Promise<string>;
  } {
    const safeName = filename.replace(/[/\\]/g, '_');
    const storagePath = `firestore://${uid}/resources/${resourceId}/${safeName}`;
    let isCancelled = false;

    const task = {
      cancel: () => {
        isCancelled = true;
      },
    };

    const promise = (async () => {
      if (!db) {
        throw new Error('Cloud Firestore is not initialized.');
      }

      onProgress?.(5);
      const base64 = await blobToBase64(blob);
      if (isCancelled) throw new Error('Upload cancelled');

      const CHUNK_SIZE = 500000; // ~375KB raw bytes per chunk, well within Firestore 1MB doc limit
      const totalChunks = Math.ceil(base64.length / CHUNK_SIZE) || 1;

      // Write chunks into subcollection users/{uid}/file_blobs/{resourceId}/chunks/{chunkId}
      for (let i = 0; i < totalChunks; i++) {
        if (isCancelled) throw new Error('Upload cancelled');
        const chunkData = base64.slice(i * CHUNK_SIZE, (i + 1) * CHUNK_SIZE);
        await setDoc(
          doc(db, 'users', uid, 'file_blobs', resourceId, 'chunks', String(i).padStart(4, '0')),
          {
            chunkIndex: i,
            totalChunks,
            data: chunkData,
            serverUpdatedAt: serverTimestamp(),
          },
        );
        const progress = Math.min(95, Math.round(((i + 1) / totalChunks) * 95));
        onProgress?.(progress);
      }

      // Save parent metadata manifest
      await setDoc(
        doc(db, 'users', uid, 'file_blobs', resourceId),
        {
          resourceId,
          filename: safeName,
          mimeType,
          size: blob.size,
          totalChunks,
          serverUpdatedAt: serverTimestamp(),
        },
        { merge: true },
      );

      onProgress?.(100);
      return storagePath;
    })();

    return { storagePath, task, promise };
  },

  async fetchStorageBlob(storagePath: string): Promise<Blob> {
    if (!storagePath) {
      throw new Error('Invalid storage path');
    }

    // 1. If it's a Firestore chunked path
    if (storagePath.startsWith('firestore://')) {
      if (!db) throw new Error('Cloud Firestore is not available');
      // Format: firestore://${uid}/resources/${resourceId}/${safeName}
      const parts = storagePath.replace('firestore://', '').split('/');
      const uid = parts[0];
      const resourceId = parts[2];

      const manifestSnap = await getDoc(doc(db, 'users', uid, 'file_blobs', resourceId));
      const manifest = manifestSnap.exists() ? manifestSnap.data() : null;
      const mimeType = manifest?.mimeType || 'application/octet-stream';

      const chunksSnap = await getDocs(
        collection(db, 'users', uid, 'file_blobs', resourceId, 'chunks'),
      );
      if (chunksSnap.empty) {
        throw new Error('File blob chunks not found in Firestore.');
      }

      const sortedDocs = chunksSnap.docs.sort((a, b) => {
        const idxA = Number(a.data().chunkIndex ?? 0);
        const idxB = Number(b.data().chunkIndex ?? 0);
        return idxA - idxB;
      });

      const fullBase64 = sortedDocs.map((d) => d.data().data || '').join('');
      return base64ToBlob(fullBase64, mimeType);
    }

    // 2. Legacy / Firebase Storage bucket path fallback
    if (storage) {
      try {
        return await getBlob(ref(storage, storagePath));
      } catch {
        // Fallback
      }
    }

    throw new Error('File storage is not accessible on the free Spark plan.');
  },

  async deleteStorageFile(storagePath: string | null): Promise<void> {
    if (!storagePath) return;

    if (storagePath.startsWith('firestore://')) {
      if (!db) return;
      try {
        const parts = storagePath.replace('firestore://', '').split('/');
        const uid = parts[0];
        const resourceId = parts[2];

        // Delete all chunks
        const chunksSnap = await getDocs(
          collection(db, 'users', uid, 'file_blobs', resourceId, 'chunks'),
        );
        const batch = writeBatch(db);
        chunksSnap.docs.forEach((d) => batch.delete(d.ref));
        batch.delete(doc(db, 'users', uid, 'file_blobs', resourceId));
        await batch.commit();
      } catch {
        // Non-blocking cleanup
      }
      return;
    }

    // Legacy Storage bucket cleanup if storage is available
    if (storage) {
      try {
        await deleteObject(ref(storage, storagePath));
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        if (code !== 'storage/object-not-found') {
          // ignore
        }
      }
    }
  },

  async deleteAllUserFirestoreData(uid: string): Promise<void> {
    if (!db) return;
    const snap = await this.fetchWorkspaceSnapshot(uid);
    const batch = writeBatch(db);
    for (const r of snap.resources) {
      batch.delete(doc(db, 'users', uid, 'resources', r.id));
    }
    for (const s of snap.subjects) {
      batch.delete(doc(db, 'users', uid, 'subjects', s.id));
    }
    for (const sem of snap.semesters) {
      batch.delete(
        doc(db, 'users', uid, 'academicYears', sem.academicYearId, 'semesters', sem.id),
      );
    }
    for (const yr of snap.academicYears) {
      batch.delete(doc(db, 'users', uid, 'academicYears', yr.id));
    }
    for (const tag of snap.tags) {
      batch.delete(doc(db, 'users', uid, 'tags', tag.id));
    }
    for (const task of snap.tasks) {
      batch.delete(doc(db, 'users', uid, 'tasks', task.id));
    }
    batch.delete(doc(db, 'vault_sharing', uid));
    batch.delete(doc(db, 'users', uid));
    await batch.commit();
  },

  async listAllVaultSharing(): Promise<VaultSharingConfig[]> {
    if (!db) return [];
    try {
      const snap = await getDocs(collection(db, 'vault_sharing'));
      return snap.docs.map((d) => normalizeDoc<VaultSharingConfig>(d.data()));
    } catch {
      return [];
    }
  },

  async getVaultSharing(vaultId: string): Promise<VaultSharingConfig | null> {
    if (!db) return null;
    try {
      const snap = await getDoc(doc(db, 'vault_sharing', vaultId));
      if (!snap.exists()) return null;
      return normalizeDoc<VaultSharingConfig>(snap.data());
    } catch {
      return null;
    }
  },

  async saveVaultSharing(config: VaultSharingConfig): Promise<void> {
    if (!db) return;
    const collaboratorEmails = (config.collaborators || [])
      .map((c) => c.email.trim().toLowerCase())
      .filter(Boolean);
    await setDoc(
      doc(db, 'vault_sharing', config.vaultId),
      {
        ...config,
        collaboratorEmails,
        serverUpdatedAt: serverTimestamp(),
      },
      { merge: true },
    );
  },

  async findVaultsSharedWithEmail(email: string): Promise<VaultSharingConfig[]> {
    if (!db || !email.trim()) return [];
    try {
      const clean = email.trim().toLowerCase();
      const q = query(
        collection(db, 'vault_sharing'),
        where('collaboratorEmails', 'array-contains', clean),
      );
      const snap = await getDocs(q);
      return snap.docs.map((d) => normalizeDoc<VaultSharingConfig>(d.data()));
    } catch {
      return [];
    }
  },

  async findVaultByPasscode(passcode: string): Promise<VaultSharingConfig | null> {
    if (!db) return null;
    try {
      const q = query(
        collection(db, 'vault_sharing'),
        where('passcode', '==', passcode.trim().toUpperCase()),
      );
      const snap = await getDocs(q);
      if (snap.empty) return null;
      return normalizeDoc<VaultSharingConfig>(snap.docs[0].data());
    } catch {
      return null;
    }
  },
};
