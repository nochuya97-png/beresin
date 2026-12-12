import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  CheckCircle2,
  CircleDashed,
  Download,
  Grid,
  LayoutGrid,
  Scissors,
  Trash2,
  Upload,
} from 'lucide-react';
import { ImageOutputFormat } from '../types';
import { createId, formatBytes } from '../utils/format';

const SAMPLE_IMAGE_URL = '/src/assets/images/sample_studio_photo_1795887848370.jpg';
const MAX_COLLAGE_SLOTS = 9;

type GridMode = 'collage' | 'splitter';

type CollageTemplateId =
  | '2-cols'
  | '2-rows'
  | '3-cols'
  | '1-plus-2'
  | '2x2'
  | '3x2'
  | '3x3';

type CanvasRatioId = '1:1' | '4:5' | '16:9' | '9:16' | '3:4';
type PhotoFitMode = 'cover' | 'contain';

interface SlotBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

interface CollageTemplate {
  id: CollageTemplateId;
  label: string;
  slots: SlotBox[];
}

const COLLAGE_TEMPLATES: CollageTemplate[] = [
  {
    id: '2-cols',
    label: '2 Samping',
    slots: [
      { x: 0, y: 0, w: 0.5, h: 1 },
      { x: 0.5, y: 0, w: 0.5, h: 1 },
    ],
  },
  {
    id: '2-rows',
    label: '2 Susun',
    slots: [
      { x: 0, y: 0, w: 1, h: 0.5 },
      { x: 0, y: 0.5, w: 1, h: 0.5 },
    ],
  },
  {
    id: '3-cols',
    label: '3 Kolom',
    slots: [
      { x: 0, y: 0, w: 1 / 3, h: 1 },
      { x: 1 / 3, y: 0, w: 1 / 3, h: 1 },
      { x: 2 / 3, y: 0, w: 1 / 3, h: 1 },
    ],
  },
  {
    id: '1-plus-2',
    label: '1 + 2',
    slots: [
      { x: 0, y: 0, w: 0.58, h: 1 },
      { x: 0.58, y: 0, w: 0.42, h: 0.5 },
      { x: 0.58, y: 0.5, w: 0.42, h: 0.5 },
    ],
  },
  {
    id: '2x2',
    label: 'Grid 2×2',
    slots: [
      { x: 0, y: 0, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0, w: 0.5, h: 0.5 },
      { x: 0, y: 0.5, w: 0.5, h: 0.5 },
      { x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
    ],
  },
  {
    id: '3x2',
    label: 'Grid 3×2',
    slots: Array.from({ length: 6 }, (_, i) => ({
      x: (i % 3) / 3,
      y: Math.floor(i / 3) * 0.5,
      w: 1 / 3,
      h: 0.5,
    })),
  },
  {
    id: '3x3',
    label: 'Grid 3×3',
    slots: Array.from({ length: 9 }, (_, i) => ({
      x: (i % 3) / 3,
      y: Math.floor(i / 3) / 3,
      w: 1 / 3,
      h: 1 / 3,
    })),
  },
];

const CANVAS_RATIOS: { id: CanvasRatioId; label: string; width: number; height: number }[] = [
  { id: '1:1', label: '1:1 Persegi (1200×1200)', width: 1200, height: 1200 },
  { id: '4:5', label: '4:5 Feed IG (1200×1500)', width: 1200, height: 1500 },
  { id: '3:4', label: '3:4 Potret (1200×1600)', width: 1200, height: 1600 },
  { id: '16:9', label: '16:9 Slide (1600×900)', width: 1600, height: 900 },
  { id: '9:16', label: '9:16 Story/Reels (1080×1920)', width: 1080, height: 1920 },
];

const BG_PRESETS = [
  { color: '#ffffff', label: 'Putih' },
  { color: '#0f172a', label: 'Gelap' },
  { color: '#f1f5f9', label: 'Abu Lembut' },
  { color: '#faf6f0', label: 'Krem' },
];

interface GridSlotImage {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
  imgEl: HTMLImageElement;
}

interface SplitTileItem {
  index: number;
  dataUrl: string;
  blob: Blob;
}

interface PhotoGridPanelProps {
  isActive?: boolean;
  onDownloadReady?: (action: { label: string; onClick: () => void } | null) => void;
}

function getExt(mime: ImageOutputFormat): string {
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/png') return 'png';
  return 'jpg';
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  const radius = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Gagal membaca data gambar.'));
      }
    };
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });
}

function loadImgElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const el = new Image();
    if (/^https?:\/\//i.test(src)) {
      el.crossOrigin = 'anonymous';
    }
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Format gambar tidak didukung oleh browser.'));
    el.src = src;
  });
}

async function decodeFileToSlot(file: Blob, name: string): Promise<GridSlotImage> {
  const dataUrl = await fileToDataUrl(file);
  const imgEl = await loadImgElement(dataUrl);
  return {
    id: createId('gslot'),
    name,
    dataUrl,
    width: imgEl.naturalWidth || 0,
    height: imgEl.naturalHeight || 0,
    imgEl,
  };
}

function drawCollageOntoCanvas(
  canvas: HTMLCanvasElement,
  options: {
    width: number;
    height: number;
    template: CollageTemplate;
    slots: (GridSlotImage | null)[];
    gapPx: number;
    paddingPx: number;
    radiusPx: number;
    bgColor: string;
    fitMode: PhotoFitMode;
    scaleRatio?: number;
  }
) {
  const {
    width,
    height,
    template,
    slots,
    gapPx,
    paddingPx,
    radiusPx,
    bgColor,
    fitMode,
    scaleRatio = 1,
  } = options;

  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, width, height);

  const scaledPadding = Math.round(paddingPx * scaleRatio);
  const scaledGap = Math.round(gapPx * scaleRatio);
  const scaledRadius = Math.round(radiusPx * scaleRatio);

  const innerW = Math.max(80, width - scaledPadding * 2);
  const innerH = Math.max(80, height - scaledPadding * 2);

  template.slots.forEach((slot, idx) => {
    const halfGap = scaledGap / 2;
    const leftEdge = slot.x <= 0.001 ? 0 : halfGap;
    const rightEdge = slot.x + slot.w >= 0.999 ? 0 : halfGap;
    const topEdge = slot.y <= 0.001 ? 0 : halfGap;
    const bottomEdge = slot.y + slot.h >= 0.999 ? 0 : halfGap;

    const dx = Math.round(scaledPadding + slot.x * innerW + leftEdge);
    const dy = Math.round(scaledPadding + slot.y * innerH + topEdge);
    const dw = Math.max(16, Math.round(slot.w * innerW - leftEdge - rightEdge));
    const dh = Math.max(16, Math.round(slot.h * innerH - topEdge - bottomEdge));

    const item = slots[idx];
    const imgEl = item?.imgEl;

    ctx.save();
    drawRoundedRectPath(ctx, dx, dy, dw, dh, scaledRadius);
    ctx.clip();

    if (imgEl && imgEl.naturalWidth > 0 && imgEl.naturalHeight > 0) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';

      const imgRatio = imgEl.naturalWidth / imgEl.naturalHeight;
      const boxRatio = dw / dh;

      if (fitMode === 'contain') {
        ctx.fillStyle = bgColor === '#0f172a' ? '#1e293b' : '#f1f5f9';
        ctx.fillRect(dx, dy, dw, dh);
        let drawW = dw;
        let drawH = dh;
        if (imgRatio > boxRatio) {
          drawW = dw;
          drawH = dw / imgRatio;
        } else {
          drawH = dh;
          drawW = dh * imgRatio;
        }
        const ox = dx + (dw - drawW) / 2;
        const oy = dy + (dh - drawH) / 2;
        ctx.drawImage(imgEl, 0, 0, imgEl.naturalWidth, imgEl.naturalHeight, ox, oy, drawW, drawH);
      } else {
        let sx = 0;
        let sy = 0;
        let sw = imgEl.naturalWidth;
        let sh = imgEl.naturalHeight;

        if (imgRatio > boxRatio) {
          sw = Math.round(imgEl.naturalHeight * boxRatio);
          sx = Math.round((imgEl.naturalWidth - sw) / 2);
        } else {
          sh = Math.round(imgEl.naturalWidth / boxRatio);
          sy = Math.round((imgEl.naturalHeight - sh) / 2);
        }
        ctx.drawImage(imgEl, sx, sy, sw, sh, dx, dy, dw, dh);
      }
    } else {
      ctx.fillStyle = bgColor === '#0f172a' ? '#1e293b' : '#e2e8f0';
      ctx.fillRect(dx, dy, dw, dh);
      ctx.fillStyle = bgColor === '#0f172a' ? '#94a3b8' : '#64748b';
      ctx.font = `600 ${Math.max(16, Math.round(28 * scaleRatio))}px "Plus Jakarta Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(`Foto ${idx + 1}`, dx + dw / 2, dy + dh / 2);
    }

    ctx.restore();
  });
}

export const PhotoGridPanel: React.FC<PhotoGridPanelProps> = ({
  isActive = true,
  onDownloadReady,
}) => {
  const [gridMode, setGridMode] = useState<GridMode>('collage');

  // --- Mode A: Kolase Grid State (Always preserves up to 9 slots across template switches) ---
  const [templateId, setTemplateId] = useState<CollageTemplateId>('2x2');
  const [ratioId, setRatioId] = useState<CanvasRatioId>('1:1');
  const [exportScale, setExportScale] = useState<1 | 1.5>(1);
  const [fitMode, setFitMode] = useState<PhotoFitMode>('cover');
  const [gapPx, setGapPx] = useState<number>(16);
  const [paddingPx, setPaddingPx] = useState<number>(20);
  const [radiusPx, setRadiusPx] = useState<number>(14);
  const [bgColor, setBgColor] = useState<string>('#ffffff');
  const [outputFormat, setOutputFormat] = useState<ImageOutputFormat>('image/jpeg');
  const [slotPool, setSlotPool] = useState<(GridSlotImage | null)[]>(() =>
    Array.from({ length: MAX_COLLAGE_SLOTS }, () => null)
  );
  const [collageEstimatedBytes, setCollageEstimatedBytes] = useState<number | null>(null);
  const [isExportingCollage, setIsExportingCollage] = useState(false);
  const [gridError, setGridError] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const multiUploadRef = useRef<HTMLInputElement | null>(null);
  const singleSlotInputRef = useRef<HTMLInputElement | null>(null);
  const targetSlotIndexRef = useRef<number>(0);

  // --- Mode B: Potong Grid IG State ---
  const [splitPhoto, setSplitPhoto] = useState<GridSlotImage | null>(null);
  const [splitCols, setSplitCols] = useState<2 | 3>(3);
  const [splitRows, setSplitRows] = useState<1 | 2 | 3>(3);
  const [splitTiles, setSplitTiles] = useState<SplitTileItem[]>([]);
  const [isSplitting, setIsSplitting] = useState(false);
  const splitInputRef = useRef<HTMLInputElement | null>(null);

  const activeTemplate = useMemo(
    () => COLLAGE_TEMPLATES.find((t) => t.id === templateId) || COLLAGE_TEMPLATES[4],
    [templateId]
  );

  const activeRatio = useMemo(
    () => CANVAS_RATIOS.find((r) => r.id === ratioId) || CANVAS_RATIOS[0],
    [ratioId]
  );

  const visibleSlots = useMemo(
    () => slotPool.slice(0, activeTemplate.slots.length),
    [slotPool, activeTemplate.slots.length]
  );

  const filledSlotCount = useMemo(
    () => visibleSlots.filter(Boolean).length,
    [visibleSlots]
  );

  const totalUploadedCount = useMemo(
    () => slotPool.filter(Boolean).length,
    [slotPool]
  );

  const exportWidth = Math.round(activeRatio.width * exportScale);
  const exportHeight = Math.round(activeRatio.height * exportScale);

  // Draw live preview directly onto visible <canvas> synchronously (zero URL revocation races)
  useEffect(() => {
    if (gridMode !== 'collage') return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;

    const previewScale = 0.65;
    const prevW = Math.round(activeRatio.width * previewScale);
    const prevH = Math.round(activeRatio.height * previewScale);

    drawCollageOntoCanvas(canvas, {
      width: prevW,
      height: prevH,
      template: activeTemplate,
      slots: visibleSlots,
      gapPx,
      paddingPx,
      radiusPx,
      bgColor,
      fitMode,
      scaleRatio: previewScale,
    });
  }, [
    gridMode,
    activeTemplate,
    activeRatio,
    visibleSlots,
    gapPx,
    paddingPx,
    radiusPx,
    bgColor,
    fitMode,
  ]);

  // Estimate exported file size asynchronously without affecting live preview canvas
  useEffect(() => {
    if (gridMode !== 'collage' || filledSlotCount === 0) {
      setCollageEstimatedBytes(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const offscreen = document.createElement('canvas');
        drawCollageOntoCanvas(offscreen, {
          width: exportWidth,
          height: exportHeight,
          template: activeTemplate,
          slots: visibleSlots,
          gapPx,
          paddingPx,
          radiusPx,
          bgColor,
          fitMode,
          scaleRatio: exportScale,
        });
        const blob = await new Promise<Blob | null>((resolve) =>
          offscreen.toBlob(resolve, outputFormat, outputFormat === 'image/png' ? undefined : 0.92)
        );
        if (!cancelled && blob) {
          setCollageEstimatedBytes(blob.size);
        }
      } catch {
        // Ignore silent size estimate errors
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    gridMode,
    filledSlotCount,
    activeTemplate,
    visibleSlots,
    exportWidth,
    exportHeight,
    exportScale,
    gapPx,
    paddingPx,
    radiusPx,
    bgColor,
    fitMode,
    outputFormat,
  ]);

  // Render Splitter tiles whenever splitPhoto / splitCols / splitRows change
  useEffect(() => {
    if (gridMode !== 'splitter' || !splitPhoto) {
      setSplitTiles([]);
      return;
    }
    let cancelled = false;

    const buildSlices = async () => {
      setIsSplitting(true);
      setGridError(null);
      try {
        const imgEl = splitPhoto.imgEl;
        if (!imgEl || imgEl.naturalWidth === 0) {
          throw new Error('Gambar sumber tidak valid.');
        }

        const targetRatio = splitCols / splitRows;
        const imgRatio = imgEl.naturalWidth / imgEl.naturalHeight;
        let sx = 0;
        let sy = 0;
        let sw = imgEl.naturalWidth;
        let sh = imgEl.naturalHeight;
        if (imgRatio > targetRatio) {
          sw = Math.round(imgEl.naturalHeight * targetRatio);
          sx = Math.round((imgEl.naturalWidth - sw) / 2);
        } else {
          sh = Math.round(imgEl.naturalWidth / targetRatio);
          sy = Math.round((imgEl.naturalHeight - sh) / 2);
        }

        const tileSize = Math.max(400, Math.min(1080, Math.round(sw / splitCols)));
        const nextTiles: SplitTileItem[] = [];

        const cellSrcW = sw / splitCols;
        const cellSrcH = sh / splitRows;

        for (let r = 0; r < splitRows; r++) {
          for (let c = 0; c < splitCols; c++) {
            const tileCanvas = document.createElement('canvas');
            tileCanvas.width = tileSize;
            tileCanvas.height = tileSize;
            const tCtx = tileCanvas.getContext('2d');
            if (!tCtx) continue;
            tCtx.imageSmoothingEnabled = true;
            tCtx.imageSmoothingQuality = 'high';
            tCtx.drawImage(
              imgEl,
              sx + c * cellSrcW,
              sy + r * cellSrcH,
              cellSrcW,
              cellSrcH,
              0,
              0,
              tileSize,
              tileSize
            );
            const dataUrl = tileCanvas.toDataURL(
              outputFormat,
              outputFormat === 'image/png' ? undefined : 0.94
            );
            const blob = await new Promise<Blob | null>((res) =>
              tileCanvas.toBlob(res, outputFormat, outputFormat === 'image/png' ? undefined : 0.94)
            );
            if (!blob) continue;
            nextTiles.push({
              index: r * splitCols + c + 1,
              dataUrl,
              blob,
            });
          }
        }

        if (!cancelled) {
          setSplitTiles(nextTiles);
        }
      } catch (err) {
        if (!cancelled) {
          setGridError(err instanceof Error ? err.message : 'Gagal memotong grid foto.');
        }
      } finally {
        if (!cancelled) setIsSplitting(false);
      }
    };

    buildSlices();
    return () => {
      cancelled = true;
    };
  }, [gridMode, splitPhoto, splitCols, splitRows, outputFormat]);

  const handleMultiUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setGridError(null);
    const loaded: GridSlotImage[] = [];
    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      try {
        const decoded = await decodeFileToSlot(file, file.name);
        loaded.push(decoded);
      } catch {
        setGridError(`File "${file.name}" gagal dibaca. Gunakan format JPG, PNG, atau WebP.`);
      }
    }
    if (loaded.length === 0) return;

    const activeCount = activeTemplate.slots.length;
    setSlotPool((prev) => {
      const copy = [...prev];
      let cursor = 0;
      // Fill empty active slots first
      for (let i = 0; i < activeCount && cursor < loaded.length; i++) {
        if (!copy[i]) {
          copy[i] = loaded[cursor++];
        }
      }
      // Then fill remaining slots up to MAX_COLLAGE_SLOTS or replace from 0
      for (let i = 0; i < MAX_COLLAGE_SLOTS && cursor < loaded.length; i++) {
        if (!copy[i]) {
          copy[i] = loaded[cursor++];
        }
      }
      for (let i = 0; i < activeCount && cursor < loaded.length; i++) {
        copy[i] = loaded[cursor++];
      }
      return copy;
    });
  };

  const handleReplaceSingleSlot = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    const file = files[0];
    if (!file.type.startsWith('image/')) {
      setGridError('Pilih file gambar JPG, PNG, atau WebP.');
      return;
    }
    setGridError(null);
    try {
      const decoded = await decodeFileToSlot(file, file.name);
      const idx = targetSlotIndexRef.current;
      setSlotPool((prev) => prev.map((item, i) => (i === idx ? decoded : item)));
    } catch {
      setGridError(`Gambar "${file.name}" tidak dapat dimuat.`);
    }
  };

  const swapSlots = (idxA: number, idxB: number) => {
    setSlotPool((prev) => {
      if (idxB < 0 || idxB >= activeTemplate.slots.length) return prev;
      const copy = [...prev];
      const temp = copy[idxA];
      copy[idxA] = copy[idxB];
      copy[idxB] = temp;
      return copy;
    });
  };

  const handleLoadSampleIntoCollage = async () => {
    setGridError(null);
    try {
      const resp = await fetch(SAMPLE_IMAGE_URL);
      const blob = await resp.blob();
      const decoded = await decodeFileToSlot(blob, 'foto-contoh.jpg');
      setSlotPool((prev) =>
        prev.map((existing, idx) =>
          idx < activeTemplate.slots.length && !existing
            ? { ...decoded, id: createId(`gs_${idx}`), name: `foto-contoh-${idx + 1}.jpg` }
            : existing
        )
      );
    } catch {
      setGridError('Gagal memuat foto contoh.');
    }
  };

  const handleSelectSplitFile = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    const file = files[0];
    if (!file.type.startsWith('image/')) {
      setGridError('Pilih file gambar JPG, PNG, atau WebP.');
      return;
    }
    setGridError(null);
    try {
      const decoded = await decodeFileToSlot(file, file.name);
      setSplitPhoto(decoded);
    } catch {
      setGridError(`Gambar "${file.name}" tidak dapat dibaca.`);
    }
  };

  const handleLoadSampleSplit = async () => {
    setGridError(null);
    try {
      const resp = await fetch(SAMPLE_IMAGE_URL);
      const blob = await resp.blob();
      const decoded = await decodeFileToSlot(blob, 'foto-kafe-jakarta.jpg');
      setSplitPhoto(decoded);
    } catch {
      setGridError('Gagal memuat foto contoh.');
    }
  };

  const handleDownloadCollage = useCallback(async () => {
    if (filledSlotCount === 0) return;
    setIsExportingCollage(true);
    try {
      const outCanvas = document.createElement('canvas');
      drawCollageOntoCanvas(outCanvas, {
        width: exportWidth,
        height: exportHeight,
        template: activeTemplate,
        slots: visibleSlots,
        gapPx,
        paddingPx,
        radiusPx,
        bgColor,
        fitMode,
        scaleRatio: exportScale,
      });
      const blob = await new Promise<Blob | null>((resolve) =>
        outCanvas.toBlob(resolve, outputFormat, outputFormat === 'image/png' ? undefined : 0.93)
      );
      if (blob) {
        triggerDownload(blob, `kolase-grid-beresin.${getExt(outputFormat)}`);
      }
    } finally {
      setIsExportingCollage(false);
    }
  }, [
    filledSlotCount,
    exportWidth,
    exportHeight,
    activeTemplate,
    visibleSlots,
    gapPx,
    paddingPx,
    radiusPx,
    bgColor,
    fitMode,
    exportScale,
    outputFormat,
  ]);

  const handleDownloadAllSlices = useCallback(() => {
    const ext = getExt(outputFormat);
    splitTiles.forEach((tile) => {
      triggerDownload(tile.blob, `grid-ig-petak-${tile.index}.${ext}`);
    });
  }, [outputFormat, splitTiles]);

  useEffect(() => {
    if (!onDownloadReady || !isActive) return;
    if (gridMode === 'collage' && filledSlotCount > 0) {
      onDownloadReady({
        label: 'Unduh Kolase Grid',
        onClick: handleDownloadCollage,
      });
    } else if (gridMode === 'splitter' && splitTiles.length > 0) {
      onDownloadReady({
        label: `Unduh ${splitTiles.length} Petak Grid`,
        onClick: handleDownloadAllSlices,
      });
    } else {
      onDownloadReady(null);
    }
    return () => onDownloadReady(null);
  }, [
    isActive,
    gridMode,
    filledSlotCount,
    splitTiles.length,
    handleDownloadCollage,
    handleDownloadAllSlices,
    onDownloadReady,
  ]);

  return (
    <div className="space-y-5">
      {/* Sub-mode Toggle: Kolase Grid vs Potong Grid IG */}
      <div className="card-elevated flex flex-wrap items-center justify-between gap-4 px-5 py-4">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700 shrink-0">
            {gridMode === 'collage' ? (
              <LayoutGrid className="h-4 w-4" />
            ) : (
              <Scissors className="h-4 w-4" />
            )}
          </div>
          <div>
            <h2 className="text-sm font-semibold text-slate-900">
              {gridMode === 'collage'
                ? 'Kolase Grid Foto (Gabung Banyak Foto)'
                : 'Potong Grid Feed Instagram (Pecah 1 Foto Jadi Petak)'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {gridMode === 'collage'
                ? 'Foto tetap tersimpan saat kamu berganti tata letak, rasio, jarak, atau warna bingkai.'
                : 'Potong 1 foto menjadi beberapa petak 1:1 siap unggah berurutan di profil Instagram.'}
            </p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setGridMode('collage')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              gridMode === 'collage'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>Kolase Banyak Foto</span>
          </button>
          <button
            type="button"
            onClick={() => setGridMode('splitter')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
              gridMode === 'splitter'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Scissors className="h-3.5 w-3.5" />
            <span>Potong Grid IG</span>
          </button>
        </div>
      </div>

      {gridError && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700">
          {gridError}
        </p>
      )}

      {/* ================= MODE A: KOLASE GRID ================= */}
      {gridMode === 'collage' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
          <input
            ref={multiUploadRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              handleMultiUpload(e.target.files);
              e.target.value = '';
            }}
          />
          <input
            ref={singleSlotInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              handleReplaceSingleSlot(e.target.files);
              e.target.value = '';
            }}
          />

          {/* Left: Live Collage Canvas Preview */}
          <section className="card-elevated overflow-hidden xl:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-slate-900">
                    Pratinjau Kolase ({activeTemplate.label})
                  </p>
                  <span
                    className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                      filledSlotCount === activeTemplate.slots.length
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                        : 'bg-blue-50 text-blue-700 border border-blue-200/70'
                    }`}
                  >
                    {filledSlotCount === activeTemplate.slots.length ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <CircleDashed className="h-3 w-3" />
                    )}
                    <span>
                      {filledSlotCount}/{activeTemplate.slots.length} Slot Terisi
                    </span>
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                  {exportWidth}×{exportHeight} px
                  {collageEstimatedBytes !== null && ` · ~${formatBytes(collageEstimatedBytes)}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => multiUploadRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Unggah Sekaligus</span>
                </button>
                {filledSlotCount < activeTemplate.slots.length && (
                  <button
                    type="button"
                    onClick={handleLoadSampleIntoCollage}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    Isi Contoh
                  </button>
                )}
                <button
                  type="button"
                  disabled={filledSlotCount === 0 || isExportingCollage}
                  onClick={handleDownloadCollage}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{isExportingCollage ? 'Menyiapkan...' : 'Unduh Kolase'}</span>
                </button>
              </div>
            </div>

            {/* Studio Mat Canvas Stage */}
            <div className="studio-mat flex min-h-[390px] items-center justify-center p-6">
              <canvas
                ref={previewCanvasRef}
                aria-label="Pratinjau langsung kolase grid foto"
                className="max-h-[470px] max-w-full h-auto w-auto rounded-md shadow-lg"
              />
            </div>

            {/* Slot Manager Strip */}
            <div className="border-t border-slate-100 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-slate-600">
                  Isi & Urutan Slot Foto ({totalUploadedCount} foto tersimpan)
                </p>
                {totalUploadedCount > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSlotPool(Array.from({ length: MAX_COLLAGE_SLOTS }, () => null))
                    }
                    className="text-xs font-medium text-slate-500 hover:text-red-600"
                  >
                    Kosongkan Semua
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {visibleSlots.map((slot, idx) => (
                  <div
                    key={idx}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {slot ? (
                        <img
                          src={slot.dataUrl}
                          alt={slot.name}
                          referrerPolicy="no-referrer"
                          className="h-9 w-9 rounded object-cover shrink-0 border border-slate-200"
                        />
                      ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded bg-slate-200 text-xs font-semibold text-slate-600 shrink-0">
                          {idx + 1}
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-xs font-medium text-slate-800">
                          {slot ? slot.name : `Slot Foto ${idx + 1} (Kosong)`}
                        </p>
                        {slot && (
                          <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {slot.width}×{slot.height} px
                          </p>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          targetSlotIndexRef.current = idx;
                          singleSlotInputRef.current?.click();
                        }}
                        className="rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        {slot ? 'Ganti' : 'Pilih'}
                      </button>
                      {idx < visibleSlots.length - 1 && (
                        <button
                          type="button"
                          onClick={() => swapSlots(idx, idx + 1)}
                          title={`Tukar slot ${idx + 1} dan ${idx + 2}`}
                          aria-label={`Tukar slot ${idx + 1} dengan slot ${idx + 2}`}
                          className="rounded p-1 text-slate-500 hover:bg-slate-200"
                        >
                          <ArrowLeftRight className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {slot && (
                        <button
                          type="button"
                          onClick={() =>
                            setSlotPool((prev) => prev.map((x, i) => (i === idx ? null : x)))
                          }
                          aria-label={`Kosongkan slot ${idx + 1}`}
                          className="rounded p-1 text-slate-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>

          {/* Right: Grid Layout & Style Controls */}
          <aside className="card-elevated p-6 space-y-5 xl:col-span-5">
            <div className="space-y-3">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-50 font-mono text-xs font-bold text-blue-700">
                  1
                </span>
                <h3 className="text-sm font-semibold text-slate-900">Pilih Tata Letak Grid</h3>
              </div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
                {COLLAGE_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => setTemplateId(tpl.id)}
                    className={`flex flex-col items-center gap-1.5 rounded-lg border p-2.5 transition-colors ${
                      templateId === tpl.id
                        ? 'border-blue-700 bg-blue-50/70 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <svg viewBox="0 0 36 36" className="h-7 w-7">
                      {tpl.slots.map((s, idx) => (
                        <rect
                          key={idx}
                          x={s.x * 34 + 1.5}
                          y={s.y * 34 + 1.5}
                          width={Math.max(2, s.w * 34 - 2)}
                          height={Math.max(2, s.h * 34 - 2)}
                          rx={1.5}
                          className={
                            templateId === tpl.id ? 'fill-blue-600/85' : 'fill-slate-300'
                          }
                        />
                      ))}
                    </svg>
                    <span className="text-[11px] font-medium whitespace-nowrap">{tpl.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-4 border-t border-slate-100 space-y-4">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-50 font-mono text-xs font-bold text-blue-700">
                  2
                </span>
                <h3 className="text-sm font-semibold text-slate-900">Rasio, Ukuran & Bingkai</h3>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Rasio Kanvas
                  </label>
                  <select
                    value={ratioId}
                    onChange={(e) => setRatioId(e.target.value as CanvasRatioId)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    {CANVAS_RATIOS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Resolusi Output
                  </label>
                  <select
                    value={exportScale}
                    onChange={(e) => setExportScale(Number(e.target.value) as 1 | 1.5)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value={1}>Standar (Cepat · 1×)</option>
                    <option value={1.5}>Tajam HD (1.5×)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Penyesuaian Foto di Dalam Kotak
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setFitMode('cover')}
                    className={`rounded-lg border py-1.5 text-xs font-medium transition-colors ${
                      fitMode === 'cover'
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Penuh Rapi (Cover)
                  </button>
                  <button
                    type="button"
                    onClick={() => setFitMode('contain')}
                    className={`rounded-lg border py-1.5 text-xs font-medium transition-colors ${
                      fitMode === 'contain'
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Foto Utuh (Contain)
                  </button>
                </div>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-slate-600">Jarak Antar Foto (Spasi)</span>
                  <span className="font-mono font-semibold tabular-nums">{gapPx} px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={48}
                  step={2}
                  value={gapPx}
                  onChange={(e) => setGapPx(Number(e.target.value))}
                  className="w-full accent-blue-700"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-slate-600">Margin Bingkai Luar</span>
                  <span className="font-mono font-semibold tabular-nums">{paddingPx} px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={64}
                  step={2}
                  value={paddingPx}
                  onChange={(e) => setPaddingPx(Number(e.target.value))}
                  className="w-full accent-blue-700"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-medium text-slate-600">Kelengkungan Sudut (Radius)</span>
                  <span className="font-mono font-semibold tabular-nums">{radiusPx} px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={44}
                  step={2}
                  value={radiusPx}
                  onChange={(e) => setRadiusPx(Number(e.target.value))}
                  className="w-full accent-blue-700"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Warna Latar / Bingkai
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {BG_PRESETS.map((bg) => (
                    <button
                      key={bg.color}
                      type="button"
                      onClick={() => setBgColor(bg.color)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                        bgColor === bg.color
                          ? 'border-blue-700 bg-blue-50 text-blue-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <span
                        className="h-3.5 w-3.5 rounded-sm border border-slate-300"
                        style={{ backgroundColor: bg.color }}
                      />
                      <span>{bg.label}</span>
                    </button>
                  ))}
                  <input
                    type="color"
                    value={bgColor}
                    onChange={(e) => setBgColor(e.target.value)}
                    aria-label="Pilih warna latar kustom"
                    className="h-8 w-9 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Format Unduhan
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { value: 'image/jpeg', label: 'JPG' },
                      { value: 'image/png', label: 'PNG' },
                      { value: 'image/webp', label: 'WebP' },
                    ] as { value: ImageOutputFormat; label: string }[]
                  ).map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      onClick={() => setOutputFormat(f.value)}
                      className={`rounded-lg border py-1.5 text-xs font-medium ${
                        outputFormat === f.value
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ================= MODE B: POTONG GRID IG ================= */}
      {gridMode === 'splitter' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
          <input
            ref={splitInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              handleSelectSplitFile(e.target.files);
              e.target.value = '';
            }}
          />

          <section className="card-elevated overflow-hidden xl:col-span-7">
            {!splitPhoto ? (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleSelectSplitFile(e.dataTransfer.files);
                }}
                className="studio-dots px-6 py-16 text-center"
              >
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 shadow-xs">
                  <Grid className="h-6 w-6" />
                </div>
                <h3 className="mt-4 text-base font-semibold text-slate-900">
                  Potong 1 Foto Menjadi Grid Feed Instagram
                </h3>
                <p className="mt-1.5 text-sm text-slate-500 max-w-md mx-auto">
                  Cocok untuk membuat tampilan banner 3×1, 3×2, atau 3×3 di profil Instagram dengan potongan kotak 1:1 yang presisi.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => splitInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                  >
                    <Upload className="h-4 w-4" />
                    <span>Pilih Foto</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadSampleSplit}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    Coba Pakai Foto Contoh
                  </button>
                </div>
              </div>
            ) : (
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-3.5">
                  <div>
                    <p className="text-sm font-medium text-slate-900">{splitPhoto.name}</p>
                    <p className="font-mono text-xs text-slate-500 tabular-nums">
                      Dipotong jadi {splitCols}×{splitRows} ({splitTiles.length} petak 1:1)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => splitInputRef.current?.click()}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      Ganti Foto
                    </button>
                    <button
                      type="button"
                      disabled={splitTiles.length === 0 || isSplitting}
                      onClick={handleDownloadAllSlices}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Unduh Semua ({splitTiles.length})</span>
                    </button>
                  </div>
                </div>

                {/* Sliced Tiles Preview Grid */}
                <div className="studio-mat p-6">
                  <div
                    className="mx-auto grid gap-1.5 max-w-lg"
                    style={{
                      gridTemplateColumns: `repeat(${splitCols}, minmax(0, 1fr))`,
                    }}
                  >
                    {splitTiles.map((tile) => (
                      <div
                        key={tile.index}
                        className="group relative aspect-square overflow-hidden rounded bg-white shadow-sm"
                      >
                        <img
                          src={tile.dataUrl}
                          alt={`Petak ${tile.index}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            triggerDownload(
                              tile.blob,
                              `grid-ig-petak-${tile.index}.${getExt(outputFormat)}`
                            )
                          }
                          title={`Unduh petak ${tile.index}`}
                          className="absolute bottom-1.5 right-1.5 inline-flex items-center gap-1 rounded bg-slate-900/85 px-2 py-1 text-[11px] font-medium text-white hover:bg-slate-900"
                        >
                          <span>#{tile.index}</span>
                          <Download className="h-3 w-3" />
                        </button>
                      </div>
                    ))}
                  </div>
                  <p className="mt-4 text-center text-xs text-slate-300">
                    Tips unggah IG: posting berurutan terbalik dari petak #{splitTiles.length} ke #1 agar gambar tersusun pas di profil.
                  </p>
                </div>
              </div>
            )}
          </section>

          <aside className="card-elevated p-6 space-y-5 xl:col-span-5">
            <div className="flex items-center gap-2.5">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                <Grid className="h-3.5 w-3.5" />
              </div>
              <h3 className="text-sm font-semibold text-slate-900">Pengaturan Potong Grid IG</h3>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {[
                { cols: 3 as const, rows: 1 as const, label: '3×1 (3 Petak Banner)' },
                { cols: 3 as const, rows: 2 as const, label: '3×2 (6 Petak)' },
                { cols: 3 as const, rows: 3 as const, label: '3×3 (9 Petak Penuh)' },
                { cols: 2 as const, rows: 2 as const, label: '2×2 (4 Petak)' },
              ].map((opt) => {
                const active = splitCols === opt.cols && splitRows === opt.rows;
                return (
                  <button
                    key={opt.label}
                    type="button"
                    onClick={() => {
                      setSplitCols(opt.cols);
                      setSplitRows(opt.rows);
                    }}
                    className={`rounded-lg border px-3 py-2.5 text-xs font-medium text-left transition-colors ${
                      active
                        ? 'border-blue-700 bg-blue-50/70 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Format Hasil Potongan
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { value: 'image/jpeg', label: 'JPG' },
                    { value: 'image/png', label: 'PNG' },
                    { value: 'image/webp', label: 'WebP' },
                  ] as { value: ImageOutputFormat; label: string }[]
                ).map((f) => (
                  <button
                    key={f.value}
                    type="button"
                    onClick={() => setOutputFormat(f.value)}
                    className={`rounded-lg border py-1.5 text-xs font-medium ${
                      outputFormat === f.value
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
