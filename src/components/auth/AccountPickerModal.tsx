import React, { useState } from 'react';
import { Check, Loader2, Plus, UserPlus, X } from 'lucide-react';
import type { AccountProfile } from '../../types/chatly';
import { Avatar } from '../common/Avatar';
import { useLanguage } from '../../contexts/LanguageContext';

interface AccountPickerModalProps {
  open: boolean;
  email?: string;
  profiles: AccountProfile[];
  activeProfileId?: string | null;
  selecting?: boolean;
  allowClose?: boolean;
  title?: string;
  subtitle?: string;
  onSelect: (profileId: string) => Promise<void> | void;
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
  profiles,
  activeProfileId,
  selecting = false,
  allowClose = false,
  title,
  subtitle,
  onSelect,
  onCreateProfile,
  onClose,
  onSignOut,
}: AccountPickerModalProps) {
  const { language } = useLanguage();
  const isVi = language === 'vi';

  const [pendingId, setPendingId] = useState<string | null>(null);
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState('');

  if (!open) return null;

  const handleSelect = async (profileId: string) => {
    setError('');
    setPendingId(profileId);
    try {
      await onSelect(profileId);
    } catch (err: unknown) {
      setError((err as Error).message || (isVi ? 'Không thể chọn tài khoản.' : 'Could not select account.'));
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
        (err as Error).message || (isVi ? 'Không thể tạo tài khoản mới.' : 'Could not create profile.')
      );
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-xs p-4">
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
                    ? `Các tài khoản được liên kết với ${email}`
                    : `Accounts linked to ${email}`
                  : isVi
                    ? 'Chọn hồ sơ bạn muốn tiếp tục sử dụng'
                    : 'Select the profile you want to continue with')}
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

        <div className="p-4 max-h-[60vh] overflow-y-auto space-y-2">
          {error && (
            <div className="rounded-xl border border-[#DC2626]/30 bg-[#DC2626]/8 px-3.5 py-2.5 text-xs text-[#B91C1C] dark:text-rose-300">
              {error}
            </div>
          )}

          {profiles.map((item) => {
            const isActive = Boolean(activeProfileId && item.profileId === activeProfileId);
            const isBusy = pendingId === item.profileId || selecting;
            return (
              <button
                key={item.profileId}
                type="button"
                disabled={isBusy || creating}
                onClick={() => handleSelect(item.profileId)}
                className={`w-full flex items-center gap-3.5 rounded-xl border px-3.5 py-3 text-left transition-colors cursor-pointer disabled:opacity-60 ${
                  isActive
                    ? 'border-[#2563EB] bg-[#2563EB]/8'
                    : 'border-[#E4E4E0] dark:border-[#282825] bg-[#F7F7F5]/60 dark:bg-[#111110]/60 hover:bg-[#EFEFEA] dark:hover:bg-[#232320]'
                }`}
              >
                <Avatar src={item.avatar} name={item.displayName} size="md" />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
                      {item.displayName}
                    </p>
                    {item.isPrimary && (
                      <span className="shrink-0 text-[10px] font-semibold uppercase tracking-wide px-1.5 py-0.5 rounded bg-[#E4E4E0] dark:bg-[#282825] text-[#575652] dark:text-[#B4B3AC]">
                        {isVi ? 'Chính' : 'Primary'}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[#575652] dark:text-[#B4B3AC] truncate">
                    @{item.username}
                  </p>
                </div>
                {pendingId === item.profileId ? (
                  <Loader2 className="w-4 h-4 text-[#2563EB] animate-spin shrink-0" />
                ) : isActive ? (
                  <Check className="w-4 h-4 text-[#2563EB] shrink-0" />
                ) : null}
              </button>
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
              <span>{isVi ? 'Tạo tài khoản mới dùng chung email này' : 'Create a new account with this email'}</span>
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
                  {isVi ? 'Tài khoản phụ mới' : 'New linked account'}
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
              {isVi ? 'Dùng email Google khác' : 'Use a different Google account'}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
