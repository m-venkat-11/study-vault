import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type {
  AcademicYear,
  Resource,
  Semester,
  StudyTask,
  Subject,
  SyncConflict,
  SyncQueueItem,
  Tag,
  UserProfile,
} from '../types/models';

export interface StoredBlobRecord {
  key: string; // `${uid}:${resourceId}`
  uid: string;
  resourceId: string;
  blob: Blob;
  filename: string;
  mimeType: string;
  size: number;
  updatedAt: number;
}

export interface StoredThumbnailRecord {
  key: string; // `${uid}:${resourceId}`
  uid: string;
  resourceId: string;
  dataUrl: string;
  updatedAt: number;
}

export interface ShareHandoffRecord {
  id: string;
  title?: string;
  text?: string;
  url?: string;
  files: Array<{ name: string; type: string; blob: Blob }>;
  createdAt: number;
}

interface ScopedRecord<T> {
  key: string; // `${uid}:${id}`
  uid: string;
  data: T;
}

interface StudyVaultDB extends DBSchema {
  profiles: {
    key: string;
    value: UserProfile;
  };
  academicYears: {
    key: string;
    value: ScopedRecord<AcademicYear>;
    indexes: { 'by-uid': string };
  };
  semesters: {
    key: string;
    value: ScopedRecord<Semester>;
    indexes: { 'by-uid': string };
  };
  subjects: {
    key: string;
    value: ScopedRecord<Subject>;
    indexes: { 'by-uid': string };
  };
  resources: {
    key: string;
    value: ScopedRecord<Resource>;
    indexes: { 'by-uid': string };
  };
  tags: {
    key: string;
    value: ScopedRecord<Tag>;
    indexes: { 'by-uid': string };
  };
  tasks: {
    key: string;
    value: ScopedRecord<StudyTask>;
    indexes: { 'by-uid': string };
  };
  fileBlobs: {
    key: string;
    value: StoredBlobRecord;
    indexes: { 'by-uid': string };
  };
  thumbnails: {
    key: string;
    value: StoredThumbnailRecord;
    indexes: { 'by-uid': string };
  };
  syncQueue: {
    key: string;
    value: ScopedRecord<SyncQueueItem>;
    indexes: { 'by-uid': string };
  };
  conflicts: {
    key: string;
    value: ScopedRecord<SyncConflict>;
    indexes: { 'by-uid': string };
  };
  shareHandoff: {
    key: string;
    value: ShareHandoffRecord;
  };
}

const DB_NAME = 'studyvault-db';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<StudyVaultDB>> | null = null;

export function getDb(): Promise<IDBPDatabase<StudyVaultDB>> {
  if (!dbPromise) {
    dbPromise = openDB<StudyVaultDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('profiles')) {
          db.createObjectStore('profiles', { keyPath: 'uid' });
        }
        const scopedStores = [
          'academicYears',
          'semesters',
          'subjects',
          'resources',
          'tags',
          'tasks',
          'fileBlobs',
          'thumbnails',
          'syncQueue',
          'conflicts',
        ] as const;

        for (const name of scopedStores) {
          if (!db.objectStoreNames.contains(name)) {
            const store = db.createObjectStore(name, { keyPath: 'key' });
            store.createIndex('by-uid', 'uid');
          }
        }

        if (!db.objectStoreNames.contains('shareHandoff')) {
          db.createObjectStore('shareHandoff', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export function resetDbConnectionForTests(): void {
  dbPromise = null;
}

const scopedKey = (uid: string, id: string) => `${uid}:${id}`;

export const localDb = {
  async getProfile(uid: string): Promise<UserProfile | undefined> {
    const db = await getDb();
    return db.get('profiles', uid);
  },

  async putProfile(profile: UserProfile): Promise<void> {
    const db = await getDb();
    await db.put('profiles', profile);
  },

  async getScoped<T>(
    storeName:
      | 'academicYears'
      | 'semesters'
      | 'subjects'
      | 'resources'
      | 'tags'
      | 'tasks'
      | 'syncQueue'
      | 'conflicts',
    uid: string,
    id: string,
  ): Promise<T | undefined> {
    const db = await getDb();
    const row = await db.get(storeName, scopedKey(uid, id));
    return row?.data as T | undefined;
  },

  async listScoped<T>(
    storeName:
      | 'academicYears'
      | 'semesters'
      | 'subjects'
      | 'resources'
      | 'tags'
      | 'tasks'
      | 'syncQueue'
      | 'conflicts',
    uid: string,
  ): Promise<T[]> {
    const db = await getDb();
    const rows = await db.getAllFromIndex(storeName, 'by-uid', uid);
    return rows.map((row) => row.data as T);
  },

  async putScoped<T extends { id: string }>(
    storeName:
      | 'academicYears'
      | 'semesters'
      | 'subjects'
      | 'resources'
      | 'tags'
      | 'tasks'
      | 'syncQueue'
      | 'conflicts',
    uid: string,
    data: T,
  ): Promise<void> {
    const db = await getDb();
    await db.put(storeName, {
      key: scopedKey(uid, data.id),
      uid,
      data: data as never,
    });
  },

  async bulkPutScoped<T extends { id: string }>(
    storeName:
      | 'academicYears'
      | 'semesters'
      | 'subjects'
      | 'resources'
      | 'tags'
      | 'tasks'
      | 'syncQueue'
      | 'conflicts',
    uid: string,
    items: T[],
  ): Promise<void> {
    if (items.length === 0) return;
    const db = await getDb();
    const tx = db.transaction(storeName, 'readwrite');
    for (const item of items) {
      await tx.store.put({
        key: scopedKey(uid, item.id),
        uid,
        data: item as never,
      });
    }
    await tx.done;
  },

  async deleteScoped(
    storeName:
      | 'academicYears'
      | 'semesters'
      | 'subjects'
      | 'resources'
      | 'tags'
      | 'tasks'
      | 'syncQueue'
      | 'conflicts',
    uid: string,
    id: string,
  ): Promise<void> {
    const db = await getDb();
    await db.delete(storeName, scopedKey(uid, id));
  },

  async putFileBlob(record: Omit<StoredBlobRecord, 'key'>): Promise<void> {
    const db = await getDb();
    await db.put('fileBlobs', {
      ...record,
      key: scopedKey(record.uid, record.resourceId),
    });
  },

  async getFileBlob(uid: string, resourceId: string): Promise<StoredBlobRecord | undefined> {
    const db = await getDb();
    return db.get('fileBlobs', scopedKey(uid, resourceId));
  },

  async deleteFileBlob(uid: string, resourceId: string): Promise<void> {
    const db = await getDb();
    await db.delete('fileBlobs', scopedKey(uid, resourceId));
  },

  async listFileBlobs(uid: string): Promise<StoredBlobRecord[]> {
    const db = await getDb();
    return db.getAllFromIndex('fileBlobs', 'by-uid', uid);
  },

  async putThumbnail(uid: string, resourceId: string, dataUrl: string): Promise<void> {
    const db = await getDb();
    await db.put('thumbnails', {
      key: scopedKey(uid, resourceId),
      uid,
      resourceId,
      dataUrl,
      updatedAt: Date.now(),
    });
  },

  async getThumbnail(uid: string, resourceId: string): Promise<string | null> {
    const db = await getDb();
    const rec = await db.get('thumbnails', scopedKey(uid, resourceId));
    return rec?.dataUrl ?? null;
  },

  async deleteThumbnail(uid: string, resourceId: string): Promise<void> {
    const db = await getDb();
    await db.delete('thumbnails', scopedKey(uid, resourceId));
  },

  async getStorageStats(uid: string): Promise<{
    cachedFileCount: number;
    cachedBytes: number;
    quotaBytes: number | null;
    usageBytes: number | null;
  }> {
    const blobs = await this.listFileBlobs(uid);
    const cachedBytes = blobs.reduce((sum, b) => sum + b.size, 0);
    let quotaBytes: number | null = null;
    let usageBytes: number | null = null;
    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      try {
        const est = await navigator.storage.estimate();
        quotaBytes = est.quota ?? null;
        usageBytes = est.usage ?? null;
      } catch {
        // Ignore if unsupported
      }
    }
    return {
      cachedFileCount: blobs.length,
      cachedBytes,
      quotaBytes,
      usageBytes,
    };
  },

  async clearAllUserData(uid: string): Promise<void> {
    const db = await getDb();
    await db.delete('profiles', uid);
    const scopedStores = [
      'academicYears',
      'semesters',
      'subjects',
      'resources',
      'tags',
      'tasks',
      'fileBlobs',
      'thumbnails',
      'syncQueue',
      'conflicts',
    ] as const;

    for (const storeName of scopedStores) {
      const tx = db.transaction(storeName, 'readwrite');
      const keys = await tx.store.index('by-uid').getAllKeys(uid);
      for (const key of keys) {
        await tx.store.delete(key);
      }
      await tx.done;
    }
  },

  async listAllResourcesWithUid(): Promise<Array<{ uid: string; data: Resource }>> {
    const db = await getDb();
    const rows = await db.getAll('resources');
    return rows.map((row) => ({ uid: row.uid, data: row.data }));
  },

  async listShareHandoffs(): Promise<ShareHandoffRecord[]> {
    const db = await getDb();
    return db.getAll('shareHandoff');
  },

  async deleteShareHandoff(id: string): Promise<void> {
    const db = await getDb();
    await db.delete('shareHandoff', id);
  },
};
