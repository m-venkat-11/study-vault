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
  uploadBytesResumable,
  type UploadTask,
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

export const firestoreRepo = {
  isAvailable(): boolean {
    return Boolean(db && storage);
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
    task: UploadTask;
    promise: Promise<string>;
  } {
    if (!storage) {
      throw new Error('Firebase Storage is not configured.');
    }
    const safeName = filename.replace(/[/\\]/g, '_');
    const storagePath = `users/${uid}/resources/${resourceId}/${safeName}`;
    const storageRef = ref(storage, storagePath);
    const task = uploadBytesResumable(storageRef, blob, { contentType: mimeType });

    const promise = new Promise<string>((resolve, reject) => {
      task.on(
        'state_changed',
        (snapshot) => {
          if (snapshot.totalBytes > 0 && onProgress) {
            onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
          }
        },
        (err) => reject(err),
        () => resolve(storagePath),
      );
    });

    return { storagePath, task, promise };
  },

  async fetchStorageBlob(storagePath: string): Promise<Blob> {
    if (!storage) {
      throw new Error('Firebase Storage is not configured.');
    }
    return getBlob(ref(storage, storagePath));
  },

  async deleteStorageFile(storagePath: string | null): Promise<void> {
    if (!storage || !storagePath) return;
    try {
      await deleteObject(ref(storage, storagePath));
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code;
      if (code !== 'storage/object-not-found') {
        throw err;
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
    batch.delete(doc(db, 'users', uid));
    await batch.commit();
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
    await setDoc(
      doc(db, 'vault_sharing', config.vaultId),
      {
        ...config,
        serverUpdatedAt: serverTimestamp(),
      },
      { merge: true },
    );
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
