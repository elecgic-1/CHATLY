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
    <div className="min-h-screen bg-[#F7F7F5] dark:bg-[#111110] text-[#141413] dark:text-[#F5F4F0]">
      <header className="sticky top-0 z-20 border-b border-[#E4E4E0] dark:border-[#282825] bg-white/95 dark:bg-[#181816]/95 backdrop-blur-sm">
        <div className="max-w-3xl mx-auto px-6 py-4 flex items-center justify-between gap-4">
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

      <main className="max-w-3xl mx-auto px-6 py-8">
        <div className="flex items-end justify-between gap-4 mb-6 pb-3 border-b border-[#E4E4E0] dark:border-[#282825]">
          <div>
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#141413] dark:text-[#F5F4F0]">
              Notifications
            </h1>
            <p className="text-sm text-[#6E6E68] dark:text-[#9A9A92] mt-1 font-mono tabular-nums">
              {unreadNotificationsCount} unread alert{unreadNotificationsCount === 1 ? '' : 's'}
            </p>
          </div>
          {unreadNotificationsCount > 0 && (
            <button
              type="button"
              onClick={() => markAllNotificationsRead(profile.uid)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-white dark:bg-[#181816] text-xs font-semibold text-[#141413] dark:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <CheckCheck className="w-4 h-4 text-[#E5482E] dark:text-[#F06047]" />
              Mark All as Read
            </button>
          )}
        </div>

        <div className="rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] divide-y divide-[#E4E4E0] dark:divide-[#282825] overflow-hidden">
          {notifications.length === 0 ? (
            <div className="py-16 px-6 text-center">
              <Bell className="w-10 h-10 text-[#C8C8C0] dark:text-[#3A3A35] mx-auto mb-3" />
              <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0]">
                You&apos;re all caught up
              </p>
              <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] mt-1">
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
                      ? 'bg-white dark:bg-[#181816]'
                      : 'bg-[#E5482E]/[0.05] dark:bg-[#F06047]/[0.08]'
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
                          ? 'bg-[#EFEFEC] dark:bg-[#232320] text-[#6E6E68] dark:text-[#9A9A92]'
                          : 'bg-[#E5482E]/12 text-[#E5482E] dark:text-[#F06047]'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-[#141413] dark:text-[#F5F4F0] truncate">
                          {item.title}
                        </p>
                        {!item.isRead && (
                          <span className="w-2 h-2 rounded-full bg-[#E5482E] dark:bg-[#F06047] shrink-0" />
                        )}
                      </div>
                      <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92] mt-0.5 line-clamp-2">
                        {item.content}
                      </p>
                      <p className="font-mono text-[11px] text-[#9A9A92] mt-1 tabular-nums">
                        {formatConversationTime(item.createdAt)}
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => deleteNotification(item.id)}
                    aria-label="Delete notification"
                    className="p-2 rounded-lg text-[#9A9A92] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 transition-colors cursor-pointer shrink-0"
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
