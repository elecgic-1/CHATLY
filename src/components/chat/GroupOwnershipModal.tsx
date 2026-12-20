import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Crown, Shield, User, X, Check } from 'lucide-react';
import { Avatar } from '../common/Avatar';
import { getUserPublicProfile } from '../../services/users/userService';
import {
  leaveGroup,
  transferGroupOwnership,
} from '../../services/conversations/conversationService';
import { useLanguage } from '../../contexts/LanguageContext';
import { useToast } from '../../contexts/ToastContext';
import type { Conversation, UserPublicProfile } from '../../types/chatly';

interface GroupOwnershipModalProps {
  open: boolean;
  mode: 'transfer' | 'leave';
  conversation: Conversation;
  currentUid: string;
  currentDisplayName: string;
  profilesMap?: Record<string, UserPublicProfile>;
  initialSelectedUid?: string;
  onSuccess: () => void;
  onClose: () => void;
}

export function GroupOwnershipModal({
  open,
  mode,
  conversation,
  currentUid,
  currentDisplayName,
  profilesMap = {},
  initialSelectedUid,
  onSuccess,
  onClose,
}: GroupOwnershipModalProps) {
  const { t } = useLanguage();
  const { showToast } = useToast();
  const [fetchedProfiles, setFetchedProfiles] = useState<Record<string, UserPublicProfile>>({});
  const [selectedUid, setSelectedUid] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const eligibleUids = useMemo(
    () => (conversation.participants || []).filter((uid) => uid !== currentUid),
    [conversation.participants, currentUid]
  );

  useEffect(() => {
    if (!open) return;
    const missing = eligibleUids.filter((uid) => !profilesMap[uid] && !fetchedProfiles[uid]);
    if (missing.length === 0) return;
    let active = true;
    Promise.all(missing.map((uid) => getUserPublicProfile(uid).catch(() => null))).then((docs) => {
      if (!active) return;
      setFetchedProfiles((prev) => {
        const next = { ...prev };
        for (const doc of docs) {
          if (doc) next[doc.uid] = doc;
        }
        return next;
      });
    });
    return () => {
      active = false;
    };
  }, [open, eligibleUids, profilesMap, fetchedProfiles]);

  useEffect(() => {
    if (!open) return;
    if (initialSelectedUid && eligibleUids.includes(initialSelectedUid)) {
      setSelectedUid(initialSelectedUid);
    } else if (eligibleUids.length > 0) {
      const firstAdmin = eligibleUids.find((uid) => (conversation.adminIds || []).includes(uid));
      setSelectedUid(firstAdmin || eligibleUids[0]);
    } else {
      setSelectedUid('');
    }
  }, [open, initialSelectedUid, eligibleUids, conversation.adminIds]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, submitting, onClose]);

  const sortedCandidates = useMemo(() => {
    return [...eligibleUids].sort((a, b) => {
      const aAdmin = (conversation.adminIds || []).includes(a) ? 0 : 1;
      const bAdmin = (conversation.adminIds || []).includes(b) ? 0 : 1;
      if (aAdmin !== bAdmin) return aAdmin - bAdmin;
      const aName = (profilesMap[a] || fetchedProfiles[a])?.displayName || a;
      const bName = (profilesMap[b] || fetchedProfiles[b])?.displayName || b;
      return aName.localeCompare(bName);
    });
  }, [eligibleUids, conversation.adminIds, profilesMap, fetchedProfiles]);

  if (!open) return null;

  const getProfile = (uid: string) => profilesMap[uid] || fetchedProfiles[uid];

  const handleConfirm = async () => {
    if (!selectedUid) return;
    const targetProfile = getProfile(selectedUid);
    const targetName = targetProfile?.displayName || t('cw.member');
    setSubmitting(true);
    try {
      if (mode === 'transfer') {
        await transferGroupOwnership({
          conversationId: conversation.id,
          currentOwnerUid: currentUid,
          currentOwnerName: currentDisplayName,
          newOwnerUid: selectedUid,
          newOwnerName: targetName,
        });
        showToast(t('det.ownershipTransferred', { name: targetName }), 'success');
      } else {
        await leaveGroup(
          conversation.id,
          currentUid,
          currentDisplayName,
          selectedUid,
          targetName
        );
        showToast(t('det.leftGroupTransferred', { name: targetName }), 'info');
      }
      onSuccess();
    } catch (err: unknown) {
      showToast(
        mode === 'transfer' ? t('det.transferOwnershipFailed') : t('det.leaveGroupFailed'),
        'error',
        (err as Error).message
      );
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      onClick={(e) => e.stopPropagation()}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/55 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] p-6 shadow-2xl animate-chatly-in"
      >
        <div className="flex items-start justify-between gap-4 mb-3">
          <div className="flex items-center gap-2.5">
            <span className="w-9 h-9 rounded-xl bg-amber-500/12 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
              <Crown className="w-4.5 h-4.5" />
            </span>
            <h2 className="text-lg font-bold font-display tracking-tight text-[#141413] dark:text-[#F5F4F0]">
              {mode === 'leave' ? t('det.transferAndLeaveTitle') : t('det.transferOwnershipTitle')}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            aria-label={t('confirm.closeDialog')}
            className="p-1.5 rounded-lg text-[#85847E] hover:text-[#141413] dark:hover:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#282825] transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-sm text-[#575652] dark:text-[#B4B3AC] leading-relaxed mb-4">
          {mode === 'leave' ? t('det.transferAndLeaveDesc') : t('det.transferOwnershipDesc')}
        </p>

        <div className="mb-5">
          <p className="text-xs font-medium text-[#6E6E68] dark:text-[#9A9A92] mb-2">
            {t('det.selectNewOwner')}
          </p>
          <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1">
            {sortedCandidates.map((uid) => {
              const p = getProfile(uid);
              const isSelected = selectedUid === uid;
              const isCandidateAdmin = (conversation.adminIds || []).includes(uid);
              return (
                <button
                  key={uid}
                  type="button"
                  disabled={submitting}
                  onClick={() => setSelectedUid(uid)}
                  className={`w-full flex items-center justify-between gap-3 p-2.5 rounded-xl border text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#2563EB] bg-[#2563EB]/8 dark:bg-[#2563EB]/15'
                      : 'border-[#E4E4E0] dark:border-[#282825] hover:bg-[#F7F7F5] dark:hover:bg-[#232320]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar src={p?.avatar} name={p?.displayName || uid} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#141413] dark:text-[#F5F4F0] truncate">
                        {p?.displayName || t('cw.member')}
                      </p>
                      <div className="flex items-center gap-1.5 text-[11px] text-[#6E6E68] dark:text-[#9A9A92]">
                        {p?.username && <span className="font-mono truncate">@{p.username}</span>}
                        <span className="inline-flex items-center gap-0.5 shrink-0">
                          {isCandidateAdmin ? (
                            <>
                              <Shield className="w-3 h-3 text-[#2563EB] dark:text-[#60A5FA]" />
                              {t('cw.adminRole')}
                            </>
                          ) : (
                            <>
                              <User className="w-3 h-3" />
                              {t('cw.member')}
                            </>
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                  <span
                    className={`w-5 h-5 rounded-full flex items-center justify-center border shrink-0 transition-colors ${
                      isSelected
                        ? 'bg-[#2563EB] border-[#2563EB] text-white'
                        : 'border-[#D0D0C8] dark:border-[#3A3A35]'
                    }`}
                  >
                    {isSelected && <Check className="w-3 h-3" />}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={submitting}
            className="px-4 py-2 rounded-xl border border-[#E4E4E0] dark:border-[#282825] text-sm font-medium text-[#141413] dark:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#282825] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t('common.cancel')}
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={!selectedUid || submitting}
            className={`px-4 py-2 rounded-xl text-sm font-semibold text-white transition-colors disabled:opacity-60 whitespace-nowrap shrink-0 cursor-pointer ${
              mode === 'leave'
                ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                : 'bg-[#2563EB] hover:bg-[#1D4ED8]'
            }`}
          >
            {submitting
              ? t('common.processing')
              : mode === 'leave'
                ? t('det.transferAndLeaveConfirm')
                : t('det.transferOwnershipConfirm')}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
