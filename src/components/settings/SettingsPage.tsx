import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  Check,
  Cloud,
  Copy,
  Database,
  Download,
  FileSpreadsheet,
  FolderCog,
  HardDrive,
  KeyRound,
  LogOut,
  Palette,
  RefreshCw,
  Share2,
  ShieldAlert,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useToast } from '../../contexts/ToastContext';
import { useWorkspace } from '../../contexts/WorkspaceContext';
import { localDb } from '../../db/indexedDb';
import {
  buildJsonBackup,
  buildResourcesCsv,
  parseBackupJson,
  triggerTextDownload,
} from '../../services/exportService';
import { formatFileSize } from '../../services/resourceClassifier';
import {
  ACCENT_VARIANTS,
  COSMIC_THEMES,
  CUSTOM_WALLPAPER_STORAGE_KEY,
} from '../../styles/themeCatalog';

export function SettingsPage() {
  const { user, authMode, logout, updateUserProfile, deleteAccountAndData } = useAuth();
  const {
    theme,
    accentVariant,
    reducedMotion,
    showMotivationCard,
    showQuoteStrip,
    setTheme,
    setAccentVariant,
    setReducedMotion,
    setShowMotivationCard,
    setShowQuoteStrip,
  } = useTheme();
  const {
    academicYears,
    semesters,
    subjects,
    resources,
    tags,
    tasks,
    syncState,
    lastSyncError,
    pendingSyncCount,
    createTag,
    deleteTag,
    importBackupSnapshot,
    syncNow,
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
  } = useWorkspace();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [storageStats, setStorageStats] = useState<{
    cachedFileCount: number;
    cachedBytes: number;
    quotaBytes: number | null;
    usageBytes: number | null;
  } | null>(null);

  const cloudStorageMetrics = useMemo(() => {
    const b = projectStorageSummary.currentAccountBreakdown;
    const totalRaw = projectStorageSummary.totalProjectRawBytes;
    const totalEncoded = projectStorageSummary.totalProjectEncodedBytes;
    const rawPercent = projectStorageSummary.rawUsagePercent;
    const encodedPercent = projectStorageSummary.encodedUsagePercent;

    const formatPct = (pct: number, bytes: number) =>
      bytes === 0 ? '0%' : pct < 0.1 ? '< 0.1%' : `${pct.toFixed(1)}%`;

    return {
      ...b,
      ...projectStorageSummary,
      displayRawPercent: formatPct(rawPercent, totalRaw),
      displayEncodedPercent: formatPct(encodedPercent, totalEncoded),
      ownEncodedPercent: Math.min(
        100,
        (projectStorageSummary.currentAccountEncodedBytes / projectStorageSummary.quotaBytes) * 100,
      ),
      othersEncodedPercent: Math.min(
        100,
        (projectStorageSummary.otherAccountsEncodedBytes / projectStorageSummary.quotaBytes) * 100,
      ),
    };
  }, [projectStorageSummary]);
  const [newTagName, setNewTagName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [joinPasscode, setJoinPasscode] = useState('');
  const [connectingVault, setConnectingVault] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const handleCopy = (text: string, label: string) => {
    void navigator.clipboard.writeText(text);
    setCopiedKey(label);
    showToast({ kind: 'info', title: `${label} copied to clipboard!` });
    setTimeout(() => setCopiedKey(null), 2500);
  };

  const handleAddCollaborator = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteEmail.trim()) return;
    await addCollaborator(inviteEmail.trim());
    setInviteEmail('');
  };

  const handleJoinVault = async (e: React.FormEvent) => {
    e.preventDefault();
    const val = joinPasscode.trim();
    if (!val) return;
    setConnectingVault(true);
    try {
      const res = val.toUpperCase().startsWith('SV-')
        ? await connectSharedVaultByPasscode(val)
        : await connectSharedVaultById(val);
      if (res.success) {
        setJoinPasscode('');
      } else {
        showToast({ kind: 'error', title: 'Connection failed', description: res.error });
      }
    } finally {
      setConnectingVault(false);
    }
  };
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [hasCustomWallpaper, setHasCustomWallpaper] = useState<boolean>(() => {
    try {
      return Boolean(localStorage.getItem(CUSTOM_WALLPAPER_STORAGE_KEY));
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!user) return;
    void localDb.getStorageStats(user.uid).then(setStorageStats);
  }, [resources.length, user]);

  const handleSelectTheme = (nextId: (typeof COSMIC_THEMES)[number]['id']) => {
    setTheme(nextId);
    void updateUserProfile({ preferences: { theme: nextId } });
    showToast({
      kind: 'success',
      title: `Theme switched to ${COSMIC_THEMES.find((t) => t.id === nextId)?.name}`,
    });
  };

  const handleSelectAccent = (nextAccent: (typeof ACCENT_VARIANTS)[number]['id']) => {
    setAccentVariant(nextAccent);
    void updateUserProfile({ preferences: { accentVariant: nextAccent } });
  };

  const handleUploadCustomWallpaper = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4 * 1024 * 1024) {
      showToast({
        kind: 'warning',
        title: 'Image too large',
        description: 'Please choose a wallpaper image under 4 MB.',
      });
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      try {
        localStorage.setItem(CUSTOM_WALLPAPER_STORAGE_KEY, String(reader.result));
        setHasCustomWallpaper(true);
        window.dispatchEvent(new Event('studyvault-wallpaper-changed'));
        showToast({ kind: 'success', title: 'Custom background applied' });
      } catch {
        showToast({ kind: 'error', title: 'Could not save wallpaper locally' });
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleResetCustomWallpaper = () => {
    localStorage.removeItem(CUSTOM_WALLPAPER_STORAGE_KEY);
    setHasCustomWallpaper(false);
    window.dispatchEvent(new Event('studyvault-wallpaper-changed'));
    showToast({ kind: 'info', title: 'Restored theme cosmic wallpaper' });
  };

  const handleExportJson = () => {
    const json = buildJsonBackup({
      academicYears,
      semesters,
      subjects,
      resources,
      tags,
      tasks,
    });
    triggerTextDownload(
      json,
      `studyvault-backup-${new Date().toISOString().slice(0, 10)}.json`,
      'application/json',
    );
    showToast({ kind: 'success', title: 'JSON backup downloaded' });
  };

  const handleExportCsv = () => {
    const csv = buildResourcesCsv(resources, subjects, semesters, academicYears);
    triggerTextDownload(
      csv,
      `studyvault-resources-${new Date().toISOString().slice(0, 10)}.csv`,
      'text/csv;charset=utf-8',
    );
    showToast({ kind: 'success', title: 'CSV export downloaded' });
  };

  const handleImportJson = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseBackupJson(text);
      await importBackupSnapshot(parsed);
    } catch (err) {
      showToast({
        kind: 'error',
        title: 'Import failed',
        description: err instanceof Error ? err.message : 'Invalid backup file.',
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleCreateTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagName.trim()) return;
    await createTag(newTagName.trim(), accentVariant);
    setNewTagName('');
    showToast({ kind: 'success', title: 'Tag created' });
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText !== 'DELETE') return;
    setDeletingAccount(true);
    try {
      await deleteAccountAndData();
      showToast({ kind: 'info', title: 'Account and local data removed' });
    } catch (err) {
      showToast({
        kind: 'error',
        title: 'Account deletion failed',
        description:
          err instanceof Error
            ? err.message
            : 'Please re-authenticate and try deleting your account again.',
      });
    } finally {
      setDeletingAccount(false);
    }
  };

  return (
    <div className="space-y-7">
      <div>
        <h1 className="text-2xl font-bold">Settings & Cosmic Glass Themes</h1>
        <p className="mt-1 text-sm text-[var(--sv-text-secondary)]">
          Customize your workspace theme, academic structure, offline cache, backups, and account.
        </p>
      </div>

      {/* Cosmic Glass Themes Gallery */}
      <section className="sv-glass sv-backdrop rounded-3xl p-5 md:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Palette className="h-5 w-5 text-indigo-300" />
            <div>
              <h2 className="text-base font-bold">Cosmic Glass Themes</h2>
              <p className="text-xs text-[var(--sv-text-muted)]">
                Glassmorphism UI • Multiple Themes • Smooth Animations
              </p>
            </div>
          </div>
          <span className="rounded-full bg-indigo-500/20 px-3 py-1 text-xs font-medium text-indigo-200">
            Default: Starlight Minimal
          </span>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {COSMIC_THEMES.map((item) => {
            const active = theme === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectTheme(item.id)}
                className={`sv-transition group relative overflow-hidden rounded-2xl border p-4 text-left ${
                  active
                    ? 'border-indigo-400 ring-2 ring-indigo-400/50'
                    : 'border-[var(--sv-border-glass)] hover:border-[var(--sv-border-strong)]'
                }`}
                style={{
                  backgroundImage: `linear-gradient(180deg, rgba(6,8,24,0.32) 0%, rgba(6,8,24,0.68) 100%), url(/backgrounds/${item.id}.png)`,
                  backgroundSize: 'cover',
                  backgroundPosition: 'center',
                }}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 text-indigo-200" />
                      <span className="text-sm font-bold text-white">{item.name}</span>
                      {item.isDefault && (
                        <span className="rounded-full bg-white/15 px-2 py-0.5 text-[10px] font-medium text-white">
                          Default
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-white/80">{item.tagline}</p>
                  </div>
                  {active && (
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-indigo-500 text-white">
                      <Check className="h-3.5 w-3.5" />
                    </span>
                  )}
                </div>

                {/* Mini UI preview bar mirroring theme surface */}
                <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/20 bg-black/25 p-2">
                  <div
                    className="h-8 w-8 rounded-lg border border-white/20"
                    style={{ background: item.previewGlass }}
                  />
                  <div className="flex-1 space-y-1.5">
                    <div className="h-2 w-2/3 rounded-full bg-white/40" />
                    <div className="h-1.5 w-1/2 rounded-full bg-white/25" />
                  </div>
                  <div
                    className="h-6 w-12 rounded-lg"
                    style={{ background: item.previewAccent }}
                  />
                </div>
              </button>
            );
          })}
        </div>

        {/* Color Variants & Interface Toggles */}
        <div className="mt-6 grid grid-cols-1 gap-5 border-t border-[var(--sv-border-glass)] pt-5 md:grid-cols-2">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]">
              Color Variants
            </h3>
            <div className="mt-3 flex flex-wrap gap-2.5">
              {ACCENT_VARIANTS.map((v) => {
                const selected = accentVariant === v.id;
                return (
                  <button
                    key={v.id}
                    type="button"
                    onClick={() => handleSelectAccent(v.id)}
                    aria-label={`Select ${v.label} accent`}
                    className={`flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs ${
                      selected
                        ? 'border-white/75 bg-white/15 font-semibold text-white'
                        : 'border-[var(--sv-border-glass)] bg-white/5 text-[var(--sv-text-secondary)]'
                    }`}
                  >
                    <span
                      className="h-3.5 w-3.5 rounded-full"
                      style={{ backgroundColor: v.hex }}
                    />
                    <span>{v.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-2.5 text-xs">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--sv-text-muted)]">
              Workspace & Motion Preferences
            </h3>
            {[
              {
                label: 'Show Study Momentum card on Dashboard',
                value: showMotivationCard,
                onChange: (val: boolean) => {
                  setShowMotivationCard(val);
                  void updateUserProfile({ preferences: { showMotivationCard: val } });
                },
              },
              {
                label: 'Show Study Quote strip on Dashboard',
                value: showQuoteStrip,
                onChange: (val: boolean) => {
                  setShowQuoteStrip(val);
                  void updateUserProfile({ preferences: { showQuoteStrip: val } });
                },
              },
              {
                label: 'Reduce motion & transitions',
                value: reducedMotion,
                onChange: (val: boolean) => {
                  setReducedMotion(val);
                  void updateUserProfile({ preferences: { reducedMotion: val } });
                },
              },
            ].map((toggle) => (
              <label
                key={toggle.label}
                className="flex cursor-pointer items-center justify-between rounded-xl border border-[var(--sv-border-glass)] bg-white/5 px-3.5 py-2.5"
              >
                <span>{toggle.label}</span>
                <input
                  type="checkbox"
                  checked={toggle.value}
                  onChange={(e) => toggle.onChange(e.target.checked)}
                  className="h-4 w-4 accent-indigo-500"
                />
              </label>
            ))}

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--sv-border-glass)] bg-white/5 px-3.5 py-2.5">
              <span>Custom Glass Background Image</span>
              <div className="flex items-center gap-2">
                <label className="cursor-pointer rounded-lg bg-white/10 px-2.5 py-1 font-medium hover:bg-white/20">
                  <span>Upload Image</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleUploadCustomWallpaper}
                    className="hidden"
                  />
                </label>
                {hasCustomWallpaper && (
                  <button
                    type="button"
                    onClick={handleResetCustomWallpaper}
                    className="rounded-lg bg-rose-500/20 px-2.5 py-1 font-medium text-rose-200 hover:bg-rose-500/35"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Academic Structure & Tags */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="sv-glass sv-backdrop rounded-3xl p-5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <FolderCog className="h-5 w-5 text-sky-300" />
              <h2 className="text-base font-semibold">Academic Structure</h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/subjects')}
              className="rounded-xl bg-white/10 px-3 py-1.5 text-xs font-medium hover:bg-white/15"
            >
              Manage Years & Semesters
            </button>
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3 text-center">
            <div className="rounded-2xl bg-white/5 p-3">
              <p className="text-xl font-bold">{academicYears.length}</p>
              <p className="text-xs text-[var(--sv-text-muted)]">Years</p>
            </div>
            <div className="rounded-2xl bg-white/5 p-3">
              <p className="text-xl font-bold">{semesters.length}</p>
              <p className="text-xs text-[var(--sv-text-muted)]">Semesters</p>
            </div>
            <div className="rounded-2xl bg-white/5 p-3">
              <p className="text-xl font-bold">{subjects.length}</p>
              <p className="text-xs text-[var(--sv-text-muted)]">Subjects</p>
            </div>
          </div>
        </section>

        <section className="sv-glass sv-backdrop rounded-3xl p-5">
          <div className="flex items-center gap-2">
            <Tag className="h-5 w-5 text-emerald-300" />
            <h2 className="text-base font-semibold">Tags Manager</h2>
          </div>

          <form onSubmit={handleCreateTag} className="mt-3 flex gap-2">
            <input
              type="text"
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              placeholder="New custom tag..."
              className="flex-1 rounded-xl border border-[var(--sv-border-glass)] px-3 py-2 text-xs focus:outline-none"
              style={{ background: 'var(--sv-input-bg)' }}
            />
            <button
              type="submit"
              className="rounded-xl px-4 py-2 text-xs font-semibold text-white"
              style={{ background: 'var(--sv-accent-pill)' }}
            >
              Create
            </button>
          </form>

          <div className="mt-3 flex flex-wrap gap-2">
            {tags.map((t) => (
              <span
                key={t.id}
                className="inline-flex items-center gap-1.5 rounded-full border border-[var(--sv-border-glass)] bg-white/5 px-3 py-1 text-xs"
              >
                <span>{t.name}</span>
                {!t.isDefault && (
                  <button
                    type="button"
                    onClick={() => void deleteTag(t.id)}
                    aria-label={`Remove ${t.name}`}
                    className="text-[var(--sv-text-muted)] hover:text-rose-300"
                  >
                    ×
                  </button>
                )}
              </span>
            ))}
          </div>
        </section>
      </div>

      {/* Offline Storage & Data Export/Backup */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="sv-glass sv-backdrop space-y-4 rounded-3xl p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Cloud className="h-5 w-5 text-sky-300" />
              <div>
                <h2 className="text-base font-semibold">Storage &amp; Usage</h2>
                <p className="text-[11px] text-[var(--sv-text-muted)]">
                  {authMode === 'firebase'
                    ? '1 GB Free Shared Pool Across All Accounts (Spark Plan)'
                    : 'Local Browser Storage Mode (IndexedDB)'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="rounded-full border border-emerald-400/30 bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-200">
                100% Free • Spark Plan
              </span>
              <button
                type="button"
                onClick={() => void syncNow()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-2.5 py-1 text-xs hover:bg-white/15"
                title="Sync now with cloud"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sync</span>
              </button>
            </div>
          </div>

          {/* Sync Error / Pending Banner */}
          {(syncState === 'error' || lastSyncError || cloudStorageMetrics.pendingCount > 0) && (
            <div
              className={`rounded-2xl border p-3.5 text-xs ${
                syncState === 'error' || lastSyncError
                  ? 'border-rose-400/35 bg-rose-500/15 text-rose-100'
                  : 'border-amber-400/35 bg-amber-500/15 text-amber-100'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold">
                  {syncState === 'error' || lastSyncError
                    ? 'Cloud Sync Error'
                    : `${cloudStorageMetrics.pendingCount || pendingSyncCount} File(s) Pending Cloud Upload`}
                </span>
                <button
                  type="button"
                  onClick={() => void syncNow()}
                  className="rounded-lg bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/25"
                >
                  Retry Sync
                </button>
              </div>
              {lastSyncError && <p className="mt-1.5 text-[11px] leading-relaxed">{lastSyncError}</p>}
              {cloudStorageMetrics.pendingLocalBytes > 0 && (
                <p className="mt-1 text-[11px] opacity-90">
                  Local-only / un-synced files waiting to upload:{' '}
                  {formatFileSize(cloudStorageMetrics.pendingLocalBytes)} ({cloudStorageMetrics.pendingCount} file
                  {cloudStorageMetrics.pendingCount === 1 ? '' : 's'})
                </p>
              )}
            </div>
          )}

          {/* Cloud Storage Usage Bar */}
          <div className="space-y-2.5 rounded-2xl border border-[var(--sv-border-glass)] bg-white/[0.03] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-medium text-white">
                {authMode === 'firebase' ? 'All Accounts Files:' : 'Local Files:'}{' '}
                <strong className="text-sky-300">
                  {formatFileSize(cloudStorageMetrics.totalProjectRawBytes) || '0 B'}
                </strong>
                <span className="ml-1 text-[var(--sv-text-muted)]">
                  ({cloudStorageMetrics.displayRawPercent})
                </span>
              </span>
              <span className="text-[var(--sv-text-muted)]">
                Spark DB Free:{' '}
                <strong className="text-emerald-300">
                  {formatFileSize(cloudStorageMetrics.remainingEncodedBytes) || '0 B'}
                </strong>{' '}
                of 1.00 GB
              </span>
            </div>

            {/* Segmented Visual Progress Bar (This Account + Other Accounts in same 1 GB Pool) */}
            <div className="flex h-3 w-full overflow-hidden rounded-full border border-white/10 bg-black/40 p-0.5">
              {cloudStorageMetrics.currentAccountEncodedBytes > 0 && (
                <div
                  title={`This account: ${formatFileSize(cloudStorageMetrics.currentAccountRawBytes)} files (~${formatFileSize(cloudStorageMetrics.currentAccountEncodedBytes)} in Firestore)`}
                  className={`h-full transition-all duration-500 ${
                    cloudStorageMetrics.otherAccountsEncodedBytes > 0 ? 'rounded-l-full' : 'rounded-full'
                  } ${
                    cloudStorageMetrics.encodedUsagePercent > 85
                      ? 'bg-gradient-to-r from-amber-400 to-rose-500'
                      : 'bg-gradient-to-r from-cyan-400 to-indigo-400'
                  }`}
                  style={{ width: `${Math.max(cloudStorageMetrics.ownEncodedPercent, 1.5)}%` }}
                />
              )}
              {cloudStorageMetrics.otherAccountsEncodedBytes > 0 && (
                <div
                  title={`Other account(s): ${formatFileSize(cloudStorageMetrics.otherAccountsRawBytes)} files (~${formatFileSize(cloudStorageMetrics.otherAccountsEncodedBytes)} in Firestore)`}
                  className={`h-full bg-gradient-to-r from-violet-400 to-fuchsia-400 transition-all duration-500 ${
                    cloudStorageMetrics.currentAccountEncodedBytes > 0 ? 'rounded-r-full' : 'rounded-full'
                  }`}
                  style={{ width: `${Math.max(cloudStorageMetrics.othersEncodedPercent, 1.5)}%` }}
                />
              )}
            </div>

            {/* Per-Account Share Summary on Shared 1 GB Firebase Project Pool */}
            {authMode === 'firebase' && (
              <div className="grid grid-cols-1 gap-1.5 rounded-xl bg-black/25 p-2.5 text-[11px] sm:grid-cols-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[var(--sv-text-secondary)]">
                    <span className="h-2 w-2 rounded-full bg-cyan-400" />
                    <span>This Account ({user?.email || 'current'}):</span>
                  </span>
                  <strong className="text-white">
                    {formatFileSize(cloudStorageMetrics.currentAccountRawBytes) || '0 B'}
                  </strong>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-[var(--sv-text-secondary)]">
                    <span className="h-2 w-2 rounded-full bg-violet-400" />
                    <span>
                      Other Account{cloudStorageMetrics.otherAccountCount === 1 ? '' : 's'} (
                      {cloudStorageMetrics.otherAccountCount}):
                    </span>
                  </span>
                  <strong className="text-white">
                    {formatFileSize(cloudStorageMetrics.otherAccountsRawBytes) || '0 B'}
                  </strong>
                </div>
              </div>
            )}

            {/* Storage Breakdown Tags (This Vault) */}
            <div className="flex flex-wrap gap-2 pt-0.5 text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1 text-[var(--sv-text-secondary)]">
                📄 <strong className="text-white">{cloudStorageMetrics.pdfCount}</strong> PDFs (
                {formatFileSize(cloudStorageMetrics.pdfBytes) || '0 B'})
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1 text-[var(--sv-text-secondary)]">
                🖼️ <strong className="text-white">{cloudStorageMetrics.imageCount}</strong> Photos (
                {formatFileSize(cloudStorageMetrics.imageBytes) || '0 B'})
              </span>
              <span className="inline-flex items-center gap-1 rounded-lg bg-white/5 px-2.5 py-1 text-[var(--sv-text-secondary)]">
                🔗 <strong className="text-white">{cloudStorageMetrics.otherCount}</strong> Notes &amp; Links
              </span>
            </div>

            <p className="text-[10px] leading-relaxed text-[var(--sv-text-muted)] pt-0.5">
              Firebase Spark gives <strong>1.00 GB total across all Gmail accounts</strong> on this project (not 1 GB per email).{' '}
              {cloudStorageMetrics.totalProjectEncodedBytes > 0 && (
                <>
                  Cloud DB footprint: ~{formatFileSize(cloudStorageMetrics.totalProjectEncodedBytes)} (
                  {cloudStorageMetrics.displayEncodedPercent}) because Base64 chunks add ~33%.
                </>
              )}
              {cloudStorageMetrics.unreportedOtherAccountCount > 0 && (
                <>
                  {' '}
                  ({cloudStorageMetrics.unreportedOtherAccountCount} other account
                  {cloudStorageMetrics.unreportedOtherAccountCount === 1 ? ' has' : 's have'} not opened this updated meter yet — sign into it once to sync its exact size across devices.)
                </>
              )}
            </p>
          </div>

          {/* Local Device Cache Subtitle */}
          <div className="flex items-center justify-between text-xs text-[var(--sv-text-muted)] px-1">
            <span className="flex items-center gap-1.5">
              <HardDrive className="h-3.5 w-3.5 text-violet-300" />
              <span>Offline cached copies on this device:</span>
            </span>
            <span className="font-semibold text-white">
              {storageStats?.cachedFileCount ?? 0} files ({formatFileSize(storageStats?.cachedBytes ?? 0) || '0 B'})
            </span>
          </div>
        </section>

        <section className="sv-glass sv-backdrop rounded-3xl p-5">
          <div className="flex items-center gap-2">
            <Database className="h-5 w-5 text-amber-300" />
            <h2 className="text-base font-semibold">Export & Backup Recovery</h2>
          </div>
          <p className="mt-1 text-xs text-[var(--sv-text-muted)]">
            Export resource metadata as JSON or CSV, or restore from a JSON snapshot.
          </p>
          <div className="mt-4 flex flex-wrap gap-2.5 text-xs">
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--sv-border-glass)] bg-white/5 px-3.5 py-2 font-medium hover:bg-white/10"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--sv-border-glass)] bg-white/5 px-3.5 py-2 font-medium hover:bg-white/10"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Export CSV</span>
            </button>
            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[var(--sv-border-glass)] bg-white/5 px-3.5 py-2 font-medium hover:bg-white/10">
              <Upload className="h-3.5 w-3.5" />
              <span>Restore JSON</span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleImportJson}
                className="hidden"
              />
            </label>
          </div>
        </section>
      </div>

      {/* Vault Sharing & Multi-User Collaboration */}
      <section className="sv-glass sv-backdrop space-y-6 rounded-3xl p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--sv-border-glass)] pb-4">
          <div className="flex items-center gap-2.5">
            <Share2 className="h-5 w-5 text-indigo-400" />
            <div>
              <h2 className="text-base font-semibold">Vault Sharing &amp; Collaborators</h2>
              <p className="text-xs text-[var(--sv-text-secondary)]">
                Share your subjects, files, and notes with friends without ever sharing your personal Gmail password.
              </p>
            </div>
          </div>
          <span className="rounded-full border border-indigo-400/30 bg-indigo-500/15 px-3 py-1 text-[11px] font-medium text-indigo-200">
            {isSharedVaultActive ? 'Viewing Shared Vault' : 'Personal Vault'}
          </span>
        </div>

        {isSharedVaultActive && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-400/35 bg-amber-500/15 p-4 text-xs">
            <div>
              <span className="font-semibold text-amber-200">Shared Vault Mode Active</span>
              <p className="mt-0.5 text-amber-100/90">
                You are currently accessing a shared vault (ID: <code className="rounded bg-black/30 px-1.5 py-0.5">{activeVaultId}</code>). Any files and notes you add or delete sync directly with this shared vault.
              </p>
            </div>
            <button
              type="button"
              onClick={switchToMyVault}
              className="rounded-xl bg-amber-500/20 px-3.5 py-1.5 font-medium text-amber-100 hover:bg-amber-500/30"
            >
              Switch Back to My Vault
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {/* Option 1: Shared Passcode */}
          <div className="space-y-4 rounded-2xl border border-[var(--sv-border-glass)] bg-white/[0.03] p-4">
            <div className="flex items-center gap-2">
              <KeyRound className="h-4 w-4 text-amber-300" />
              <h3 className="text-sm font-semibold">Option 1: Vault Passcode Access</h3>
            </div>
            <p className="text-xs leading-relaxed text-[var(--sv-text-secondary)]">
              Friends can connect to your vault using this single passcode without needing your Google account or password.
            </p>

            <div className="space-y-2 rounded-xl bg-black/25 p-3 text-xs">
              <div className="flex items-center justify-between">
                <span className="text-[var(--sv-text-muted)]">Your Vault Passcode:</span>
                <div className="flex items-center gap-1.5 font-mono text-sm font-bold text-amber-300">
                  <span>{vaultSharing?.passcode || 'Loading...'}</span>
                  {vaultSharing?.passcode && (
                    <button
                      type="button"
                      onClick={() => handleCopy(vaultSharing.passcode, 'Passcode')}
                      className="ml-1 rounded p-1 hover:bg-white/10"
                      title="Copy Passcode"
                    >
                      {copiedKey === 'Passcode' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between border-t border-white/10 pt-2">
                <span className="text-[var(--sv-text-muted)]">Vault ID:</span>
                <div className="flex items-center gap-1.5 font-mono text-xs text-[var(--sv-text-secondary)]">
                  <span className="max-w-[130px] truncate">{user?.uid || ''}</span>
                  {user?.uid && (
                    <button
                      type="button"
                      onClick={() => handleCopy(user.uid, 'Vault ID')}
                      className="rounded p-1 hover:bg-white/10"
                      title="Copy Vault ID"
                    >
                      {copiedKey === 'Vault ID' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => void generateNewPasscode()}
                className="rounded-xl border border-[var(--sv-border-glass)] bg-white/5 px-3 py-1.5 text-xs font-medium hover:bg-white/10"
              >
                Regenerate Passcode
              </button>
            </div>

            <div className="border-t border-[var(--sv-border-glass)] pt-3">
              <form onSubmit={handleJoinVault} className="space-y-2">
                <label className="block text-xs font-medium text-[var(--sv-text-secondary)]">
                  Connect to a Friend&apos;s Vault with Passcode:
                </label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={joinPasscode}
                    onChange={(e) => setJoinPasscode(e.target.value.toUpperCase())}
                    placeholder="e.g. SV-123456"
                    className="flex-1 rounded-xl border border-[var(--sv-border-glass)] px-3 py-1.5 text-xs text-white uppercase placeholder:normal-case placeholder:text-[var(--sv-text-muted)] focus:outline-none"
                    style={{ background: 'var(--sv-input-bg)' }}
                  />
                  <button
                    type="submit"
                    disabled={connectingVault || !joinPasscode.trim()}
                    className="rounded-xl bg-amber-500/20 px-3 py-1.5 text-xs font-medium text-amber-200 hover:bg-amber-500/30 disabled:opacity-40"
                  >
                    {connectingVault ? 'Connecting...' : 'Connect'}
                  </button>
                </div>
              </form>
            </div>
          </div>

          {/* Option 2: Collaborator Whitelist */}
          <div className="space-y-4 rounded-2xl border border-[var(--sv-border-glass)] bg-white/[0.03] p-4">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-indigo-400" />
              <h3 className="text-sm font-semibold">Option 2: Collaborator Whitelist</h3>
            </div>
            <p className="text-xs leading-relaxed text-[var(--sv-text-secondary)]">
              Friends sign in with <strong>their own Google account</strong>. Add their Gmail below to grant them full access to view, upload, and organize this vault.
            </p>

            <form onSubmit={handleAddCollaborator} className="flex gap-2">
              <input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="friend@gmail.com"
                className="flex-1 rounded-xl border border-[var(--sv-border-glass)] px-3 py-2 text-xs text-white placeholder:text-[var(--sv-text-muted)] focus:outline-none"
                style={{ background: 'var(--sv-input-bg)' }}
              />
              <button
                type="submit"
                disabled={!inviteEmail.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-500/20 px-3.5 py-2 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/30 disabled:opacity-40"
              >
                <UserPlus className="h-3.5 w-3.5" />
                <span>Add Friend</span>
              </button>
            </form>

            <div className="space-y-1.5">
              <span className="text-[11px] font-medium text-[var(--sv-text-muted)]">
                Active Collaborators ({vaultSharing?.collaborators.length || 0}):
              </span>
              {vaultSharing?.collaborators && vaultSharing.collaborators.length > 0 ? (
                <div className="max-h-40 space-y-1.5 overflow-y-auto pr-1">
                  {vaultSharing.collaborators.map((c) => (
                    <div
                      key={c.email}
                      className="flex items-center justify-between rounded-xl border border-white/5 bg-white/[0.02] px-3 py-2 text-xs"
                    >
                      <span className="font-mono text-white/90">{c.email}</span>
                      <button
                        type="button"
                        onClick={() => void removeCollaborator(c.email)}
                        className="text-xs text-rose-300 hover:text-rose-200 hover:underline"
                      >
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="rounded-xl border border-white/5 bg-white/[0.02] p-3 text-center text-xs text-[var(--sv-text-muted)]">
                  No collaborators added yet. Add a friend&apos;s email above!
                </p>
              )}
            </div>

            {availableSharedVaults.length > 0 && (
              <div className="space-y-2 border-t border-[var(--sv-border-glass)] pt-3">
                <span className="text-[11px] font-semibold text-indigo-300">
                  Shared Libraries Available for Your Account:
                </span>
                <div className="space-y-2">
                  {availableSharedVaults.map((vault) => {
                    const isActive = activeVaultId === vault.vaultId;
                    return (
                      <div
                        key={vault.vaultId}
                        className="flex items-center justify-between rounded-xl border border-indigo-400/20 bg-indigo-500/10 p-2.5 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-white">{vault.ownerName}&apos;s Vault</p>
                          <p className="text-[10px] text-indigo-200/80">{vault.ownerEmail}</p>
                        </div>
                        {isActive ? (
                          <span className="rounded-lg bg-emerald-500/20 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                            Currently Active
                          </span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void connectSharedVaultById(vault.vaultId)}
                            className="rounded-lg bg-indigo-500/30 px-3 py-1 font-semibold text-indigo-100 hover:bg-indigo-500/50"
                          >
                            Switch to this Vault
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Account & Danger Zone */}
      <section className="sv-glass sv-backdrop rounded-3xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold">Account</h2>
            <p className="mt-0.5 text-xs text-[var(--sv-text-secondary)]">
              Signed in as <strong>{user?.displayName}</strong> ({user?.email}) • Mode:{' '}
              {authMode === 'firebase' ? 'Firebase Cloud Sync' : 'Local Browser Workspace'}
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5 text-xs">
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--sv-border-glass)] bg-white/5 px-4 py-2 font-medium hover:bg-white/10"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Sign Out</span>
            </button>

            <button
              type="button"
              onClick={() => setDeleteDialogOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-rose-400/35 bg-rose-500/15 px-4 py-2 font-medium text-rose-200 hover:bg-rose-500/25"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete Account</span>
            </button>
          </div>
        </div>
      </section>

      {deleteDialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm">
          <div className="sv-modal-panel sv-backdrop w-full max-w-md rounded-3xl p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-rose-300">
              <ShieldAlert className="h-5 w-5" />
              <h2 className="text-base font-bold">Delete Account & All StudyVault Data?</h2>
            </div>
            <div className="mt-3 space-y-2 text-xs leading-relaxed text-[var(--sv-text-secondary)]">
              <p className="flex items-start gap-2 rounded-xl border border-rose-400/30 bg-rose-500/10 p-3 text-rose-100">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-300" />
                <span>
                  This permanently deletes all academic years, semesters, subjects, resource
                  metadata, tags, tasks, uploaded cloud files in Firebase Storage, and local cached
                  data in IndexedDB. This action cannot be undone.
                </span>
              </p>
              <p>
                Type <strong>DELETE</strong> below to confirm:
              </p>
              <input
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="Type DELETE"
                className="w-full rounded-xl border border-[var(--sv-border-glass)] px-3 py-2 text-sm text-white"
                style={{ background: 'var(--sv-input-bg)' }}
              />
            </div>

            <div className="mt-5 flex justify-end gap-2 text-xs">
              <button
                type="button"
                onClick={() => {
                  setDeleteDialogOpen(false);
                  setDeleteConfirmText('');
                }}
                className="rounded-xl border border-[var(--sv-border-glass)] px-4 py-2"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={deleteConfirmText !== 'DELETE' || deletingAccount}
                onClick={() => void handleDeleteAccount()}
                className="rounded-xl bg-rose-600 px-4 py-2 font-semibold text-white disabled:opacity-40"
              >
                {deletingAccount ? 'Deleting...' : 'Permanently Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
