import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Calendar,
  Mail,
  Sparkles,
} from 'lucide-react';
import { Avatar } from '../../components/common/Avatar';
import { AvatarCropModal, type AvatarOutputSize } from '../../components/common/AvatarCropModal';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { uploadUserAvatar } from '../../services/storage/storageService';
import {
  isStatusNoteActive,
  isUsernameAvailable,
  updateStatusNote,
  updateUserProfile,
} from '../../services/users/userService';
import { changeCurrentPassword } from '../../services/auth/authService';
import {
  ALLOWED_IMAGE_TYPES,
  evaluatePasswordStrength,
  formatLastSeen,
  LIMITS,
  validateDisplayName,
  validateUsername,
} from '../../utils/validation';

export default function ProfilePage() {
  const { firebaseUser, profile, privateInfo } = useAuth();
  const { showToast } = useToast();
  const avatarInputRef = useRef<HTMLInputElement | null>(null);

  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [username, setUsername] = useState(profile?.username || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [statusNote, setStatusNote] = useState(
    isStatusNoteActive(profile) ? profile?.statusNote || '' : ''
  );
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingNote, setSavingNote] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!profile) return;
    setDisplayName(profile.displayName || '');
    setUsername(profile.username || '');
    setBio(profile.bio || '');
    setStatusNote(isStatusNoteActive(profile) ? profile.statusNote || '' : '');
  }, [profile]);

  if (!profile) return null;

  const isPasswordProvider =
    privateInfo?.provider === 'password' ||
    Boolean(firebaseUser?.providerData.some((p) => p.providerId === 'password'));
  const strength = evaluatePasswordStrength(newPassword);
  const activeNote = isStatusNoteActive(profile);

  const handleAvatarFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.type && !ALLOWED_IMAGE_TYPES.includes(file.type)) {
      showToast('Invalid image', 'error', 'Avatar must be JPG, PNG, WEBP, or GIF.');
      return;
    }
    if (file.size > LIMITS.MAX_IMAGE_BYTES) {
      showToast('File too large', 'error', 'Avatar image must be 10 MB or smaller.');
      return;
    }
    setPendingAvatarFile(file);
  };

  const handleConfirmCroppedAvatar = async (croppedFile: File, outputSize: AvatarOutputSize) => {
    setUploadingAvatar(true);
    try {
      const url = await uploadUserAvatar(profile.uid, croppedFile, outputSize);
      await updateUserProfile({
        uid: profile.uid,
        currentUsername: profile.username,
        avatar: url,
      });
      setPendingAvatarFile(null);
      showToast('Avatar updated', 'success', `Saved at ${outputSize} × ${outputSize} px.`);
    } catch (err: unknown) {
      showToast('Upload failed', 'error', (err as Error).message);
    } finally {
      setUploadingAvatar(false);
    }
  };

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const nameErr = validateDisplayName(displayName);
    if (nameErr) {
      setError(nameErr);
      return;
    }
    const userErr = validateUsername(username);
    if (userErr) {
      setError(userErr);
      return;
    }

    setSavingProfile(true);
    try {
      if (username.trim().toLowerCase() !== profile.usernameLowercase) {
        const available = await isUsernameAvailable(username);
        if (!available) {
          setError('That username is already taken.');
          setSavingProfile(false);
          return;
        }
      }

      await updateUserProfile({
        uid: profile.uid,
        currentUsername: profile.username,
        displayName: displayName.trim(),
        username: username.trim(),
        bio: bio.trim(),
      });
      showToast('Profile saved', 'success');
    } catch (err: unknown) {
      setError((err as Error).message || 'Could not update profile.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleNoteSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingNote(true);
    try {
      await updateStatusNote(profile.uid, statusNote.trim());
      showToast(statusNote.trim() ? '24h Status Note updated' : 'Status Note cleared', 'success');
    } catch (err: unknown) {
      showToast('Could not save note', 'error', (err as Error).message);
    } finally {
      setSavingNote(false);
    }
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    if (!strength.valid) {
      setError('New password must be at least 8 characters with uppercase, lowercase, and a number.');
      return;
    }
    if (newPassword !== confirmNewPassword) {
      setError('New passwords do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      await changeCurrentPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmNewPassword('');
      showToast('Password changed', 'success');
    } catch (err: unknown) {
      setError((err as Error).message || 'Could not change password. Check your current password.');
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F7F5] dark:bg-[#111110] text-[#141413] dark:text-[#F5F4F0]">
      <header className="sticky top-0 z-20 border-b border-[#E4E4E0] dark:border-[#282825] bg-white/95 dark:bg-[#181816]/95 backdrop-blur-sm">
        <div className="max-w-4xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
          <Link
            to="/chat"
            className="inline-flex items-center gap-2 text-sm font-medium text-[#6E6E68] dark:text-[#9A9A92] hover:text-[#141413] dark:hover:text-[#F5F4F0] transition-colors whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Messages
          </Link>
          <ChatlyLogo size="sm" />
        </div>
      </header>

      <main className="max-w-4xl mx-auto px-6 py-8 space-y-6">
        {/* Profile Header Card */}
        <section className="rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] p-6 sm:p-8 flex flex-col sm:flex-row items-center sm:items-start gap-6">
          <div className="relative">
            <Avatar
              src={profile.avatar}
              name={profile.displayName}
              size="xl"
              isOnline={profile.isOnline}
              showPresence
              hasNote={activeNote}
            />
            <input
              ref={avatarInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              className="hidden"
              onChange={handleAvatarFileSelected}
            />
            <button
              type="button"
              disabled={uploadingAvatar}
              onClick={() => avatarInputRef.current?.click()}
              title="Change avatar"
              className="absolute bottom-0 right-0 p-2 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white shadow-md transition-colors cursor-pointer"
            >
              {uploadingAvatar ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Camera className="w-4 h-4" />
              )}
            </button>
          </div>

          <div className="flex-1 text-center sm:text-left min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#141413] dark:text-[#F5F4F0]">
              {profile.displayName}
            </h1>
            <p className="font-mono text-sm text-[#6E6E68] dark:text-[#9A9A92]">
              @{profile.username}
            </p>
            {activeNote && profile.statusNote && (
              <p className="mt-2.5 text-sm text-[#141413] dark:text-[#F5F4F0] border-l-2 border-[#2563EB] pl-3 inline-block text-left">
                {profile.statusNote}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-center sm:justify-start gap-x-5 gap-y-2 text-xs text-[#6E6E68] dark:text-[#9A9A92]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500" />
                {profile.isOnline ? 'Online' : formatLastSeen(profile.lastSeen)}
              </span>
              {privateInfo?.email && (
                <span className="inline-flex items-center gap-1.5">
                  <Mail className="w-3.5 h-3.5 text-[#9A9A92]" />
                  {privateInfo.email} (Private)
                </span>
              )}
              {profile.createdAt?.toDate && (
                <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-[#9A9A92]" />
                  Joined {profile.createdAt.toDate().toLocaleDateString()}
                </span>
              )}
            </div>
          </div>
        </section>

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-4 text-sm text-rose-700 dark:text-rose-300">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* 24h Status Note */}
        <section className="rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] p-6 sm:p-8">
          <div className="flex items-center justify-between gap-4 mb-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#2563EB] dark:text-[#60A5FA]" />
              <h2 className="font-display text-lg font-semibold text-[#141413] dark:text-[#F5F4F0]">
                24-Hour Status Note
              </h2>
            </div>
            <span className="font-mono text-xs text-[#9A9A92] tabular-nums">
              {statusNote.length}/60
            </span>
          </div>
          <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] mb-4">
            Share a short note above your avatar in the Chatly Active strip. It disappears automatically after 24 hours.
          </p>
          <form onSubmit={handleNoteSave} className="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              maxLength={60}
              value={statusNote}
              onChange={(e) => setStatusNote(e.target.value)}
              placeholder="Listening to lo-fi · Deep work mode..."
              className="flex-1 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3.5 py-2.5 text-sm text-[#141413] dark:text-[#F5F4F0] placeholder:text-[#9A9A92] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
            />
            <div className="flex items-center gap-2">
              {statusNote && (
                <button
                  type="button"
                  disabled={savingNote}
                  onClick={async () => {
                    setStatusNote('');
                    setSavingNote(true);
                    try {
                      await updateStatusNote(profile.uid, '');
                      showToast('Status note cleared', 'info');
                    } finally {
                      setSavingNote(false);
                    }
                  }}
                  className="px-4 py-2.5 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] text-sm font-medium text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                >
                  Clear
                </button>
              )}
              <button
                type="submit"
                disabled={savingNote}
                className="px-5 py-2.5 rounded-xl bg-[#141413] dark:bg-[#F5F4F0] text-[#F5F4F0] dark:text-[#141413] text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
              >
                {savingNote ? 'Saving...' : 'Share Note'}
              </button>
            </div>
          </form>
        </section>

        {/* Edit Profile Form */}
        <section className="rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] p-6 sm:p-8">
          <h2 className="font-display text-lg font-semibold text-[#141413] dark:text-[#F5F4F0] mb-5">
            Profile Information
          </h2>
          <form onSubmit={handleProfileSave} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-[#141413] dark:text-[#F5F4F0] mb-1.5">
                  Display Name
                </label>
                <input
                  type="text"
                  required
                  maxLength={LIMITS.DISPLAY_NAME_MAX}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3.5 py-2.5 text-sm text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#141413] dark:text-[#F5F4F0] mb-1.5">
                  Username
                </label>
                <div className="relative">
                  <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#9A9A92] font-mono text-sm">
                    @
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={LIMITS.USERNAME_MAX}
                    value={username}
                    onChange={(e) => setUsername(e.target.value.replace(/\s+/g, ''))}
                    className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] pl-8 pr-3.5 py-2.5 font-mono text-sm text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                  />
                </div>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-sm font-medium text-[#141413] dark:text-[#F5F4F0]">Bio</label>
                <span className="font-mono text-xs text-[#9A9A92] tabular-nums">
                  {bio.length}/{LIMITS.BIO_MAX}
                </span>
              </div>
              <textarea
                rows={3}
                maxLength={LIMITS.BIO_MAX}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Tell people a bit about yourself..."
                className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3.5 py-2.5 text-sm text-[#141413] dark:text-[#F5F4F0] placeholder:text-[#9A9A92] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
              />
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={savingProfile}
                className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-sm font-semibold transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
              >
                {savingProfile ? 'Saving...' : 'Save Changes'}
              </button>
            </div>
          </form>
        </section>

        {/* Change Password */}
        {isPasswordProvider && (
          <section className="rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] p-6 sm:p-8">
            <h2 className="font-display text-lg font-semibold text-[#141413] dark:text-[#F5F4F0] mb-5">
              Change Password
            </h2>
            <form onSubmit={handlePasswordChange} className="space-y-4 max-w-md">
              <div>
                <label className="block text-sm font-medium text-[#141413] dark:text-[#F5F4F0] mb-1.5">
                  Current Password
                </label>
                <input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3.5 py-2.5 text-sm text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#141413] dark:text-[#F5F4F0] mb-1.5">
                  New Password
                </label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3.5 py-2.5 text-sm text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                />
                {newPassword && (
                  <p className="mt-1 text-xs text-[#6E6E68] dark:text-[#9A9A92]">
                    Strength: {strength.label}
                  </p>
                )}
              </div>
              <div>
                <label className="block text-sm font-medium text-[#141413] dark:text-[#F5F4F0] mb-1.5">
                  Confirm New Password
                </label>
                <input
                  type="password"
                  required
                  value={confirmNewPassword}
                  onChange={(e) => setConfirmNewPassword(e.target.value)}
                  className="w-full rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-[#F7F7F5] dark:bg-[#0C0C0B] px-3.5 py-2.5 text-sm text-[#141413] dark:text-[#F5F4F0] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/40"
                />
              </div>
              <button
                type="submit"
                disabled={savingPassword}
                className="px-5 py-2.5 rounded-xl bg-[#141413] dark:bg-[#F5F4F0] text-[#F5F4F0] dark:text-[#141413] text-sm font-semibold hover:opacity-90 transition-opacity disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
              >
                {savingPassword ? 'Updating...' : 'Update Password'}
              </button>
            </form>
          </section>
        )}
      </main>

      <AvatarCropModal
        file={pendingAvatarFile}
        title="Crop & Resize Avatar"
        onCancel={() => setPendingAvatarFile(null)}
        onPickAnother={() => avatarInputRef.current?.click()}
        onConfirm={handleConfirmCroppedAvatar}
      />
    </div>
  );
}
