import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Eye, EyeOff, KeyRound, Loader2, Plus, UserPlus, X } from 'lucide-react';
import type { AccountProfile, EmailLinkedAccount } from '../../types/chatly';
import { Avatar } from '../common/Avatar';
import { useLanguage } from '../../contexts/LanguageContext';

interface AccountPickerModalProps {
  open: boolean;
  email?: string;
  profiles?: AccountProfile[];
  linkedAccounts?: EmailLinkedAccount[];
  activeProfileId?: string | null;
  selecting?: boolean;
  allowClose?: boolean;
  title?: string;
  subtitle?: string;
  onSelect: (profileId: string) => Promise<void> | void;
  onSwitchWithoutPassword?: (targetUid: string) => Promise<void> | void;
  onSelectWithPassword?: (username: string, password: string) => Promise<void> | void;
  onCreateProfile?: (params: {
    displayName: string;
    username: string;
    avatar?: string;
  }) => Promise<AccountProfile | void>;
  onClose?: () => void;
  onSignOut?: () => Promise<void> | void;
}

export function AccountPickerModal({
  open,
  email,
  profiles = [],
  linkedAccounts,
  activeProfileId,
  selecting = false,
  allowClose = false,
  title,
  subtitle,
  onSelect,
  onSwitchWithoutPassword,
  onSelectWithPassword,
  onCreateProfile,
  onClose,
  onSignOut,
}: AccountPickerModalProps) {
  const { language } = useLanguage();
  const isVi = language === 'vi';

  const [pendingId, setPendingId] = useState<string | null>(null);
  const [passwordTarget, setPasswordTarget] = useState<EmailLinkedAccount | null>(null);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const items: EmailLinkedAccount[] =
    linkedAccounts && linkedAccounts.length > 0
      ? linkedAccounts
      : profiles.map((p) => ({
          uid: p.profileId,
          username: p.username,
          displayName: p.displayName,
          avatar: p.avatar,
          isPrimary: p.isPrimary,
          requiresPassword: false,
          isLegacySubProfile: true,
        }));

  const handleSelectItem = async (item: EmailLinkedAccount) => {
    setError('');
    if (item.canSwitchWithoutPassword && !item.isLegacySubProfile && !item.isPrimary && onSwitchWithoutPassword) {
      setPasswordTarget(null);
      setPassword('');
      setPendingId(item.uid);
      try {
        await onSwitchWithoutPassword(item.uid);
      } catch (err: unknown) {
        setError(
          (err as Error).message ||
            (isVi ? 'Không thể chuyển tài khoản.' : 'Could not switch account.')
        );
      } finally {
        setPendingId(null);
      }
      return;
    }

    if (item.requiresPassword) {
      if (passwordTarget?.uid === item.uid) {
        setPasswordTarget(null);
        setPassword('');
      } else {
        setPasswordTarget(item);
        setPassword('');
        setShowPassword(false);
      }
      return;
    }

    setPasswordTarget(null);
    setPassword('');
    setPendingId(item.uid);
    try {
      await onSelect(item.uid);
    } catch (err: unknown) {
      setError(
        (err as Error).message ||
          (isVi ? 'Không thể chọn tài khoản.' : 'Could not select account.')
      );
    } finally {
      setPendingId(null);
    }
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!passwordTarget || !onSelectWithPassword) return;
    if (!password) {
      setError(isVi ? 'Vui lòng nhập mật khẩu.' : 'Please enter your password.');
      return;
    }
    setError('');
    setPendingId(passwordTarget.uid);
    try {
      await onSelectWithPassword(passwordTarget.username, password);
      setPasswordTarget(null);
      setPassword('');
    } catch (err: unknown) {
      setError(
        (err as Error).message ||
          (isVi ? 'Mật khẩu không chính xác.' : 'Invalid password.')
      );
    } finally {
      setPendingId(null);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateProfile) return;
    setError('');

    const cleanName = displayName.trim();
    const cleanUser = username.trim().replace(/^@+/, '');

    if (!cleanName) {
      setError(isVi ? 'Vui lòng nhập tên hiển thị.' : 'Display name is required.');
      return;
    }
    if (!/^[a-zA-Z0-9_]{3,24}$/.test(cleanUser)) {
      setError(
        isVi
          ? 'Username từ 3–24 ký tự, chỉ gồm chữ cái, số hoặc dấu gạch dưới.'
          : 'Username must be 3–24 characters using letters, numbers, or underscores.'
      );
      return;
    }

    setCreating(true);
    try {
      await onCreateProfile({
        displayName: cleanName,
        username: cleanUser,
        avatar: avatarUrl.trim() || undefined,
      });
      setDisplayName('');
      setUsername('');
      setAvatarUrl('');
      setShowCreateForm(false);
    } catch (err: unknown) {
      setError(
        (err as Error).message ||
          (isVi ? 'Không thể tạo tài khoản mới.' : 'Could not create profile.')
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div
      className={`fixed inset-0 z-50 flex items-center justify-center p-4 ${
        allowClose
          ? 'bg-black/55 backdrop-blur-xs'
          : 'bg-[#F7F7F5] dark:bg-[#111110]'
      }`}
    >
      <div
        role="dialog"
        aria-modal="true"
        className="w-full max-w-md rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] shadow-2xl overflow-hidden"
      >
        <div className="flex items-start justify-between gap-3 px-6 pt-6 pb-4 border-b border-[#E4E4E0] dark:border-[#282825]">
          <div className="min-w-0">
            <h2 className="font-display text-xl font-bold text-[#141413] dark:text-[#F5F4F0]">
              {title || (isVi ? 'Chọn tài khoản' : 'Choose an account')}
            </h2>
            <p className="text-xs text-[#575652] dark:text-[#B4B3AC] mt-1 break-all">
              {subtitle ||
                (email
                  ? isVi
                    ? `Các tài khoản đang dùng email ${email}`
                    : `Accounts linked to ${email}`
                  : isVi
                    ? 'Chọn tài khoản bạn muốn đăng nhập'
                    : 'Select the account you want to continue with')}
            </p>
          </div>
          {allowClose && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label={isVi ? 'Đóng' : 'Close'}
              className="p-1.5 rounded-lg text-[#85847E] hover:text-[#141413] dark:hover:text-[#F5F4F0] hover:bg-[#F1F1EE] dark:hover:bg-[#232320] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>

        <div className="p-4 max-h-[65vh] overflow-y-auto space-y-2">
          {error && (
            <div className="rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/8 px-3.5 py-2.5 text-xs text-[#B91C1C] dark:text-rose-300">
              {error}
            </div>
          )}

          {items.map((item) => {
            const isActive = Boolean(activeProfileId && item.uid === activeProfileId);
            const isExpanded = passwordTarget?.uid === item.uid;
            const isBusy = pendingId === item.uid || selecting;
            return (
              <div
                key={item.uid}
                className={`rounded-xl border transition-colors ${
                  isExpanded || isActive
                    ? 'border-[#2563EB] bg-[#2563EB]/6'
                    : 'border-[#E4E4E0] dark:border-[#282825] bg-[#F7F7F5]/60 dark:bg-[#111110]/60'
                }`}
              >
                <button
                  type="button"
                  disabled={isBusy || creating}
                  onClick={() => handleSelectItem(item)}
                  className="w-full flex items-center gap-3.5 px-3.5 py-3 text-left rounded-xl hover:bg-[#EFEFEA]/70 dark:hover:bg-[#232320]/70 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Avatar src={item.avatar} name={item.displayName} size="md" />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 min-w-0">
                      <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
                        {item.displayName}
                      </p>
                      {item.isPrimary && (
                        <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-[#E4E4E0] dark:bg-[#282825] text-[#575652] dark:text-[#B4B3AC]">
                          Google
                        </span>
                      )}
                    </div>
                    <p className="text-xs font-mono text-[#575652] dark:text-[#B4B3AC] truncate">
                      @{item.username}
                    </p>
                  </div>
                  {pendingId === item.uid ? (
                    <Loader2 className="w-4 h-4 text-[#2563EB] animate-spin shrink-0" />
                  ) : item.requiresPassword && !item.canSwitchWithoutPassword ? (
                    <KeyRound className="w-4 h-4 text-[#85847E] shrink-0" />
                  ) : isActive && allowClose ? (
                    <Check className="w-4 h-4 text-[#2563EB] shrink-0" />
                  ) : null}
                </button>

                {isExpanded && onSelectWithPassword && (
                  <form
                    onSubmit={handlePasswordSubmit}
                    className="px-3.5 pb-3.5 pt-1 space-y-2.5 border-t border-[#2563EB]/20"
                  >
                    <label
                      htmlFor={`picker-pw-${item.uid}`}
                      className="block text-[11px] font-medium text-[#575652] dark:text-[#B4B3AC]"
                    >
                      {isVi
                        ? `Nhập mật khẩu của @${item.username}`
                        : `Enter password for @${item.username}`}
                    </label>
                    <div className="relative">
                      <input
                        id={`picker-pw-${item.uid}`}
                        type={showPassword ? 'text' : 'password'}
                        autoFocus
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={isVi ? 'Mật khẩu tài khoản' : 'Account password'}
                        className="w-full rounded-lg border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] px-3 pr-9 py-2 text-sm text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        aria-label={showPassword ? 'Hide password' : 'Show password'}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#85847E] cursor-pointer"
                      >
                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                      </button>
                    </div>
                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <Link
                        to="/forgot-password"
                        onClick={() => onSignOut?.()}
                        className="text-[11px] font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline"
                      >
                        {isVi ? 'Quên mật khẩu?' : 'Forgot password?'}
                      </Link>
                      <button
                        type="submit"
                        disabled={pendingId === item.uid}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors disabled:opacity-60 cursor-pointer"
                      >
                        {pendingId === item.uid && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        {isVi ? 'Đăng nhập' : 'Sign in'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            );
          })}

          {onCreateProfile && !showCreateForm && (
            <button
              type="button"
              disabled={selecting || creating}
              onClick={() => {
                setError('');
                setShowCreateForm(true);
              }}
              className="w-full flex items-center gap-3 rounded-xl border border-dashed border-[#D2D1CB] dark:border-[#3A3A35] px-3.5 py-3 text-sm font-medium text-[#2563EB] dark:text-[#60A5FA] hover:bg-[#2563EB]/5 transition-colors cursor-pointer"
            >
              <div className="w-9 h-9 rounded-full bg-[#2563EB]/10 flex items-center justify-center shrink-0">
                <Plus className="w-4 h-4" />
              </div>
              <span>
                {isVi
                  ? 'Tạo tài khoản phụ dùng chung phiên này'
                  : 'Create a linked sub-profile'}
              </span>
            </button>
          )}

          {onCreateProfile && showCreateForm && (
            <form
              onSubmit={handleCreate}
              className="rounded-xl border border-[#E4E4E0] dark:border-[#282825] bg-[#F7F7F5] dark:bg-[#111110] p-4 space-y-3 mt-2"
            >
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#141413] dark:text-[#F5F4F0] flex items-center gap-1.5">
                  <UserPlus className="w-3.5 h-3.5 text-[#2563EB]" />
                  {isVi ? 'Tài khoản phụ mới' : 'New linked profile'}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setShowCreateForm(false);
                    setError('');
                  }}
                  className="text-xs text-[#85847E] hover:text-[#141413] dark:hover:text-[#F5F4F0] cursor-pointer"
                >
                  {isVi ? 'Hủy' : 'Cancel'}
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#575652] dark:text-[#B4B3AC] mb-1">
                  {isVi ? 'Tên hiển thị' : 'Display name'}
                </label>
                <input
                  type="text"
                  required
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={isVi ? 'Ví dụ: Công việc' : 'e.g. Work Profile'}
                  className="w-full rounded-lg border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] px-3 py-2 text-sm text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#575652] dark:text-[#B4B3AC] mb-1">
                  Username
                </label>
                <div className="relative">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[#85847E] text-sm">
                    @
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={24}
                    value={username}
                    onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                    placeholder="work_account"
                    className="w-full rounded-lg border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] pl-7 pr-3 py-2 text-sm text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-medium text-[#575652] dark:text-[#B4B3AC] mb-1">
                  {isVi ? 'URL ảnh đại diện (tùy chọn)' : 'Avatar URL (optional)'}
                </label>
                <input
                  type="url"
                  maxLength={1000}
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="https://..."
                  className="w-full rounded-lg border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] px-3 py-2 text-sm text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>

              <button
                type="submit"
                disabled={creating}
                className="w-full py-2 px-3 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors disabled:opacity-60 flex items-center justify-center gap-2 cursor-pointer"
              >
                {creating && <Loader2 className="w-4 h-4 animate-spin" />}
                {isVi ? 'Tạo và sử dụng ngay' : 'Create & switch'}
              </button>
            </form>
          )}
        </div>

        {onSignOut && (
          <div className="px-6 py-3.5 border-t border-[#E4E4E0] dark:border-[#282825] flex items-center justify-end">
            <button
              type="button"
              disabled={selecting || creating}
              onClick={() => onSignOut()}
              className="text-xs font-medium text-[#575652] dark:text-[#B4B3AC] hover:text-[#DC2626] dark:hover:text-rose-400 cursor-pointer"
            >
              {isVi ? 'Dùng tài khoản khác' : 'Use a different account'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
