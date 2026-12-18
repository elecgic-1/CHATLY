import {
  ref,
  uploadBytesResumable,
  getDownloadURL,
  type UploadTask,
} from 'firebase/storage';
import { auth, storage } from '../firebase/config';
import {
  ALLOWED_AUDIO_TYPES,
  ALLOWED_FILE_TYPES,
  ALLOWED_IMAGE_TYPES,
  ALLOWED_VIDEO_TYPES,
  LIMITS,
  compressImageFile,
} from '../../utils/validation';
import type { MessageAttachment } from '../../types/chatly';

// Fail fast if Firebase Storage bucket is unprovisioned on Spark plan
storage.maxUploadRetryTime = 3000;
storage.maxOperationRetryTime = 3000;

const STORAGE_UNAVAILABLE_KEY = 'chatly_fb_storage_unavailable';
let firebaseStorageUnavailable =
  typeof window !== 'undefined' && sessionStorage.getItem(STORAGE_UNAVAILABLE_KEY) === '1';

function markFirebaseStorageUnavailable() {
  firebaseStorageUnavailable = true;
  if (typeof window !== 'undefined') {
    try {
      sessionStorage.setItem(STORAGE_UNAVAILABLE_KEY, '1');
    } catch {
      // ignore storage quota errors
    }
  }
}

const EXTENSION_MIME_MAP: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  gif: 'image/gif',
  mp4: 'video/mp4',
  webm: 'video/webm',
  mov: 'video/quicktime',
  weba: 'audio/webm',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  mp3: 'audio/mpeg',
  wav: 'audio/wav',
  pdf: 'application/pdf',
  doc: 'application/msword',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  txt: 'text/plain',
  csv: 'text/csv',
  md: 'text/markdown',
  json: 'application/json',
  zip: 'application/zip',
  rar: 'application/vnd.rar',
  '7z': 'application/x-7z-compressed',
};

export function resolveAttachmentMimeType(file: File): string {
  const rawType = (file.type || '').toLowerCase().trim();
  if (rawType === 'application/x-zip-compressed') {
    return 'application/zip';
  }
  if (rawType && ALLOWED_FILE_TYPES.includes(rawType)) {
    return rawType;
  }
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  if (ext && EXTENSION_MIME_MAP[ext]) {
    return EXTENSION_MIME_MAP[ext];
  }
  return rawType;
}

export interface UploadHandle {
  promise: Promise<MessageAttachment>;
  cancel: () => void;
}

export function validateAttachmentFile(file: File): {
  kind: 'image' | 'video' | 'file' | 'audio';
  mimeType: string;
} {
  const mimeType = resolveAttachmentMimeType(file).split(';')[0].trim();
  if (!ALLOWED_FILE_TYPES.includes(mimeType)) {
    throw new Error(
      `Unsupported file type (${file.type || file.name.split('.').pop() || 'unknown'}). Allowed: JPG, PNG, WEBP, GIF, MP4, WEBM, MOV, Audio, PDF, DOC/DOCX, XLS/XLSX, PPT/PPTX, TXT, CSV, MD, JSON, ZIP, RAR, 7Z.`
    );
  }
  if (ALLOWED_IMAGE_TYPES.includes(mimeType)) {
    if (file.size > LIMITS.MAX_IMAGE_BYTES) {
      throw new Error('Images must be 10 MB or smaller.');
    }
    return { kind: 'image', mimeType };
  }
  if (ALLOWED_VIDEO_TYPES.includes(mimeType)) {
    if (file.size > LIMITS.MAX_VIDEO_BYTES) {
      throw new Error('Videos must be 50 MB or smaller.');
    }
    return { kind: 'video', mimeType };
  }
  if (ALLOWED_AUDIO_TYPES.includes(mimeType)) {
    if (file.size > LIMITS.MAX_AUDIO_BYTES) {
      throw new Error('Voice messages must be 15 MB or smaller.');
    }
    return { kind: 'audio', mimeType };
  }
  if (file.size > LIMITS.MAX_FILE_BYTES) {
    throw new Error('Files must be 20 MB or smaller.');
  }
  return { kind: 'file', mimeType };
}

function shouldFallbackToServerUpload(error: unknown): boolean {
  const code = (error as { code?: string })?.code || '';
  if (code === 'storage/canceled') return false;
  if (code.startsWith('storage/')) return true;
  const message = ((error as Error)?.message || '').toLowerCase();
  return (
    message.includes('cors') ||
    message.includes('network') ||
    message.includes('unauthorized') ||
    message.includes('retry') ||
    message.includes('unknown')
  );
}

async function uploadToServerEndpoint(params: {
  file: File;
  mimeType: string;
  folder: 'conversations' | 'avatars' | 'groups';
  conversationId?: string;
  onProgress?: (percent: number) => void;
  registerAbort?: (abortFn: () => void) => void;
}): Promise<{ url: string; storagePath: string; size: number; mimeType: string }> {
  const token = await auth.currentUser?.getIdToken();
  if (!token) {
    throw new Error('Please sign in again before uploading files.');
  }

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', '/api/uploads', true);
    xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    xhr.setRequestHeader('Content-Type', params.mimeType || 'application/octet-stream');
    xhr.setRequestHeader('x-upload-folder', params.folder);
    xhr.setRequestHeader('x-file-name', encodeURIComponent(params.file.name));
    xhr.setRequestHeader('x-file-type', params.mimeType || 'application/octet-stream');
    if (params.conversationId) {
      xhr.setRequestHeader('x-conversation-id', params.conversationId);
    }

    params.registerAbort?.(() => xhr.abort());

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && evt.total > 0) {
        params.onProgress?.(Math.min(99, Math.round((evt.loaded / evt.total) * 100)));
      }
    };

    xhr.onload = () => {
      try {
        const data = JSON.parse(xhr.responseText || '{}');
        if (xhr.status >= 200 && xhr.status < 300 && data.url) {
          params.onProgress?.(100);
          resolve(data);
        } else {
          reject(new Error(data.message || `Upload failed (${xhr.status}).`));
        }
      } catch {
        reject(new Error(`Upload failed (${xhr.status}).`));
      }
    };

    xhr.onerror = () => reject(new Error('Network error while uploading file.'));
    xhr.onabort = () => reject(new Error('Upload cancelled.'));
    xhr.send(params.file);
  });
}

export function uploadChatAttachment(params: {
  conversationId: string;
  senderUid: string;
  file: File;
  durationSec?: number;
  onProgress?: (percent: number) => void;
}): UploadHandle {
  const { kind, mimeType } = validateAttachmentFile(params.file);
  let activeTask: UploadTask | null = null;
  let abortServerUpload: (() => void) | null = null;
  let cancelled = false;

  const promise = (async (): Promise<MessageAttachment> => {
    const preparedFile = kind === 'image' ? await compressImageFile(params.file) : params.file;
    const effectiveMime = preparedFile.type || mimeType;
    if (cancelled) {
      throw new Error('Upload cancelled.');
    }

    const safeName = preparedFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `conversations/${params.conversationId}/${params.senderUid}/${Date.now()}_${safeName}`;

    if (!firebaseStorageUnavailable) {
      try {
        const storageRef = ref(storage, storagePath);
        const result = await new Promise<MessageAttachment>((resolve, reject) => {
          activeTask = uploadBytesResumable(storageRef, preparedFile, {
            contentType: effectiveMime,
          });

          activeTask.on(
            'state_changed',
            (snapshot) => {
              const pct = Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100);
              params.onProgress?.(pct);
            },
            (error) => {
              reject(error);
            },
            async () => {
              try {
                const url = await getDownloadURL(activeTask!.snapshot.ref);
                resolve({
                  url,
                  name: params.file.name,
                  size: preparedFile.size,
                  mimeType: effectiveMime,
                  storagePath,
                  kind,
                  ...(typeof params.durationSec === 'number' ? { durationSec: params.durationSec } : {}),
                });
              } catch (err) {
                reject(err);
              }
            }
          );
        });
        return result;
      } catch (err) {
        if (cancelled || (err as Error)?.message === 'Upload cancelled.') {
          throw err;
        }
        if (!shouldFallbackToServerUpload(err)) {
          throw err;
        }
        markFirebaseStorageUnavailable();
      }
    }

    const uploaded = await uploadToServerEndpoint({
      file: preparedFile,
      mimeType: effectiveMime,
      folder: 'conversations',
      conversationId: params.conversationId,
      onProgress: params.onProgress,
      registerAbort: (fn) => {
        abortServerUpload = fn;
      },
    });

    return {
      url: uploaded.url,
      name: params.file.name,
      size: uploaded.size,
      mimeType: uploaded.mimeType || effectiveMime,
      storagePath: uploaded.storagePath,
      kind,
      ...(typeof params.durationSec === 'number' ? { durationSec: params.durationSec } : {}),
    };
  })();

  return {
    promise,
    cancel: () => {
      cancelled = true;
      activeTask?.cancel();
      abortServerUpload?.();
    },
  };
}

export async function uploadUserAvatar(
  uid: string,
  file: File,
  maxDimension = 512
): Promise<string> {
  const mimeType = resolveAttachmentMimeType(file);
  if (!ALLOWED_IMAGE_TYPES.includes(mimeType)) {
    throw new Error('Avatar must be JPG, PNG, WEBP, or GIF.');
  }
  if (file.size > LIMITS.MAX_IMAGE_BYTES) {
    throw new Error('Avatar image must be 10 MB or smaller.');
  }
  const compressed = await compressImageFile(file, maxDimension, 0.88);
  const effectiveMime = compressed.type || mimeType;

  if (!firebaseStorageUnavailable) {
    try {
      const storageRef = ref(storage, `avatars/${uid}/avatar_${Date.now()}.webp`);
      const task = uploadBytesResumable(storageRef, compressed, { contentType: effectiveMime });
      await task;
      return getDownloadURL(task.snapshot.ref);
    } catch (err) {
      if (!shouldFallbackToServerUpload(err)) {
        throw err;
      }
      markFirebaseStorageUnavailable();
    }
  }

  const uploaded = await uploadToServerEndpoint({
    file: compressed,
    mimeType: effectiveMime,
    folder: 'avatars',
  });
  return uploaded.url;
}

export async function uploadGroupAvatar(
  conversationId: string,
  file: File,
  maxDimension = 512
): Promise<string> {
  const mimeType = resolveAttachmentMimeType(file);
  if (!ALLOWED_IMAGE_TYPES.includes(mimeType)) {
    throw new Error('Group photo must be JPG, PNG, WEBP, or GIF.');
  }
  if (file.size > LIMITS.MAX_IMAGE_BYTES) {
    throw new Error('Group photo must be 10 MB or smaller.');
  }
  const compressed = await compressImageFile(file, maxDimension, 0.88);
  const effectiveMime = compressed.type || mimeType;

  if (!firebaseStorageUnavailable) {
    try {
      const storageRef = ref(storage, `groups/${conversationId}/group_${Date.now()}.webp`);
      const task = uploadBytesResumable(storageRef, compressed, { contentType: effectiveMime });
      await task;
      return getDownloadURL(task.snapshot.ref);
    } catch (err) {
      if (!shouldFallbackToServerUpload(err)) {
        throw err;
      }
      markFirebaseStorageUnavailable();
    }
  }

  const uploaded = await uploadToServerEndpoint({
    file: compressed,
    mimeType: effectiveMime,
    folder: 'groups',
    conversationId,
  });
  return uploaded.url;
}
