import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Bell, CheckCheck, Trash2, MessageSquare, Users, PhoneCall } from 'lucide-react';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { useAuth } from '../../contexts/AuthContext';
import {
  deleteNotification,
  markAllNotificationsRead,
  markNotificationRead,
} from '../../services/notifications/notificationService';
import { formatConversationTime } from '../../utils/validation';

export default function NotificationsPage() {
  const navigate = useNavigate();
  const { profile, notifications, unreadNotificationsCount } = useAuth();

  if (!profile) return null;

  const getIcon = (type: string) => {
    if (type === 'group_added' || type === 'group_invite') return Users;
    if (type === 'incoming_call') return PhoneCall;
    return MessageSquare;
  };

  return (
    <div className="min-h-screen bg-[#F4F6FA] dark:bg-[#090D16] text-slate-900 dark:text-slate-100">
      <header className="border-b border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525]">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center justify-between">
          <Link
            to="/chat"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Messages
          </Link>
          <ChatlyLogo size="sm" />
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-6 py-8">
        <div className="flex items-center justify-between gap-4 mb-6">
          <div>
            <h1 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
              Notifications
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 tabular-nums">
              {unreadNotificationsCount} unread alert{unreadNotificationsCount === 1 ? '' : 's'}
            </p>
          </div>
          {unreadNotificationsCount > 0 && (
            <button
              type="button"
              onClick={() => markAllNotificationsRead(profile.uid)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1525] text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <CheckCheck className="w-4 h-4 text-[#1D4ED8] dark:text-blue-400" />
              Mark All as Read
            </button>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0E1525] divide-y divide-slate-100 dark:divide-slate-800 overflow-hidden">
          {notifications.length === 0 ? (
            <div className="py-14 px-6 text-center">
              <Bell className="w-10 h-10 text-slate-300 dark:text-slate-600 mx-auto mb-3" />
              <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                You&apos;re all caught up
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                New messages, group invitations, and incoming call alerts appear here.
              </p>
            </div>
          ) : (
            notifications.map((item) => {
              const Icon = getIcon(item.type);
              return (
                <div
                  key={item.id}
                  className={`flex items-start justify-between gap-4 p-4 transition-colors ${
                    item.isRead
                      ? 'bg-white dark:bg-[#0E1525]'
                      : 'bg-[#1D4ED8]/[0.05] dark:bg-[#1D4ED8]/10'
                  }`}
                >
                  <button
                    type="button"
                    onClick={async () => {
                      if (!item.isRead) {
                        await markNotificationRead(item.id);
                      }
                      if (item.conversationId) {
                        navigate(`/chat/${item.conversationId}`);
                      }
                    }}
                    className="flex items-start gap-3.5 text-left flex-1 min-w-0 cursor-pointer"
                  >
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                        item.isRead
                          ? 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                          : 'bg-[#1D4ED8]/10 text-[#1D4ED8] dark:text-blue-400'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                          {item.title}
                        </p>
                        {!item.isRead && (
                          <span className="w-2 h-2 rounded-full bg-[#1D4ED8] shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 line-clamp-2">
                        {item.content}
                      </p>
                      <p className="text-[11px] text-slate-400 mt-1 tabular-nums">
                        {formatConversationTime(item.createdAt)}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteNotification(item.id)}
                    aria-label="Delete notification"
                    className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </main>
    </div>
  );
}
