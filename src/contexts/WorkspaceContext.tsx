import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { localDb } from '../db/indexedDb';
import { firestoreRepo } from '../services/firestoreRepository';
import {
  extractPdfText,
  extractPlainText,
  generateImageThumbnail,
} from '../services/mediaProcessor';
import {
  classifyExternalUrl,
  detectFileResourceType,
  titleFromFilename,
} from '../services/resourceClassifier';
import {
  enqueueSyncMutation,
  formatSyncErrorMessage,
  mergeWithConflictDetection,
  processSyncQueue,
} from '../services/syncService';
import {
  aggregateProjectStorageUsage,
  computeAccountStorageUsage,
  type ProjectStorageSummary,
} from '../services/storageMetrics';
import { assertValidEntity, MAX_UPLOAD_SIZE_BYTES, sanitizeText } from '../services/validation';
import { generateSeedData } from '../services/seedAcademicData';
import { DEFAULT_TAG_NAMES } from '../styles/themeCatalog';
import type {
  AcademicYear,
  AccentVariant,
  GlobalSyncState,
  Resource,
  Semester,
  StudyTask,
  Subject,
  SubjectIconId,
  SyncConflict,
  SyncQueueItem,
  Tag,
  VaultSharingConfig,
} from '../types/models';
import type { StudyVaultBackupPayload } from '../services/exportService';
import { ACTIVE_VAULT_STORAGE_KEY, useAuth } from './AuthContext';
import { useTheme } from './ThemeContext';
import { useToast } from './ToastContext';

export interface ActiveUploadState {
  resourceId: string;
  filename: string;
  progress: number;
  status: 'uploading' | 'error' | 'cancelled';
  errorMessage?: string;
  cancel?: () => void;
}

interface WorkspaceContextValue {
  academicYears: AcademicYear[];
  semesters: Semester[];
  subjects: Subject[];
  resources: Resource[];
  tags: Tag[];
  tasks: StudyTask[];
  activeAcademicYearId: string | null;
  activeSemesterId: string | null;
  setActiveAcademicYearId: (id: string | null) => void;
  setActiveSemesterId: (id: string | null) => void;
  loadingWorkspace: boolean;
  isOnline: boolean;
  syncState: GlobalSyncState;
  lastSyncError: string | null;
  pendingSyncCount: number;
  conflicts: SyncConflict[];
  activeUploads: Record<string, ActiveUploadState>;
  syncNow: () => Promise<void>;
  resolveConflict: (conflictId: string, choice: 'local' | 'remote') => Promise<void>;
  seedMockupData: () => Promise<void>;

  // Academic Hierarchy
  createAcademicYear: (input: { name: string; startYear: number; endYear: number }) => Promise<AcademicYear>;
  updateAcademicYear: (id: string, patch: Partial<AcademicYear>) => Promise<void>;
  deleteAcademicYear: (id: string) => Promise<void>;
  createSemester: (input: {
    academicYearId: string;
    name: string;
    semesterNumber: number;
    startDate?: string | null;
    endDate?: string | null;
  }) => Promise<Semester>;
  updateSemester: (id: string, patch: Partial<Semester>) => Promise<void>;
  deleteSemester: (id: string) => Promise<void>;
  createSubject: (input: {
    name: string;
    description?: string;
    icon: SubjectIconId;
    color: AccentVariant;
    semesterId: string;
    academicYearId: string;
  }) => Promise<Subject>;
  updateSubject: (id: string, patch: Partial<Subject>) => Promise<void>;
  reorderSubjects: (orderedIds: string[]) => Promise<void>;
  deleteSubject: (id: string) => Promise<void>;

  // Resources
  uploadFiles: (
    files: File[],
    options: {
      subjectId: string | null;
      unitNumber?: number | null;
      tags?: string[];
      description?: string;
      customTitle?: string;
    },
  ) => Promise<Resource[]>;
  saveLinkResource: (input: {
    url: string;
    title?: string;
    description?: string;
    subjectId: string | null;
    unitNumber?: number | null;
    tags?: string[];
  }) => Promise<Resource>;
  saveNoteResource: (input: {
    title: string;
    noteContent: string;
    description?: string;
    subjectId: string | null;
    unitNumber?: number | null;
    tags?: string[];
  }) => Promise<Resource>;
  updateResource: (id: string, patch: Partial<Resource>) => Promise<void>;
  moveResources: (
    resourceIds: string[],
    target: { subjectId: string | null; unitNumber?: number | null },
  ) => Promise<void>;
  toggleFavorite: (resourceId: string) => Promise<void>;
  togglePin: (resourceId: string) => Promise<void>;
  markResourceViewed: (resourceId: string) => Promise<void>;
  retryFileUpload: (resourceId: string) => Promise<void>;
  cancelFileUpload: (resourceId: string) => void;
  toggleOfflinePin: (resourceId: string) => Promise<void>;
  getResourceBlob: (resource: Resource) => Promise<Blob | null>;
  deleteResources: (resourceIds: string[]) => Promise<void>;

  // Tags & Tasks
  createTag: (name: string, color?: AccentVariant) => Promise<Tag>;
  deleteTag: (tagId: string) => Promise<void>;
  createTask: (input: { title: string; subjectId: string; dueDate?: string | null }) => Promise<StudyTask>;
  toggleTask: (taskId: string) => Promise<void>;
  deleteTask: (taskId: string) => Promise<void>;
  importBackupSnapshot: (backup: StudyVaultBackupPayload) => Promise<void>;
  reloadLocalState: () => Promise<void>;

  // Vault Sharing & Multi-User Collaboration
  vaultSharing: VaultSharingConfig | null;
  availableSharedVaults: VaultSharingConfig[];
  projectStorageSummary: ProjectStorageSummary;
  activeVaultId: string | null;
  isSharedVaultActive: boolean;
  addCollaborator: (email: string) => Promise<void>;
  removeCollaborator: (email: string) => Promise<void>;
  generateNewPasscode: () => Promise<string>;
  connectSharedVaultByPasscode: (passcode: string) => Promise<{ success: boolean; ownerName?: string; error?: string }>;
  connectSharedVaultById: (vaultId: string) => Promise<{ success: boolean; ownerName?: string; error?: string }>;
  switchToMyVault: () => void;
}

const WorkspaceContext = createContext<WorkspaceContextValue | null>(null);

const makeId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export function WorkspaceProvider({ children }: { children: React.ReactNode }) {
  const { user, authMode, updateUserProfile } = useAuth();
  const { applyPreferencesFromProfile } = useTheme();
  const { showToast } = useToast();

  const [academicYears, setAcademicYears] = useState<AcademicYear[]>([]);
  const [semesters, setSemesters] = useState<Semester[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [resources, setResources] = useState<Resource[]>([]);
  const [tags, setTags] = useState<Tag[]>([]);
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [activeAcademicYearId, setActiveAcademicYearIdState] = useState<string | null>(null);
  const [activeSemesterId, setActiveSemesterIdState] = useState<string | null>(null);
  const [loadingWorkspace, setLoadingWorkspace] = useState(true);
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [syncState, setSyncState] = useState<GlobalSyncState>('local-only');
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [pendingSyncCount, setPendingSyncCount] = useState(0);
  const [conflicts, setConflicts] = useState<SyncConflict[]>([]);
  const [activeUploads, setActiveUploads] = useState<Record<string, ActiveUploadState>>({});

  const myUid = user?.uid ?? null;
  const vaultStorageKey = useCallback(
    (ownerUid: string) => `${ACTIVE_VAULT_STORAGE_KEY}_${ownerUid}`,
    [],
  );

  const [activeVaultId, setActiveVaultId] = useState<string | null>(() => {
    try {
      return myUid ? localStorage.getItem(`${ACTIVE_VAULT_STORAGE_KEY}_${myUid}`) || null : null;
    } catch {
      return null;
    }
  });
  const [vaultSharing, setVaultSharing] = useState<VaultSharingConfig | null>(null);
  const [availableSharedVaults, setAvailableSharedVaults] = useState<VaultSharingConfig[]>([]);
  const [cloudVaultsList, setCloudVaultsList] = useState<VaultSharingConfig[]>([]);
  const [localResourcesByUid, setLocalResourcesByUid] = useState<Map<string, Resource[]>>(
    () => new Map(),
  );

  const uploadCancelRefs = useRef<Record<string, () => void>>({});
  const uploadChainRef = useRef<Promise<void>>(Promise.resolve());
  const cloudFetchErrorRef = useRef<string | null>(null);
  const subjectsRef = useRef<Subject[]>([]);
  subjectsRef.current = subjects;

  const uid = activeVaultId || myUid;
  const isSharedVaultActive = Boolean(activeVaultId && activeVaultId !== myUid);
  const canUseCloud = authMode === 'firebase' && firestoreRepo.isAvailable();

  // Reset active vault & cancel in-flight uploads whenever signed-in user switches accounts
  useEffect(() => {
    Object.values(uploadCancelRefs.current).forEach((cancel) => {
      try {
        cancel();
      } catch {
        // ignore
      }
    });
    uploadCancelRefs.current = {};
    uploadChainRef.current = Promise.resolve();
    cloudFetchErrorRef.current = null;
    setActiveUploads({});
    setLastSyncError(null);

    try {
      localStorage.removeItem(ACTIVE_VAULT_STORAGE_KEY);
      if (!myUid) {
        setActiveVaultId(null);
      } else {
        setActiveVaultId(localStorage.getItem(vaultStorageKey(myUid)) || null);
      }
    } catch {
      setActiveVaultId(null);
    }
  }, [myUid, vaultStorageKey]);

  useEffect(() => {
    if (!myUid || !canUseCloud) {
      setVaultSharing(null);
      setAvailableSharedVaults([]);
      setCloudVaultsList([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const [existing, allVaults] = await Promise.all([
          firestoreRepo.getVaultSharing(myUid),
          firestoreRepo.listAllVaultSharing(),
        ]);
        if (cancelled) return;
        let currentConfig = existing;
        if (existing) {
          setVaultSharing(existing);
        } else {
          const initialPasscode = `SV-${Math.floor(100000 + Math.random() * 900000)}`;
          const initialConfig: VaultSharingConfig = {
            vaultId: myUid,
            ownerUid: myUid,
            ownerEmail: user?.email || 'student@studyvault.app',
            ownerName: user?.displayName || 'Vault Owner',
            collaborators: [],
            passcode: initialPasscode,
            updatedAt: Date.now(),
          };
          await firestoreRepo.saveVaultSharing(initialConfig);
          if (!cancelled) {
            currentConfig = initialConfig;
            setVaultSharing(initialConfig);
          }
        }

        if (!cancelled) {
          const mergedVaults = currentConfig
            ? [...allVaults.filter((v) => v.vaultId !== currentConfig!.vaultId), currentConfig]
            : allVaults;
          setCloudVaultsList(mergedVaults);
        }

        if (user?.email) {
          const shared = await firestoreRepo.findVaultsSharedWithEmail(user.email);
          if (!cancelled) {
            setAvailableSharedVaults(shared);
          }
        }
      } catch {
        // Ignore transient offline / rules errors on background sharing setup
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [canUseCloud, myUid, user?.displayName, user?.email]);

  const refreshLocalStorageMap = useCallback(async () => {
    try {
      const allRows = await localDb.listAllResourcesWithUid();
      const map = new Map<string, Resource[]>();
      for (const row of allRows) {
        const list = map.get(row.uid);
        if (list) list.push(row.data);
        else map.set(row.uid, [row.data]);
      }
      setLocalResourcesByUid(map);
    } catch {
      // Ignore if IndexedDB unavailable
    }
  }, []);

  useEffect(() => {
    void refreshLocalStorageMap();
  }, [refreshLocalStorageMap, resources, myUid, uid]);

  // Publish live storage usage of signed-in user's own vault so every device/account sees shared Spark total
  useEffect(() => {
    if (!myUid || !canUseCloud || isSharedVaultActive || loadingWorkspace || !vaultSharing) {
      return;
    }
    const ownStats = computeAccountStorageUsage(resources);
    const prev = vaultSharing.storageUsage;
    if (
      prev &&
      prev.rawBytes === ownStats.rawCloudBytes &&
      prev.encodedBytes === ownStats.encodedCloudBytes &&
      prev.resourceCount === ownStats.syncedResourceCount
    ) {
      return;
    }

    const timer = window.setTimeout(() => {
      if (!navigator.onLine) return;
      const updatedConfig: VaultSharingConfig = {
        ...vaultSharing,
        storageUsage: {
          rawBytes: ownStats.rawCloudBytes,
          encodedBytes: ownStats.encodedCloudBytes,
          resourceCount: ownStats.syncedResourceCount,
          updatedAt: Date.now(),
        },
        updatedAt: Date.now(),
      };
      void firestoreRepo
        .saveVaultSharing(updatedConfig)
        .then(() => {
          setVaultSharing(updatedConfig);
          setCloudVaultsList((curr) => [
            ...curr.filter((v) => v.vaultId !== updatedConfig.vaultId),
            updatedConfig,
          ]);
        })
        .catch(() => {
          // Non-blocking background meter update
        });
    }, 600);

    return () => window.clearTimeout(timer);
  }, [canUseCloud, isSharedVaultActive, loadingWorkspace, myUid, resources, vaultSharing]);

  const projectStorageSummary = useMemo(
    () =>
      aggregateProjectStorageUsage({
        myUid,
        activeUid: uid,
        activeResources: resources,
        cloudVaults: cloudVaultsList,
        localResourcesByUid,
        isLocalOnlyMode: !canUseCloud,
      }),
    [canUseCloud, cloudVaultsList, localResourcesByUid, myUid, resources, uid],
  );

  const reconcilePendingUploads = useCallback(async (targetUid: string, localRes?: Resource[]) => {
    const [resList, queue] = await Promise.all([
      localRes ? Promise.resolve(localRes) : localDb.listScoped<Resource>('resources', targetUid),
      localDb.listScoped<SyncQueueItem>('syncQueue', targetUid),
    ]);
    const queuedIds = new Set(queue.map((q) => q.entityId));

    for (const res of resList) {
      if (
        !res.storagePath &&
        (res.offlineAvailability === 'pending-upload' || res.offlineAvailability === 'upload-error') &&
        !queuedIds.has(res.id)
      ) {
        const blobRec = await localDb.getFileBlob(targetUid, res.id);
        if (blobRec) {
          await enqueueSyncMutation(targetUid, {
            id: `upload:${res.id}`,
            entityType: 'resource',
            entityId: res.id,
            operation: 'upload-file',
            payload: res,
            status: res.offlineAvailability === 'upload-error' ? 'error' : 'pending',
            errorMessage:
              res.offlineAvailability === 'upload-error'
                ? 'Previous upload did not finish — tap Sync to retry.'
                : undefined,
          });
        }
      }
    }
  }, []);

  const refreshQueueMetrics = useCallback(async (targetUid: string) => {
    const [queue, storedConflicts] = await Promise.all([
      localDb.listScoped<SyncQueueItem>('syncQueue', targetUid),
      localDb.listScoped<SyncConflict>('conflicts', targetUid),
    ]);
    setPendingSyncCount(queue.length);
    setConflicts(storedConflicts);

    const erroredItem = queue.find((q) => q.status === 'error');
    const errorMsg = erroredItem?.errorMessage || cloudFetchErrorRef.current || null;

    if (!canUseCloud) {
      setSyncState('local-only');
      setLastSyncError(null);
    } else if (!navigator.onLine) {
      setSyncState('offline');
      setLastSyncError(null);
    } else if (erroredItem || cloudFetchErrorRef.current) {
      setSyncState('error');
      setLastSyncError(errorMsg);
    } else if (queue.length > 0) {
      setSyncState('pending');
      setLastSyncError(null);
    } else {
      setSyncState('synced');
      setLastSyncError(null);
    }
  }, [canUseCloud]);

  const loadWorkspace = useCallback(async () => {
    if (!uid) {
      setAcademicYears([]);
      setSemesters([]);
      setSubjects([]);
      setResources([]);
      setTags([]);
      setTasks([]);
      setLoadingWorkspace(false);
      return;
    }

    setLoadingWorkspace(true);
    try {
      let [localYears, localSemesters, localSubjects, localResources, localTags, localTasks] =
        await Promise.all([
          localDb.listScoped<AcademicYear>('academicYears', uid),
          localDb.listScoped<Semester>('semesters', uid),
          localDb.listScoped<Subject>('subjects', uid),
          localDb.listScoped<Resource>('resources', uid),
          localDb.listScoped<Tag>('tags', uid),
          localDb.listScoped<StudyTask>('tasks', uid),
        ]);

      // Seed reusable system tag taxonomy once if empty (never academic years/semesters/subjects/resources)
      if (localTags.length === 0) {
        const now = Date.now();
        const tagColors: AccentVariant[] = ['amber', 'blue', 'cyan', 'pink', 'violet', 'emerald'];
        localTags = DEFAULT_TAG_NAMES.map((name, idx) => ({
          id: `tag_${name.toLowerCase().replace(/\s+/g, '_')}`,
          name,
          color: tagColors[idx % tagColors.length],
          isDefault: true,
          createdAt: now,
          updatedAt: now,
        }));
        await localDb.bulkPutScoped('tags', uid, localTags);
      }

      if (canUseCloud) {
        await reconcilePendingUploads(uid, localResources);
      }

      if (canUseCloud && navigator.onLine) {
        try {
          const [remote, queue] = await Promise.all([
            firestoreRepo.fetchWorkspaceSnapshot(uid),
            localDb.listScoped<SyncQueueItem>('syncQueue', uid),
          ]);
          cloudFetchErrorRef.current = null;
          const pendingIds = new Set(queue.map((q) => q.entityId));
          for (const res of localResources) {
            if (!res.storagePath && (res.offlineAvailability === 'pending-upload' || res.offlineAvailability === 'upload-error')) {
              pendingIds.add(res.id);
            }
          }

          const mergedYears = mergeWithConflictDetection(localYears, remote.academicYears, pendingIds, 'academicYear');
          const mergedSemesters = mergeWithConflictDetection(localSemesters, remote.semesters, pendingIds, 'semester');
          const mergedSubjects = mergeWithConflictDetection(localSubjects, remote.subjects, pendingIds, 'subject');
          const mergedResources = mergeWithConflictDetection(localResources, remote.resources, pendingIds, 'resource');
          const mergedTags = mergeWithConflictDetection(localTags, remote.tags, pendingIds, 'tag');
          const mergedTasks = mergeWithConflictDetection(localTasks, remote.tasks, pendingIds, 'task');

          localYears = mergedYears.merged;
          localSemesters = mergedSemesters.merged;
          localSubjects = mergedSubjects.merged;
          localResources = mergedResources.merged;
          localTags = mergedTags.merged.length > 0 ? mergedTags.merged : localTags;
          localTasks = mergedTasks.merged;

          const allConflicts = [
            ...mergedYears.conflicts,
            ...mergedSemesters.conflicts,
            ...mergedSubjects.conflicts,
            ...mergedResources.conflicts,
            ...mergedTags.conflicts,
            ...mergedTasks.conflicts,
          ];

          await Promise.all([
            localDb.bulkPutScoped('academicYears', uid, localYears),
            localDb.bulkPutScoped('semesters', uid, localSemesters),
            localDb.bulkPutScoped('subjects', uid, localSubjects),
            localDb.bulkPutScoped('resources', uid, localResources),
            localDb.bulkPutScoped('tags', uid, localTags),
            localDb.bulkPutScoped('tasks', uid, localTasks),
            localDb.bulkPutScoped('conflicts', uid, allConflicts),
          ]);
        } catch (err) {
          cloudFetchErrorRef.current = navigator.onLine ? formatSyncErrorMessage(err) : null;
        }
      }

      localYears.sort((a, b) => a.displayOrder - b.displayOrder || b.startYear - a.startYear);
      localSemesters.sort((a, b) => a.displayOrder - b.displayOrder || a.semesterNumber - b.semesterNumber);
      localSubjects.sort((a, b) => a.displayOrder - b.displayOrder || a.createdAt - b.createdAt);
      localResources.sort((a, b) => b.createdAt - a.createdAt);

      setAcademicYears(localYears);
      setSemesters(localSemesters);
      setSubjects(localSubjects);
      setResources(localResources);
      setTags(localTags);
      setTasks(localTasks);

      const prefYearId = user?.preferences.defaultAcademicYearId;
      const activeYear =
        localYears.find((y) => y.id === prefYearId && !y.isArchived) ??
        localYears.find((y) => !y.isArchived) ??
        localYears[0] ??
        null;
      setActiveAcademicYearIdState(activeYear?.id ?? null);

      const prefSemId = user?.preferences.defaultSemesterId;
      const activeSem =
        localSemesters.find((s) => s.id === prefSemId && !s.isArchived) ??
        localSemesters.find((s) => s.academicYearId === activeYear?.id && !s.isArchived) ??
        localSemesters.find((s) => !s.isArchived) ??
        localSemesters[0] ??
        null;
      setActiveSemesterIdState(activeSem?.id ?? null);

      await refreshQueueMetrics(uid);
    } finally {
      setLoadingWorkspace(false);
    }
  }, [canUseCloud, reconcilePendingUploads, refreshQueueMetrics, uid, user?.preferences.defaultAcademicYearId, user?.preferences.defaultSemesterId]);

  useEffect(() => {
    if (user?.preferences) {
      applyPreferencesFromProfile(user.preferences);
    }
  }, [applyPreferencesFromProfile, user?.uid]); // apply saved preferences when user session changes

  useEffect(() => {
    void loadWorkspace();
  }, [loadWorkspace]);

  const syncNow = useCallback(async () => {
    if (!uid || !canUseCloud) return;
    if (!navigator.onLine) {
      setSyncState('offline');
      return;
    }
    setSyncState('syncing');
    await reconcilePendingUploads(uid);
    const result = await processSyncQueue(uid);

    // Also retry workspace profile & snapshot verification if queue succeeded or fetch previously failed
    if (result.failed === 0 && cloudFetchErrorRef.current) {
      try {
        await firestoreRepo.fetchWorkspaceSnapshot(uid);
        cloudFetchErrorRef.current = null;
      } catch (err) {
        cloudFetchErrorRef.current = formatSyncErrorMessage(err);
      }
    } else if (result.processed > 0) {
      cloudFetchErrorRef.current = null;
    }

    const refreshedResources = await localDb.listScoped<Resource>('resources', uid);
    refreshedResources.sort((a, b) => b.createdAt - a.createdAt);
    setResources(refreshedResources);
    await refreshLocalStorageMap();
    const freshVaults = await firestoreRepo.listAllVaultSharing().catch(() => []);
    if (freshVaults.length > 0) {
      setCloudVaultsList(freshVaults);
    }
    await refreshQueueMetrics(uid);

    if (result.failed > 0) {
      showToast({
        kind: 'error',
        title: `Sync failed (${result.failed} item${result.failed === 1 ? '' : 's'})`,
        description: result.lastError || 'Check Firebase rules or internet connection.',
      });
    } else if (cloudFetchErrorRef.current) {
      showToast({
        kind: 'error',
        title: 'Cloud access error',
        description: cloudFetchErrorRef.current,
      });
    } else if (result.processed > 0) {
      setActiveUploads((prev) => {
        const next = { ...prev };
        for (const res of refreshedResources) {
          if (res.offlineAvailability === 'cached' && next[res.id]) {
            delete next[res.id];
          }
        }
        return next;
      });
      showToast({
        kind: 'success',
        title: 'Cloud sync complete',
        description: `Synchronized ${result.processed} pending item${result.processed === 1 ? '' : 's'}.`,
      });
    }
  }, [canUseCloud, reconcilePendingUploads, refreshQueueMetrics, showToast, uid]);

  useEffect(() => {
    const handleOnline = () => {
      setIsOnline(true);
      void syncNow();
    };
    const handleOffline = () => {
      setIsOnline(false);
      setSyncState(canUseCloud ? 'offline' : 'local-only');
    };
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [canUseCloud, syncNow]);

  const setActiveAcademicYearId = useCallback(
    (id: string | null) => {
      setActiveAcademicYearIdState(id);
      if (id) {
        const firstSem =
          semesters.find((s) => s.academicYearId === id && !s.isArchived) ??
          semesters.find((s) => s.academicYearId === id) ??
          null;
        setActiveSemesterIdState(firstSem?.id ?? null);
        void updateUserProfile({
          preferences: {
            defaultAcademicYearId: id,
            defaultSemesterId: firstSem?.id ?? null,
          },
        });
      }
    },
    [semesters, updateUserProfile],
  );

  const setActiveSemesterId = useCallback(
    (id: string | null) => {
      setActiveSemesterIdState(id);
      const sem = semesters.find((s) => s.id === id);
      if (sem) {
        setActiveAcademicYearIdState(sem.academicYearId);
      }
      void updateUserProfile({
        preferences: {
          defaultSemesterId: id,
          ...(sem ? { defaultAcademicYearId: sem.academicYearId } : {}),
        },
      });
    },
    [semesters, updateUserProfile],
  );

  const persistMutation = useCallback(
    async <T extends { id: string }>(
      storeName: 'academicYears' | 'semesters' | 'subjects' | 'resources' | 'tags' | 'tasks',
      entityType: SyncQueueItem['entityType'],
      entity: T,
      cloudWrite: () => Promise<void>,
    ) => {
      if (!uid) throw new Error('User not authenticated');
      await localDb.putScoped(storeName, uid, entity);
      if (canUseCloud) {
        if (navigator.onLine) {
          try {
            await cloudWrite();
            cloudFetchErrorRef.current = null;
          } catch (err) {
            await enqueueSyncMutation(uid, {
              id: `${entityType}:${entity.id}`,
              entityType,
              entityId: entity.id,
              operation: 'upsert',
              payload: entity,
              status: 'error',
              errorMessage: formatSyncErrorMessage(err),
            });
          }
        } else {
          await enqueueSyncMutation(uid, {
            id: `${entityType}:${entity.id}`,
            entityType,
            entityId: entity.id,
            operation: 'upsert',
            payload: entity,
          });
        }
        await refreshQueueMetrics(uid);
      }
    },
    [canUseCloud, refreshQueueMetrics, uid],
  );

  const createAcademicYear = useCallback(
    async (input: { name: string; startYear: number; endYear: number }) => {
      if (!uid) throw new Error('Not authenticated');
      const now = Date.now();
      const year: AcademicYear = {
        id: makeId('yr'),
        name: sanitizeText(input.name, 80),
        startYear: input.startYear,
        endYear: input.endYear,
        isArchived: false,
        displayOrder: academicYears.length,
        createdAt: now,
        updatedAt: now,
      };
      assertValidEntity('academicYear', year);
      setAcademicYears((prev) => [...prev, year]);
      setActiveAcademicYearIdState((curr) => curr ?? year.id);
      await persistMutation('academicYears', 'academicYear', year, () =>
        firestoreRepo.upsertAcademicYear(uid, year),
      );
      return year;
    },
    [academicYears.length, persistMutation, uid],
  );

  const updateAcademicYear = useCallback(
    async (id: string, patch: Partial<AcademicYear>) => {
      if (!uid) return;
      const existing = academicYears.find((y) => y.id === id);
      if (!existing) return;
      const updated: AcademicYear = { ...existing, ...patch, updatedAt: Date.now() };
      assertValidEntity('academicYear', updated);
      setAcademicYears((prev) => prev.map((y) => (y.id === id ? updated : y)));
      await persistMutation('academicYears', 'academicYear', updated, () =>
        firestoreRepo.upsertAcademicYear(uid, updated),
      );
    },
    [academicYears, persistMutation, uid],
  );

  const deleteAcademicYear = useCallback(
    async (id: string) => {
      if (!uid) return;
      setAcademicYears((prev) => prev.filter((y) => y.id !== id));
      await localDb.deleteScoped('academicYears', uid, id);
      if (canUseCloud) {
        if (navigator.onLine) {
          await firestoreRepo.deleteAcademicYear(uid, id).catch(async () => {
            await enqueueSyncMutation(uid, {
              id: `academicYear:${id}`,
              entityType: 'academicYear',
              entityId: id,
              operation: 'delete',
            });
          });
        } else {
          await enqueueSyncMutation(uid, {
            id: `academicYear:${id}`,
            entityType: 'academicYear',
            entityId: id,
            operation: 'delete',
          });
        }
        await refreshQueueMetrics(uid);
      }
    },
    [canUseCloud, refreshQueueMetrics, uid],
  );

  const createSemester = useCallback(
    async (input: {
      academicYearId: string;
      name: string;
      semesterNumber: number;
      startDate?: string | null;
      endDate?: string | null;
    }) => {
      if (!uid) throw new Error('Not authenticated');
      const now = Date.now();
      const sem: Semester = {
        id: makeId('sem'),
        academicYearId: input.academicYearId,
        name: sanitizeText(input.name, 80),
        semesterNumber: input.semesterNumber,
        startDate: input.startDate ?? null,
        endDate: input.endDate ?? null,
        displayOrder: semesters.filter((s) => s.academicYearId === input.academicYearId).length,
        isArchived: false,
        createdAt: now,
        updatedAt: now,
      };
      assertValidEntity('semester', sem);
      setSemesters((prev) => [...prev, sem]);
      setActiveSemesterIdState(sem.id);
      setActiveAcademicYearIdState(sem.academicYearId);
      await persistMutation('semesters', 'semester', sem, () =>
        firestoreRepo.upsertSemester(uid, sem),
      );
      return sem;
    },
    [persistMutation, semesters, uid],
  );

  const updateSemester = useCallback(
    async (id: string, patch: Partial<Semester>) => {
      if (!uid) return;
      const existing = semesters.find((s) => s.id === id);
      if (!existing) return;
      const updated: Semester = { ...existing, ...patch, updatedAt: Date.now() };
      assertValidEntity('semester', updated);
      setSemesters((prev) => prev.map((s) => (s.id === id ? updated : s)));
      await persistMutation('semesters', 'semester', updated, () =>
        firestoreRepo.upsertSemester(uid, updated),
      );
    },
    [persistMutation, semesters, uid],
  );

  const deleteSemester = useCallback(
    async (id: string) => {
      if (!uid) return;
      const existing = semesters.find((s) => s.id === id);
      if (!existing) return;
      setSemesters((prev) => prev.filter((s) => s.id !== id));
      await localDb.deleteScoped('semesters', uid, id);
      if (canUseCloud) {
        if (navigator.onLine) {
          await firestoreRepo.deleteSemester(uid, existing.academicYearId, id).catch(async () => {
            await enqueueSyncMutation(uid, {
              id: `semester:${id}`,
              entityType: 'semester',
              entityId: id,
              operation: 'delete',
              payload: { academicYearId: existing.academicYearId },
            });
          });
        } else {
          await enqueueSyncMutation(uid, {
            id: `semester:${id}`,
            entityType: 'semester',
            entityId: id,
            operation: 'delete',
            payload: { academicYearId: existing.academicYearId },
          });
        }
        await refreshQueueMetrics(uid);
      }
    },
    [canUseCloud, refreshQueueMetrics, semesters, uid],
  );

  const createSubject = useCallback(
    async (input: {
      name: string;
      description?: string;
      icon: SubjectIconId;
      color: AccentVariant;
      semesterId: string;
      academicYearId: string;
    }) => {
      if (!uid) throw new Error('Not authenticated');
      const now = Date.now();
      const nextOrder = subjectsRef.current.filter((s) => s.semesterId === input.semesterId).length;
      const subj: Subject = {
        id: makeId('subj'),
        name: sanitizeText(input.name, 100),
        description: sanitizeText(input.description ?? '', 280),
        icon: input.icon,
        color: input.color,
        semesterId: input.semesterId,
        academicYearId: input.academicYearId,
        displayOrder: nextOrder,
        isArchived: false,
        createdAt: now,
        updatedAt: now,
      };
      assertValidEntity('subject', subj);
      subjectsRef.current = [...subjectsRef.current, subj];
      setSubjects((prev) => [...prev, subj]);
      await persistMutation('subjects', 'subject', subj, () =>
        firestoreRepo.upsertSubject(uid, subj),
      );
      return subj;
    },
    [persistMutation, uid],
  );

  const updateSubject = useCallback(
    async (id: string, patch: Partial<Subject>) => {
      if (!uid) return;
      const existing = subjects.find((s) => s.id === id);
      if (!existing) return;
      const updated: Subject = { ...existing, ...patch, updatedAt: Date.now() };
      assertValidEntity('subject', updated);
      setSubjects((prev) => prev.map((s) => (s.id === id ? updated : s)));
      await persistMutation('subjects', 'subject', updated, () =>
        firestoreRepo.upsertSubject(uid, updated),
      );
    },
    [persistMutation, subjects, uid],
  );

  const reorderSubjects = useCallback(
    async (orderedIds: string[]) => {
      if (!uid) return;
      const now = Date.now();
      const updatedList: Subject[] = [];
      setSubjects((prev) =>
        prev.map((s) => {
          const idx = orderedIds.indexOf(s.id);
          if (idx === -1) return s;
          const next = { ...s, displayOrder: idx, updatedAt: now };
          updatedList.push(next);
          return next;
        }),
      );
      for (const s of updatedList) {
        await persistMutation('subjects', 'subject', s, () => firestoreRepo.upsertSubject(uid, s));
      }
    },
    [persistMutation, uid],
  );

  const deleteSubject = useCallback(
    async (id: string) => {
      if (!uid) return;
      setSubjects((prev) => prev.filter((s) => s.id !== id));
      await localDb.deleteScoped('subjects', uid, id);
      // Move orphaned resources into Universal Inbox instead of destroying user study files
      const affected = resources.filter((r) => r.subjectId === id);
      for (const r of affected) {
        const updated: Resource = {
          ...r,
          subjectId: null,
          unitNumber: null,
          updatedAt: Date.now(),
        };
        setResources((prev) => prev.map((x) => (x.id === r.id ? updated : x)));
        await persistMutation('resources', 'resource', updated, () =>
          firestoreRepo.upsertResource(uid, updated),
        );
      }
      if (canUseCloud) {
        if (navigator.onLine) {
          await firestoreRepo.deleteSubject(uid, id).catch(async () => {
            await enqueueSyncMutation(uid, {
              id: `subject:${id}`,
              entityType: 'subject',
              entityId: id,
              operation: 'delete',
            });
          });
        } else {
          await enqueueSyncMutation(uid, {
            id: `subject:${id}`,
            entityType: 'subject',
            entityId: id,
            operation: 'delete',
          });
        }
        await refreshQueueMetrics(uid);
      }
    },
    [canUseCloud, persistMutation, refreshQueueMetrics, resources, uid],
  );

  const runCloudBlobUpload = useCallback(
    (resource: Resource, blob: Blob, filename: string, mimeType: string) => {
      if (!uid || !canUseCloud) return Promise.resolve();

      const executeUpload = async () => {
        if (!navigator.onLine) {
          const pendingRes: Resource = { ...resource, offlineAvailability: 'pending-upload' };
          setResources((prev) => prev.map((r) => (r.id === resource.id ? pendingRes : r)));
          await localDb.putScoped('resources', uid, pendingRes);
          await enqueueSyncMutation(uid, {
            id: `upload:${resource.id}`,
            entityType: 'resource',
            entityId: resource.id,
            operation: 'upload-file',
            payload: pendingRes,
          });
          await refreshQueueMetrics(uid);
          return;
        }

        const upload = firestoreRepo.uploadResourceBlob(
          uid,
          resource.id,
          filename,
          blob,
          mimeType,
          (percent) => {
            setActiveUploads((prev) => ({
              ...prev,
              [resource.id]: {
                resourceId: resource.id,
                filename,
                progress: percent,
                status: 'uploading',
              },
            }));
          },
        );

        uploadCancelRefs.current[resource.id] = () => upload.task.cancel();
        setActiveUploads((prev) => ({
          ...prev,
          [resource.id]: {
            resourceId: resource.id,
            filename,
            progress: 0,
            status: 'uploading',
          },
        }));

        try {
          const storagePath = await upload.promise;
          const latestLocal = await localDb.getScoped<Resource>('resources', uid, resource.id);
          const syncedResource: Resource = {
            ...(latestLocal ?? resource),
            storagePath,
            offlineAvailability: 'cached',
            updatedAt: Date.now(),
          };
          await firestoreRepo.upsertResource(uid, syncedResource);
          await localDb.putScoped('resources', uid, syncedResource);
          await localDb.deleteScoped('syncQueue', uid, `upload:${resource.id}`);
          await localDb.deleteScoped('syncQueue', uid, `resource:${resource.id}`);
          cloudFetchErrorRef.current = null;
          setResources((prev) => prev.map((r) => (r.id === resource.id ? syncedResource : r)));
          setActiveUploads((prev) => {
            const copy = { ...prev };
            delete copy[resource.id];
            return copy;
          });
        } catch (err) {
          const errCode = (err as { code?: string })?.code;
          const errMsg = err instanceof Error ? err.message : '';
          const isCancelled = errCode === 'storage/canceled' || errMsg === 'Upload cancelled';
          const friendlyError = formatSyncErrorMessage(err);
          const latestLocal = await localDb.getScoped<Resource>('resources', uid, resource.id);
          const failedResource: Resource = {
            ...(latestLocal ?? resource),
            offlineAvailability: isCancelled ? 'local-only' : 'upload-error',
            updatedAt: Date.now(),
          };
          setResources((prev) => prev.map((r) => (r.id === resource.id ? failedResource : r)));
          await localDb.putScoped('resources', uid, failedResource);

          if (!isCancelled) {
            await enqueueSyncMutation(uid, {
              id: `upload:${resource.id}`,
              entityType: 'resource',
              entityId: resource.id,
              operation: 'upload-file',
              payload: failedResource,
              status: 'error',
              errorMessage: friendlyError,
            });
          }

          setActiveUploads((prev) => ({
            ...prev,
            [resource.id]: {
              resourceId: resource.id,
              filename,
              progress: 0,
              status: isCancelled ? 'cancelled' : 'error',
              errorMessage: isCancelled ? 'Upload cancelled' : friendlyError,
            },
          }));
        } finally {
          delete uploadCancelRefs.current[resource.id];
          await refreshQueueMetrics(uid);
        }
      };

      const queued = uploadChainRef.current.then(executeUpload, executeUpload);
      uploadChainRef.current = queued;
      return queued;
    },
    [canUseCloud, refreshQueueMetrics, uid],
  );

  const uploadFiles = useCallback(
    async (
      files: File[],
      options: {
        subjectId: string | null;
        unitNumber?: number | null;
        tags?: string[];
        description?: string;
        customTitle?: string;
      },
    ) => {
      if (!uid) throw new Error('Not authenticated');
      const created: Resource[] = [];
      const targetSubject = options.subjectId
        ? subjects.find((s) => s.id === options.subjectId) ?? null
        : null;

      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.size > MAX_UPLOAD_SIZE_BYTES) {
          throw new Error(`"${file.name}" exceeds the 50 MB file limit.`);
        }

        const id = makeId('res');
        const now = Date.now() + i;
        const resourceType = detectFileResourceType(file.name, file.type);
        const title =
          files.length === 1 && options.customTitle?.trim()
            ? sanitizeText(options.customTitle, 240)
            : sanitizeText(titleFromFilename(file.name), 240);

        let thumbnailUrl: string | null = null;
        let extractedText = '';

        if (resourceType === 'image') {
          thumbnailUrl = await generateImageThumbnail(file);
          if (thumbnailUrl) {
            await localDb.putThumbnail(uid, id, thumbnailUrl);
          }
        } else if (resourceType === 'pdf') {
          extractedText = await extractPdfText(file);
        } else if (resourceType === 'note') {
          extractedText = await extractPlainText(file);
        }

        const resource: Resource = {
          id,
          title,
          description: sanitizeText(options.description ?? '', 500),
          resourceType,
          subjectId: targetSubject?.id ?? null,
          semesterId: targetSubject?.semesterId ?? activeSemesterId ?? null,
          academicYearId: targetSubject?.academicYearId ?? activeAcademicYearId ?? null,
          unitNumber: options.unitNumber ?? null,
          tags: options.tags ?? [],
          isFavorite: false,
          displayOrder: resources.length + i,
          originalFilename: file.name,
          mimeType: file.type || 'application/octet-stream',
          fileSize: file.size,
          storagePath: null,
          externalUrl: null,
          externalDomain: null,
          thumbnailPath: null,
          thumbnailUrl,
          noteContent: resourceType === 'note' ? extractedText : null,
          extractedText,
          offlineAvailability: canUseCloud
            ? navigator.onLine
              ? 'pending-upload'
              : 'pending-upload'
            : 'local-only',
          pinnedOffline: true,
          lastViewedAt: null,
          createdAt: now,
          updatedAt: now,
        };

        assertValidEntity('resource', resource);

        // Preserve local blob in IndexedDB first before cloud upload
        await localDb.putFileBlob({
          uid,
          resourceId: id,
          blob: file,
          filename: file.name,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          updatedAt: now,
        });
        await localDb.putScoped('resources', uid, resource);

        created.push(resource);
        setResources((prev) => [resource, ...prev]);

        if (canUseCloud) {
          void runCloudBlobUpload(
            resource,
            file,
            file.name,
            file.type || 'application/octet-stream',
          );
        }
      }

      if (targetSubject) {
        void updateUserProfile({
          preferences: { lastUsedSubjectId: targetSubject.id },
        });
      }

      return created;
    },
    [
      activeAcademicYearId,
      activeSemesterId,
      canUseCloud,
      resources.length,
      runCloudBlobUpload,
      subjects,
      uid,
      updateUserProfile,
    ],
  );

  const saveLinkResource = useCallback(
    async (input: {
      url: string;
      title?: string;
      description?: string;
      subjectId: string | null;
      unitNumber?: number | null;
      tags?: string[];
    }) => {
      if (!uid) throw new Error('Not authenticated');
      const classified = classifyExternalUrl(input.url);
      const targetSubject = input.subjectId
        ? subjects.find((s) => s.id === input.subjectId) ?? null
        : null;
      const now = Date.now();
      const resource: Resource = {
        id: makeId('res'),
        title: sanitizeText(input.title?.trim() || classified.suggestedTitle, 240),
        description: sanitizeText(input.description ?? '', 500),
        resourceType: classified.resourceType,
        subjectId: targetSubject?.id ?? null,
        semesterId: targetSubject?.semesterId ?? activeSemesterId ?? null,
        academicYearId: targetSubject?.academicYearId ?? activeAcademicYearId ?? null,
        unitNumber: input.unitNumber ?? null,
        tags: input.tags ?? [],
        isFavorite: false,
        displayOrder: resources.length,
        originalFilename: null,
        mimeType: null,
        fileSize: null,
        storagePath: null,
        externalUrl: classified.normalizedUrl,
        externalDomain: classified.domain,
        thumbnailPath: null,
        thumbnailUrl: classified.thumbnailUrl,
        noteContent: null,
        extractedText: '',
        offlineAvailability: canUseCloud ? 'cloud-only' : 'local-only',
        pinnedOffline: false,
        lastViewedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      assertValidEntity('resource', resource);
      setResources((prev) => [resource, ...prev]);
      await persistMutation('resources', 'resource', resource, () =>
        firestoreRepo.upsertResource(uid, resource),
      );
      if (targetSubject) {
        void updateUserProfile({ preferences: { lastUsedSubjectId: targetSubject.id } });
      }
      return resource;
    },
    [
      activeAcademicYearId,
      activeSemesterId,
      canUseCloud,
      persistMutation,
      resources.length,
      subjects,
      uid,
      updateUserProfile,
    ],
  );

  const saveNoteResource = useCallback(
    async (input: {
      title: string;
      noteContent: string;
      description?: string;
      subjectId: string | null;
      unitNumber?: number | null;
      tags?: string[];
    }) => {
      if (!uid) throw new Error('Not authenticated');
      const targetSubject = input.subjectId
        ? subjects.find((s) => s.id === input.subjectId) ?? null
        : null;
      const now = Date.now();
      const resource: Resource = {
        id: makeId('res'),
        title: sanitizeText(input.title.trim() || 'Study Note', 240),
        description: sanitizeText(input.description ?? '', 500),
        resourceType: 'note',
        subjectId: targetSubject?.id ?? null,
        semesterId: targetSubject?.semesterId ?? activeSemesterId ?? null,
        academicYearId: targetSubject?.academicYearId ?? activeAcademicYearId ?? null,
        unitNumber: input.unitNumber ?? null,
        tags: input.tags ?? [],
        isFavorite: false,
        displayOrder: resources.length,
        originalFilename: null,
        mimeType: 'text/plain',
        fileSize: new Blob([input.noteContent]).size,
        storagePath: null,
        externalUrl: null,
        externalDomain: null,
        thumbnailPath: null,
        thumbnailUrl: null,
        noteContent: input.noteContent,
        extractedText: input.noteContent.slice(0, 100_000),
        offlineAvailability: canUseCloud ? 'cached' : 'local-only',
        pinnedOffline: true,
        lastViewedAt: null,
        createdAt: now,
        updatedAt: now,
      };
      assertValidEntity('resource', resource);
      setResources((prev) => [resource, ...prev]);
      await persistMutation('resources', 'resource', resource, () =>
        firestoreRepo.upsertResource(uid, resource),
      );
      if (targetSubject) {
        void updateUserProfile({ preferences: { lastUsedSubjectId: targetSubject.id } });
      }
      return resource;
    },
    [
      activeAcademicYearId,
      activeSemesterId,
      canUseCloud,
      persistMutation,
      resources.length,
      subjects,
      uid,
      updateUserProfile,
    ],
  );

  const updateResource = useCallback(
    async (id: string, patch: Partial<Resource>) => {
      if (!uid) return;
      const existing = resources.find((r) => r.id === id);
      if (!existing) return;
      const updated: Resource = {
        ...existing,
        ...patch,
        extractedText:
          patch.noteContent !== undefined && patch.noteContent !== null
            ? patch.noteContent.slice(0, 100_000)
            : patch.extractedText ?? existing.extractedText,
        updatedAt: Date.now(),
      };
      assertValidEntity('resource', updated);
      setResources((prev) => prev.map((r) => (r.id === id ? updated : r)));
      await persistMutation('resources', 'resource', updated, () =>
        firestoreRepo.upsertResource(uid, updated),
      );
    },
    [persistMutation, resources, uid],
  );

  const moveResources = useCallback(
    async (
      resourceIds: string[],
      target: { subjectId: string | null; unitNumber?: number | null },
    ) => {
      if (!uid || resourceIds.length === 0) return;
      const targetSubject = target.subjectId
        ? subjects.find((s) => s.id === target.subjectId) ?? null
        : null;
      const now = Date.now();
      const idSet = new Set(resourceIds);
      const changed: Resource[] = [];

      setResources((prev) =>
        prev.map((r) => {
          if (!idSet.has(r.id)) return r;
          const next: Resource = {
            ...r,
            subjectId: targetSubject?.id ?? null,
            semesterId: targetSubject?.semesterId ?? r.semesterId,
            academicYearId: targetSubject?.academicYearId ?? r.academicYearId,
            unitNumber:
              target.unitNumber !== undefined ? target.unitNumber : targetSubject ? r.unitNumber : null,
            updatedAt: now,
          };
          changed.push(next);
          return next;
        }),
      );

      for (const res of changed) {
        await persistMutation('resources', 'resource', res, () =>
          firestoreRepo.upsertResource(uid, res),
        );
      }
      if (targetSubject) {
        void updateUserProfile({ preferences: { lastUsedSubjectId: targetSubject.id } });
      }
    },
    [persistMutation, subjects, uid, updateUserProfile],
  );

  const toggleFavorite = useCallback(
    async (resourceId: string) => {
      const existing = resources.find((r) => r.id === resourceId);
      if (!existing) return;
      await updateResource(resourceId, { isFavorite: !existing.isFavorite });
    },
    [resources, updateResource],
  );

  const togglePin = useCallback(
    async (resourceId: string) => {
      const existing = resources.find((r) => r.id === resourceId);
      if (!existing) return;
      const nextPinned = !existing.isPinned;
      await updateResource(resourceId, {
        isPinned: nextPinned,
        pinnedAt: nextPinned ? Date.now() : null,
      });
    },
    [resources, updateResource],
  );

  const markResourceViewed = useCallback(
    async (resourceId: string) => {
      const existing = resources.find((r) => r.id === resourceId);
      if (!existing) return;
      await updateResource(resourceId, { lastViewedAt: Date.now() });
    },
    [resources, updateResource],
  );

  const retryFileUpload = useCallback(
    async (resourceId: string) => {
      if (!uid) return;
      const resource = resources.find((r) => r.id === resourceId);
      const blobRec = await localDb.getFileBlob(uid, resourceId);
      if (!resource || !blobRec) {
        showToast({
          kind: 'error',
          title: 'Local file not found',
          description: 'The local copy is no longer cached in this browser.',
        });
        return;
      }
      await runCloudBlobUpload(resource, blobRec.blob, blobRec.filename, blobRec.mimeType);
    },
    [resources, runCloudBlobUpload, showToast, uid],
  );

  const cancelFileUpload = useCallback((resourceId: string) => {
    uploadCancelRefs.current[resourceId]?.();
  }, []);

  const getResourceBlob = useCallback(
    async (resource: Resource): Promise<Blob | null> => {
      if (!uid) return null;
      const local = await localDb.getFileBlob(uid, resource.id);
      if (local) return local.blob;
      if (canUseCloud && resource.storagePath && navigator.onLine) {
        const blob = await firestoreRepo.fetchStorageBlob(resource.storagePath);
        await localDb.putFileBlob({
          uid,
          resourceId: resource.id,
          blob,
          filename: resource.originalFilename || resource.title,
          mimeType: resource.mimeType || blob.type || 'application/octet-stream',
          size: blob.size,
          updatedAt: Date.now(),
        });
        return blob;
      }
      return null;
    },
    [canUseCloud, uid],
  );

  const toggleOfflinePin = useCallback(
    async (resourceId: string) => {
      if (!uid) return;
      const resource = resources.find((r) => r.id === resourceId);
      if (!resource) return;
      if (resource.pinnedOffline && canUseCloud && resource.storagePath) {
        await localDb.deleteFileBlob(uid, resourceId);
        await updateResource(resourceId, {
          pinnedOffline: false,
          offlineAvailability: 'cloud-only',
        });
      } else {
        const blob = await getResourceBlob(resource);
        if (blob) {
          await updateResource(resourceId, {
            pinnedOffline: true,
            offlineAvailability: canUseCloud ? 'cached' : 'local-only',
          });
        }
      }
    },
    [canUseCloud, getResourceBlob, resources, uid, updateResource],
  );

  const deleteResources = useCallback(
    async (resourceIds: string[]) => {
      if (!uid || resourceIds.length === 0) return;
      const targets = resources.filter((r) => resourceIds.includes(r.id));
      setResources((prev) => prev.filter((r) => !resourceIds.includes(r.id)));

      for (const res of targets) {
        await localDb.deleteScoped('resources', uid, res.id);
        await localDb.deleteFileBlob(uid, res.id);
        await localDb.deleteThumbnail(uid, res.id);
        await localDb.deleteScoped('syncQueue', uid, `upload:${res.id}`);
        await localDb.deleteScoped('syncQueue', uid, `resource:${res.id}`);

        const existedInCloud = Boolean(
          res.storagePath ||
            res.offlineAvailability === 'cached' ||
            res.offlineAvailability === 'cloud-only',
        );
        if (canUseCloud && existedInCloud) {
          if (navigator.onLine) {
            try {
              await firestoreRepo.deleteStorageFile(res.storagePath);
              await firestoreRepo.deleteStorageFile(res.thumbnailPath);
              await firestoreRepo.deleteResourceDoc(uid, res.id);
            } catch {
              await enqueueSyncMutation(uid, {
                id: `delete-res:${res.id}`,
                entityType: 'resource',
                entityId: res.id,
                operation: 'delete',
                payload: { storagePath: res.storagePath, thumbnailPath: res.thumbnailPath },
              });
            }
          } else {
            await enqueueSyncMutation(uid, {
              id: `delete-res:${res.id}`,
              entityType: 'resource',
              entityId: res.id,
              operation: 'delete',
              payload: { storagePath: res.storagePath, thumbnailPath: res.thumbnailPath },
            });
          }
        }
      }
      await refreshQueueMetrics(uid);
    },
    [canUseCloud, refreshQueueMetrics, resources, uid],
  );

  const createTag = useCallback(
    async (name: string, color: AccentVariant = 'violet') => {
      if (!uid) throw new Error('Not authenticated');
      const existing = tags.find((t) => t.name.toLowerCase() === name.trim().toLowerCase());
      if (existing) return existing;
      const now = Date.now();
      const tag: Tag = {
        id: makeId('tag'),
        name: sanitizeText(name, 40),
        color,
        isDefault: false,
        createdAt: now,
        updatedAt: now,
      };
      assertValidEntity('tag', tag);
      setTags((prev) => [...prev, tag]);
      await persistMutation('tags', 'tag', tag, () => firestoreRepo.upsertTag(uid, tag));
      return tag;
    },
    [persistMutation, tags, uid],
  );

  const deleteTag = useCallback(
    async (tagId: string) => {
      if (!uid) return;
      setTags((prev) => prev.filter((t) => t.id !== tagId));
      await localDb.deleteScoped('tags', uid, tagId);
      if (canUseCloud) {
        if (navigator.onLine) {
          await firestoreRepo.deleteTag(uid, tagId).catch(async () => {
            await enqueueSyncMutation(uid, {
              id: `tag:${tagId}`,
              entityType: 'tag',
              entityId: tagId,
              operation: 'delete',
            });
          });
        } else {
          await enqueueSyncMutation(uid, {
            id: `tag:${tagId}`,
            entityType: 'tag',
            entityId: tagId,
            operation: 'delete',
          });
        }
        await refreshQueueMetrics(uid);
      }
    },
    [canUseCloud, refreshQueueMetrics, uid],
  );

  const createTask = useCallback(
    async (input: { title: string; subjectId: string; dueDate?: string | null }) => {
      if (!uid) throw new Error('Not authenticated');
      const subj = subjects.find((s) => s.id === input.subjectId);
      const now = Date.now();
      const task: StudyTask = {
        id: makeId('task'),
        title: sanitizeText(input.title, 200),
        subjectId: input.subjectId,
        semesterId: subj?.semesterId ?? activeSemesterId ?? null,
        dueDate: input.dueDate ?? null,
        completed: false,
        createdAt: now,
        updatedAt: now,
      };
      assertValidEntity('task', task);
      setTasks((prev) => [task, ...prev]);
      await persistMutation('tasks', 'task', task, () => firestoreRepo.upsertTask(uid, task));
      return task;
    },
    [activeSemesterId, persistMutation, subjects, uid],
  );

  const toggleTask = useCallback(
    async (taskId: string) => {
      if (!uid) return;
      const existing = tasks.find((t) => t.id === taskId);
      if (!existing) return;
      const updated: StudyTask = {
        ...existing,
        completed: !existing.completed,
        updatedAt: Date.now(),
      };
      setTasks((prev) => prev.map((t) => (t.id === taskId ? updated : t)));
      await persistMutation('tasks', 'task', updated, () => firestoreRepo.upsertTask(uid, updated));
    },
    [persistMutation, tasks, uid],
  );

  const deleteTask = useCallback(
    async (taskId: string) => {
      if (!uid) return;
      setTasks((prev) => prev.filter((t) => t.id !== taskId));
      await localDb.deleteScoped('tasks', uid, taskId);
      if (canUseCloud) {
        if (navigator.onLine) {
          await firestoreRepo.deleteTask(uid, taskId).catch(async () => {
            await enqueueSyncMutation(uid, {
              id: `task:${taskId}`,
              entityType: 'task',
              entityId: taskId,
              operation: 'delete',
            });
          });
        } else {
          await enqueueSyncMutation(uid, {
            id: `task:${taskId}`,
            entityType: 'task',
            entityId: taskId,
            operation: 'delete',
          });
        }
        await refreshQueueMetrics(uid);
      }
    },
    [canUseCloud, refreshQueueMetrics, uid],
  );

  const resolveConflict = useCallback(
    async (conflictId: string, choice: 'local' | 'remote') => {
      if (!uid) return;
      const conflict = conflicts.find((c) => c.id === conflictId);
      if (!conflict) return;

      const chosen = (choice === 'local' ? conflict.localRecord : conflict.remoteRecord) as {
        id: string;
        updatedAt: number;
      };
      const updated = { ...chosen, updatedAt: Date.now() };
      const storeMap = {
        academicYear: 'academicYears',
        semester: 'semesters',
        subject: 'subjects',
        resource: 'resources',
        tag: 'tags',
        task: 'tasks',
      } as const;

      if (conflict.entityType !== 'profile') {
        const storeName = storeMap[conflict.entityType];
        await localDb.putScoped(storeName, uid, updated);
        if (canUseCloud && choice === 'local') {
          await enqueueSyncMutation(uid, {
            id: `${conflict.entityType}:${conflict.entityId}`,
            entityType: conflict.entityType,
            entityId: conflict.entityId,
            operation: 'upsert',
            payload: updated,
          });
        }
      }
      await localDb.deleteScoped('conflicts', uid, conflictId);
      await loadWorkspace();
    },
    [canUseCloud, conflicts, loadWorkspace, uid],
  );

  const importBackupSnapshot = useCallback(
    async (backup: StudyVaultBackupPayload) => {
      if (!uid) return;
      await Promise.all([
        localDb.bulkPutScoped('academicYears', uid, backup.academicYears),
        localDb.bulkPutScoped('semesters', uid, backup.semesters),
        localDb.bulkPutScoped('subjects', uid, backup.subjects),
        localDb.bulkPutScoped('resources', uid, backup.resources),
        localDb.bulkPutScoped('tags', uid, backup.tags),
        localDb.bulkPutScoped('tasks', uid, backup.tasks),
      ]);
      await loadWorkspace();
      showToast({
        kind: 'success',
        title: 'Backup restored locally',
        description: `Imported ${backup.resources.length} resource metadata record(s).`,
      });
    },
    [loadWorkspace, showToast, uid],
  );

  const seedMockupData = useCallback(async () => {
    if (!uid) return;
    const seed = generateSeedData();
    await Promise.all([
      localDb.bulkPutScoped('academicYears', uid, seed.academicYears),
      localDb.bulkPutScoped('semesters', uid, seed.semesters),
      localDb.bulkPutScoped('subjects', uid, seed.subjects),
      localDb.bulkPutScoped('resources', uid, seed.resources),
      localDb.bulkPutScoped('tasks', uid, seed.tasks),
    ]);
    await loadWorkspace();
  }, [uid, loadWorkspace]);

  const addCollaborator = useCallback(
    async (email: string) => {
      if (!myUid || !vaultSharing) return;
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || vaultSharing.collaborators.some((c) => c.email === cleanEmail)) return;
      const updated: VaultSharingConfig = {
        ...vaultSharing,
        collaborators: [
          ...vaultSharing.collaborators,
          { email: cleanEmail, addedAt: Date.now() },
        ],
        updatedAt: Date.now(),
      };
      setVaultSharing(updated);
      await firestoreRepo.saveVaultSharing(updated);
      showToast({
        kind: 'success',
        title: 'Collaborator added',
        description: `${cleanEmail} can now access your shared vault!`,
      });
    },
    [myUid, showToast, vaultSharing],
  );

  const removeCollaborator = useCallback(
    async (email: string) => {
      if (!myUid || !vaultSharing) return;
      const cleanEmail = email.trim().toLowerCase();
      const updated: VaultSharingConfig = {
        ...vaultSharing,
        collaborators: vaultSharing.collaborators.filter((c) => c.email !== cleanEmail),
        updatedAt: Date.now(),
      };
      setVaultSharing(updated);
      await firestoreRepo.saveVaultSharing(updated);
      showToast({
        kind: 'info',
        title: 'Collaborator removed',
        description: `${cleanEmail} was removed from this vault.`,
      });
    },
    [myUid, showToast, vaultSharing],
  );

  const generateNewPasscode = useCallback(async () => {
    if (!myUid || !vaultSharing) return '';
    const newCode = `SV-${Math.floor(100000 + Math.random() * 900000)}`;
    const updated: VaultSharingConfig = {
      ...vaultSharing,
      passcode: newCode,
      updatedAt: Date.now(),
    };
    setVaultSharing(updated);
    await firestoreRepo.saveVaultSharing(updated);
    showToast({
      kind: 'success',
      title: 'New Passcode Generated',
      description: `New passcode: ${newCode}`,
    });
    return newCode;
  }, [myUid, showToast, vaultSharing]);

  const connectSharedVaultByPasscode = useCallback(
    async (code: string): Promise<{ success: boolean; ownerName?: string; error?: string }> => {
      if (!canUseCloud) {
        return { success: false, error: 'Firebase Cloud sync is required to connect to a shared vault.' };
      }
      const trimmed = code.trim().toUpperCase();
      const found = await firestoreRepo.findVaultByPasscode(trimmed);
      if (!found) {
        return { success: false, error: 'Invalid vault passcode. Check code with vault owner.' };
      }
      if (myUid) {
        localStorage.setItem(vaultStorageKey(myUid), found.vaultId);
      }
      setActiveVaultId(found.vaultId);
      showToast({
        kind: 'success',
        title: 'Connected to Shared Vault',
        description: `Now viewing ${found.ownerName}'s shared library.`,
      });
      return { success: true, ownerName: found.ownerName };
    },
    [canUseCloud, myUid, showToast, vaultStorageKey],
  );

  const connectSharedVaultById = useCallback(
    async (vaultId: string): Promise<{ success: boolean; ownerName?: string; error?: string }> => {
      if (!canUseCloud) {
        return { success: false, error: 'Firebase Cloud sync is required to connect to a shared vault.' };
      }
      const trimmed = vaultId.trim();
      const found = await firestoreRepo.getVaultSharing(trimmed);
      if (!found) {
        return { success: false, error: 'Vault not found. Check the Vault ID.' };
      }
      if (myUid) {
        localStorage.setItem(vaultStorageKey(myUid), found.vaultId);
      }
      setActiveVaultId(found.vaultId);
      showToast({
        kind: 'success',
        title: 'Connected to Shared Vault',
        description: `Now viewing ${found.ownerName}'s shared library.`,
      });
      return { success: true, ownerName: found.ownerName };
    },
    [canUseCloud, myUid, showToast, vaultStorageKey],
  );

  const switchToMyVault = useCallback(() => {
    localStorage.removeItem(ACTIVE_VAULT_STORAGE_KEY);
    if (myUid) {
      localStorage.removeItem(vaultStorageKey(myUid));
    }
    setActiveVaultId(null);
    showToast({
      kind: 'info',
      title: 'Switched to Personal Vault',
      description: 'You are now viewing your own personal library.',
    });
  }, [myUid, showToast, vaultStorageKey]);

  const value = useMemo<WorkspaceContextValue>(
    () => ({
      academicYears,
      semesters,
      subjects,
      resources,
      tags,
      tasks,
      activeAcademicYearId,
      activeSemesterId,
      setActiveAcademicYearId,
      setActiveSemesterId,
      loadingWorkspace,
      isOnline,
      syncState,
      lastSyncError,
      pendingSyncCount,
      conflicts,
      activeUploads,
      syncNow,
      resolveConflict,
      seedMockupData,
      createAcademicYear,
      updateAcademicYear,
      deleteAcademicYear,
      createSemester,
      updateSemester,
      deleteSemester,
      createSubject,
      updateSubject,
      reorderSubjects,
      deleteSubject,
      uploadFiles,
      saveLinkResource,
      saveNoteResource,
      updateResource,
      moveResources,
      toggleFavorite,
      togglePin,
      markResourceViewed,
      retryFileUpload,
      cancelFileUpload,
      toggleOfflinePin,
      getResourceBlob,
      deleteResources,
      createTag,
      deleteTag,
      createTask,
      toggleTask,
      deleteTask,
      importBackupSnapshot,
      reloadLocalState: loadWorkspace,
      vaultSharing,
      availableSharedVaults,
      projectStorageSummary,
      activeVaultId,
      isSharedVaultActive,
      addCollaborator,
      removeCollaborator,
      generateNewPasscode,
      connectSharedVaultByPasscode,
      connectSharedVaultById,
      switchToMyVault,
    }),
    [
      academicYears,
      activeAcademicYearId,
      activeSemesterId,
      activeUploads,
      activeVaultId,
      addCollaborator,
      cancelFileUpload,
      conflicts,
      connectSharedVaultById,
      connectSharedVaultByPasscode,
      createAcademicYear,
      createSemester,
      createSubject,
      createTag,
      createTask,
      deleteAcademicYear,
      deleteResources,
      deleteSemester,
      deleteSubject,
      deleteTag,
      deleteTask,
      generateNewPasscode,
      getResourceBlob,
      importBackupSnapshot,
      isOnline,
      isSharedVaultActive,
      lastSyncError,
      loadWorkspace,
      loadingWorkspace,
      markResourceViewed,
      moveResources,
      pendingSyncCount,
      removeCollaborator,
      reorderSubjects,
      resolveConflict,
      seedMockupData,
      resources,
      retryFileUpload,
      saveLinkResource,
      saveNoteResource,
      semesters,
      setActiveAcademicYearId,
      setActiveSemesterId,
      subjects,
      switchToMyVault,
      syncNow,
      syncState,
      tags,
      tasks,
      toggleFavorite,
      toggleOfflinePin,
      togglePin,
      toggleTask,
      updateAcademicYear,
      updateResource,
      updateSemester,
      updateSubject,
      uploadFiles,
      vaultSharing,
      availableSharedVaults,
      projectStorageSummary,
    ],
  );

  return <WorkspaceContext.Provider value={value}>{children}</WorkspaceContext.Provider>;
}

export function useWorkspace() {
  const ctx = useContext(WorkspaceContext);
  if (!ctx) throw new Error('useWorkspace must be used within WorkspaceProvider');
  return ctx;
}
