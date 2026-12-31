export type ThemeId =
  | 'starlight-minimal'
  | 'galaxy-night'
  | 'aurora-dream'
  | 'nebula-pro'
  | 'purple-horizon'
  | 'cosmic-slate';

export type AccentVariant = 'violet' | 'blue' | 'pink' | 'cyan' | 'emerald' | 'amber';

export type SubjectIconId =
  | 'code'
  | 'database'
  | 'sigma'
  | 'network'
  | 'book'
  | 'cpu'
  | 'atom'
  | 'globe'
  | 'layers'
  | 'sparkles';

export type ResourceType =
  | 'pdf'
  | 'image'
  | 'document'
  | 'presentation'
  | 'note'
  | 'youtube'
  | 'chatgpt'
  | 'gemini'
  | 'link';

export type OfflineAvailability =
  | 'local-only'
  | 'cached'
  | 'cloud-only'
  | 'pending-upload'
  | 'upload-error';

export interface UserPreferences {
  theme: ThemeId;
  accentVariant: AccentVariant;
  showMotivationCard: boolean;
  showQuoteStrip: boolean;
  reducedMotion: boolean;
  sidebarCollapsed: boolean;
  defaultAcademicYearId: string | null;
  defaultSemesterId: string | null;
  lastUsedSubjectId: string | null;
  offlineAutoCacheFavorites: boolean;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL: string | null;
  roleLabel: string;
  createdAt: number;
  updatedAt: number;
  preferences: UserPreferences;
}

export interface AcademicYear {
  id: string;
  name: string;
  startYear: number;
  endYear: number;
  isArchived: boolean;
  displayOrder: number;
  createdAt: number;
  updatedAt: number;
}

export interface Semester {
  id: string;
  academicYearId: string;
  name: string;
  semesterNumber: number;
  startDate: string | null;
  endDate: string | null;
  displayOrder: number;
  isArchived: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Subject {
  id: string;
  name: string;
  description: string;
  icon: SubjectIconId;
  color: AccentVariant;
  semesterId: string;
  academicYearId: string;
  displayOrder: number;
  isArchived: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface Resource {
  id: string;
  title: string;
  description: string;
  resourceType: ResourceType;
  subjectId: string | null;
  semesterId: string | null;
  academicYearId: string | null;
  unitNumber: number | null;
  tags: string[];
  isFavorite: boolean;
  isPinned?: boolean;
  pinnedAt?: number | null;
  displayOrder: number;
  originalFilename: string | null;
  mimeType: string | null;
  fileSize: number | null;
  storagePath: string | null;
  externalUrl: string | null;
  externalDomain: string | null;
  thumbnailPath: string | null;
  thumbnailUrl: string | null;
  noteContent: string | null;
  extractedText: string;
  offlineAvailability: OfflineAvailability;
  pinnedOffline: boolean;
  lastViewedAt: number | null;
  createdAt: number;
  updatedAt: number;
}

export interface Tag {
  id: string;
  name: string;
  color: AccentVariant;
  isDefault: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface StudyTask {
  id: string;
  title: string;
  subjectId: string;
  semesterId: string | null;
  dueDate: string | null;
  completed: boolean;
  createdAt: number;
  updatedAt: number;
}

export type SyncEntityType =
  | 'profile'
  | 'academicYear'
  | 'semester'
  | 'subject'
  | 'resource'
  | 'tag'
  | 'task';

export type SyncOperation = 'upsert' | 'delete' | 'upload-file';

export interface SyncQueueItem {
  id: string;
  entityType: SyncEntityType;
  entityId: string;
  operation: SyncOperation;
  payload?: unknown;
  baseUpdatedAt?: number;
  status: 'pending' | 'syncing' | 'error' | 'conflict';
  errorMessage?: string;
  retryCount: number;
  createdAt: number;
  updatedAt: number;
}

export type GlobalSyncState = 'local-only' | 'synced' | 'syncing' | 'pending' | 'offline' | 'error';

export interface SyncConflict {
  id: string;
  entityType: SyncEntityType;
  entityId: string;
  localUpdatedAt: number;
  remoteUpdatedAt: number;
  localRecord: unknown;
  remoteRecord: unknown;
}

export interface ThemeMeta {
  id: ThemeId;
  name: string;
  tagline: string;
  badgeType: 'star' | 'sparkle' | 'planet' | 'gold-star' | 'gem' | 'swirl';
  themeColor: string;
  previewBg: string;
  previewGlass: string;
  previewAccent: string;
  isDefault?: boolean;
}

export interface AccentMeta {
  id: AccentVariant;
  label: string;
  hex: string;
  softBg: string;
  border: string;
  glow: string;
  text: string;
}

export interface VaultCollaborator {
  email: string;
  addedAt: number;
  displayName?: string;
}

export interface VaultStorageUsage {
  rawBytes: number;
  encodedBytes: number;
  resourceCount: number;
  updatedAt: number;
}

export interface VaultSharingConfig {
  vaultId: string;
  ownerUid: string;
  ownerEmail: string;
  ownerName: string;
  collaborators: VaultCollaborator[];
  passcode: string;
  storageUsage?: VaultStorageUsage;
  updatedAt: number;
}
