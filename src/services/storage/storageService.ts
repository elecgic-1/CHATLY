import {
  ref,
  uploadBytesResumable,
  getDownloadURL,
  type UploadTask,
} from 'firebase/storage';
import { storage } from '../firebase/config';
import {
  ALLOWED_FILE_TYPES,
  ALLOWED_IMAGE_TYPES,
  ALLOWED_VIDEO_TYPES,
  LIMITS,
  compressImageFile,
} from '../../utils/validation';
import type { MessageAttachment } from '../../types/chatly';

export interface UploadHandle {
  promise: Promise<MessageAttachment>;
  cancel: () => void;
}

export function validateAttachmentFile(file: File): { kind: 'image' | 'video' | 'file' } {
  if (!ALLOWED_FILE_TYPES.includes(file.type)) {
    throw new Error(`Unsupported file type (${file.type || 'unknown'}). Allowed: JPG, PNG, WEBP, GIF, MP4, WEBM, PDF, DOCX, XLSX, TXT, ZIP.`);
  }
  if (ALLOWED_IMAGE_TYPES.includes(file.type)) {
    if (file.size > LIMITS.MAX_IMAGE_BYTES) {
      throw new Error('Images must be 10 MB or smaller.');
    }
    return { kind: 'image' };
  }
  if (ALLOWED_VIDEO_TYPES.includes(file.type)) {
    if (file.size > LIMITS.MAX_VIDEO_BYTES) {
      throw new Error('Videos must be 50 MB or smaller.');
    }
    return { kind: 'video' };
  }
  if (file.size > LIMITS.MAX_FILE_BYTES) {
    throw new Error('Files must be 20 MB or smaller.');
  }
  return { kind: 'file' };
}

export function uploadChatAttachment(params: {
  conversationId: string;
  senderUid: string;
  file: File;
  onProgress?: (percent: number) => void;
}): UploadHandle {
  const { kind } = validateAttachmentFile(params.file);
  let activeTask: UploadTask | null = null;
  let cancelled = false;

  const promise = (async (): Promise<MessageAttachment> => {
    const preparedFile = kind === 'image' ? await compressImageFile(params.file) : params.file;
    if (cancelled) {
      throw new Error('Upload cancelled.');
    }

    const safeName = preparedFile.name.replace(/[^a-zA-Z0-9._-]/g, '_');
    const storagePath = `conversations/${params.conversationId}/${params.senderUid}/${Date.now()}_${safeName}`;
    const storageRef = ref(storage, storagePath);

    return new Promise<MessageAttachment>((resolve, reject) => {
      activeTask = uploadBytesResumable(storageRef, preparedFile, {
        contentType: preparedFile.type,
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
              mimeType: preparedFile.type,
              storagePath,
              kind,
            });
          } catch (err) {
            reject(err);
          }
        }
      );
    });
  })();

  return {
    promise,
    cancel: () => {
      cancelled = true;
      activeTask?.cancel();
    },
  };
}

export async function uploadUserAvatar(uid: string, file: File): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error('Avatar must be JPG, PNG, WEBP, or GIF.');
  }
  if (file.size > LIMITS.MAX_IMAGE_BYTES) {
    throw new Error('Avatar image must be 10 MB or smaller.');
  }
  const compressed = await compressImageFile(file, 512, 0.85);
  const storageRef = ref(storage, `avatars/${uid}/avatar_${Date.now()}.webp`);
  const task = uploadBytesResumable(storageRef, compressed, { contentType: compressed.type });
  await task;
  return getDownloadURL(task.snapshot.ref);
}

export async function uploadGroupAvatar(conversationId: string, file: File): Promise<string> {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    throw new Error('Group photo must be JPG, PNG, WEBP, or GIF.');
  }
  if (file.size > LIMITS.MAX_IMAGE_BYTES) {
    throw new Error('Group photo must be 10 MB or smaller.');
  }
  const compressed = await compressImageFile(file, 512, 0.85);
  const storageRef = ref(storage, `groups/${conversationId}/group_${Date.now()}.webp`);
  const task = uploadBytesResumable(storageRef, compressed, { contentType: compressed.type });
  await task;
  return getDownloadURL(task.snapshot.ref);
}
