import type { Resource, VaultSharingConfig } from '../types/models';

export const SPARK_TOTAL_QUOTA_BYTES = 1024 * 1024 * 1024; // 1 GiB shared across entire Firebase project

export interface AccountStorageBreakdown {
  rawCloudBytes: number;
  encodedCloudBytes: number;
  pendingLocalBytes: number;
  pendingCount: number;
  syncedResourceCount: number;
  pdfBytes: number;
  pdfCount: number;
  imageBytes: number;
  imageCount: number;
  otherBytes: number;
  otherCount: number;
}

export interface ProjectStorageSummary {
  quotaBytes: number;
  currentAccountRawBytes: number;
  currentAccountEncodedBytes: number;
  currentAccountBreakdown: AccountStorageBreakdown;
  otherAccountsRawBytes: number;
  otherAccountsEncodedBytes: number;
  otherAccountCount: number;
  unreportedOtherAccountCount: number;
  totalProjectRawBytes: number;
  totalProjectEncodedBytes: number;
  remainingEncodedBytes: number;
  remainingRawBytesEstimate: number;
  encodedUsagePercent: number;
  rawUsagePercent: number;
}

export function isResourceSyncedToCloud(resource: Resource): boolean {
  return Boolean(
    resource.storagePath ||
      resource.offlineAvailability === 'cached' ||
      resource.offlineAvailability === 'cloud-only',
  );
}

export function estimateResourceEncodedBytes(resource: Resource): number {
  const size = Math.max(0, resource.fileSize || 0);
  if (!isResourceSyncedToCloud(resource)) return 0;
  // Binary files chunked in Firestore Base64 occupy ~4/3 of raw size + negligible doc overhead
  if (resource.storagePath?.startsWith('firestore://')) {
    return Math.ceil((size * 4) / 3);
  }
  return size;
}

export function computeAccountStorageUsage(resources: Resource[]): AccountStorageBreakdown {
  let rawCloudBytes = 0;
  let encodedCloudBytes = 0;
  let pendingLocalBytes = 0;
  let pendingCount = 0;
  let syncedResourceCount = 0;
  let pdfBytes = 0;
  let pdfCount = 0;
  let imageBytes = 0;
  let imageCount = 0;
  let otherBytes = 0;
  let otherCount = 0;

  for (const r of resources) {
    const size = Math.max(0, r.fileSize || 0);
    if (isResourceSyncedToCloud(r)) {
      rawCloudBytes += size;
      encodedCloudBytes += estimateResourceEncodedBytes(r);
      syncedResourceCount += 1;
    } else if (r.offlineAvailability === 'pending-upload' || r.offlineAvailability === 'upload-error') {
      pendingLocalBytes += size;
      pendingCount += 1;
    }

    if (r.resourceType === 'pdf') {
      pdfBytes += size;
      pdfCount += 1;
    } else if (r.resourceType === 'image') {
      imageBytes += size;
      imageCount += 1;
    } else {
      otherBytes += size;
      otherCount += 1;
    }
  }

  return {
    rawCloudBytes,
    encodedCloudBytes,
    pendingLocalBytes,
    pendingCount,
    syncedResourceCount,
    pdfBytes,
    pdfCount,
    imageBytes,
    imageCount,
    otherBytes,
    otherCount,
  };
}

/**
 * Aggregates Spark 1 GiB shared storage across ALL Firebase accounts on this project:
 * - Current active vault/account uses live in-memory resources
 * - Other accounts prefer cloud-reported vault_sharing.storageUsage, falling back to
 *   any locally cached IndexedDB resources under their UID (e.g. from prior sessions on
 *   the same device before this update rolled out).
 * - Keyed strictly by uid/vaultId so shared vaults are never double-counted.
 */
export function aggregateProjectStorageUsage(input: {
  myUid: string | null;
  activeUid: string | null;
  activeResources: Resource[];
  cloudVaults: VaultSharingConfig[];
  localResourcesByUid: Map<string, Resource[]>;
  isLocalOnlyMode?: boolean;
}): ProjectStorageSummary {
  const {
    myUid,
    activeUid,
    activeResources,
    cloudVaults,
    localResourcesByUid,
    isLocalOnlyMode = false,
  } = input;

  const activeBreakdown = computeAccountStorageUsage(activeResources);

  if (isLocalOnlyMode) {
    const totalRaw = activeResources.reduce((sum, r) => sum + Math.max(0, r.fileSize || 0), 0);
    return {
      quotaBytes: SPARK_TOTAL_QUOTA_BYTES,
      currentAccountRawBytes: totalRaw,
      currentAccountEncodedBytes: totalRaw,
      currentAccountBreakdown: activeBreakdown,
      otherAccountsRawBytes: 0,
      otherAccountsEncodedBytes: 0,
      otherAccountCount: 0,
      unreportedOtherAccountCount: 0,
      totalProjectRawBytes: totalRaw,
      totalProjectEncodedBytes: totalRaw,
      remainingEncodedBytes: Math.max(0, SPARK_TOTAL_QUOTA_BYTES - totalRaw),
      remainingRawBytesEstimate: Math.max(0, SPARK_TOTAL_QUOTA_BYTES - totalRaw),
      encodedUsagePercent: Math.min(100, (totalRaw / SPARK_TOTAL_QUOTA_BYTES) * 100),
      rawUsagePercent: Math.min(100, (totalRaw / SPARK_TOTAL_QUOTA_BYTES) * 100),
    };
  }

  const perVaultUsage = new Map<string, { rawBytes: number; encodedBytes: number }>();
  let unreportedOtherAccountCount = 0;

  // 1. Live active vault (either myUid's personal vault or active shared vault)
  if (activeUid) {
    perVaultUsage.set(activeUid, {
      rawBytes: activeBreakdown.rawCloudBytes,
      encodedBytes: activeBreakdown.encodedCloudBytes,
    });
  }

  // 2. If currently viewing a shared vault, ensure myUid's own vault is also represented
  // 3. Merge cloud vault_sharing usage docs across the Firebase project
  const seenCloudUids = new Set<string>();
  for (const vault of cloudVaults) {
    const vaultUid = vault.vaultId;
    if (!vaultUid) continue;
    seenCloudUids.add(vaultUid);
    if (perVaultUsage.has(vaultUid)) continue;

    if (vault.storageUsage && typeof vault.storageUsage.rawBytes === 'number') {
      perVaultUsage.set(vaultUid, {
        rawBytes: Math.max(0, vault.storageUsage.rawBytes),
        encodedBytes: Math.max(0, vault.storageUsage.encodedBytes),
      });
    } else {
      const localFallback = localResourcesByUid.get(vaultUid);
      if (localFallback && localFallback.length > 0) {
        const fbStats = computeAccountStorageUsage(localFallback);
        perVaultUsage.set(vaultUid, {
          rawBytes: fbStats.rawCloudBytes,
          encodedBytes: fbStats.encodedCloudBytes,
        });
      } else {
        unreportedOtherAccountCount += 1;
      }
    }
  }

  // 4. Also check any locally cached Firebase UIDs not yet present in cloudVaults
  for (const [uid, uidResources] of localResourcesByUid.entries()) {
    if (!uid || uid === 'local-workspace' || perVaultUsage.has(uid) || seenCloudUids.has(uid)) {
      continue;
    }
    const localStats = computeAccountStorageUsage(uidResources);
    if (localStats.rawCloudBytes > 0) {
      perVaultUsage.set(uid, {
        rawBytes: localStats.rawCloudBytes,
        encodedBytes: localStats.encodedCloudBytes,
      });
    }
  }

  // Identify "this account" vs "other accounts on project"
  const ownUid = myUid || activeUid;
  const ownStats = ownUid ? perVaultUsage.get(ownUid) : undefined;
  const currentAccountRawBytes = ownStats?.rawBytes ?? activeBreakdown.rawCloudBytes;
  const currentAccountEncodedBytes = ownStats?.encodedBytes ?? activeBreakdown.encodedCloudBytes;

  let otherAccountsRawBytes = 0;
  let otherAccountsEncodedBytes = 0;
  let otherAccountCount = 0;

  for (const [vaultUid, usage] of perVaultUsage.entries()) {
    if (ownUid && vaultUid === ownUid) continue;
    otherAccountCount += 1;
    otherAccountsRawBytes += usage.rawBytes;
    otherAccountsEncodedBytes += usage.encodedBytes;
  }

  const totalProjectRawBytes = currentAccountRawBytes + otherAccountsRawBytes;
  const totalProjectEncodedBytes = currentAccountEncodedBytes + otherAccountsEncodedBytes;

  const remainingEncodedBytes = Math.max(0, SPARK_TOTAL_QUOTA_BYTES - totalProjectEncodedBytes);
  const remainingRawBytesEstimate = Math.max(0, SPARK_TOTAL_QUOTA_BYTES - totalProjectRawBytes);

  return {
    quotaBytes: SPARK_TOTAL_QUOTA_BYTES,
    currentAccountRawBytes,
    currentAccountEncodedBytes,
    currentAccountBreakdown: activeBreakdown,
    otherAccountsRawBytes,
    otherAccountsEncodedBytes,
    otherAccountCount,
    unreportedOtherAccountCount,
    totalProjectRawBytes,
    totalProjectEncodedBytes,
    remainingEncodedBytes,
    remainingRawBytesEstimate,
    encodedUsagePercent: Math.min(100, (totalProjectEncodedBytes / SPARK_TOTAL_QUOTA_BYTES) * 100),
    rawUsagePercent: Math.min(100, (totalProjectRawBytes / SPARK_TOTAL_QUOTA_BYTES) * 100),
  };
}
