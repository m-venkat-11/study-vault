import { localDb } from '../db/indexedDb';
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
import { firestoreRepo } from './firestoreRepository';

export function mergeWithConflictDetection<T extends { id: string; updatedAt: number }>(
  localItems: T[],
  remoteItems: T[],
  pendingQueueIds: Set<string>,
  entityType: SyncConflict['entityType'],
): {
  merged: T[];
  conflicts: SyncConflict[];
} {
  const localMap = new Map(localItems.map((i) => [i.id, i]));
  const remoteMap = new Map(remoteItems.map((i) => [i.id, i]));
  const allIds = new Set([...localMap.keys(), ...remoteMap.keys()]);

  const merged: T[] = [];
  const conflicts: SyncConflict[] = [];

  for (const id of allIds) {
    const local = localMap.get(id);
    const remote = remoteMap.get(id);

    if (local && !remote) {
      if (pendingQueueIds.has(id)) {
        merged.push(local);
      }
      continue;
    }

    if (!local && remote) {
      merged.push(remote);
      continue;
    }

    if (local && remote) {
      if (pendingQueueIds.has(id) && remote.updatedAt > local.updatedAt) {
        conflicts.push({
          id: `${entityType}:${id}`,
          entityType,
          entityId: id,
          localUpdatedAt: local.updatedAt,
          remoteUpdatedAt: remote.updatedAt,
          localRecord: local,
          remoteRecord: remote,
        });
        merged.push(local);
      } else if (remote.updatedAt > local.updatedAt) {
        merged.push(remote);
      } else {
        merged.push(local);
      }
    }
  }

  return { merged, conflicts };
}

export async function enqueueSyncMutation(
  uid: string,
  item: Omit<SyncQueueItem, 'retryCount' | 'createdAt' | 'updatedAt' | 'status'>,
): Promise<void> {
  const now = Date.now();
  await localDb.putScoped<SyncQueueItem>('syncQueue', uid, {
    ...item,
    status: 'pending',
    retryCount: 0,
    createdAt: now,
    updatedAt: now,
  });
}

export async function processSyncQueue(uid: string): Promise<{
  processed: number;
  failed: number;
}> {
  if (!firestoreRepo.isAvailable()) {
    return { processed: 0, failed: 0 };
  }

  const queue = await localDb.listScoped<SyncQueueItem>('syncQueue', uid);
  queue.sort((a, b) => a.createdAt - b.createdAt);

  let processed = 0;
  let failed = 0;

  for (const item of queue) {
    if (item.status === 'conflict') continue;

    try {
      await localDb.putScoped<SyncQueueItem>('syncQueue', uid, {
        ...item,
        status: 'syncing',
        updatedAt: Date.now(),
      });

      if (item.operation === 'upload-file') {
        const resource = item.payload as Resource;
        const blobRec = await localDb.getFileBlob(uid, item.entityId);
        if (blobRec) {
          const upload = firestoreRepo.uploadResourceBlob(
            uid,
            item.entityId,
            blobRec.filename,
            blobRec.blob,
            blobRec.mimeType,
          );
          const storagePath = await upload.promise;
          const updatedResource: Resource = {
            ...resource,
            storagePath,
            offlineAvailability: 'cached',
            updatedAt: Date.now(),
          };
          await firestoreRepo.upsertResource(uid, updatedResource);
          await localDb.putScoped('resources', uid, updatedResource);
        }
      } else if (item.operation === 'upsert') {
        switch (item.entityType) {
          case 'profile':
            await firestoreRepo.saveUserProfile(item.payload as UserProfile);
            break;
          case 'academicYear':
            await firestoreRepo.upsertAcademicYear(uid, item.payload as AcademicYear);
            break;
          case 'semester':
            await firestoreRepo.upsertSemester(uid, item.payload as Semester);
            break;
          case 'subject':
            await firestoreRepo.upsertSubject(uid, item.payload as Subject);
            break;
          case 'resource':
            await firestoreRepo.upsertResource(uid, item.payload as Resource);
            break;
          case 'tag':
            await firestoreRepo.upsertTag(uid, item.payload as Tag);
            break;
          case 'task':
            await firestoreRepo.upsertTask(uid, item.payload as StudyTask);
            break;
        }
      } else if (item.operation === 'delete') {
        switch (item.entityType) {
          case 'academicYear':
            await firestoreRepo.deleteAcademicYear(uid, item.entityId);
            break;
          case 'semester': {
            const sem = item.payload as { academicYearId: string };
            await firestoreRepo.deleteSemester(uid, sem.academicYearId, item.entityId);
            break;
          }
          case 'subject':
            await firestoreRepo.deleteSubject(uid, item.entityId);
            break;
          case 'resource': {
            const resPayload = item.payload as { storagePath?: string | null; thumbnailPath?: string | null } | undefined;
            await firestoreRepo.deleteStorageFile(resPayload?.storagePath ?? null);
            await firestoreRepo.deleteStorageFile(resPayload?.thumbnailPath ?? null);
            await firestoreRepo.deleteResourceDoc(uid, item.entityId);
            break;
          }
          case 'tag':
            await firestoreRepo.deleteTag(uid, item.entityId);
            break;
          case 'task':
            await firestoreRepo.deleteTask(uid, item.entityId);
            break;
        }
      }

      await localDb.deleteScoped('syncQueue', uid, item.id);
      processed += 1;
    } catch (err) {
      failed += 1;
      await localDb.putScoped<SyncQueueItem>('syncQueue', uid, {
        ...item,
        status: 'error',
        retryCount: item.retryCount + 1,
        errorMessage: err instanceof Error ? err.message : 'Sync failed',
        updatedAt: Date.now(),
      });
    }
  }

  return { processed, failed };
}
