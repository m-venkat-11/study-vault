import { AlertTriangle, Check, Cloud, CloudOff, HardDrive, RefreshCw } from 'lucide-react';
import { useWorkspace } from '../../contexts/WorkspaceContext';

export function SyncStatusBadge({ compact = false }: { compact?: boolean }) {
  const { syncState, lastSyncError, pendingSyncCount, conflicts, syncNow } = useWorkspace();

  const config = (() => {
    if (conflicts.length > 0) {
      return {
        label: `${conflicts.length} Conflict${conflicts.length > 1 ? 's' : ''}`,
        icon: AlertTriangle,
        tone: 'text-amber-300 border-amber-400/30 bg-amber-500/15',
      };
    }
    switch (syncState) {
      case 'synced':
        return {
          label: 'Synced',
          icon: Check,
          tone: 'text-emerald-300 border-emerald-400/25 bg-emerald-500/12',
        };
      case 'syncing':
        return {
          label: 'Syncing...',
          icon: RefreshCw,
          tone: 'text-sky-300 border-sky-400/30 bg-sky-500/15',
          spin: true,
        };
      case 'pending':
        return {
          label: `${pendingSyncCount} Pending`,
          icon: Cloud,
          tone: 'text-amber-300 border-amber-400/30 bg-amber-500/15',
        };
      case 'offline':
        return {
          label: 'Offline',
          icon: CloudOff,
          tone: 'text-slate-300 border-slate-400/30 bg-slate-500/15',
        };
      case 'error':
        return {
          label: 'Sync Error',
          icon: AlertTriangle,
          tone: 'text-rose-300 border-rose-400/30 bg-rose-500/15',
        };
      case 'local-only':
      default:
        return {
          label: 'Local Mode',
          icon: HardDrive,
          tone: 'text-[var(--sv-text-secondary)] border-[var(--sv-border-glass)] bg-white/5',
        };
    }
  })();

  const Icon = config.icon;

  return (
    <button
      type="button"
      onClick={() => void syncNow()}
      title={
        syncState === 'local-only'
          ? 'Running in Local Browser Mode (IndexedDB)'
          : syncState === 'error' && lastSyncError
            ? `${lastSyncError} Click to retry sync.`
            : `Sync status: ${config.label}. Click to sync now.`
      }
      className={`sv-transition inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${config.tone}`}
    >
      <Icon className={`h-3.5 w-3.5 ${config.spin ? 'animate-spin' : ''}`} />
      {!compact && <span>{config.label}</span>}
    </button>
  );
}
