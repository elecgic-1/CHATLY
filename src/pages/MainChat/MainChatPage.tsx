import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { doc, onSnapshot, type QueryDocumentSnapshot } from 'firebase/firestore';
import { MessageSquare, Users, X, Download } from 'lucide-react';
import { db } from '../../services/firebase/config';
import { useAuth } from '../../contexts/AuthContext';
import { useToast } from '../../contexts/ToastContext';
import { ChatSidebar } from '../../components/chat/ChatSidebar';
import { ChatWindow } from '../../components/chat/ChatWindow';
import { ChatDetailsPanel } from '../../components/chat/ChatDetailsPanel';
import { UserSearchPanel } from '../../components/chat/UserSearchModal';
import { CreateGroupModal } from '../../components/chat/CreateGroupModal';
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
  sendMessage,
  subscribeMessages,
  subscribeTypingStates,
} from '../../services/messages/messageService';
import { getUserPublicProfile, unblockUser } from '../../services/users/userService';
import { triggerDesktopAlert } from '../../services/notifications/notificationService';
import type {
  CallType,
  ChatMessage,
  Conversation,
  ConversationMember,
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
  const { showToast } = useToast();

  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [profilesMap, setProfilesMap] = useState<Record<string, UserPublicProfile>>({});
  const [unreadMap, setUnreadMap] = useState<Record<string, number>>({});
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
  const [forwardingMessage, setForwardingMessage] = useState<ChatMessage | null>(null);
  const [lightboxMedia, setLightboxMedia] = useState<{ url: string; title?: string } | null>(null);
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

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === routeConvId) || null,
    [conversations, routeConvId]
  );

  // Subscribe to user's conversations
  useEffect(() => {
    if (!profile) return;
    return subscribeUserConversations(profile.uid, (nextConvs) => {
      setConversations(nextConvs);
      // Desktop notification on new incoming message preview
      for (const c of nextConvs) {
        const key = `${c.lastMessageAt?.toMillis?.() || 0}:${c.lastMessageSenderId}`;
        if (
          prevLastMsgIdsRef.current[c.id] &&
          prevLastMsgIdsRef.current[c.id] !== key &&
          c.lastMessageSenderId &&
          c.lastMessageSenderId !== profile.uid &&
          privateInfo?.settings?.messageNotifications !== false
        ) {
          triggerDesktopAlert('New CHATLY message', c.lastMessageText || 'You received a message');
        }
        prevLastMsgIdsRef.current[c.id] = key;
      }
    });
  }, [profile?.uid, privateInfo?.settings?.messageNotifications]);

  // Fetch & subscribe participant profiles for active chats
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

  // Subscribe to unread counts for conversations
  useEffect(() => {
    if (!profile || conversations.length === 0) return;
    const unsubs = conversations.slice(0, 30).map((c) =>
      onSnapshot(
        doc(db, 'conversations', c.id, 'members', profile.uid),
        (snap) => {
          if (snap.exists()) {
            const count = Number(snap.data().unreadCount || 0);
            setUnreadMap((prev) => ({ ...prev, [c.id]: count }));
          }
        },
        () => {}
      )
    );
    return () => unsubs.forEach((u) => u());
  }, [conversations.map((c) => c.id).join(','), profile?.uid]);

  // Subscribe to partner live profile for presence updates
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

  const activeIncomingCall =
    incomingCall && incomingCall.id !== dismissedCallId ? incomingCall : null;

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-[#F8FAFC] dark:bg-[#0F172A]">
      {/* Column 1: Sidebar */}
      <div
        className={`${
          routeConvId ? 'hidden lg:flex' : 'flex w-full lg:w-auto'
        } h-full shrink-0`}
      >
        <ChatSidebar
          currentUser={profile}
          conversations={conversations}
          profilesMap={profilesMap}
          unreadMap={unreadMap}
          activeConversationId={routeConvId || null}
          unreadNotificationsCount={unreadNotificationsCount}
          collapsed={sidebarCollapsed}
          onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
          onSelectConversation={(id) => navigate(`/chat/${id}`)}
          onOpenNewMessage={(initialQuery) => {
            setNewMessageInitialQuery(initialQuery || '');
            setShowNewMessageModal(true);
          }}
          onOpenCreateGroup={() => setShowCreateGroupModal(true)}
        />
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
            onForwardMessage={(msg) => setForwardingMessage(msg)}
            onOpenLightbox={(url, title) => setLightboxMedia({ url, title })}
            onUnblockPartner={() => {
              if (partner) unblockUser(profile.uid, partner.uid);
            }}
          />
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <div className="w-16 h-16 rounded-2xl bg-[#2563EB]/10 dark:bg-[#2563EB]/20 text-[#2563EB] dark:text-blue-400 flex items-center justify-center mb-5">
              <MessageSquare className="w-8 h-8" />
            </div>
            <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white mb-2">
              Select a conversation
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-sm mb-6">
              Choose an existing thread from the sidebar, search for people by username, or create a
              group room.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setNewMessageInitialQuery('');
                  setShowNewMessageModal(true);
                }}
                className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                New Message
              </button>
              <button
                type="button"
                onClick={() => setShowCreateGroupModal(true)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-100 text-sm font-semibold transition-colors cursor-pointer"
              >
                <Users className="w-4 h-4" />
                Create Group
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Column 3: Chat Details */}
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
            onOpenLightbox={(url, title) => setLightboxMedia({ url, title })}
            onDeleted={() => navigate('/chat')}
            onClose={() => setDetailsOpen(false)}
          />
        </div>
      )}

      {/* Mobile/Tablet overlay for Details Panel */}
      {activeConversation && detailsOpen && (
        <div className="xl:hidden fixed inset-0 z-40 flex justify-end bg-slate-950/50 backdrop-blur-xs">
          <div className="w-full max-w-xs h-full">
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
              onOpenLightbox={(url, title) => setLightboxMedia({ url, title })}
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
            forwarded: true,
          });
          showToast('Message forwarded', 'success');
        }}
        onClose={() => setForwardingMessage(null)}
      />

      {/* Lightbox Image Preview */}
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
                download={lightboxMedia.title || 'image'}
                target="_blank"
                rel="noopener noreferrer"
                className="p-2 rounded-xl bg-slate-800 text-white hover:bg-slate-700"
              >
                <Download className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => setLightboxMedia(null)}
                className="p-2 rounded-xl bg-slate-800 text-white hover:bg-slate-700"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={lightboxMedia.url}
              alt={lightboxMedia.title || 'Shared media'}
              referrerPolicy="no-referrer"
              className="max-h-[82vh] max-w-full rounded-2xl object-contain shadow-2xl"
            />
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
