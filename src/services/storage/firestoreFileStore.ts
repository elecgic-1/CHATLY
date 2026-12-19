import { useEffect, useState } from 'react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db } from '../firebase/config';

export const FS_FILE_PREFIX = 'fsfile://';
const CHUNK_BINARY_BYTES = 480_000; // ~640KB base64, safely under Firestore 1MB doc limit
export const MAX_FIRESTORE_FILE_BYTES = 12 * 1024 * 1024; // 12 MB (up to 26 chunks)

const resolvedUrlCache = new Map<string, string>();
const inFlightCache = new Map<string, Promise<string | null>>();

export function isFirestoreFileUrl(url?: string | null): boolean {
  return Boolean(url && url.startsWith(FS_FILE_PREFIX));
}

export function getFirestoreFileId(url: string): string {
  return url.slice(FS_FILE_PREFIX.length).trim();
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) {
    binary += String.fromCharCode(...bytes.subarray(i, i + step));
  }
  return btoa(binary);
}

function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function uploadFileToFirestore(params: {
  file: File;
  ownerUid: string;
  folder: 'avatars' | 'groups' | 'conversations';
  conversationId?: string;
  mimeType: string;
  onProgress?: (percent: number) => void;
  isCancelled?: () => boolean;
}): Promise<{ url: string; storagePath: string; size: number; mimeType: string }> {
  const { file, ownerUid, folder, conversationId, mimeType, onProgress, isCancelled } = params;

  if (file.size <= 0) {
    throw new Error('File is empty.');
  }
  if (file.size > MAX_FIRESTORE_FILE_BYTES) {
    throw new Error(
      `Persistent storage limit is ${Math.round(MAX_FIRESTORE_FILE_BYTES / (1024 * 1024))} MB per file. Please choose a smaller file.`
    );
  }

  const fileId = `f_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`;
  const buffer = await file.arrayBuffer();
  if (isCancelled?.()) {
    throw new Error('Upload cancelled.');
  }

  const bytes = new Uint8Array(buffer);
  const chunkCount = Math.max(1, Math.ceil(bytes.length / CHUNK_BINARY_BYTES));
  const safeName = (file.name || 'file').slice(0, 140);
  const cleanMime = (mimeType || 'application/octet-stream').split(';')[0].trim().slice(0, 120);

  const metaPayload: Record<string, unknown> = {
    id: fileId,
    ownerUid,
    folder,
    name: safeName,
    mimeType: cleanMime,
    size: bytes.length,
    chunkCount,
    createdAt: serverTimestamp(),
  };
  if (conversationId) {
    metaPayload.conversationId = conversationId;
  }

  await setDoc(doc(db, 'uploadedFiles', fileId), metaPayload);
  onProgress?.(Math.max(5, Math.round(10 / (chunkCount + 1))));

  for (let i = 0; i < chunkCount; i += 1) {
    if (isCancelled?.()) {
      throw new Error('Upload cancelled.');
    }
    const start = i * CHUNK_BINARY_BYTES;
    const end = Math.min(bytes.length, start + CHUNK_BINARY_BYTES);
    const chunkBase64 = uint8ToBase64(bytes.subarray(start, end));

    await setDoc(doc(db, 'uploadedFiles', fileId, 'chunks', String(i)), {
      index: i,
      ownerUid,
      data: chunkBase64,
    });

    onProgress?.(Math.min(99, Math.round(((i + 1) / chunkCount) * 95) + 4));
  }

  // Warm the local cache immediately so sender sees the image/avatar with zero flicker
  const localBlob = new Blob([bytes], { type: cleanMime });
  const localUrl = URL.createObjectURL(localBlob);
  const refUrl = `${FS_FILE_PREFIX}${fileId}`;
  resolvedUrlCache.set(refUrl, localUrl);

  onProgress?.(100);
  return {
    url: refUrl,
    storagePath: `firestore:${fileId}`,
    size: bytes.length,
    mimeType: cleanMime,
  };
}

export async function resolveStoredMediaUrl(url?: string | null): Promise<string | null> {
  if (!url) return null;
  if (!isFirestoreFileUrl(url)) return url;

  const cached = resolvedUrlCache.get(url);
  if (cached) return cached;

  const existingPromise = inFlightCache.get(url);
  if (existingPromise) return existingPromise;

  const promise = (async () => {
    try {
      const fileId = getFirestoreFileId(url);
      if (!fileId) return null;

      const metaSnap = await getDoc(doc(db, 'uploadedFiles', fileId));
      if (!metaSnap.exists()) return null;

      const meta = metaSnap.data() as { mimeType?: string; chunkCount?: number };
      const chunksSnap = await getDocs(collection(db, 'uploadedFiles', fileId, 'chunks'));
      if (chunksSnap.empty) return null;

      const ordered = chunksSnap.docs
        .map((d) => d.data() as { index: number; data: string })
        .sort((a, b) => a.index - b.index);

      const byteArrays = ordered.map((c) => base64ToUint8(c.data));
      const totalLen = byteArrays.reduce((sum, arr) => sum + arr.length, 0);
      const merged = new Uint8Array(totalLen);
      let offset = 0;
      for (const arr of byteArrays) {
        merged.set(arr, offset);
        offset += arr.length;
      }

      const blob = new Blob([merged], { type: meta.mimeType || 'application/octet-stream' });
      const blobUrl = URL.createObjectURL(blob);
      resolvedUrlCache.set(url, blobUrl);
      return blobUrl;
    } catch {
      return null;
    } finally {
      inFlightCache.delete(url);
    }
  })();

  inFlightCache.set(url, promise);
  return promise;
}

export function useStoredMediaUrl(url?: string | null): {
  resolvedUrl: string | null;
  loading: boolean;
  missing: boolean;
} {
  const isFs = isFirestoreFileUrl(url);
  const immediate = !url ? null : isFs ? resolvedUrlCache.get(url) || null : url;

  const [resolvedUrl, setResolvedUrl] = useState<string | null>(immediate);
  const [loading, setLoading] = useState<boolean>(Boolean(isFs && !immediate));
  const [missing, setMissing] = useState<boolean>(false);

  useEffect(() => {
    if (!url) {
      setResolvedUrl(null);
      setLoading(false);
      setMissing(false);
      return;
    }

    if (!isFirestoreFileUrl(url)) {
      setResolvedUrl(url);
      setLoading(false);
      setMissing(false);
      return;
    }

    const cached = resolvedUrlCache.get(url);
    if (cached) {
      setResolvedUrl(cached);
      setLoading(false);
      setMissing(false);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setMissing(false);

    resolveStoredMediaUrl(url).then((next) => {
      if (cancelled) return;
      setResolvedUrl(next);
      setLoading(false);
      setMissing(!next);
    });

    return () => {
      cancelled = true;
    };
  }, [url]);

  return { resolvedUrl, loading, missing };
}

export async function downloadStoredFile(url: string, fileName: string): Promise<boolean> {
  const resolved = await resolveStoredMediaUrl(url);
  if (!resolved) return false;
  const link = document.createElement('a');
  link.href = resolved;
  link.download = fileName || 'download';
  link.rel = 'noopener noreferrer';
  if (!isFirestoreFileUrl(url)) {
    link.target = '_blank';
  }
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  return true;
}
