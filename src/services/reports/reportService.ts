import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  type Unsubscribe,
} from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from '../firebase/config';
import { logAdminAction } from '../admin/adminService';
import type {
  UserPublicProfile,
  UserReportCategory,
  UserReportRecord,
  UserReportStatus,
} from '../../types/chatly';

export const REPORT_CATEGORIES: UserReportCategory[] = [
  'spam',
  'harassment',
  'inappropriate',
  'scam',
  'impersonation',
  'other',
];

export async function submitUserReport(params: {
  reporter: Pick<UserPublicProfile, 'uid' | 'username' | 'displayName'>;
  reported: Pick<UserPublicProfile, 'uid' | 'username' | 'displayName'>;
  category: UserReportCategory;
  reason: string;
  conversationId?: string;
}): Promise<string> {
  if (params.reporter.uid === params.reported.uid) {
    throw new Error('SELF_REPORT_NOT_ALLOWED');
  }

  const cleanReason = params.reason.trim().slice(0, 500);
  if (cleanReason.length < 3) {
    throw new Error('REASON_TOO_SHORT');
  }

  const reportId = `rpt_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const now = serverTimestamp();

  const payload: Record<string, unknown> = {
    id: reportId,
    reporterUid: params.reporter.uid,
    reporterUsername: (params.reporter.username || 'user').slice(0, 24),
    reporterDisplayName: (params.reporter.displayName || params.reporter.username || 'User').slice(0, 60),
    reportedUid: params.reported.uid,
    reportedUsername: (params.reported.username || 'user').slice(0, 24),
    reportedDisplayName: (params.reported.displayName || params.reported.username || 'User').slice(0, 60),
    category: params.category,
    reason: cleanReason,
    status: 'pending',
    createdAt: now,
    updatedAt: now,
  };

  if (params.conversationId && /^[a-zA-Z0-9_-]{1,128}$/.test(params.conversationId)) {
    payload.conversationId = params.conversationId;
  }

  try {
    await setDoc(doc(db, 'userReports', reportId), payload);
    return reportId;
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `userReports/${reportId}`);
  }
}

export async function fetchUserReportsAdmin(maxCount = 200): Promise<UserReportRecord[]> {
  try {
    const q = query(collection(db, 'userReports'), limit(Math.min(maxCount, 200)));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => ({
        ...(d.data() as Omit<UserReportRecord, 'id'>),
        id: d.id,
      }))
      .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'userReports');
  }
}

export function subscribeUserReportsAdmin(
  onData: (reports: UserReportRecord[]) => void,
  maxCount = 200
): Unsubscribe {
  const q = query(collection(db, 'userReports'), limit(Math.min(maxCount, 200)));
  return onSnapshot(
    q,
    (snap) => {
      const items = snap.docs
        .map((d) => ({
          ...(d.data() as Omit<UserReportRecord, 'id'>),
          id: d.id,
        }))
        .sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      onData(items);
    },
    (err) => {
      handleFirestoreError(err, OperationType.LIST, 'userReports');
    }
  );
}

export async function reviewUserReportAdmin(params: {
  actorUid: string;
  report: UserReportRecord;
  status: UserReportStatus;
  adminNote?: string;
}): Promise<void> {
  const cleanNote = (params.adminNote ?? '').trim().slice(0, 500);
  const now = serverTimestamp();
  try {
    await updateDoc(doc(db, 'userReports', params.report.id), {
      status: params.status,
      adminNote: cleanNote,
      reviewedBy: params.actorUid,
      reviewedAt: now,
      updatedAt: now,
    });
    await logAdminAction({
      actorUid: params.actorUid,
      action: `report_${params.status}`,
      targetId: params.report.reportedUid,
      targetLabel: `@${params.report.reportedUsername}`,
      details: `[${params.report.category}] ${cleanNote || params.report.reason}`.slice(0, 400),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `userReports/${params.report.id}`);
  }
}

export async function deleteUserReportAdmin(
  actorUid: string,
  report: UserReportRecord
): Promise<void> {
  try {
    await deleteDoc(doc(db, 'userReports', report.id));
    await logAdminAction({
      actorUid,
      action: 'delete_report',
      targetId: report.id,
      targetLabel: `@${report.reportedUsername}`,
      details: `Deleted ${report.category} report from @${report.reporterUsername}`,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `userReports/${report.id}`);
  }
}
