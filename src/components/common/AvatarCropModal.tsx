import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCw,
  RotateCcw,
  Check,
  ImagePlus,
  Loader2,
  Move,
} from 'lucide-react';
import { useLanguage } from '../../contexts/LanguageContext';

export type AvatarOutputSize = 256 | 512 | 1024;

interface AvatarCropModalProps {
  file: File | null;
  title?: string;
  onCancel: () => void;
  onConfirm: (croppedFile: File, outputSize: AvatarOutputSize) => Promise<void> | void;
  onPickAnother?: () => void;
}

const VIEW_SIZE = 272;

const SIZE_OPTIONS: Array<{ value: AvatarOutputSize; label: string; hint: string }> = [
  { value: 256, label: 'Small', hint: '256 × 256' },
  { value: 512, label: 'Medium', hint: '512 × 512' },
  { value: 1024, label: 'Large', hint: '1024 × 1024' },
];

export function AvatarCropModal({
  file,
  title,
  onCancel,
  onConfirm,
  onPickAnother,
}: AvatarCropModalProps) {
  const { t } = useLanguage();
  const resolvedTitle = title || t('details.cropAvatar');
  const [imageUrl, setImageUrl] = useState<string>('');
  const [naturalSize, setNaturalSize] = useState<{ width: number; height: number } | null>(null);
  const [decodeError, setDecodeError] = useState('');

  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [outputSize, setOutputSize] = useState<AvatarOutputSize>(512);
  const [dragging, setDragging] = useState(false);
  const [saving, setSaving] = useState(false);

  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragStartRef = useRef<{
    pointerX: number;
    pointerY: number;
    startX: number;
    startY: number;
  } | null>(null);

  useEffect(() => {
    if (!file) {
      setImageUrl('');
      setNaturalSize(null);
      setDecodeError('');
      return;
    }

    const url = URL.createObjectURL(file);
    setImageUrl(url);
    setNaturalSize(null);
    setDecodeError('');
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });

    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  useEffect(() => {
    if (!file) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onCancel();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [file, saving, onCancel]);

  const getBounds = useCallback(
    (nextZoom: number, nextRotation: number) => {
      if (!naturalSize) return { baseScale: 1, maxX: 0, maxY: 0 };
      const isQuarterTurn = Math.abs(nextRotation) % 180 === 90;
      const rotW = isQuarterTurn ? naturalSize.height : naturalSize.width;
      const rotH = isQuarterTurn ? naturalSize.width : naturalSize.height;
      const baseScale = Math.max(VIEW_SIZE / rotW, VIEW_SIZE / rotH);
      const dispW = rotW * baseScale * nextZoom;
      const dispH = rotH * baseScale * nextZoom;
      return {
        baseScale,
        maxX: Math.max(0, (dispW - VIEW_SIZE) / 2),
        maxY: Math.max(0, (dispH - VIEW_SIZE) / 2),
      };
    },
    [naturalSize]
  );

  const clampOffset = useCallback(
    (rawX: number, rawY: number, nextZoom: number, nextRotation: number) => {
      const { maxX, maxY } = getBounds(nextZoom, nextRotation);
      return {
        x: Math.max(-maxX, Math.min(maxX, rawX)),
        y: Math.max(-maxY, Math.min(maxY, rawY)),
      };
    },
    [getBounds]
  );

  if (!file) return null;

  const { baseScale } = getBounds(zoom, rotation);

  const handleZoomChange = (nextZoomRaw: number) => {
    const nextZoom = Math.max(1, Math.min(3, Number(nextZoomRaw.toFixed(2))));
    setZoom(nextZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, nextZoom, rotation));
  };

  const handleRotate = () => {
    const nextRot = (rotation + 90) % 360;
    setRotation(nextRot);
    setOffset((prev) => clampOffset(prev.x, prev.y, zoom, nextRot));
  };

  const handleReset = () => {
    setZoom(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!naturalSize || saving) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragging(true);
    dragStartRef.current = {
      pointerX: e.clientX,
      pointerY: e.clientY,
      startX: offset.x,
      startY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging || !dragStartRef.current) return;
    const dx = e.clientX - dragStartRef.current.pointerX;
    const dy = e.clientY - dragStartRef.current.pointerY;
    setOffset(
      clampOffset(dragStartRef.current.startX + dx, dragStartRef.current.startY + dy, zoom, rotation)
    );
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragging) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer capture already released
    }
    setDragging(false);
    dragStartRef.current = null;
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!naturalSize || saving) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    handleZoomChange(zoom + delta);
  };

  const handleApplyCrop = async () => {
    if (!imgRef.current || !naturalSize || saving) return;
    setSaving(true);
    try {
      const canvas = document.createElement('canvas');
      canvas.width = outputSize;
      canvas.height = outputSize;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error(t('crop.canvasUnavailable'));

      const outRatio = outputSize / VIEW_SIZE;
      const totalScale = baseScale * zoom * outRatio;

      ctx.clearRect(0, 0, outputSize, outputSize);
      ctx.save();
      ctx.translate(outputSize / 2 + offset.x * outRatio, outputSize / 2 + offset.y * outRatio);
      ctx.rotate((rotation * Math.PI) / 180);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        imgRef.current,
        (-naturalSize.width * totalScale) / 2,
        (-naturalSize.height * totalScale) / 2,
        naturalSize.width * totalScale,
        naturalSize.height * totalScale
      );
      ctx.restore();

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((b) => resolve(b), 'image/webp', 0.9);
      });
      const fallbackBlob =
        blob ||
        (await new Promise<Blob | null>((resolve) => {
          canvas.toBlob((b) => resolve(b), 'image/png');
        }));

      if (!fallbackBlob) {
        throw new Error(t('crop.exportFailed'));
      }

      const ext = fallbackBlob.type === 'image/png' ? 'png' : 'webp';
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'avatar';
      const croppedFile = new File([fallbackBlob], `${baseName}_${outputSize}.${ext}`, {
        type: fallbackBlob.type || 'image/webp',
      });

      await onConfirm(croppedFile, outputSize);
    } catch (err) {
      setDecodeError((err as Error).message || t('crop.processFailed'));
    } finally {
      setSaving(false);
    }
  };

  const displayW = naturalSize ? naturalSize.width * baseScale * zoom : VIEW_SIZE;
  const displayH = naturalSize ? naturalSize.height * baseScale * zoom : VIEW_SIZE;

  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-[#0C0C0B]/70 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label={resolvedTitle}
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-2xl border border-[#E4E4E0] dark:border-[#282825] bg-white dark:bg-[#181816] shadow-2xl animate-chatly-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E4E4E0] dark:border-[#282825] flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-semibold text-[#141413] dark:text-[#F5F4F0]">
              {resolvedTitle}
            </h2>
            <p className="text-xs text-[#6E6E68] dark:text-[#9A9A92]">
              {t('details.cropSubtitle')}
            </p>
          </div>
          <button
            type="button"
            disabled={saving}
            onClick={onCancel}
            aria-label={t('crop.close')}
            className="p-1.5 rounded-lg text-[#6E6E68] hover:text-[#141413] dark:text-[#9A9A92] dark:hover:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer disabled:opacity-50 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Crop Viewport */}
        <div className="p-5 space-y-5">
          {decodeError ? (
            <div className="rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/30 p-4 text-center text-sm text-rose-700 dark:text-rose-300">
              {decodeError}
            </div>
          ) : (
            <div className="flex flex-col items-center">
              <div
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerCancel={handlePointerUp}
                onWheel={handleWheel}
                className={`relative overflow-hidden rounded-2xl bg-[#0C0C0B] border border-[#E4E4E0] dark:border-[#2C2C28] select-none touch-none flex items-center justify-center ${
                  dragging ? 'cursor-grabbing' : 'cursor-grab'
                }`}
                style={{ width: VIEW_SIZE, height: VIEW_SIZE }}
              >
                {imageUrl && (
                  <img
                    ref={imgRef}
                    src={imageUrl}
                    alt="Avatar crop preview"
                    draggable={false}
                    onLoad={(e) => {
                      const img = e.currentTarget;
                      setNaturalSize({ width: img.naturalWidth, height: img.naturalHeight });
                    }}
                    onError={() =>
                      setDecodeError(t('crop.decodeFailed'))
                    }
                    className="pointer-events-none select-none max-w-none"
                    style={{
                      width: displayW,
                      height: displayH,
                      transform: `translate(${offset.x}px, ${offset.y}px) rotate(${rotation}deg)`,
                      opacity: naturalSize ? 1 : 0,
                    }}
                  />
                )}

                {!naturalSize && !decodeError && (
                  <div className="absolute inset-0 flex items-center justify-center text-slate-400">
                    <Loader2 className="w-6 h-6 animate-spin" />
                  </div>
                )}

                {/* Circular Mask + Rule-of-thirds overlay */}
                <div
                  className="pointer-events-none absolute inset-0 rounded-full border-2 border-[#F5F4F0]/90"
                  style={{
                    boxShadow: '0 0 0 999px rgba(12, 12, 11, 0.68)',
                  }}
                />
                {dragging && (
                  <div className="pointer-events-none absolute inset-0 opacity-35">
                    <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white" />
                    <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white" />
                    <div className="absolute top-1/3 left-0 right-0 h-px bg-white" />
                    <div className="absolute top-2/3 left-0 right-0 h-px bg-white" />
                  </div>
                )}
              </div>

              <div className="mt-2.5 flex items-center gap-2 text-[11px] text-[#6E6E68] dark:text-[#9A9A92]">
                <Move className="w-3.5 h-3.5" />
                <span>{t('details.cropHint')}</span>
              </div>
            </div>
          )}

          {/* Crop Zoom & Rotate Controls */}
          <div className="space-y-3">
            <div className="flex items-center justify-between text-xs font-medium text-[#141413] dark:text-[#F5F4F0]">
              <span>{t('details.cropZoom')}</span>
              <span className="font-mono tabular-nums text-[#6E6E68] dark:text-[#9A9A92]">
                {zoom.toFixed(2)}×
              </span>
            </div>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                disabled={saving || zoom <= 1}
                onClick={() => handleZoomChange(zoom - 0.15)}
                aria-label={t('crop.zoomOut')}
                className="p-2 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] hover:text-[#141413] dark:hover:text-[#F5F4F0] disabled:opacity-40 cursor-pointer transition-colors"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <input
                type="range"
                min={1}
                max={3}
                step={0.05}
                value={zoom}
                disabled={saving || !naturalSize}
                onChange={(e) => handleZoomChange(parseFloat(e.target.value))}
                aria-label={t('crop.zoomLevel')}
                className="flex-1 accent-[#2563EB] cursor-pointer"
              />
              <button
                type="button"
                disabled={saving || zoom >= 3}
                onClick={() => handleZoomChange(zoom + 0.15)}
                aria-label={t('crop.zoomIn')}
                className="p-2 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] hover:text-[#141413] dark:hover:text-[#F5F4F0] disabled:opacity-40 cursor-pointer transition-colors"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={saving || !naturalSize}
                onClick={handleRotate}
                title={t('details.rotate')}
                aria-label={t('details.rotate')}
                className="p-2 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] hover:text-[#141413] dark:hover:text-[#F5F4F0] disabled:opacity-40 cursor-pointer transition-colors"
              >
                <RotateCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={saving || !naturalSize}
                onClick={handleReset}
                title={t('details.resetCrop')}
                aria-label={t('details.resetCrop')}
                className="p-2 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] hover:text-[#141413] dark:hover:text-[#F5F4F0] disabled:opacity-40 cursor-pointer transition-colors"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Output Avatar Size Selector */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs font-medium text-[#141413] dark:text-[#F5F4F0]">
              <span>{t('details.outputSize')}</span>
              <span className="font-mono text-[11px] text-[#6E6E68] dark:text-[#9A9A92] tabular-nums">
                {outputSize} × {outputSize} px
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {SIZE_OPTIONS.map((opt) => {
                const selected = outputSize === opt.value;
                const sizeLabel =
                  opt.value === 256
                    ? t('details.sizeSmall')
                    : opt.value === 512
                      ? t('details.sizeMedium')
                      : t('details.sizeLarge');
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={saving}
                    onClick={() => setOutputSize(opt.value)}
                    className={`rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer ${
                      selected
                        ? 'border-[#2563EB] dark:border-[#60A5FA] bg-[#2563EB]/[0.08] text-[#2563EB] dark:text-[#60A5FA]'
                        : 'border-[#E4E4E0] dark:border-[#2C2C28] text-[#141413] dark:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#232320]'
                    }`}
                  >
                    <p className="text-xs font-semibold">{sizeLabel}</p>
                    <p className="font-mono text-[11px] opacity-80 tabular-nums">{opt.hint}</p>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Footer Actions */}
        <div className="px-5 py-3.5 border-t border-[#E4E4E0] dark:border-[#282825] bg-[#F7F7F5] dark:bg-[#0C0C0B]/80 flex items-center justify-between gap-2">
          {onPickAnother ? (
            <button
              type="button"
              disabled={saving}
              onClick={onPickAnother}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-white dark:bg-[#181816] text-xs font-semibold text-[#141413] dark:text-[#F5F4F0] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
            >
              <ImagePlus className="w-3.5 h-3.5" />
              {t('details.changeOtherPhoto')}
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={saving}
              onClick={onCancel}
              className="px-3.5 py-2 rounded-xl border border-[#E4E4E0] dark:border-[#2C2C28] bg-white dark:bg-[#181816] text-xs font-semibold text-[#6E6E68] dark:text-[#9A9A92] hover:bg-[#EFEFEC] dark:hover:bg-[#232320] hover:text-[#141413] dark:hover:text-[#F5F4F0] cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0 transition-colors"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              disabled={saving || !naturalSize || Boolean(decodeError)}
              onClick={handleApplyCrop}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {saving ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  {t('common.saving')}
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  {t('details.saveAvatar')}
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
