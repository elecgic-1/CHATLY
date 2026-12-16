# CHATLY Firestore Security Specification (Phase 0)

## 1. Data Invariants
1. **Identity Isolation**: `users/{uid}` never stores PII (`email`, `phone`, password hashes); PII and user settings live strictly in `users/{uid}/private/info`, readable and writable only by `uid`.
2. **Ownership & Auth**: Every user-authored record (`messages`, `notifications`, `calls`, `blockedUsers`, `sessions`) must bind `senderId` / `callerId` / `uid` strictly to `request.auth.uid`.
3. **Username Uniqueness**: `usernames/{usernameLowercase}` binds a handle to a single `uid` and cannot be reassigned or deleted by another user.
4. **Conversation Membership Gate**: Only users listed in `conversations/{conversationId}.participants` (or `members/{uid}`) can read the conversation, read/send messages, or update typing indicators.
5. **Group Admin Gate**: Only UIDs in `conversations/{conversationId}.adminIds` can rename the group, change group avatar, or add/remove other members.
6. **Message Integrity**: Only the original `senderId` can edit or unsend a message; recipients can only append their UID to `readBy`, `deliveredTo`, `deletedFor`, or toggle their UID in `reactions`.
7. **Server Timestamps & Bounded Payloads**: `createdAt` / `updatedAt` are validated against `request.time`; all IDs match `^[a-zA-Z0-9_-]+$`, strings have explicit `.size()` bounds, and arrays have `.size() <= MAX`.
8. **Zero Blanket Reads / List Queries**: `allow list` rules explicitly constrain `resource.data` against `request.auth.uid` (no open `allow list: if isSignedIn()` except bounded public profile lookup without PII).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Profile**: Write `{ uid, username: "alice", emailVerified: true, isAdmin: true }` to `users/{uid}` -> **Rejected** (`keys().hasOnly(...)`).
2. **PII Leak Attempt**: Non-owner `bob` reads `users/alice/private/info` -> **Rejected** (`isOwner(uid)`).
3. **UID Spoofing on Message**: `bob` creates a message in `conversations/{id}/messages/{msgId}` with `senderId: "alice"` -> **Rejected** (`incoming().senderId == request.auth.uid`).
4. **Non-Participant Read/Write**: `eve` (not in `participants`) reads or writes `conversations/{id}/messages/{msgId}` -> **Rejected** (parent `get()` participant check).
5. **Privilege Escalation in Group**: Non-admin member updates `conversations/{id}` `adminIds` or `groupName` -> **Rejected** (`request.auth.uid in existing().adminIds`).
6. **Username Hijack**: `bob` overwrites `usernames/alice` with `{ uid: "bob" }` -> **Rejected** (`allow update: if false` / owner check).
7. **Resource Poisoning (Oversized ID)**: Create document with 500-char doc ID containing `$` or `/` -> **Rejected** (`isValidId()`).
8. **Oversized Message Content**: Send a 50KB message string -> **Rejected** (`content.size() <= 4000`).
9. **Timestamp Forgery**: Create message with backdated `createdAt` (`2020-01-01`) -> **Rejected** (`incoming().createdAt == request.time`).
10. **Other-User Message Edit/Unsend**: `bob` updates `content` or `unsent: true` on `alice`'s message -> **Rejected** (`existing().senderId == request.auth.uid`).
11. **Terminal Call State Bypass**: Caller updates a `calls/{callId}` doc whose `status` is already `'ended'` back to `'ringing'` -> **Rejected** (terminal status lock).
12. **Notification Scraping**: `bob` lists `notifications` where `userId == "alice"` -> **Rejected** (`resource.data.userId == request.auth.uid`).
