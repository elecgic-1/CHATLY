const STORAGE_PREFIX = 'chatly_drafts_v1_';
const EVENT_NAME = 'chatly-drafts-change';

function getKey(uid: string): string {
  return `${STORAGE_PREFIX}${uid}`;
}

function readMap(uid: string): Record<string, string> {
  if (!uid || typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(getKey(uid));
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const result: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (k && typeof v === 'string' && v.trim().length > 0) {
        result[k] = v;
      }
    }
    return result;
  } catch {
    return {};
  }
}

function writeMap(uid: string, map: Record<string, string>): void {
  if (!uid || typeof window === 'undefined') return;
  try {
    if (Object.keys(map).length === 0) {
      window.localStorage.removeItem(getKey(uid));
    } else {
      window.localStorage.setItem(getKey(uid), JSON.stringify(map));
    }
    window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: { uid } }));
  } catch {
    // ignore storage errors
  }
}

export function getAllChatDrafts(uid: string): Record<string, string> {
  return readMap(uid);
}

export function getChatDraft(uid: string, conversationId: string): string {
  if (!uid || !conversationId) return '';
  return readMap(uid)[conversationId] || '';
}

export function setChatDraft(uid: string, conversationId: string, text: string): void {
  if (!uid || !conversationId) return;
  const map = readMap(uid);
  if (!text || text.trim().length === 0) {
    if (!(conversationId in map)) return;
    delete map[conversationId];
  } else {
    const clipped = text.slice(0, 4000);
    if (map[conversationId] === clipped) return;
    map[conversationId] = clipped;
  }
  writeMap(uid, map);
}

export function clearChatDraft(uid: string, conversationId: string): void {
  setChatDraft(uid, conversationId, '');
}

export function subscribeChatDrafts(uid: string, listener: (drafts: Record<string, string>) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener(readMap(uid));
  window.addEventListener(EVENT_NAME, handler);
  window.addEventListener('storage', handler);
  return () => {
    window.removeEventListener(EVENT_NAME, handler);
    window.removeEventListener('storage', handler);
  };
}
