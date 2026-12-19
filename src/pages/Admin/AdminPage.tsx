import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  Database,
  Eraser,
  FileText,
  HardDrive,
  History,
  LayoutDashboard,
  Loader2,
  Megaphone,
  Moon,
  PhoneCall,
  RefreshCw,
  Search,
  Send,
  Shield,
  Sun,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useToast } from '../../contexts/ToastContext';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { Avatar } from '../../components/common/Avatar';
import { ConfirmModal } from '../../components/common/ConfirmModal';
import { formatFileSize } from '../../utils/validation';
import {
  banUserAdmin,
  clearUserNoteAndBioAdmin,
  deleteConversationAdmin,
  deleteUploadedFileAdmin,
  fetchAdminConfig,
  fetchAdminLogs,
  fetchAllUsersAdmin,
  fetchBannedUsersAdmin,
  fetchCallsCountAdmin,
  fetchConversationsAdmin,
  fetchUploadedFilesAdmin,
  formatBanDurationRemaining,
  isBanActive,
  saveAdminConfig,
  sendBroadcastNotificationAdmin,
  unbanUserAdmin,
} from '../../services/admin/adminService';
import type {
  AdminAppConfig,
  AdminAuditLog,
  BannedUserRecord,
  Conversation,
  UploadedFileRecord,
  UserPublicProfile,
} from '../../types/chatly';

type AdminTab = 'overview' | 'users' | 'groups' | 'storage' | 'broadcast' | 'logs';

function formatShortDate(ts?: { toDate?: () => Date } | null): string {
  if (!ts || typeof ts.toDate !== 'function') return '—';
  return ts.toDate().toLocaleString([], {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getActionBadgeClass(action: string): string {
  if (action.includes('ban_user') || action.includes('delete')) {
    return 'bg-rose-500/12 text-rose-600 dark:text-rose-400';
  }
  if (action.includes('unban')) {
    return 'bg-emerald-500/12 text-emerald-600 dark:text-emerald-400';
  }
  if (action.includes('broadcast')) {
    return 'bg-[#2563EB]/12 text-[#2563EB] dark:text-[#60A5FA]';
  }
  return 'bg-[#EFEFEC] dark:bg-[#232320] text-[#575652] dark:text-[#B4B3AC]';
}

export default function AdminPage() {
  const { profile, firebaseUser, isAdmin } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [tab, setTab] = useState<AdminTab>('overview');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [users, setUsers] = useState<UserPublicProfile[]>([]);
  const [banned, setBanned] = useState<BannedUserRecord[]>([]);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [files, setFiles] = useState<UploadedFileRecord[]>([]);
  const [logs, setLogs] = useState<AdminAuditLog[]>([]);
  const [callsCount, setCallsCount] = useState(0);
  const [config, setConfig] = useState<AdminAppConfig>({
    maintenanceMode: false,
    maintenanceMessage: '',
    minDesktopVersion: '1.0.0',
    desktopDownloadUrl: '',
    updatedBy: '',
    updatedAt: null,
  });

  // Filters
  const [userSearch, setUserSearch] = useState('');
  const [userFilter, setUserFilter] = useState<'all' | 'online' | 'banned'>('all');
  const [convFilter, setConvFilter] = useState<'group' | 'direct' | 'all'>('group');
  const [convSearch, setConvSearch] = useState('');
  const [fileFolderFilter, setFileFolderFilter] = useState<'all' | 'avatars' | 'conversations' | 'groups'>('all');

  // Broadcast form
  const [broadcastTitle, setBroadcastTitle] = useState('');
  const [broadcastContent, setBroadcastContent] = useState('');
  const [broadcastAudience, setBroadcastAudience] = useState<'all' | 'online'>('all');
  const [sendingBroadcast, setSendingBroadcast] = useState(false);
  const [showBroadcastConfirm, setShowBroadcastConfirm] = useState(false);

  // Config form
  const [savingConfig, setSavingConfig] = useState(false);

  // Action modals
  const [banTarget, setBanTarget] = useState<UserPublicProfile | null>(null);
  const [banReason, setBanReason] = useState('');
  const [banDuration, setBanDuration] = useState('0');
  const [banUnit, setBanUnit] = useState<'hours' | 'days'>('hours');
  const [actionBusy, setActionBusy] = useState(false);
  const [deleteConvTarget, setDeleteConvTarget] = useState<Conversation | null>(null);
  const [deleteFileTarget, setDeleteFileTarget] = useState<UploadedFileRecord | null>(null);

  const loadAll = useCallback(async (isManualRefresh = false) => {
    if (!isAdmin) {
      setLoading(false);
      return;
    }
    if (isManualRefresh) setRefreshing(true);
    else setLoading(true);
    try {
      const [u, b, c, f, l, calls, cfg] = await Promise.all([
        fetchAllUsersAdmin(150),
        fetchBannedUsersAdmin(),
        fetchConversationsAdmin(200),
        fetchUploadedFilesAdmin(200),
        fetchAdminLogs(100),
        fetchCallsCountAdmin(),
        fetchAdminConfig(),
      ]);
      setUsers(u);
      setBanned(b);
      setConversations(c);
      setFiles(f);
      setLogs(l);
      setCallsCount(calls);
      setConfig(cfg);
    } catch (err) {
      console.error('Admin data load failed:', err);
      showToast('Could not load admin data', 'error', 'Verify you are signed in as @elecgic and rules are deployed.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [isAdmin, showToast]);

  useEffect(() => {
    loadAll(false);
  }, [loadAll]);

  const bannedMap = useMemo(() => {
    const map: Record<string, BannedUserRecord> = {};
    banned.forEach((b) => {
      if (isBanActive(b)) {
        map[b.uid] = b;
      }
    });
    return map;
  }, [banned]);

  const usersMap = useMemo(() => {
    const map: Record<string, UserPublicProfile> = {};
    users.forEach((u) => {
      map[u.uid] = u;
    });
    return map;
  }, [users]);

  const stats = useMemo(() => {
    const onlineUsers = users.filter((u) => u.isOnline).length;
    const totalGroups = conversations.filter((c) => c.type === 'group').length;
    const totalStorageBytes = files.reduce((sum, f) => sum + (f.size || 0), 0);
    return {
      totalUsers: users.length,
      onlineUsers,
      totalConversations: conversations.length,
      totalGroups,
      totalCalls: callsCount,
      totalBanned: Object.keys(bannedMap).length,
      totalFiles: files.length,
      totalStorageBytes,
    };
  }, [users, conversations, files, callsCount, bannedMap]);

  const filteredUsers = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter === 'online' && !u.isOnline) return false;
      if (userFilter === 'banned' && !bannedMap[u.uid]) return false;
      if (!q) return true;
      return (
        u.displayNameLowercase?.includes(q) ||
        u.usernameLowercase?.includes(q) ||
        u.uid.toLowerCase().includes(q)
      );
    });
  }, [users, userSearch, userFilter, bannedMap]);

  const filteredConversations = useMemo(() => {
    const q = convSearch.trim().toLowerCase();
    return conversations.filter((c) => {
      if (convFilter !== 'all' && c.type !== convFilter) return false;
      if (!q) return true;
      return (
        (c.groupName || '').toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q)
      );
    });
  }, [conversations, convFilter, convSearch]);

  const filteredFiles = useMemo(() => {
    return files.filter((f) =>
      fileFolderFilter === 'all' ? true : f.folder === fileFolderFilter
    );
  }, [files, fileFolderFilter]);

  const broadcastRecipients = useMemo(() => {
    return users
      .filter((u) => !bannedMap[u.uid] && (broadcastAudience === 'all' || u.isOnline))
      .map((u) => u.uid);
  }, [users, bannedMap, broadcastAudience]);

  const actorUid = firebaseUser?.uid || '';

  const handleConfirmBan = async () => {
    if (!banTarget || !actorUid) return;
    const trimmedDuration = banDuration.trim();
    const rawValue = trimmedDuration === '' ? 0 : Number.parseFloat(trimmedDuration);
    if (Number.isNaN(rawValue) || rawValue < 0) {
      showToast('Invalid duration', 'error', 'Enter 0 for permanent or a positive number.');
      return;
    }
    const durationHours = rawValue === 0 ? 0 : banUnit === 'days' ? rawValue * 24 : rawValue;
    if (durationHours > 87600) {
      showToast('Duration too long', 'error', 'Maximum ban duration is 3650 days (87600 hours).');
      return;
    }
    setActionBusy(true);
    try {
      await banUserAdmin(
        actorUid,
        banTarget,
        banReason || 'Violation of community rules',
        durationHours
      );
      const label =
        durationHours === 0
          ? 'PERM'
          : banUnit === 'days'
            ? `${rawValue}d`
            : `${rawValue}h`;
      showToast(`Banned @${banTarget.username} (${label})`, 'success');
      setBanTarget(null);
      setBanReason('');
      setBanDuration('0');
      setBanUnit('hours');
      await loadAll(true);
    } catch {
      showToast('Failed to ban user', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleUnban = async (user: UserPublicProfile) => {
    if (!actorUid) return;
    setActionBusy(true);
    try {
      await unbanUserAdmin(actorUid, user.uid, `@${user.username}`);
      showToast(`Unbanned @${user.username}`, 'success');
      await loadAll(true);
    } catch {
      showToast('Failed to unban user', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleClearNote = async (user: UserPublicProfile, clearBio: boolean) => {
    if (!actorUid) return;
    try {
      await clearUserNoteAndBioAdmin(actorUid, user, clearBio);
      showToast(clearBio ? `Cleared bio & note for @${user.username}` : `Cleared 24h note for @${user.username}`, 'success');
      await loadAll(true);
    } catch {
      showToast('Could not clear profile text', 'error');
    }
  };

  const handleDeleteConversation = async () => {
    if (!deleteConvTarget || !actorUid) return;
    setActionBusy(true);
    try {
      await deleteConversationAdmin(actorUid, deleteConvTarget);
      showToast('Conversation removed', 'success');
      setDeleteConvTarget(null);
      await loadAll(true);
    } catch {
      showToast('Failed to delete conversation', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteFile = async () => {
    if (!deleteFileTarget || !actorUid) return;
    setActionBusy(true);
    try {
      await deleteUploadedFileAdmin(actorUid, deleteFileTarget);
      showToast(`Deleted ${deleteFileTarget.name}`, 'success');
      setDeleteFileTarget(null);
      await loadAll(true);
    } catch {
      showToast('Failed to delete file', 'error');
    } finally {
      setActionBusy(false);
    }
  };

  const handleSendBroadcast = async () => {
    if (!actorUid) return;
    setSendingBroadcast(true);
    try {
      const sent = await sendBroadcastNotificationAdmin({
        actorUid,
        recipientUids: broadcastRecipients,
        title: broadcastTitle,
        content: broadcastContent,
      });
      showToast(`Broadcast sent to ${sent} users`, 'success');
      setBroadcastTitle('');
      setBroadcastContent('');
      setShowBroadcastConfirm(false);
      await loadAll(true);
    } catch (err) {
      showToast('Broadcast failed', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSendingBroadcast(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actorUid) return;
    setSavingConfig(true);
    try {
      await saveAdminConfig(actorUid, {
        maintenanceMode: config.maintenanceMode,
        maintenanceMessage: config.maintenanceMessage,
        minDesktopVersion: config.minDesktopVersion,
        desktopDownloadUrl: config.desktopDownloadUrl,
      });
      showToast('System settings saved', 'success');
      await loadAll(true);
    } catch (err) {
      showToast('Could not save settings', 'error', err instanceof Error ? err.message : undefined);
    } finally {
      setSavingConfig(false);
    }
  };

  if (!isAdmin) {
    return (
      <div className="min-h-dvh bg-[#ECECE8] dark:bg-[#090908] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] p-6 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <Shield className="w-6 h-6" />
          </div>
          <h1 className="font-display text-xl font-semibold text-[#141413] dark:text-[#F5F4F0]">
            Admin access required
          </h1>
          <p className="text-sm text-[#6E6E68] dark:text-[#9A9A92]">
            This console is restricted exclusively to the <span className="font-semibold text-[#141413] dark:text-[#F5F4F0]">@elecgic</span> account.
          </p>
          <Link
            to="/chat"
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Chatly
          </Link>
        </div>
      </div>
    );
  }

  const tabs: Array<{ id: AdminTab; label: string; icon: typeof LayoutDashboard; count?: number }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'users', label: 'Users', icon: Users, count: stats.totalUsers },
    { id: 'groups', label: 'Groups', icon: Database, count: stats.totalGroups },
    { id: 'storage', label: 'Storage', icon: HardDrive, count: stats.totalFiles },
    { id: 'broadcast', label: 'Broadcast', icon: Megaphone },
    { id: 'logs', label: 'Logs', icon: History, count: logs.length },
  ];

  const storageQuotaBytes = 1024 * 1024 * 1024; // 1 GiB free-tier visual reference
  const storagePct = Math.min(100, (stats.totalStorageBytes / storageQuotaBytes) * 100);

  return (
    <div className="min-h-dvh bg-[#ECECE8] dark:bg-[#090908] text-[#141413] dark:text-[#F5F4F0] pb-[max(1.5rem,env(safe-area-inset-bottom))]">
      {/* Top Floating Bar */}
      <div className="sticky top-0 z-20 px-2.5 sm:px-4 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2">
        <header className="max-w-6xl mx-auto h-13 px-3 sm:px-4 rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF]/92 dark:bg-[#141413]/92 backdrop-blur-md shadow-[0_1px_2px_rgba(20,20,19,0.03)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 sm:gap-3 min-w-0">
            <Link
              to="/chat"
              title="Back to Messages"
              className="p-1.5 rounded-xl text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] hover:text-[#141413] dark:hover:text-[#F5F4F0] shrink-0"
            >
              <ArrowLeft className="w-4 h-4" />
            </Link>
            <ChatlyLogo size="sm" className="hidden sm:inline-flex" />
            <div className="h-4 w-px bg-[#E4E4E0] dark:bg-[#282825] hidden sm:block" />
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA] text-xs font-semibold whitespace-nowrap shrink-0">
              <Shield className="w-3.5 h-3.5" />
              Admin
            </span>
            {profile && (
              <span className="hidden md:inline font-mono text-xs text-[#6E6E68] dark:text-[#9A9A92] truncate">
                @{profile.username}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => loadAll(true)}
              disabled={refreshing}
              title="Refresh data"
              aria-label="Refresh data"
              className="p-2 rounded-xl text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
              aria-label="Toggle theme"
              className="p-2 rounded-xl text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors cursor-pointer"
            >
              {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>
      </div>

      <main className="max-w-6xl mx-auto px-2.5 sm:px-4 space-y-3">
        {/* Horizontal Floating Tab Bar */}
        <div className="rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] p-1.5 overflow-x-auto">
          <div className="flex items-center gap-1 min-w-max">
            {tabs.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-[#2563EB] dark:bg-[#3B82F6] text-white shadow-xs'
                      : 'text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#F4F4F1] dark:hover:bg-[#232320] hover:text-[#141413] dark:hover:text-[#F5F4F0]'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  <span>{item.label}</span>
                  {typeof item.count === 'number' && (
                    <span
                      className={`font-mono text-[10px] px-1.5 py-0.2 rounded-full tabular-nums ${
                        active ? 'bg-white/20 text-white' : 'bg-[#EFEFEC] dark:bg-[#282825] text-[#6E6E68] dark:text-[#9A9A92]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {loading ? (
          <div className="rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] p-16 flex flex-col items-center justify-center gap-3">
            <Loader2 className="w-6 h-6 animate-spin text-[#2563EB] dark:text-[#60A5FA]" />
            <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">Loading live workspace data...</p>
          </div>
        ) : (
          <>
            {/* OVERVIEW TAB */}
            {tab === 'overview' && (
              <div className="space-y-3 animate-chatly-in">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
                  <div className="rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] p-4 sm:p-5">
                    <div className="flex items-center justify-between text-[#6E6E68] dark:text-[#9A9A92] mb-2">
                      <span className="text-xs font-medium">Users</span>
                      <Users className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
                    </div>
                    <p className="font-display text-2xl sm:text-3xl font-semibold tabular-nums">
                      {stats.totalUsers}
                    </p>
                    <p className="text-[11px] text-[#6E6E68] dark:text-[#9A9A92] mt-1 font-mono tabular-nums">
                      {stats.onlineUsers} online · {stats.totalBanned} banned
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] p-4 sm:p-5">
                    <div className="flex items-center justify-between text-[#6E6E68] dark:text-[#9A9A92] mb-2">
                      <span className="text-xs font-medium">Conversations</span>
                      <Database className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
                    </div>
                    <p className="font-display text-2xl sm:text-3xl font-semibold tabular-nums">
                      {stats.totalConversations}
                    </p>
                    <p className="text-[11px] text-[#6E6E68] dark:text-[#9A9A92] mt-1 font-mono tabular-nums">
                      {stats.totalGroups} groups · {stats.totalConversations - stats.totalGroups} direct
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] p-4 sm:p-5">
                    <div className="flex items-center justify-between text-[#6E6E68] dark:text-[#9A9A92] mb-2">
                      <span className="text-xs font-medium">Calls</span>
                      <PhoneCall className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
                    </div>
                    <p className="font-display text-2xl sm:text-3xl font-semibold tabular-nums">
                      {stats.totalCalls}
                    </p>
                    <p className="text-[11px] text-[#6E6E68] dark:text-[#9A9A92] mt-1 font-mono">
                      Voice &amp; video sessions
                    </p>
                  </div>

                  <div className="rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] p-4 sm:p-5">
                    <div className="flex items-center justify-between text-[#6E6E68] dark:text-[#9A9A92] mb-2">
                      <span className="text-xs font-medium">Media Storage</span>
                      <HardDrive className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
                    </div>
                    <p className="font-display text-2xl sm:text-3xl font-semibold tabular-nums">
                      {formatFileSize(stats.totalStorageBytes)}
                    </p>
                    <div className="mt-2 h-1.5 rounded-full bg-[#EFEFEC] dark:bg-[#232320] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#2563EB] dark:bg-[#3B82F6] transition-all"
                        style={{ width: `${Math.max(2, storagePct)}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
                  {/* Recent Users */}
                  <div className="lg:col-span-7 rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] p-4 sm:p-5">
                    <div className="flex items-center justify-between mb-3">
                      <h2 className="font-display text-sm font-semibold">Recent Accounts</h2>
                      <button
                        type="button"
                        onClick={() => setTab('users')}
                        className="text-xs font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                      >
                        Manage all
                      </button>
                    </div>
                    <div className="divide-y divide-[#EFEFEC] dark:divide-[#232320]">
                      {users.slice(0, 6).map((u) => (
                        <div key={u.uid} className="py-2.5 flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <Avatar src={u.avatar} name={u.displayName} size="sm" isOnline={u.isOnline} showPresence />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold truncate flex items-center gap-1.5">
                                <span className="truncate">{u.displayName}</span>
                                {u.usernameLowercase === 'elecgic' && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-[#2563EB]/12 text-[#2563EB] dark:text-[#60A5FA] font-mono text-[9.5px] font-semibold shrink-0">
                                    ADMIN
                                  </span>
                                )}
                                {bannedMap[u.uid] && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-rose-500/12 text-rose-600 dark:text-rose-400 font-mono text-[9.5px] font-semibold shrink-0">
                                    BANNED
                                  </span>
                                )}
                              </p>
                              <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] truncate">
                                @{u.username}
                              </p>
                            </div>
                          </div>
                          <span className="font-mono text-[11px] text-[#85847E] shrink-0">
                            {formatShortDate(u.createdAt)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Quick Actions & Config Status */}
                  <div className="lg:col-span-5 rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] p-4 sm:p-5 flex flex-col gap-3">
                    <h2 className="font-display text-sm font-semibold">Quick Actions</h2>
                    <button
                      type="button"
                      onClick={() => setTab('broadcast')}
                      className="w-full p-3.5 rounded-xl border border-[#E4E4E0] dark:border-[#282825] hover:border-[#2563EB]/50 bg-[#F7F7F5] dark:bg-[#0C0C0B] text-left flex items-center gap-3 transition-colors cursor-pointer"
                    >
                      <div className="w-9 h-9 rounded-xl bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                        <Megaphone className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">Send System Broadcast</p>
                        <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">Push an announcement to all users</p>
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setTab('storage')}
                      className="w-full p-3.5 rounded-xl border border-[#E4E4E0] dark:border-[#282825] hover:border-[#2563EB]/50 bg-[#F7F7F5] dark:bg-[#0C0C0B] text-left flex items-center gap-3 transition-colors cursor-pointer"
                    >
                      <div className="w-9 h-9 rounded-xl bg-[#EFEFEC] dark:bg-[#232320] text-[#141413] dark:text-[#F5F4F0] flex items-center justify-center shrink-0">
                        <HardDrive className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">Clean Heavy Files</p>
                        <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">
                          {stats.totalFiles} files stored ({formatFileSize(stats.totalStorageBytes)})
                        </p>
                      </div>
                    </button>

                    <div className="mt-auto rounded-xl bg-[#F4F4F1] dark:bg-[#0C0C0B] p-3.5 text-xs space-y-1.5">
                      <div className="flex items-center justify-between">
                        <span className="text-[#6E6E68] dark:text-[#9A9A92]">Maintenance mode</span>
                        <span className={`font-semibold ${config.maintenanceMode ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                          {config.maintenanceMode ? 'ON' : 'OFF'}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-[#6E6E68] dark:text-[#9A9A92]">Min desktop version</span>
                        <span className="font-mono font-medium">{config.minDesktopVersion || '1.0.0'}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* USERS TAB */}
            {tab === 'users' && (
              <div className="rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] p-3.5 sm:p-5 space-y-3.5 animate-chatly-in">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-4 h-4 text-[#9A9A92] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="Search name, @username, UID..."
                      className="w-full rounded-xl bg-[#F4F4F1] dark:bg-[#0C0C0B] pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/35"
                    />
                  </div>
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F4F4F1] dark:bg-[#0C0C0B] self-start">
                    {(['all', 'online', 'banned'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setUserFilter(f)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                          userFilter === f
                            ? 'bg-[#FFFFFF] dark:bg-[#232320] text-[#141413] dark:text-[#F5F4F0] shadow-xs'
                            : 'text-[#6E6E68] dark:text-[#9A9A92]'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredUsers.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[#85847E]">No users match your filter.</p>
                ) : (
                  <div className="divide-y divide-[#EFEFEC] dark:divide-[#232320]">
                    {filteredUsers.map((u) => {
                      const isTargetAdmin = u.uid === actorUid || u.usernameLowercase === 'elecgic';
                      const banInfo = bannedMap[u.uid];
                      return (
                        <div key={u.uid} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-start gap-3 min-w-0">
                            <Avatar src={u.avatar} name={u.displayName} size="md" isOnline={u.isOnline} showPresence />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold flex flex-wrap items-center gap-1.5">
                                <span>{u.displayName}</span>
                                <span className="font-mono text-xs font-normal text-[#6E6E68] dark:text-[#9A9A92]">
                                  @{u.username}
                                </span>
                                {isTargetAdmin && (
                                  <span className="px-1.5 py-0.5 rounded-md bg-[#2563EB]/12 text-[#2563EB] dark:text-[#60A5FA] font-mono text-[10px] font-semibold">
                                    ADMIN
                                  </span>
                                )}
                                {banInfo && (
                                  <>
                                    <span className="px-1.5 py-0.5 rounded-md bg-rose-500/12 text-rose-600 dark:text-rose-400 font-mono text-[10px] font-semibold">
                                      BAN
                                    </span>
                                    <span className="px-1.5 py-0.5 rounded-md bg-amber-500/12 text-amber-700 dark:text-amber-400 font-mono text-[10px] font-semibold">
                                      {formatBanDurationRemaining(banInfo)}
                                    </span>
                                  </>
                                )}
                              </p>
                              {(u.statusNote || u.bio) && (
                                <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] mt-0.5 truncate max-w-md">
                                  {u.statusNote ? `Note: "${u.statusNote}"` : u.bio}
                                </p>
                              )}
                              {banInfo && (
                                <p className="text-xs text-rose-600 dark:text-rose-400 mt-0.5">
                                  Reason: {banInfo.reason}
                                  {banInfo.expiresAt && typeof banInfo.expiresAt.toDate === 'function' && (
                                    <span className="text-[#85847E] font-mono text-[11px]">
                                      {' '}· until {formatShortDate(banInfo.expiresAt)}
                                    </span>
                                  )}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
                            {(u.statusNote || u.bio) && (
                              <button
                                type="button"
                                onClick={() => handleClearNote(u, Boolean(u.bio))}
                                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] text-xs font-medium text-[#575652] dark:text-[#B4B3AC] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer whitespace-nowrap"
                              >
                                <Eraser className="w-3.5 h-3.5" />
                                Clear text
                              </button>
                            )}
                            {!isTargetAdmin && (
                              banInfo ? (
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => handleUnban(u)}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60"
                                >
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  UNBAN
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setBanTarget(u);
                                    setBanReason('');
                                    setBanDuration('0');
                                    setBanUnit('hours');
                                  }}
                                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-rose-300/70 dark:border-rose-900/70 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer whitespace-nowrap"
                                >
                                  <Ban className="w-3.5 h-3.5" />
                                  BAN
                                </button>
                              )
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* GROUPS & CHATS TAB */}
            {tab === 'groups' && (
              <div className="rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] p-3.5 sm:p-5 space-y-3.5 animate-chatly-in">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div className="relative flex-1 max-w-sm">
                    <Search className="w-4 h-4 text-[#9A9A92] absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={convSearch}
                      onChange={(e) => setConvSearch(e.target.value)}
                      placeholder="Search group name or ID..."
                      className="w-full rounded-xl bg-[#F4F4F1] dark:bg-[#0C0C0B] pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]/35"
                    />
                  </div>
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F4F4F1] dark:bg-[#0C0C0B] self-start">
                    {(['group', 'direct', 'all'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setConvFilter(f)}
                        className={`px-3 py-1 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                          convFilter === f
                            ? 'bg-[#FFFFFF] dark:bg-[#232320] text-[#141413] dark:text-[#F5F4F0] shadow-xs'
                            : 'text-[#6E6E68] dark:text-[#9A9A92]'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>
                <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">
                  Metadata only — private message bodies stay hidden for user privacy.
                </p>

                {filteredConversations.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[#85847E]">No conversations found.</p>
                ) : (
                  <div className="divide-y divide-[#EFEFEC] dark:divide-[#232320]">
                    {filteredConversations.map((c) => {
                      const creator = usersMap[c.createdBy];
                      return (
                        <div key={c.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <Avatar
                              src={c.groupAvatar}
                              name={c.groupName || (c.type === 'group' ? 'Group' : 'DM')}
                              size="sm"
                              isGroup={c.type === 'group'}
                            />
                            <div className="min-w-0">
                              <p className="text-sm font-semibold truncate flex items-center gap-2">
                                <span className="truncate">{c.groupName || 'Direct conversation'}</span>
                                <span className="px-1.5 py-0.5 rounded-md bg-[#EFEFEC] dark:bg-[#232320] font-mono text-[10px] uppercase text-[#6E6E68] dark:text-[#9A9A92] shrink-0">
                                  {c.type}
                                </span>
                              </p>
                              <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] font-mono">
                                {c.participants.length} members · by {creator ? `@${creator.username}` : c.createdBy.slice(0, 8)} · {formatShortDate(c.updatedAt)}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDeleteConvTarget(c)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-rose-300/70 dark:border-rose-900/70 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer self-start sm:self-center shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Delete
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* STORAGE TAB */}
            {tab === 'storage' && (
              <div className="rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] p-3.5 sm:p-5 space-y-4 animate-chatly-in">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                  <div>
                    <h2 className="font-display text-base font-semibold">Firestore Media Storage</h2>
                    <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] font-mono tabular-nums">
                      {stats.totalFiles} files · {formatFileSize(stats.totalStorageBytes)} total (sorted largest first)
                    </p>
                  </div>
                  <div className="flex items-center gap-1 p-1 rounded-xl bg-[#F4F4F1] dark:bg-[#0C0C0B] self-start overflow-x-auto max-w-full">
                    {(['all', 'conversations', 'avatars', 'groups'] as const).map((f) => (
                      <button
                        key={f}
                        type="button"
                        onClick={() => setFileFolderFilter(f)}
                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize cursor-pointer whitespace-nowrap ${
                          fileFolderFilter === f
                            ? 'bg-[#FFFFFF] dark:bg-[#232320] text-[#141413] dark:text-[#F5F4F0] shadow-xs'
                            : 'text-[#6E6E68] dark:text-[#9A9A92]'
                        }`}
                      >
                        {f}
                      </button>
                    ))}
                  </div>
                </div>

                {filteredFiles.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[#85847E]">No files in this folder.</p>
                ) : (
                  <div className="divide-y divide-[#EFEFEC] dark:divide-[#232320]">
                    {filteredFiles.map((f) => {
                      const owner = usersMap[f.ownerUid];
                      return (
                        <div key={f.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-xl bg-[#2563EB]/10 text-[#2563EB] dark:text-[#60A5FA] flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-sm font-semibold truncate">{f.name}</p>
                              <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] font-mono tabular-nums truncate">
                                {formatFileSize(f.size)} · {f.chunkCount} chunks · {f.folder} · {owner ? `@${owner.username}` : f.ownerUid.slice(0, 8)}
                              </p>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => setDeleteFileTarget(f)}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-rose-300/70 dark:border-rose-900/70 text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer self-start sm:self-center shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            Remove
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* BROADCAST & SYSTEM CONFIG TAB */}
            {tab === 'broadcast' && (
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 animate-chatly-in">
                <section className="rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] p-4 sm:p-6 space-y-4">
                  <div className="flex items-center gap-2">
                    <Megaphone className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
                    <h2 className="font-display text-base font-semibold">System Broadcast</h2>
                  </div>

                  <div className="space-y-3">
                    <div>
                      <label className="block text-xs font-medium text-[#6E6E68] dark:text-[#9A9A92] mb-1">
                        Audience
                      </label>
                      <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[#F4F4F1] dark:bg-[#0C0C0B]">
                        <button
                          type="button"
                          onClick={() => setBroadcastAudience('all')}
                          className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                            broadcastAudience === 'all'
                              ? 'bg-[#FFFFFF] dark:bg-[#232320] text-[#141413] dark:text-[#F5F4F0] shadow-xs'
                              : 'text-[#6E6E68] dark:text-[#9A9A92]'
                          }`}
                        >
                          All active ({users.filter((u) => !bannedMap[u.uid]).length})
                        </button>
                        <button
                          type="button"
                          onClick={() => setBroadcastAudience('online')}
                          className={`py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                            broadcastAudience === 'online'
                              ? 'bg-[#FFFFFF] dark:bg-[#232320] text-[#141413] dark:text-[#F5F4F0] shadow-xs'
                              : 'text-[#6E6E68] dark:text-[#9A9A92]'
                          }`}
                        >
                          Online now ({users.filter((u) => !bannedMap[u.uid] && u.isOnline).length})
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#6E6E68] dark:text-[#9A9A92] mb-1">
                        Title
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={broadcastTitle}
                        onChange={(e) => setBroadcastTitle(e.target.value)}
                        placeholder="e.g. Scheduled update tonight"
                        className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3.5 py-2 text-sm focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                      />
                    </div>

                    <div>
                      <label className="block text-xs font-medium text-[#6E6E68] dark:text-[#9A9A92] mb-1">
                        Message
                      </label>
                      <textarea
                        rows={3}
                        maxLength={400}
                        value={broadcastContent}
                        onChange={(e) => setBroadcastContent(e.target.value)}
                        placeholder="Write your announcement..."
                        className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3.5 py-2 text-sm focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                      />
                    </div>

                    <button
                      type="button"
                      disabled={!broadcastTitle.trim() || !broadcastContent.trim() || broadcastRecipients.length === 0}
                      onClick={() => setShowBroadcastConfirm(true)}
                      className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                    >
                      <Send className="w-4 h-4" />
                      Send to {broadcastRecipients.length} users
                    </button>
                  </div>
                </section>

                <form
                  onSubmit={handleSaveConfig}
                  className="rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] p-4 sm:p-6 space-y-4"
                >
                  <div className="flex items-center gap-2">
                    <Shield className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
                    <h2 className="font-display text-base font-semibold">App &amp; Desktop Config</h2>
                  </div>

                  <div className="flex items-center justify-between gap-4 p-3 rounded-xl bg-[#F4F4F1] dark:bg-[#0C0C0B]">
                    <div>
                      <p className="text-sm font-medium">Maintenance mode</p>
                      <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">Flag app maintenance notice</p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={config.maintenanceMode}
                      onClick={() => setConfig((prev) => ({ ...prev, maintenanceMode: !prev.maintenanceMode }))}
                      className={`w-11 h-6 rounded-full transition-colors p-0.5 cursor-pointer shrink-0 ${
                        config.maintenanceMode ? 'bg-[#2563EB]' : 'bg-[#D5D5CE] dark:bg-[#32322D]'
                      }`}
                    >
                      <span
                        className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${
                          config.maintenanceMode ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#6E6E68] dark:text-[#9A9A92] mb-1">
                      Maintenance message
                    </label>
                    <input
                      type="text"
                      maxLength={300}
                      value={config.maintenanceMessage}
                      onChange={(e) => setConfig((prev) => ({ ...prev, maintenanceMessage: e.target.value }))}
                      placeholder="Chatly is updating, back in a few minutes."
                      className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3.5 py-2 text-sm focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#6E6E68] dark:text-[#9A9A92] mb-1">
                      Min desktop app version (Electron)
                    </label>
                    <input
                      type="text"
                      maxLength={32}
                      value={config.minDesktopVersion}
                      onChange={(e) => setConfig((prev) => ({ ...prev, minDesktopVersion: e.target.value }))}
                      placeholder="1.0.0"
                      className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3.5 py-2 text-sm font-mono focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-[#6E6E68] dark:text-[#9A9A92] mb-1">
                      Desktop download URL
                    </label>
                    <input
                      type="url"
                      maxLength={500}
                      value={config.desktopDownloadUrl}
                      onChange={(e) => setConfig((prev) => ({ ...prev, desktopDownloadUrl: e.target.value }))}
                      placeholder="https://github.com/..."
                      className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3.5 py-2 text-sm focus:outline-none focus:border-[#2563EB] dark:focus:border-[#60A5FA]"
                    />
                    <p className="text-[11px] text-[#85847E] mt-1">
                      Used by the Download button on the web landing page, chat header, and Settings.
                    </p>
                  </div>

                  <button
                    type="submit"
                    disabled={savingConfig}
                    className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-[#141413] dark:bg-[#F5F4F0] hover:bg-[#2563EB] dark:hover:bg-[#3B82F6] text-white dark:text-[#141413] dark:hover:text-white text-sm font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {savingConfig && <Loader2 className="w-4 h-4 animate-spin" />}
                    Save settings
                  </button>
                </form>
              </div>
            )}

            {/* AUDIT LOGS TAB */}
            {tab === 'logs' && (
              <div className="rounded-2xl border border-[#DFDFDA] dark:border-[#242421] bg-[#FFFFFF] dark:bg-[#141413] p-3.5 sm:p-5 space-y-3 animate-chatly-in">
                <h2 className="font-display text-base font-semibold">Admin Audit Log</h2>
                {logs.length === 0 ? (
                  <p className="py-10 text-center text-sm text-[#85847E]">No actions logged yet.</p>
                ) : (
                  <div className="divide-y divide-[#EFEFEC] dark:divide-[#232320]">
                    {logs.map((entry) => (
                      <div key={entry.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className={`px-2 py-0.5 rounded-md font-mono text-[10.5px] font-semibold ${getActionBadgeClass(entry.action)}`}>
                              {entry.action}
                            </span>
                            {entry.targetLabel && (
                              <span className="text-sm font-semibold truncate">{entry.targetLabel}</span>
                            )}
                          </div>
                          {entry.details && (
                            <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] break-words">
                              {entry.details}
                            </p>
                          )}
                        </div>
                        <span className="font-mono text-[11px] text-[#85847E] shrink-0">
                          {formatShortDate(entry.createdAt)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </main>

      {/* Ban User Modal */}
      {banTarget && (
        <div
          onClick={() => !actionBusy && setBanTarget(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-3 sm:p-4"
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] p-5 sm:p-6 shadow-2xl space-y-4 animate-chatly-in"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-semibold">BAN @{banTarget.username}</h2>
                <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] mt-0.5">
                  This blocks the user from entering Chatly until unbanned or the duration expires.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                disabled={actionBusy}
                className="p-1.5 rounded-lg text-[#85847E] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label className="text-xs font-medium text-[#6E6E68] dark:text-[#9A9A92]">
                  Duration
                </label>
                <span className="font-mono text-[11px] font-semibold text-rose-600 dark:text-rose-400">
                  {Number.parseFloat(banDuration) === 0 || banDuration.trim() === ''
                    ? 'PERM (permanent)'
                    : `${banDuration} ${banUnit}`}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="number"
                  min={0}
                  step="any"
                  value={banDuration}
                  onChange={(e) => setBanDuration(e.target.value)}
                  placeholder="0"
                  className="flex-1 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3.5 py-2 text-sm font-mono tabular-nums focus:outline-none focus:border-rose-500"
                />
                <div className="flex items-center p-1 rounded-xl bg-[#F4F4F1] dark:bg-[#0C0C0B] shrink-0">
                  {(['hours', 'days'] as const).map((unit) => (
                    <button
                      key={unit}
                      type="button"
                      onClick={() => setBanUnit(unit)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold capitalize cursor-pointer ${
                        banUnit === unit
                          ? 'bg-white dark:bg-[#232320] text-[#141413] dark:text-[#F5F4F0] shadow-xs'
                          : 'text-[#6E6E68] dark:text-[#9A9A92]'
                      }`}
                    >
                      {unit}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {[
                  { label: 'PERM (0)', value: '0', unit: 'hours' as const },
                  { label: '1h', value: '1', unit: 'hours' as const },
                  { label: '24h', value: '24', unit: 'hours' as const },
                  { label: '7d', value: '7', unit: 'days' as const },
                  { label: '30d', value: '30', unit: 'days' as const },
                ].map((preset) => {
                  const active = banDuration === preset.value && banUnit === preset.unit;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setBanDuration(preset.value);
                        setBanUnit(preset.unit);
                      }}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-mono font-semibold border cursor-pointer transition-colors ${
                        active
                          ? 'border-rose-500 bg-rose-500/12 text-rose-600 dark:text-rose-400'
                          : 'border-[#E4E4E0] dark:border-[#2C2C28] text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#F4F4F1] dark:hover:bg-[#232320]'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
              <p className="text-[11px] text-[#85847E]">
                Enter <span className="font-mono font-semibold text-[#141413] dark:text-[#F5F4F0]">0</span> for a permanent ban (PERM).
              </p>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-medium text-[#6E6E68] dark:text-[#9A9A92]">
                Reason
              </label>
              <textarea
                rows={3}
                maxLength={300}
                value={banReason}
                onChange={(e) => setBanReason(e.target.value)}
                placeholder="Reason for ban (shown to user)..."
                className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3.5 py-2 text-sm focus:outline-none focus:border-rose-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setBanTarget(null)}
                disabled={actionBusy}
                className="px-4 py-2 rounded-xl border border-[#E4E4E0] dark:border-[#282825] text-sm font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={actionBusy}
                onClick={handleConfirmBan}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-60"
              >
                {actionBusy
                  ? 'Banning...'
                  : Number.parseFloat(banDuration) === 0 || banDuration.trim() === ''
                    ? 'BAN (PERM)'
                    : 'BAN'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Conversation Modal */}
      <ConfirmModal
        open={Boolean(deleteConvTarget)}
        title="Delete conversation?"
        description={`Remove "${deleteConvTarget?.groupName || deleteConvTarget?.type || ''}" from Chatly? This action is logged and cannot be undone.`}
        confirmLabel="Delete"
        danger
        loading={actionBusy}
        onConfirm={handleDeleteConversation}
        onCancel={() => setDeleteConvTarget(null)}
      />

      {/* Delete File Modal */}
      <ConfirmModal
        open={Boolean(deleteFileTarget)}
        title="Delete stored file?"
        description={`Delete "${deleteFileTarget?.name || ''}" (${formatFileSize(deleteFileTarget?.size || 0)}) and all its chunks from Firestore to free quota?`}
        confirmLabel="Delete file"
        danger
        loading={actionBusy}
        onConfirm={handleDeleteFile}
        onCancel={() => setDeleteFileTarget(null)}
      />

      {/* Confirm Broadcast Modal */}
      <ConfirmModal
        open={showBroadcastConfirm}
        title="Send broadcast notification?"
        description={`Send "${broadcastTitle}" to ${broadcastRecipients.length} ${broadcastAudience === 'online' ? 'online' : 'active'} users?`}
        confirmLabel="Send broadcast"
        loading={sendingBroadcast}
        onConfirm={handleSendBroadcast}
        onCancel={() => setShowBroadcastConfirm(false)}
      />
    </div>
  );
}
