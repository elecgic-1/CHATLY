import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { doc, onSnapshot, type QueryDocumentSnapshot } from 'firebase/firestore';
import {
  MessageSquare,
  Users,
  X,
  Download,
  UserSearch,
  Bell,
  Settings,
  Sun,
  Moon,
  LogOut,
} from 'lucide-react';
import { db } from '../../services/firebase/config';
import { useAuth } from '../../contexts/AuthContext';
import { useTheme } from '../../contexts/ThemeContext';
import { useToast } from '../../contexts/ToastContext';
import { ChatlyLogo } from '../../components/common/ChatlyLogo';
import { Avatar } from '../../components/common/Avatar';
import { ChatSidebar } from '../../components/chat/ChatSidebar';
import { ChatWindow } from '../../components/chat/ChatWindow';
import { ChatDetailsPanel } from '../../components/chat/ChatDetailsPanel';
import { UserSearchPanel } from '../../components/chat/UserSearchModal';
import { CreateGroupModal } from '../../components/chat/CreateGroupModal';
import { CreatePollModal } from '../../components/chat/CreatePollModal';
import { StatusNoteModal } from '../../components/chat/StatusNoteModal';
import { ForwardModal } from '../../components/chat/ForwardModal';
import { CallModal } from '../../components/chat/CallModal';
import {
  getOrCreateDirectConversation,
  subscribeConversationMembers,
  subscribeUserConversations,
} from '../../services/conversations/conversationService';
import {
  loadOlderMessages,
  markMessagesReadAndDelivered,
  sendCallLogMessage,
  sendMessage,
  subscribeMessages,
  subscribeTypingStates,
} from '../../services/messages/messageService';
import {
  getUserPublicProfile,
  unblockUser,
  updateStatusNote,
} from '../../services/users/userService';
import { triggerDesktopAlert } from '../../services/notifications/notificationService';
import { logoutCurrentUser } from '../../services/auth/authService';
import { playChimeSound } from '../../utils/validation';
import type {
  CallType,
  ChatMessage,
  Conversation,
  ConversationMember,
  MessagePoll,
  TypingState,
  UserPublicProfile,
} from '../../types/chatly';

export default function MainChatPage() {
  const { conversationId: routeConvId } = useParams<{ conversationId?: string }>();
  const navigate = useNavigate();
  const {
    profile,
    privateInfo,
    blockedUsers,
    unreadNotificationsCount,
    incomingCall,
  } = useAuth();
  const { resolvedTheme, setTheme } = useTheme();
  const { showToast } = useToast();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [profilesMap, setProfilesMap] = useState<Record<string, UserPublicProfile>>({});
  const [unreadMap, setUnreadMap] = useState<Record<string, number>>({});
  const [mutedMap, setMutedMap] = useState<Record<string, boolean>>({});
  const [activeMembers, setActiveMembers] = useState<ConversationMember[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [oldestSnap, setOldestSnap] = useState<QueryDocumentSnapshot | null>(null);
  const [hasMoreMessages, setHasMoreMessages] = useState(false);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [typingUsers, setTypingUsers] = useState<TypingState[]>([]);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(true);
  const [showSearchInChat, setShowSearchInChat] = useState(false);
  const [showNewMessageModal, setShowNewMessageModal] = useState(false);
  const [newMessageInitialQuery, setNewMessageInitialQuery] = useState('');
  const [showCreateGroupModal, setShowCreateGroupModal] = useState(false);
  const [showCreatePollModal, setShowCreatePollModal] = useState(false);
  const [showStatusNoteModal, setShowStatusNoteModal] = useState(false);
  const [forwardingMessage, setForwardingMessage] = useState<ChatMessage | null>(null);
  const [lightboxMedia, setLightboxMedia] = useState<{
    url: string;
    title?: string;
    kind?: 'image' | 'video';
  } | null>(null);
  const [outgoingCallTarget, setOutgoingCallTarget] = useState<{
    conversationId: string;
    calleeId: string;
    calleeName: string;
    calleeAvatar?: string;
    participantIds: string[];
    callType: CallType;
  } | null>(null);
  const [dismissedCallId, setDismissedCallId] = useState<string | null>(null);

  const prevLastMsgIdsRef = useRef<Record<string, string>>({});
  const soundEnabled = privateInfo?.settings?.soundEnabled !== false;

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === routeConvId) || null,
    [conversations, routeConvId]
  );

  // Close lightbox with Escape
  useEffect(() => {
    if (!lightboxMedia) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxMedia(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxMedia]);

  // Subscribe to user's conversations + sound/desktop alerts
  useEffect(() => {
    if (!profile) return;
    return subscribeUserConversations(profile.uid, (nextConvs) => {
      setConversations(nextConvs);
      for (const c of nextConvs) {
        const key = `${c.lastMessageAt?.toMillis?.() || 0}:${c.lastMessageSenderId}`;
        if (
          prevLastMsgIdsRef.current[c.id] &&
          prevLastMsgIdsRef.current[c.id] !== key &&
          c.lastMessageSenderId &&
          c.lastMessageSenderId !== profile.uid
        ) {
          const isMuted = Boolean(mutedMap[c.id]);
          if (soundEnabled && !isMuted) {
            playChimeSound('message');
          }
          if (privateInfo?.settings?.messageNotifications !== false && !isMuted) {
            triggerDesktopAlert('New CHATLY message', c.lastMessageText || 'You received a message');
          }
        }
        prevLastMsgIdsRef.current[c.id] = key;
      }
    });
  }, [profile?.uid, privateInfo?.settings?.messageNotifications, soundEnabled, mutedMap]);

  // Fetch participant profiles for conversations and keep active participants fresh
  useEffect(() => {
    if (!profile) return;
    const neededUids = new Set<string>();
    conversations.forEach((c) => {
      c.participants.forEach((uid) => {
        if (uid !== profile.uid) neededUids.add(uid);
      });
    });

    const missing = Array.from(neededUids).filter((uid) => !profilesMap[uid]);
    if (missing.length > 0) {
      Promise.all(missing.map((uid) => getUserPublicProfile(uid).catch(() => null))).then((docs) => {
        setProfilesMap((prev) => {
          const next = { ...prev };
          docs.forEach((d) => {
            if (d) next[d.uid] = d;
          });
          return next;
        });
      });
    }
  }, [conversations, profile?.uid]);

  // Subscribe to unread counts & mute states for conversations
  useEffect(() => {
    if (!profile || conversations.length === 0) return;
    const unsubs = conversations.slice(0, 35).map((c) =>
      onSnapshot(
        doc(db, 'conversations', c.id, 'members', profile.uid),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data();
            setUnreadMap((prev) => ({ ...prev, [c.id]: Number(data.unreadCount || 0) }));
            setMutedMap((prev) => ({ ...prev, [c.id]: Boolean(data.muted) }));
          }
        },
        () => {}
      )
    );
    return () => unsubs.forEach((u) => u());
  }, [conversations.map((c) => c.id).join(','), profile?.uid]);

  // Subscribe to partner live profile for presence & status note updates
  const partnerUid = useMemo(() => {
    if (!activeConversation || activeConversation.type !== 'direct' || !profile) return null;
    return activeConversation.participants.find((id) => id !== profile.uid) || null;
  }, [activeConversation, profile?.uid]);

  useEffect(() => {
    if (!partnerUid) return;
    return onSnapshot(
      doc(db, 'users', partnerUid),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() as UserPublicProfile;
          setProfilesMap((prev) => ({ ...prev, [partnerUid]: data }));
        }
      },
      () => {}
    );
  }, [partnerUid]);

  // Refresh active group members when opening a group thread
  useEffect(() => {
    if (!activeConversation || activeConversation.type !== 'group' || !profile) return;
    const others = activeConversation.participants.filter((id) => id !== profile.uid).slice(0, 20);
    if (others.length === 0) return;
    Promise.all(others.map((uid) => getUserPublicProfile(uid).catch(() => null))).then((docs) => {
      setProfilesMap((prev) => {
        const next = { ...prev };
        docs.forEach((d) => {
          if (d) next[d.uid] = d;
        });
        return next;
      });
    });
  }, [activeConversation?.id, activeConversation?.participants.join(','), profile?.uid]);

  // Subscribe to active conversation messages, members, and typing states
  useEffect(() => {
    if (!routeConvId || !profile) {
      setMessages([]);
      setTypingUsers([]);
      setActiveMembers([]);
      return;
    }
    setLoadingMessages(true);
    const unsubMsgs = subscribeMessages(routeConvId, 40, (items, oldest, more) => {
      setMessages(items);
      setOldestSnap(oldest);
      setHasMoreMessages(more);
      setLoadingMessages(false);

      markMessagesReadAndDelivered({
        conversationId: routeConvId,
        currentUid: profile.uid,
        messages: items,
        sendReadReceipt: profile.privacyReadReceipts !== false,
      });
    });

    const unsubMembers = subscribeConversationMembers(routeConvId, setActiveMembers);
    const unsubTyping = subscribeTypingStates(routeConvId, profile.uid, setTypingUsers);

    return () => {
      unsubMsgs();
      unsubMembers();
      unsubTyping();
    };
  }, [routeConvId, profile?.uid, profile?.privacyReadReceipts]);

  if (!profile) return null;

  const partner = partnerUid ? profilesMap[partnerUid] || null : null;
  const isBlocked = Boolean(partner && blockedUsers.some((b) => b.targetUid === partner.uid));

  const handleLoadOlder = async () => {
    if (!routeConvId || !oldestSnap || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const older = await loadOlderMessages(routeConvId, oldestSnap, 30);
      setMessages((prev) => {
        const existingIds = new Set(prev.map((m) => m.id));
        const uniqueOlder = older.messages.filter((m) => !existingIds.has(m.id));
        return [...uniqueOlder, ...prev];
      });
      setOldestSnap(older.oldestSnap);
      setHasMoreMessages(older.hasMore);
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleStartDirectChat = async (target: UserPublicProfile) => {
    try {
      setProfilesMap((prev) => ({ ...prev, [target.uid]: target }));
      const convId = await getOrCreateDirectConversation(profile.uid, target.uid);
      setShowNewMessageModal(false);
      navigate(`/chat/${convId}`);
    } catch (err: unknown) {
      showToast('Could not open chat', 'error', (err as Error).message);
    }
  };

  const handleCreatePoll = async (poll: MessagePoll) => {
    if (!activeConversation) return;
    await sendMessage({
      conversationId: activeConversation.id,
      senderId: profile.uid,
      senderName: profile.displayName,
      participants: activeConversation.participants,
      content: poll.question,
      type: 'poll',
      poll,
      conversationTitle: activeConversation.type === 'group' ? activeConversation.groupName : undefined,
    });
  };

  const activeIncomingCall =
    incomingCall && incomingCall.id !== dismissedCallId ? incomingCall : null;

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#F4F6FA] dark:bg-[#090D16]">
      {/* Column 0: Slim Desktop Workspace Navigation Dock */}
      <nav
        aria-label="Workspace navigation"
        className="hidden lg:flex flex-col items-center justify-between w-[64px] shrink-0 border-r border-slate-200 dark:border-slate-800/80 bg-[#F4F6FA] dark:bg-[#090D16] py-4"
      >
        <div className="flex flex-col items-center gap-3">
          <Link to="/chat" title="CHATLY Home" className="mb-2">
            <ChatlyLogo size="sm" showText={false} />
          </Link>

          <Link
            to="/chat"
            title="Chats"
            aria-label="Chats"
            className="p-2.5 rounded-xl bg-[#1D4ED8]/12 text-[#1D4ED8] dark:text-blue-400 transition-colors"
          >
            <MessageSquare className="w-5 h-5" />
          </Link>

          <button
            type="button"
            onClick={() => {
              setNewMessageInitialQuery('');
              setShowNewMessageModal(true);
            }}
            title="Find People"
            aria-label="Find People"
            className="p-2.5 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-[#0E1525] hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <UserSearch className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={() => setShowCreateGroupModal(true)}
            title="Create Group"
            aria-label="Create Group"
            className="p-2.5 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-[#0E1525] hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            <Users className="w-5 h-5" />
          </button>

          <Link
            to="/notifications"
            title="Notifications"
            aria-label="Notifications"
            className="relative p-2.5 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-[#0E1525] hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <Bell className="w-5 h-5" />
            {unreadNotificationsCount > 0 && (
              <span className="absolute top-1.5 right-1.5 min-w-4 h-4 px-1 rounded-full bg-[#1D4ED8] text-white text-[10px] font-mono font-bold flex items-center justify-center tabular-nums">
                {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
              </span>
            )}
          </Link>
        </div>

        <div className="flex flex-col items-center gap-2.5">
          <button
            type="button"
            onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
            title={resolvedTheme === 'dark' ? 'Switch to Light mode' : 'Switch to Dark mode'}
            aria-label="Toggle theme"
            className="p-2.5 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-[#0E1525] hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
          >
            {resolvedTheme === 'dark' ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>

          <Link
            to="/settings"
            title="Settings"
            aria-label="Settings"
            className="p-2.5 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-white dark:hover:bg-[#0E1525] hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            <Settings className="w-5 h-5" />
          </Link>

          <button
            type="button"
            onClick={async () => {
              await logoutCurrentUser();
              navigate('/login', { replace: true });
            }}
            title="Log out"
            aria-label="Log out"
            className="p-2.5 rounded-xl text-slate-500 dark:text-slate-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 hover:text-rose-600 transition-colors cursor-pointer"
          >
            <LogOut className="w-5 h-5" />
          </button>

          <Link to="/profile" title={profile.displayName} className="mt-1">
            <Avatar
              src={profile.avatar}
              name={profile.displayName}
              size="sm"
              isOnline={profile.isOnline}
              showPresence
            />
          </Link>
        </div>
      </nav>

      {/* Column 1: Sidebar + Mobile Bottom Nav */}
      <div
        className={`${
          routeConvId ? 'hidden lg:flex' : 'flex flex-col w-full lg:w-auto'
        } h-full shrink-0`}
      >
        <div className="flex-1 min-h-0 flex">
          <ChatSidebar
            currentUser={profile}
            conversations={conversations}
            profilesMap={profilesMap}
            unreadMap={unreadMap}
            activeConversationId={routeConvId || null}
            collapsed={sidebarCollapsed}
            onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
            onSelectConversation={(id) => navigate(`/chat/${id}`)}
            onOpenNewMessage={(initialQuery) => {
              setNewMessageInitialQuery(initialQuery || '');
              setShowNewMessageModal(true);
            }}
            onOpenCreateGroup={() => setShowCreateGroupModal(true)}
            onOpenStatusNote={() => setShowStatusNoteModal(true)}
            onStartDirectWithUser={handleStartDirectChat}
          />
        </div>

        {/* Mobile bottom nav bar when viewing conversation list */}
        <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0E1525] px-4 py-2 flex items-center justify-around shrink-0">
          <Link to="/chat" className="flex flex-col items-center gap-0.5 text-[#1D4ED8] dark:text-blue-400 text-[11px] font-semibold">
            <MessageSquare className="w-5 h-5" />
            <span>Chats</span>
          </Link>
          <button
            type="button"
            onClick={() => {
              setNewMessageInitialQuery('');
              setShowNewMessageModal(true);
            }}
            className="flex flex-col items-center gap-0.5 text-slate-500 dark:text-slate-400 text-[11px] font-medium"
          >
            <UserSearch className="w-5 h-5" />
            <span>People</span>
          </button>
          <Link to="/notifications" className="relative flex flex-col items-center gap-0.5 text-slate-500 dark:text-slate-400 text-[11px] font-medium">
            <Bell className="w-5 h-5" />
            <span>Alerts</span>
            {unreadNotificationsCount > 0 && (
              <span className="absolute -top-0.5 right-0 w-2 h-2 rounded-full bg-[#1D4ED8]" />
            )}
          </Link>
          <Link to="/settings" className="flex flex-col items-center gap-0.5 text-slate-500 dark:text-slate-400 text-[11px] font-medium">
            <Settings className="w-5 h-5" />
            <span>Settings</span>
          </Link>
        </div>
      </div>

      {/* Column 2: Chat Window or Empty State */}
      <main
        className={`${
          routeConvId ? 'flex' : 'hidden lg:flex'
        } flex-1 min-w-0 h-full`}
      >
        {activeConversation ? (
          <ChatWindow
            conversation={activeConversation}
            currentUser={profile}
            partner={partner}
            profilesMap={profilesMap}
            messages={messages}
            loadingMessages={loadingMessages}
            hasMoreMessages={hasMoreMessages}
            loadingOlder={loadingOlder}
            typingUsers={typingUsers}
            isBlocked={isBlocked}
            showSearchBar={showSearchInChat}
            detailsOpen={detailsOpen}
            onBackMobile={() => navigate('/chat')}
            onToggleDetails={() => setDetailsOpen((o) => !o)}
            onToggleSearchBar={() => setShowSearchInChat((s) => !s)}
            onLoadOlder={handleLoadOlder}
            onStartCall={(callType) => {
              if (!partner) return;
              setOutgoingCallTarget({
                conversationId: activeConversation.id,
                calleeId: partner.uid,
                calleeName: partner.displayName,
                calleeAvatar: partner.avatar,
                participantIds: activeConversation.participants,
                callType,
              });
            }}
            onOpenPollModal={() => setShowCreatePollModal(true)}
            onForwardMessage={(msg) => setForwardingMessage(msg)}
            onOpenLightbox={(url, title, kind) => setLightboxMedia({ url, title, kind })}
            onUnblockPartner={() => {
              if (partner) unblockUser(profile.uid, partner.uid);
            }}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center chat-canvas-bg">
            <div className="w-16 h-16 rounded-2xl bg-[#1D4ED8]/10 dark:bg-[#1D4ED8]/20 text-[#1D4ED8] dark:text-blue-400 flex items-center justify-center mb-5">
              <MessageSquare className="w-8 h-8" />
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white mb-2">
              Select a conversation
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-sm mb-6">
              Pick a thread from the sidebar, share a 24h status note, search for people by name, or spin up a group room.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setNewMessageInitialQuery('');
                  setShowNewMessageModal(true);
                }}
                className="px-5 py-2.5 rounded-xl bg-[#1D4ED8] hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                New Message
              </button>
              <button
                type="button"
                onClick={() => setShowCreateGroupModal(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0E1525] hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                <Users className="w-4 h-4" />
                Create Group
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Column 3: Chat Studio Details */}
      {activeConversation && detailsOpen && (
        <div className="hidden xl:flex h-full shrink-0">
          <ChatDetailsPanel
            conversation={activeConversation}
            currentUser={profile}
            partner={partner}
            profilesMap={profilesMap}
            members={activeMembers}
            messages={messages}
            isBlocked={isBlocked}
            onToggleSearchInChat={() => setShowSearchInChat(true)}
            onOpenLightbox={(url, title, kind) => setLightboxMedia({ url, title, kind })}
            onDeleted={() => navigate('/chat')}
            onClose={() => setDetailsOpen(false)}
          />
        </div>
      )}

      {/* Mobile/Tablet overlay for Details Panel */}
      {activeConversation && detailsOpen && (
        <div
          onClick={() => setDetailsOpen(false)}
          className="xl:hidden fixed inset-0 z-40 flex justify-end bg-slate-950/50 backdrop-blur-xs"
        >
          <div className="w-full max-w-xs h-full" onClick={(e) => e.stopPropagation()}>
            <ChatDetailsPanel
              conversation={activeConversation}
              currentUser={profile}
              partner={partner}
              profilesMap={profilesMap}
              members={activeMembers}
              messages={messages}
              isBlocked={isBlocked}
              onToggleSearchInChat={() => {
                setDetailsOpen(false);
                setShowSearchInChat(true);
              }}
              onOpenLightbox={(url, title, kind) => setLightboxMedia({ url, title, kind })}
              onDeleted={() => navigate('/chat')}
              onClose={() => setDetailsOpen(false)}
            />
          </div>
        </div>
      )}

      {/* Modals */}
      {showNewMessageModal && (
        <UserSearchPanel
          currentUid={profile.uid}
          initialQuery={newMessageInitialQuery}
          onStartChat={handleStartDirectChat}
          onClose={() => setShowNewMessageModal(false)}
        />
      )}

      <CreateGroupModal
        open={showCreateGroupModal}
        currentUid={profile.uid}
        currentDisplayName={profile.displayName}
        onCreated={(convId) => {
          setShowCreateGroupModal(false);
          navigate(`/chat/${convId}`);
        }}
        onClose={() => setShowCreateGroupModal(false)}
      />

      <CreatePollModal
        open={showCreatePollModal}
        onCreatePoll={handleCreatePoll}
        onClose={() => setShowCreatePollModal(false)}
      />

      <StatusNoteModal
        open={showStatusNoteModal}
        currentNote={profile.statusNote || ''}
        onSave={async (note) => {
          await updateStatusNote(profile.uid, note);
          showToast(note ? 'Status note shared for 24h' : 'Status note removed', 'success');
        }}
        onClose={() => setShowStatusNoteModal(false)}
      />

      <ForwardModal
        message={forwardingMessage}
        conversations={conversations}
        profilesMap={profilesMap}
        currentUid={profile.uid}
        onForward={async (targetConv) => {
          if (!forwardingMessage) return;
          await sendMessage({
            conversationId: targetConv.id,
            senderId: profile.uid,
            senderName: profile.displayName,
            participants: targetConv.participants,
            content: forwardingMessage.content,
            type: forwardingMessage.type,
            attachments: forwardingMessage.attachments,
            poll: forwardingMessage.poll,
            forwarded: true,
          });
          showToast('Message forwarded', 'success');
        }}
        onClose={() => setForwardingMessage(null)}
      />

      {/* Lightbox Image & Video Preview */}
      {lightboxMedia && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/90 p-4"
          onClick={() => setLightboxMedia(null)}
        >
          <div
            className="relative max-w-4xl max-h-[90vh] flex flex-col items-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute -top-11 right-0 flex items-center gap-2">
              <a
                href={lightboxMedia.url}
                download={lightboxMedia.title || 'media'}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 rounded-xl bg-slate-800 text-white hover:bg-slate-700"
              >
                <Download className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => setLightboxMedia(null)}
                aria-label="Close preview"
                className="p-2 rounded-xl bg-slate-800 text-white hover:bg-slate-700 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {lightboxMedia.kind === 'video' ? (
              <video
                src={lightboxMedia.url}
                controls
                autoPlay
                className="max-h-[82vh] max-w-full rounded-2xl shadow-2xl bg-black"
              />
            ) : (
              <img
                src={lightboxMedia.url}
                alt={lightboxMedia.title || 'Shared media'}
                referrerPolicy="no-referrer"
                className="max-h-[82vh] max-w-full rounded-2xl object-contain shadow-2xl"
              />
            )}
          </div>
        </div>
      )}

      {/* WebRTC Voice / Video Call Modal */}
      {(outgoingCallTarget || activeIncomingCall) && (
        <CallModal
          key={
            outgoingCallTarget
              ? `out-${outgoingCallTarget.conversationId}-${outgoingCallTarget.callType}`
              : `in-${activeIncomingCall?.id}`
          }
          currentUid={profile.uid}
          currentDisplayName={profile.displayName}
          currentAvatar={profile.avatar}
          incomingCall={activeIncomingCall}
          outgoingTarget={outgoingCallTarget}
          soundEnabled={soundEnabled}
          onCallLog={(convId, summary) => {
            sendCallLogMessage({
              conversationId: convId,
              senderId: profile.uid,
              senderName: profile.displayName,
              summary,
            });
          }}
          onClose={() => {
            if (activeIncomingCall) {
              setDismissedCallId(activeIncomingCall.id);
            }
            setOutgoingCallTarget(null);
          }}
        />
      )}
    </div>
  );
}
