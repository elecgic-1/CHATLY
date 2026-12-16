/**
 * CHATLY Firestore Security Rules Test Suite (Dirty Dozen Adversarial Verification)
 * Run with Firebase Emulator Suite (`firebase emulators:exec --only firestore "npx tsx firestore.rules.test.ts"`).
 */
export interface DirtyDozenScenario {
  id: number;
  name: string;
  targetPath: string;
  operation: 'create' | 'update' | 'get' | 'list' | 'delete';
  expected: 'PERMISSION_DENIED';
  description: string;
}

export const DIRTY_DOZEN_TESTS: DirtyDozenScenario[] = [
  {
    id: 1,
    name: 'Shadow Field Injection on Profile',
    targetPath: 'users/alice',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects unknown fields like emailVerified or isAdmin in users/{uid} via keys().hasOnly().',
  },
  {
    id: 2,
    name: 'PII Leak on Private Info',
    targetPath: 'users/alice/private/info',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects non-owner bob from reading users/alice/private/info.',
  },
  {
    id: 3,
    name: 'UID Spoofing on Message',
    targetPath: 'conversations/conv1/messages/msg1',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects message creation where senderId != request.auth.uid.',
  },
  {
    id: 4,
    name: 'Non-Participant Conversation Access',
    targetPath: 'conversations/conv1/messages/msg1',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects users not in conversation.participants from listing or sending messages.',
  },
  {
    id: 5,
    name: 'Group Privilege Escalation',
    targetPath: 'conversations/group1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects non-admin member attempting to modify adminIds or groupName.',
  },
  {
    id: 6,
    name: 'Username Hijack',
    targetPath: 'usernames/alice',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects overwriting an existing username reservation.',
  },
  {
    id: 7,
    name: 'Oversized Document ID Poisoning',
    targetPath: 'conversations/' + 'x'.repeat(200),
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects document IDs longer than 128 chars or containing illegal characters.',
  },
  {
    id: 8,
    name: 'Oversized Message Content',
    targetPath: 'conversations/conv1/messages/msg2',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects message strings exceeding 4000 characters.',
  },
  {
    id: 9,
    name: 'Timestamp Forgery',
    targetPath: 'conversations/conv1/messages/msg3',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects client-backdated createdAt != request.time.',
  },
  {
    id: 10,
    name: 'Unauthorized Message Edit',
    targetPath: 'conversations/conv1/messages/msg1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects non-sender editing message content or setting unsent: true.',
  },
  {
    id: 11,
    name: 'Terminal Call State Bypass',
    targetPath: 'calls/call1',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects mutating a call document once status is ended/rejected/missed.',
  },
  {
    id: 12,
    name: 'Notification Scraping',
    targetPath: 'notifications',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
    description: 'Rejects listing notifications where resource.data.userId != request.auth.uid.',
  },
];
