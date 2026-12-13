import React, { useEffect, useMemo, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Download,
  Eye,
  FileArchive,
  FilePlus2,
  FileSearch,
  FileStack,
  FlipHorizontal2,
  Image as ImageIcon,
  Info,
  Layers,
  LayoutGrid,
  PenTool,
  RotateCw,
  ScanLine,
  Scissors,
  ShieldCheck,
  Sparkles,
  Stamp,
  Trash2,
  Upload,
  UserSquare2,
} from 'lucide-react';
import {
  CropGravity,
  CropPreset,
  ImageEditSettings,
  ImageOutputFormat,
  StudioSubTab,
  UploadedImageItem,
  UploadedPdfItem,
  WatermarkPosition,
} from '../types';
import { createId, formatBytes } from '../utils/format';
import {
  compressPdfSmart,
  PdfCompressionMode,
  PdfCompressionResult,
  renderPdfFirstPagePreview,
} from '../utils/pdfCompress';
import { DocScanPanel } from './DocScanPanel';
import { OcrExtractPanel } from './OcrExtractPanel';
import { PdfOrganizePanel } from './PdfOrganizePanel';
import { PdfSignPanel } from './PdfSignPanel';
import { PhotoEnhancePanel } from './PhotoEnhancePanel';
import { PhotoGridPanel } from './PhotoGridPanel';
import { PhotoPassTool } from './PhotoPassTool';
import { SignaturePngPanel } from './SignaturePngPanel';
import { WatermarkSensorPanel } from './WatermarkSensorPanel';

const SAMPLE_IMAGE_URL = '/src/assets/images/sample_studio_photo_1795887848370.jpg';

const DEFAULT_IMAGE_SETTINGS: ImageEditSettings = {
  format: 'image/jpeg',
  quality: 0.85,
  targetSizeKB: 0,
  maxWidth: 1600,
  cropPreset: 'original',
  cropGravity: 'center',
  rotation: 0,
  flipHorizontal: false,
  stripExif: true,
  watermarkText: '',
  watermarkPosition: 'bottom-right',
  watermarkOpacity: 0.55,
  watermarkColor: 'white',
  watermarkSize: 28,
};

function getTargetAspectRatio(preset: CropPreset): number | null {
  switch (preset) {
    case '1:1':
      return 1;
    case '4:5':
      return 4 / 5;
    case '16:9':
      return 16 / 9;
    case '9:16':
      return 9 / 16;
    case '3:2':
      return 3 / 2;
    default:
      return null;
  }
}

function getExtensionForMime(mime: ImageOutputFormat): string {
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/png') return 'png';
  return 'jpg';
}

function stripExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '');
}

function drawWatermarkOnCanvas(
  oCtx: CanvasRenderingContext2D,
  outW: number,
  outH: number,
  settings: ImageEditSettings
) {
  const wm = settings.watermarkText.trim();
  if (!wm) return;

  const scaledFontSize = Math.max(12, Math.round((settings.watermarkSize * outW) / 1000));
  oCtx.save();
  oCtx.font = `600 ${scaledFontSize}px "Plus Jakarta Sans", sans-serif`;
  oCtx.fillStyle =
    settings.watermarkColor === 'white'
      ? `rgba(255, 255, 255, ${settings.watermarkOpacity})`
      : `rgba(15, 23, 42, ${settings.watermarkOpacity})`;
  oCtx.shadowColor =
    settings.watermarkColor === 'white' ? 'rgba(0,0,0,0.35)' : 'rgba(255,255,255,0.35)';
  oCtx.shadowBlur = 4;

  const pad = Math.max(18, Math.round(outW * 0.03));

  if (settings.watermarkPosition === 'tile') {
    const textWidth = oCtx.measureText(wm).width;
    const stepX = Math.max(textWidth + 90, 220);
    const stepY = Math.max(scaledFontSize * 3.5, 130);
    oCtx.translate(outW / 2, outH / 2);
    oCtx.rotate(-Math.PI / 6);
    oCtx.textAlign = 'center';
    oCtx.textBaseline = 'middle';
    const span = Math.max(outW, outH) * 1.4;
    for (let y = -span; y <= span; y += stepY) {
      for (let x = -span; x <= span; x += stepX) {
        oCtx.fillText(wm, x, y);
      }
    }
  } else if (settings.watermarkPosition === 'center') {
    oCtx.textAlign = 'center';
    oCtx.textBaseline = 'middle';
    oCtx.fillText(wm, outW / 2, outH / 2);
  } else if (settings.watermarkPosition === 'bottom-left') {
    oCtx.textAlign = 'left';
    oCtx.textBaseline = 'bottom';
    oCtx.fillText(wm, pad, outH - pad);
  } else {
    oCtx.textAlign = 'right';
    oCtx.textBaseline = 'bottom';
    oCtx.fillText(wm, outW - pad, outH - pad);
  }
  oCtx.restore();
}

function renderCroppedCanvas(
  tempCanvas: HTMLCanvasElement,
  sx: number,
  sy: number,
  sw: number,
  sh: number,
  outW: number,
  outH: number,
  settings: ImageEditSettings
): HTMLCanvasElement {
  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.max(1, Math.round(outW));
  outCanvas.height = Math.max(1, Math.round(outH));
  const oCtx = outCanvas.getContext('2d');
  if (!oCtx) throw new Error('Canvas output tidak tersedia');

  if (settings.format === 'image/jpeg') {
    oCtx.fillStyle = '#ffffff';
    oCtx.fillRect(0, 0, outCanvas.width, outCanvas.height);
  }
  oCtx.imageSmoothingEnabled = true;
  oCtx.imageSmoothingQuality = 'high';
  oCtx.drawImage(tempCanvas, sx, sy, sw, sh, 0, 0, outCanvas.width, outCanvas.height);
  drawWatermarkOnCanvas(oCtx, outCanvas.width, outCanvas.height, settings);
  return outCanvas;
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mime: ImageOutputFormat,
  quality?: number
): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Gagal mengekspor gambar'));
      },
      mime,
      mime === 'image/png' ? undefined : quality
    );
  });
}

/**
 * Smart anti-blur image processor:
 * - In manual mode, renders at chosen dimensions & quality with high-quality bicubic smoothing.
 * - In target-size KB mode, searches high quality down to a safe floor (0.72) first so JPEG/WebP
 *   never turns blocky ("pecah"); only gently reduces pixel width if still above target KB.
 */
async function processImageOnCanvas(
  sourceUrl: string,
  settings: ImageEditSettings
): Promise<{ blob: Blob; width: number; height: number; appliedQuality: number }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    if (/^https?:\/\//i.test(sourceUrl)) {
      el.crossOrigin = 'anonymous';
    }
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Gagal memuat gambar'));
    el.src = sourceUrl;
  });

  const rotRad = (settings.rotation * Math.PI) / 180;
  const swapDims = settings.rotation === 90 || settings.rotation === 270;
  const baseW = swapDims ? img.naturalHeight : img.naturalWidth;
  const baseH = swapDims ? img.naturalWidth : img.naturalHeight;

  const tempCanvas = document.createElement('canvas');
  tempCanvas.width = baseW;
  tempCanvas.height = baseH;
  const tCtx = tempCanvas.getContext('2d');
  if (!tCtx) throw new Error('Canvas tidak tersedia');

  tCtx.translate(baseW / 2, baseH / 2);
  tCtx.rotate(rotRad);
  if (settings.flipHorizontal) {
    tCtx.scale(-1, 1);
  }
  tCtx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);

  let sx = 0;
  let sy = 0;
  let sw = baseW;
  let sh = baseH;

  const targetRatio = getTargetAspectRatio(settings.cropPreset);
  if (targetRatio) {
    const currentRatio = baseW / baseH;
    if (currentRatio > targetRatio) {
      sw = Math.round(baseH * targetRatio);
      sh = baseH;
      if (settings.cropGravity === 'left') sx = 0;
      else if (settings.cropGravity === 'right') sx = baseW - sw;
      else sx = Math.round((baseW - sw) / 2);
    } else {
      sw = baseW;
      sh = Math.round(baseW / targetRatio);
      if (settings.cropGravity === 'top') sy = 0;
      else if (settings.cropGravity === 'bottom') sy = baseH - sh;
      else sy = Math.round((baseH - sh) / 2);
    }
  }

  let outW = sw;
  let outH = sh;
  if (settings.maxWidth > 0 && sw > settings.maxWidth) {
    const scale = settings.maxWidth / sw;
    outW = settings.maxWidth;
    outH = Math.max(1, Math.round(sh * scale));
  }

  // Manual quality mode (or PNG lossless)
  if (settings.targetSizeKB <= 0 || settings.format === 'image/png') {
    const outCanvas = renderCroppedCanvas(tempCanvas, sx, sy, sw, sh, outW, outH, settings);
    const blob = await canvasToBlob(outCanvas, settings.format, settings.quality);
    return {
      blob,
      width: outCanvas.width,
      height: outCanvas.height,
      appliedQuality: settings.quality,
    };
  }

  // Smart Target Size Anti-Pecah Mode (JPEG / WebP)
  const targetBytes = settings.targetSizeKB * 1024;
  const SAFE_QUALITY_FLOOR = 0.72; // Prevents ugly JPEG blockiness
  let curW = outW;
  let curH = outH;
  let bestBlob: Blob | null = null;
  let bestW = curW;
  let bestH = curH;
  let bestQ = 0.88;

  for (let step = 0; step < 5; step++) {
    const canvas = renderCroppedCanvas(tempCanvas, sx, sy, sw, sh, curW, curH, settings);

    // Quick check at 0.90 first
    const highBlob = await canvasToBlob(canvas, settings.format, 0.9);
    if (highBlob.size <= targetBytes) {
      return { blob: highBlob, width: canvas.width, height: canvas.height, appliedQuality: 0.9 };
    }

    // Check at safe floor quality (0.72)
    const floorBlob = await canvasToBlob(canvas, settings.format, SAFE_QUALITY_FLOOR);
    bestBlob = floorBlob;
    bestW = canvas.width;
    bestH = canvas.height;
    bestQ = SAFE_QUALITY_FLOOR;

    if (floorBlob.size <= targetBytes) {
      // Binary search between 0.72 and 0.90 to pick the sharpest quality under targetBytes
      let lo = SAFE_QUALITY_FLOOR;
      let hi = 0.9;
      for (let iter = 0; iter < 5; iter++) {
        const mid = (lo + hi) / 2;
        const candidate = await canvasToBlob(canvas, settings.format, mid);
        if (candidate.size <= targetBytes) {
          bestBlob = candidate;
          bestQ = mid;
          lo = mid;
        } else {
          hi = mid;
        }
      }
      return { blob: bestBlob, width: bestW, height: bestH, appliedQuality: bestQ };
    }

    // Still larger than target at 0.72: gently step down pixel dimensions while preserving sharpness
    if (curW <= 420) break;
    curW = Math.max(420, Math.round(curW * 0.84));
    curH = Math.max(1, Math.round((curW * sh) / sw));
  }

  // Fallback to smallest achieved safe result
  return {
    blob: bestBlob!,
    width: bestW,
    height: bestH,
    appliedQuality: bestQ,
  };
}

function parsePageRange(input: string, maxPages: number): number[] {
  const result = new Set<number>();
  const parts = input
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  for (const part of parts) {
    if (part.includes('-')) {
      const [startRaw, endRaw] = part.split('-').map((n) => parseInt(n.trim(), 10));
      if (!Number.isNaN(startRaw) && !Number.isNaN(endRaw)) {
        const start = Math.max(1, Math.min(startRaw, endRaw));
        const end = Math.min(maxPages, Math.max(startRaw, endRaw));
        for (let i = start; i <= end; i++) {
          result.add(i - 1);
        }
      }
    } else {
      const pageNum = parseInt(part, 10);
      if (!Number.isNaN(pageNum) && pageNum >= 1 && pageNum <= maxPages) {
        result.add(pageNum - 1);
      }
    }
  }

  return Array.from(result).sort((a, b) => a - b);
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

interface MediaStudioToolProps {
  onRegisterPrimaryAction?: (action: { label: string; onClick: () => void } | null) => void;
}

export const MediaStudioTool: React.FC<MediaStudioToolProps> = ({ onRegisterPrimaryAction }) => {
  const [subTab, setSubTab] = useState<StudioSubTab>('gambar');

  // --- Image Processor State ---
  const [images, setImages] = useState<UploadedImageItem[]>([]);
  const [selectedImageId, setSelectedImageId] = useState<string | null>(null);
  const [imgSettings, setImgSettings] = useState<ImageEditSettings>(DEFAULT_IMAGE_SETTINGS);
  const [appliedImgQuality, setAppliedImgQuality] = useState<number>(0.85);
  const [previewMode, setPreviewMode] = useState<'result' | 'original'>('result');
  const [isProcessingImg, setIsProcessingImg] = useState(false);
  const [imgError, setImgError] = useState<string | null>(null);
  const imageInputRef = useRef<HTMLInputElement | null>(null);

  // --- PDF Compress State ---
  const [compressPdfFile, setCompressPdfFile] = useState<UploadedPdfItem | null>(null);
  const [compressPdfOrigPreview, setCompressPdfOrigPreview] = useState<string | null>(null);
  const [pdfCompMode, setPdfCompMode] = useState<PdfCompressionMode>('balanced');
  const [pdfTargetKB, setPdfTargetKB] = useState<number>(1024);
  const [pdfTargetUnit, setPdfTargetUnit] = useState<'KB' | 'MB'>('KB');
  const [pdfTargetInput, setPdfTargetInput] = useState<string>('1000');
  const [pdfStripMeta, setPdfStripMeta] = useState<boolean>(true);
  const [pdfCompResult, setPdfCompResult] = useState<PdfCompressionResult | null>(null);
  const [pdfCompProgress, setPdfCompProgress] = useState<{ label: string; percent: number } | null>(
    null
  );
  const compressPdfInputRef = useRef<HTMLInputElement | null>(null);

  // --- PDF Merge State ---
  const [mergePdfs, setMergePdfs] = useState<UploadedPdfItem[]>([]);
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfNotice, setPdfNotice] = useState<string | null>(null);
  const mergePdfInputRef = useRef<HTMLInputElement | null>(null);

  // --- PDF Split State ---
  const [splitPdf, setSplitPdf] = useState<UploadedPdfItem | null>(null);
  const [splitRange, setSplitRange] = useState('1-2');
  const splitPdfInputRef = useRef<HTMLInputElement | null>(null);

  // --- Images to PDF State ---
  const [pdfImages, setPdfImages] = useState<
    { id: string; name: string; size: number; url: string; file: File }[]
  >([]);
  const [pdfPageMode, setPdfPageMode] = useState<'a4-portrait' | 'a4-landscape' | 'fit'>(
    'a4-portrait'
  );
  const [pdfMargin, setPdfMargin] = useState<number>(24);
  const imgToPdfInputRef = useRef<HTMLInputElement | null>(null);

  const selectedImage = useMemo(
    () => images.find((i) => i.id === selectedImageId) || images[0] || null,
    [images, selectedImageId]
  );

  // Auto-process selected image whenever settings change
  useEffect(() => {
    if (!selectedImage) return;
    let cancelled = false;

    const run = async () => {
      setIsProcessingImg(true);
      setImgError(null);
      try {
        const result = await processImageOnCanvas(selectedImage.sourceUrl, imgSettings);
        if (cancelled) return;
        const newUrl = URL.createObjectURL(result.blob);
        const oldProcessedUrl = selectedImage.processedUrl;
        setAppliedImgQuality(result.appliedQuality);
        setImages((prev) =>
          prev.map((item) => {
            if (item.id !== selectedImage.id) return item;
            return {
              ...item,
              processedUrl: newUrl,
              processedBlob: result.blob,
              processedSize: result.blob.size,
              processedWidth: result.width,
              processedHeight: result.height,
            };
          })
        );
        if (oldProcessedUrl && oldProcessedUrl !== newUrl) {
          window.setTimeout(() => URL.revokeObjectURL(oldProcessedUrl), 300);
        }
      } catch (err) {
        if (!cancelled) {
          setImgError(err instanceof Error ? err.message : 'Gagal memproses gambar.');
        }
      } finally {
        if (!cancelled) setIsProcessingImg(false);
      }
    };

    const timer = window.setTimeout(run, 100);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [selectedImage?.id, selectedImage?.sourceUrl, imgSettings]);

  const handleUploadImages = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setImgError(null);
    const added: UploadedImageItem[] = [];

    for (const file of Array.from(files)) {
      if (!file.type.startsWith('image/')) continue;
      const sourceUrl = URL.createObjectURL(file);
      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const el = new Image();
        el.onload = () => resolve({ w: el.naturalWidth, h: el.naturalHeight });
        el.onerror = () => resolve({ w: 0, h: 0 });
        el.src = sourceUrl;
      });
      added.push({
        id: createId('img'),
        name: file.name,
        originalSize: file.size,
        originalType: file.type,
        originalWidth: dims.w,
        originalHeight: dims.h,
        sourceUrl,
        processedUrl: null,
        processedBlob: null,
        processedSize: 0,
        processedWidth: dims.w,
        processedHeight: dims.h,
      });
    }

    if (added.length > 0) {
      setImages((prev) => [...prev, ...added]);
      setSelectedImageId(added[0].id);
      setPreviewMode('result');
    }
  };

  const handleLoadSamplePhoto = async () => {
    setImgError(null);
    try {
      const response = await fetch(SAMPLE_IMAGE_URL);
      if (!response.ok) throw new Error('Foto contoh tidak ditemukan');
      const blob = await response.blob();
      const sourceUrl = URL.createObjectURL(blob);
      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const el = new Image();
        el.onload = () => resolve({ w: el.naturalWidth, h: el.naturalHeight });
        el.onerror = () => resolve({ w: 1200, h: 900 });
        el.src = sourceUrl;
      });
      const item: UploadedImageItem = {
        id: createId('img'),
        name: 'foto-kafe-jakarta.jpg',
        originalSize: blob.size,
        originalType: blob.type || 'image/jpeg',
        originalWidth: dims.w,
        originalHeight: dims.h,
        sourceUrl,
        processedUrl: null,
        processedBlob: null,
        processedSize: 0,
        processedWidth: dims.w,
        processedHeight: dims.h,
      };
      setImages((prev) => [...prev, item]);
      setSelectedImageId(item.id);
      setPreviewMode('result');
    } catch {
      setImgError('Tidak dapat memuat foto contoh. Silakan unggah gambar dari perangkat Anda.');
    }
  };

  const handleDownloadSelectedImage = () => {
    if (!selectedImage || !selectedImage.processedBlob) return;
    const ext = getExtensionForMime(imgSettings.format);
    const base = stripExtension(selectedImage.name);
    triggerDownload(selectedImage.processedBlob, `${base}-beresin.${ext}`);
  };

  const handleDownloadAllImages = async () => {
    if (images.length === 0) return;
    setIsProcessingImg(true);
    try {
      const ext = getExtensionForMime(imgSettings.format);
      for (const item of images) {
        const result =
          item.id === selectedImage?.id && item.processedBlob
            ? { blob: item.processedBlob }
            : await processImageOnCanvas(item.sourceUrl, imgSettings);
        triggerDownload(result.blob, `${stripExtension(item.name)}-beresin.${ext}`);
      }
    } finally {
      setIsProcessingImg(false);
    }
  };

  const removeImageItem = (id: string) => {
    setImages((prev) => {
      const target = prev.find((i) => i.id === id);
      if (target) {
        URL.revokeObjectURL(target.sourceUrl);
        if (target.processedUrl) URL.revokeObjectURL(target.processedUrl);
      }
      const next = prev.filter((i) => i.id !== id);
      if (selectedImageId === id) {
        setSelectedImageId(next[0]?.id || null);
      }
      return next;
    });
  };

  // --- PDF Compression Handlers ---
  const handleLoadCompressPdf = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    const file = files[0];
    setPdfNotice(null);
    setPdfCompResult(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      setCompressPdfFile({
        id: createId('cpdf'),
        name: file.name,
        size: file.size,
        pageCount: doc.getPageCount(),
        bytes,
      });
      const thumb = await renderPdfFirstPagePreview(bytes);
      setCompressPdfOrigPreview(thumb);
    } catch {
      setPdfNotice('File PDF tidak dapat dibaca atau dilindungi kata sandi.');
    }
  };

  const handleLoadSamplePdfForCompress = async () => {
    setPdfNotice(null);
    setPdfCompResult(null);
    setPdfBusy(true);
    try {
      const response = await fetch(SAMPLE_IMAGE_URL);
      const blob = await response.blob();
      const imgEl = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Gagal memuat gambar contoh'));
        el.src = URL.createObjectURL(blob);
      });

      // Create an uncompressed PNG-embedded 2-page PDF (~2.5MB) to realistically demonstrate anti-blur compression
      const canvas = document.createElement('canvas');
      canvas.width = imgEl.naturalWidth;
      canvas.height = imgEl.naturalHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas gagal');
      ctx.drawImage(imgEl, 0, 0);
      const pngBlob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
      if (!pngBlob) throw new Error('PNG gagal');
      const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

      const doc = await PDFDocument.create();
      const embedded = await doc.embedPng(pngBytes);
      for (let i = 0; i < 2; i++) {
        const page = doc.addPage([595.28, 841.89]);
        const scale = Math.min(540 / embedded.width, 760 / embedded.height);
        const w = embedded.width * scale;
        const h = embedded.height * scale;
        page.drawImage(embedded, {
          x: (595.28 - w) / 2,
          y: (841.89 - h) / 2,
          width: w,
          height: h,
        });
      }
      const bytes = new Uint8Array(await doc.save({ useObjectStreams: false }));
      setCompressPdfFile({
        id: createId('cpdf_sample'),
        name: 'contoh-dokumen-scan-2hal.pdf',
        size: bytes.byteLength,
        pageCount: 2,
        bytes,
      });
      const thumb = await renderPdfFirstPagePreview(bytes);
      setCompressPdfOrigPreview(thumb);
    } catch {
      setPdfNotice('Gagal membuat PDF contoh. Silakan unggah PDF dari perangkat Anda.');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleRunPdfCompress = async () => {
    if (!compressPdfFile) return;
    setPdfBusy(true);
    setPdfNotice(null);
    setPdfCompProgress({ label: 'Memulai kompresi PDF...', percent: 5 });
    try {
      const result = await compressPdfSmart(compressPdfFile.bytes, {
        mode: pdfCompMode,
        targetSizeKB: pdfTargetKB,
        stripMetadata: pdfStripMeta,
        onProgress: (label, percent) => setPdfCompProgress({ label, percent }),
      });
      setPdfCompResult(result);
    } catch (err) {
      setPdfNotice(
        err instanceof Error
          ? err.message
          : 'Gagal mengompres PDF. Pastikan file tidak terenkripsi.'
      );
    } finally {
      setPdfBusy(false);
      setPdfCompProgress(null);
    }
  };

  const handleDownloadCompressedPdf = () => {
    if (!compressPdfFile || !pdfCompResult) return;
    const blob = new Blob([new Uint8Array(pdfCompResult.bytes)], { type: 'application/pdf' });
    triggerDownload(blob, `${stripExtension(compressPdfFile.name)}-kompres.pdf`);
  };

  // --- PDF Merge / Split / Img-to-PDF Handlers ---
  const handleAddMergePdfs = async (files: FileList | null) => {
    if (!files) return;
    setPdfNotice(null);
    const items: UploadedPdfItem[] = [];
    for (const file of Array.from(files)) {
      if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) continue;
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
        items.push({
          id: createId('pdf'),
          name: file.name,
          size: file.size,
          pageCount: doc.getPageCount(),
          bytes,
        });
      } catch {
        setPdfNotice(`File "${file.name}" tidak dapat dibaca atau dilindungi kata sandi.`);
      }
    }
    if (items.length > 0) {
      setMergePdfs((prev) => [...prev, ...items]);
    }
  };

  const moveMergePdf = (index: number, delta: -1 | 1) => {
    setMergePdfs((prev) => {
      const nextIndex = index + delta;
      if (nextIndex < 0 || nextIndex >= prev.length) return prev;
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIndex, 0, moved);
      return copy;
    });
  };

  const handleExecuteMergePdf = async () => {
    if (mergePdfs.length < 2) {
      setPdfNotice('Unggah minimal 2 file PDF untuk digabungkan.');
      return;
    }
    setPdfBusy(true);
    setPdfNotice(null);
    try {
      const merged = await PDFDocument.create();
      for (const item of mergePdfs) {
        const src = await PDFDocument.load(item.bytes, { ignoreEncryption: true });
        const copiedPages = await merged.copyPages(src, src.getPageIndices());
        copiedPages.forEach((p) => merged.addPage(p));
      }
      const outBytes = await merged.save({ useObjectStreams: true });
      const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
      triggerDownload(blob, `gabungan-beresin-${Date.now()}.pdf`);
      setPdfNotice(`Berhasil menggabungkan ${mergePdfs.length} PDF (${merged.getPageCount()} halaman).`);
    } catch {
      setPdfNotice('Terjadi kendala saat menggabungkan PDF. Pastikan file tidak terenkripsi.');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleLoadSplitPdf = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    const file = files[0];
    setPdfNotice(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const count = doc.getPageCount();
      setSplitPdf({
        id: createId('split'),
        name: file.name,
        size: file.size,
        pageCount: count,
        bytes,
      });
      setSplitRange(count > 1 ? `1-${Math.min(2, count)}` : '1');
    } catch {
      setPdfNotice('File PDF tidak dapat dibaca atau terenkripsi.');
    }
  };

  const handleExecuteSplitPdf = async () => {
    if (!splitPdf) return;
    const indices = parsePageRange(splitRange, splitPdf.pageCount);
    if (indices.length === 0) {
      setPdfNotice(`Rentang halaman tidak valid. Masukkan angka 1 sampai ${splitPdf.pageCount}.`);
      return;
    }
    setPdfBusy(true);
    setPdfNotice(null);
    try {
      const src = await PDFDocument.load(splitPdf.bytes, { ignoreEncryption: true });
      const out = await PDFDocument.create();
      const pages = await out.copyPages(src, indices);
      pages.forEach((p) => out.addPage(p));
      const outBytes = await out.save({ useObjectStreams: true });
      const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
      triggerDownload(
        blob,
        `${stripExtension(splitPdf.name)}-halaman-${splitRange.replace(/\s+/g, '')}.pdf`
      );
      setPdfNotice(`Berhasil mengekstrak ${indices.length} halaman ke PDF baru.`);
    } catch {
      setPdfNotice('Gagal memecah halaman PDF.');
    } finally {
      setPdfBusy(false);
    }
  };

  const handleAddPdfImages = (files: FileList | null) => {
    if (!files) return;
    const next = Array.from(files)
      .filter((f) => f.type.startsWith('image/'))
      .map((file) => ({
        id: createId('pimg'),
        name: file.name,
        size: file.size,
        url: URL.createObjectURL(file),
        file,
      }));
    if (next.length > 0) {
      setPdfImages((prev) => [...prev, ...next]);
    }
  };

  const handleExecuteImagesToPdf = async () => {
    if (pdfImages.length === 0) return;
    setPdfBusy(true);
    setPdfNotice(null);
    try {
      const doc = await PDFDocument.create();
      for (const item of pdfImages) {
        const imgEl = await new Promise<HTMLImageElement>((resolve, reject) => {
          const el = new Image();
          el.onload = () => resolve(el);
          el.onerror = () => reject(new Error('Gagal memuat gambar'));
          el.src = item.url;
        });

        const canvas = document.createElement('canvas');
        canvas.width = imgEl.naturalWidth;
        canvas.height = imgEl.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) continue;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(imgEl, 0, 0);

        const jpegBlob = await new Promise<Blob | null>((res) =>
          canvas.toBlob(res, 'image/jpeg', 0.9)
        );
        if (!jpegBlob) continue;
        const jpgBytes = new Uint8Array(await jpegBlob.arrayBuffer());
        const embedded = await doc.embedJpg(jpgBytes);

        if (pdfPageMode === 'fit') {
          const page = doc.addPage([embedded.width + pdfMargin * 2, embedded.height + pdfMargin * 2]);
          page.drawImage(embedded, {
            x: pdfMargin,
            y: pdfMargin,
            width: embedded.width,
            height: embedded.height,
          });
        } else {
          const pageW = pdfPageMode === 'a4-portrait' ? 595.28 : 841.89;
          const pageH = pdfPageMode === 'a4-portrait' ? 841.89 : 595.28;
          const page = doc.addPage([pageW, pageH]);
          const maxW = pageW - pdfMargin * 2;
          const maxH = pageH - pdfMargin * 2;
          const scale = Math.min(maxW / embedded.width, maxH / embedded.height);
          const drawW = embedded.width * scale;
          const drawH = embedded.height * scale;
          page.drawImage(embedded, {
            x: (pageW - drawW) / 2,
            y: (pageH - drawH) / 2,
            width: drawW,
            height: drawH,
          });
        }
      }

      const outBytes = await doc.save({ useObjectStreams: true });
      const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
      triggerDownload(blob, `gambar-ke-pdf-${Date.now()}.pdf`);
      setPdfNotice(`Berhasil membuat PDF dari ${pdfImages.length} gambar.`);
    } catch {
      setPdfNotice('Terjadi kendala saat mengonversi gambar ke PDF.');
    } finally {
      setPdfBusy(false);
    }
  };

  // Register contextual primary header action
  useEffect(() => {
    if (!onRegisterPrimaryAction) return;
    if (
      subTab === 'enhance' ||
      subTab === 'grid-foto' ||
      subTab === 'pas-foto' ||
      subTab === 'scan-dokumen' ||
      subTab === 'ocr-teks' ||
      subTab === 'watermark-sensor' ||
      subTab === 'ttd-png' ||
      subTab === 'ttd-pdf' ||
      subTab === 'atur-pdf'
    ) {
      return;
    }
    if (subTab === 'gambar' && selectedImage?.processedBlob) {
      onRegisterPrimaryAction({
        label: images.length > 1 ? `Unduh Semua (${images.length})` : 'Unduh Hasil',
        onClick: images.length > 1 ? handleDownloadAllImages : handleDownloadSelectedImage,
      });
    } else if (subTab === 'kompres-pdf' && pdfCompResult) {
      onRegisterPrimaryAction({
        label: 'Unduh PDF Terkompresi',
        onClick: handleDownloadCompressedPdf,
      });
    } else if (subTab === 'kompres-pdf' && compressPdfFile && !pdfBusy) {
      onRegisterPrimaryAction({
        label: 'Mulai Kompres PDF',
        onClick: handleRunPdfCompress,
      });
    } else if (subTab === 'gabung-pdf' && mergePdfs.length >= 2) {
      onRegisterPrimaryAction({
        label: 'Gabungkan & Unduh PDF',
        onClick: handleExecuteMergePdf,
      });
    } else if (subTab === 'pecah-pdf' && splitPdf) {
      onRegisterPrimaryAction({
        label: 'Ekstrak Halaman PDF',
        onClick: handleExecuteSplitPdf,
      });
    } else if (subTab === 'gambar-ke-pdf' && pdfImages.length > 0) {
      onRegisterPrimaryAction({
        label: 'Buat & Unduh PDF',
        onClick: handleExecuteImagesToPdf,
      });
    } else {
      onRegisterPrimaryAction(null);
    }
    return () => onRegisterPrimaryAction(null);
  }, [
    subTab,
    selectedImage,
    images.length,
    compressPdfFile,
    pdfCompResult,
    pdfCompMode,
    pdfTargetKB,
    pdfStripMeta,
    pdfBusy,
    mergePdfs,
    splitPdf,
    splitRange,
    pdfImages,
    pdfPageMode,
    pdfMargin,
  ]);

  const sizeSavedPercent = useMemo(() => {
    if (!selectedImage || !selectedImage.originalSize || !selectedImage.processedSize) return null;
    const diff =
      ((selectedImage.originalSize - selectedImage.processedSize) / selectedImage.originalSize) *
      100;
    return Math.round(diff);
  }, [selectedImage]);

  const pdfSavedPercent = useMemo(() => {
    if (!pdfCompResult || !pdfCompResult.originalSize) return 0;
    return Math.max(
      0,
      Math.round(
        ((pdfCompResult.originalSize - pdfCompResult.compressedSize) /
          pdfCompResult.originalSize) *
          100
      )
    );
  }, [pdfCompResult]);

  return (
    <div className="space-y-6">
      {/* Dark Architectural Hero Header & 9-Tool Grouped Grid Selector */}
      <section className="hero-dark-banner p-6 sm:p-7 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-2xl">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Studio Olah Gambar & PDF Lokal
            </h1>
            <p className="mt-1.5 text-sm text-slate-300 leading-relaxed">
              Kompres anti-pecah, enhance foto, grid kolase, pas foto, tanda tangan PDF, hingga olah dokumen langsung di browser tanpa unggah ke server.
            </p>
          </div>
          <div className="inline-flex items-center gap-1.5 rounded-md border border-emerald-400/25 bg-emerald-500/15 px-3 py-1.5 text-xs font-medium text-emerald-200 whitespace-nowrap shrink-0">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-300" />
            <span>14 Alat · 100% Lokal di Perangkat</span>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {/* Group 1: Olah Foto */}
          <div className="lg:col-span-7 space-y-2">
            <p className="text-[11px] font-medium text-slate-400">Olah Foto, Scan & Tanda Tangan</p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {(
                [
                  { id: 'gambar', label: 'Kompres JPG', sub: 'Target KB · EXIF', icon: ImageIcon },
                  { id: 'enhance', label: 'Enhance Foto', sub: 'Tajam 2×', icon: Sparkles },
                  { id: 'grid-foto', label: 'Grid & Kolase', sub: 'Kolase & IG', icon: LayoutGrid },
                  { id: 'pas-foto', label: 'Buat Pas Foto', sub: '3×4 · Latar', icon: UserSquare2 },
                  { id: 'scan-dokumen', label: 'Scan Dokumen', sub: '4-Titik · Filter', icon: ScanLine },
                  { id: 'ocr-teks', label: 'OCR Foto ke Teks', sub: 'Struk · Catatan', icon: FileSearch },
                  { id: 'watermark-sensor', label: 'Watermark & Sensor', sub: 'Blur · Cap KTP', icon: Stamp },
                  { id: 'ttd-png', label: 'TTD PNG Transparan', sub: 'Tanpa Latar', icon: PenTool },
                ] as {
                  id: StudioSubTab;
                  label: string;
                  sub: string;
                  icon: React.ComponentType<{ className?: string }>;
                }[]
              ).map((tab) => {
                const Icon = tab.icon;
                const active = subTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setSubTab(tab.id);
                      setPdfNotice(null);
                    }}
                    className={`group flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-all ${
                      active
                        ? 'bg-white text-slate-900 shadow-md ring-2 ring-blue-400/40'
                        : 'border border-white/12 bg-white/8 text-slate-200 hover:bg-white/14 hover:text-white'
                    }`}
                  >
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-lg shrink-0 transition-colors ${
                        active
                          ? 'bg-blue-700 text-white'
                          : 'bg-white/10 text-blue-300 group-hover:bg-white/15'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold leading-tight">{tab.label}</p>
                      <p
                        className={`truncate text-[10.5px] leading-tight mt-0.5 ${
                          active ? 'text-slate-500' : 'text-slate-400'
                        }`}
                      >
                        {tab.sub}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Group 2: Olah PDF */}
          <div className="lg:col-span-5 space-y-2">
            <p className="text-[11px] font-medium text-slate-400">Olah Dokumen PDF</p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(
                [
                  { id: 'kompres-pdf', label: 'Kompres PDF', sub: 'Anti-pecah', icon: FileArchive },
                  { id: 'atur-pdf', label: 'Atur Halaman', sub: 'Putar · Susun', icon: FileStack },
                  { id: 'gabung-pdf', label: 'Gabung PDF', sub: 'Satukan PDF', icon: Layers },
                  { id: 'pecah-pdf', label: 'Pecah PDF', sub: 'Ambil hal.', icon: Scissors },
                  { id: 'gambar-ke-pdf', label: 'Gambar ke PDF', sub: 'Foto ke PDF', icon: FilePlus2 },
                  { id: 'ttd-pdf', label: 'TTD di PDF', sub: 'Tanda tangan', icon: PenTool },
                ] as {
                  id: StudioSubTab;
                  label: string;
                  sub: string;
                  icon: React.ComponentType<{ className?: string }>;
                }[]
              ).map((tab) => {
                const Icon = tab.icon;
                const active = subTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setSubTab(tab.id);
                      setPdfNotice(null);
                    }}
                    className={`group flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-all ${
                      active
                        ? 'bg-white text-slate-900 shadow-md ring-2 ring-blue-400/40'
                        : 'border border-white/12 bg-white/8 text-slate-200 hover:bg-white/14 hover:text-white'
                    }`}
                  >
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-lg shrink-0 transition-colors ${
                        active
                          ? 'bg-blue-700 text-white'
                          : 'bg-white/10 text-blue-300 group-hover:bg-white/15'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold leading-tight">{tab.label}</p>
                      <p
                        className={`truncate text-[10.5px] leading-tight mt-0.5 ${
                          active ? 'text-slate-500' : 'text-slate-400'
                        }`}
                      >
                        {tab.sub}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* ================= SUB-TAB: ENHANCE FOTO (Preserved mounted) ================= */}
      <div className={subTab === 'enhance' ? 'block' : 'hidden'}>
        <PhotoEnhancePanel
          isActive={subTab === 'enhance'}
          onDownloadReady={onRegisterPrimaryAction}
        />
      </div>

      {/* ================= SUB-TAB: GRID & KOLASE FOTO (Preserved mounted) ================= */}
      <div className={subTab === 'grid-foto' ? 'block' : 'hidden'}>
        <PhotoGridPanel
          isActive={subTab === 'grid-foto'}
          onDownloadReady={onRegisterPrimaryAction}
        />
      </div>

      {/* ================= SUB-TAB: PAS FOTO (Preserved mounted) ================= */}
      <div className={subTab === 'pas-foto' ? 'block' : 'hidden'}>
        <PhotoPassTool
          isActive={subTab === 'pas-foto'}
          onDownloadReady={onRegisterPrimaryAction}
        />
      </div>

      {/* ================= SUB-TAB: SCAN DOKUMEN (Preserved mounted) ================= */}
      <div className={subTab === 'scan-dokumen' ? 'block' : 'hidden'}>
        <DocScanPanel
          isActive={subTab === 'scan-dokumen'}
          onDownloadReady={onRegisterPrimaryAction}
        />
      </div>

      {/* ================= SUB-TAB: OCR EKSTRAK TEKS (Preserved mounted) ================= */}
      <div className={subTab === 'ocr-teks' ? 'block' : 'hidden'}>
        <OcrExtractPanel
          isActive={subTab === 'ocr-teks'}
          onDownloadReady={onRegisterPrimaryAction}
        />
      </div>

      {/* ================= SUB-TAB: WATERMARK & SENSOR (Preserved mounted) ================= */}
      <div className={subTab === 'watermark-sensor' ? 'block' : 'hidden'}>
        <WatermarkSensorPanel
          isActive={subTab === 'watermark-sensor'}
          onDownloadReady={onRegisterPrimaryAction}
        />
      </div>

      {/* ================= SUB-TAB: TTD PNG TRANSPARAN (Preserved mounted) ================= */}
      <div className={subTab === 'ttd-png' ? 'block' : 'hidden'}>
        <SignaturePngPanel
          isActive={subTab === 'ttd-png'}
          onDownloadReady={onRegisterPrimaryAction}
        />
      </div>

      {/* ================= SUB-TAB: TTD PDF (Preserved mounted) ================= */}
      <div className={subTab === 'ttd-pdf' ? 'block' : 'hidden'}>
        <PdfSignPanel
          isActive={subTab === 'ttd-pdf'}
          onDownloadReady={onRegisterPrimaryAction}
        />
      </div>

      {/* ================= SUB-TAB: ATUR HALAMAN PDF (Preserved mounted) ================= */}
      <div className={subTab === 'atur-pdf' ? 'block' : 'hidden'}>
        <PdfOrganizePanel
          isActive={subTab === 'atur-pdf'}
          onDownloadReady={onRegisterPrimaryAction}
        />
      </div>

      {/* ================= SUB-TAB 1: KOMPRES & OLAH GAMBAR ================= */}
      {subTab === 'gambar' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
          {/* Left: Preview & Upload */}
          <div className="space-y-4 xl:col-span-7">
            <input
              ref={imageInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                handleUploadImages(e.target.files);
                e.target.value = '';
              }}
            />

            {!selectedImage ? (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleUploadImages(e.dataTransfer.files);
                }}
                className="studio-dots rounded-2xl border-2 border-dashed border-slate-300/90 px-6 py-16 text-center shadow-sm"
              >
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200/80 bg-white text-blue-700 shadow-sm">
                  <ImageIcon className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-slate-900">
                  Tarik & lepas foto JPG/PNG/WebP di sini, atau pilih file
                </h2>
                <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
                  Dilengkapi mode Target Ukuran Anti-Pecah (200 KB / 500 KB / 1 MB) yang menjaga ketajaman detail foto.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => imageInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap transition-colors shadow-xs"
                  >
                    <Upload className="h-4 w-4" />
                    <span>Pilih Gambar</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleLoadSamplePhoto}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap transition-colors"
                  >
                    <span>Coba Pakai Foto Contoh</span>
                  </button>
                </div>
              </div>
            ) : (
              <section className="card-elevated overflow-hidden">
                {/* Preview Top Stats Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {selectedImage.name}
                      </p>
                      {sizeSavedPercent !== null && (
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                            sizeSavedPercent >= 0
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200/70'
                              : 'bg-amber-50 text-amber-700 border border-amber-200/70'
                          }`}
                        >
                          {sizeSavedPercent >= 0 ? (
                            <CheckCircle2 className="h-3 w-3" />
                          ) : (
                            <Info className="h-3 w-3" />
                          )}
                          <span>
                            {sizeSavedPercent >= 0
                              ? `Hemat ${sizeSavedPercent}%`
                              : `+${Math.abs(sizeSavedPercent)}%`}
                          </span>
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                      Asli: {formatBytes(selectedImage.originalSize)} ({selectedImage.originalWidth}×
                      {selectedImage.originalHeight}) · Hasil:{' '}
                      <span className="font-semibold text-slate-900">
                        {formatBytes(selectedImage.processedSize)}
                      </span>{' '}
                      ({selectedImage.processedWidth}×{selectedImage.processedHeight})
                      {imgSettings.format !== 'image/png' && (
                        <span> · Q{Math.round(appliedImgQuality * 100)}%</span>
                      )}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {/* Quick Original vs Result Sharpness Toggle */}
                    <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5">
                      <button
                        type="button"
                        onClick={() => setPreviewMode('result')}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                          previewMode === 'result'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Hasil
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewMode('original')}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                          previewMode === 'original'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Asli
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => imageInputRef.current?.click()}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      Tambah Foto
                    </button>
                    <button
                      type="button"
                      onClick={handleDownloadSelectedImage}
                      disabled={!selectedImage.processedBlob}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Unduh</span>
                    </button>
                  </div>
                </div>

                {/* Live Canvas Image Display */}
                <div className="studio-mat relative flex min-h-[380px] max-h-[520px] items-center justify-center p-6">
                  <img
                    src={
                      previewMode === 'original'
                        ? selectedImage.sourceUrl
                        : selectedImage.processedUrl || selectedImage.sourceUrl
                    }
                    alt={`Pratinjau ${selectedImage.name}`}
                    referrerPolicy="no-referrer"
                    className={`max-h-[460px] max-w-full rounded-lg object-contain shadow-sm transition-opacity duration-150 ${
                      isProcessingImg ? 'opacity-60' : 'opacity-100'
                    }`}
                  />
                </div>

                {/* Queue List when images loaded */}
                {images.length > 0 && (
                  <div className="border-t border-slate-100 px-5 py-3 flex items-center justify-between gap-3 overflow-x-auto">
                    <div className="flex items-center gap-2">
                      {images.map((item) => (
                        <div
                          key={item.id}
                          className={`inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs ${
                            item.id === selectedImage.id
                              ? 'border-blue-600 bg-blue-50/50 text-blue-900 font-medium'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => setSelectedImageId(item.id)}
                            className="max-w-[140px] truncate text-left"
                          >
                            {item.name}
                          </button>
                          <button
                            type="button"
                            onClick={() => removeImageItem(item.id)}
                            aria-label={`Hapus ${item.name}`}
                            className="text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                    {images.length > 1 && (
                      <button
                        type="button"
                        onClick={handleDownloadAllImages}
                        className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0"
                      >
                        Unduh Semua ({images.length})
                      </button>
                    )}
                  </div>
                )}
              </section>
            )}

            {imgError && <p className="text-xs font-medium text-red-600">{imgError}</p>}
          </div>

          {/* Right: Controls */}
          <aside className="card-elevated p-6 space-y-6 xl:col-span-5">
            {/* Format & Anti-Pecah Compression */}
            <div className="space-y-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                  <ImageIcon className="h-3.5 w-3.5" />
                </div>
                <h2 className="text-sm font-semibold text-slate-900">Kompresi Anti-Pecah & Format</h2>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { value: 'image/jpeg', label: 'JPG (Standar)' },
                    { value: 'image/webp', label: 'WebP (Hemat)' },
                    { value: 'image/png', label: 'PNG (Lossless)' },
                  ] as { value: ImageOutputFormat; label: string }[]
                ).map((fmt) => (
                  <button
                    key={fmt.value}
                    type="button"
                    onClick={() => setImgSettings((s) => ({ ...s, format: fmt.value }))}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                      imgSettings.format === fmt.value
                        ? 'border-blue-700 bg-blue-700 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {fmt.label}
                  </button>
                ))}
              </div>

              {/* Smart Target Size Selector */}
              {imgSettings.format !== 'image/png' && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-slate-600">
                      Target Ukuran Otomatis (Jaga Ketajaman)
                    </span>
                    <span className="text-xs text-slate-400">
                      {imgSettings.targetSizeKB > 0
                        ? `Maks ${imgSettings.targetSizeKB} KB`
                        : 'Mode Manual'}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[
                      { kb: 0, label: 'Manual' },
                      { kb: 200, label: '≤ 200 KB' },
                      { kb: 500, label: '≤ 500 KB' },
                      { kb: 1000, label: '≤ 1 MB' },
                    ].map((preset) => (
                      <button
                        key={preset.kb}
                        type="button"
                        onClick={() => setImgSettings((s) => ({ ...s, targetSizeKB: preset.kb }))}
                        className={`rounded-lg border px-2 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                          imgSettings.targetSizeKB === preset.kb
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>

                  {imgSettings.targetSizeKB > 0 ? (
                    <div className="flex items-center gap-2 pt-1">
                      <label className="text-xs text-slate-600 whitespace-nowrap">
                        Target kustom (KB):
                      </label>
                      <input
                        type="number"
                        min={50}
                        max={10000}
                        step={50}
                        value={imgSettings.targetSizeKB}
                        onChange={(e) =>
                          setImgSettings((s) => ({
                            ...s,
                            targetSizeKB: Math.max(50, Number(e.target.value) || 200),
                          }))
                        }
                        className="w-28 rounded-lg border border-slate-200 px-2.5 py-1.5 text-right font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                      <span className="text-xs text-slate-500">
                        Kualitas dijaga ≥ 72% agar tidak pecah.
                      </span>
                    </div>
                  ) : (
                    <div>
                      <div className="flex items-center justify-between text-xs mb-1.5">
                        <span className="font-medium text-slate-600">
                          Kualitas Kompresi (Disarankan 80–90%)
                        </span>
                        <span className="font-mono font-semibold text-slate-900 tabular-nums">
                          {Math.round(imgSettings.quality * 100)}%
                        </span>
                      </div>
                      <input
                        type="range"
                        min={0.5}
                        max={1}
                        step={0.01}
                        value={imgSettings.quality}
                        onChange={(e) =>
                          setImgSettings((s) => ({ ...s, quality: parseFloat(e.target.value) }))
                        }
                        className="w-full accent-blue-700"
                      />
                    </div>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Lebar Maksimal (Resize Halus)
                </label>
                <select
                  value={imgSettings.maxWidth}
                  onChange={(e) =>
                    setImgSettings((s) => ({ ...s, maxWidth: Number(e.target.value) }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value={0}>Ukuran Asli (Tanpa Resize)</option>
                  <option value={2048}>Cetak / Tajam Tinggi — 2048 px</option>
                  <option value={1600}>Dokumen & Web Tajam — 1600 px</option>
                  <option value={1280}>Standar Web — 1280 px</option>
                  <option value={1080}>Media Sosial — 1080 px</option>
                </select>
              </div>

              <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-3">
                <label className="flex items-start gap-2.5 text-xs text-slate-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={imgSettings.stripExif !== false}
                    onChange={(e) =>
                      setImgSettings((s) => ({ ...s, stripExif: e.target.checked }))
                    }
                    className="mt-0.5 rounded border-slate-300 text-blue-700"
                  />
                  <span>
                    <span className="font-semibold text-slate-900 block">
                      Hapus Metadata EXIF (Lokasi GPS & Info Kamera)
                    </span>
                    <span className="text-[11px] text-slate-600">
                      {imgSettings.stripExif !== false
                        ? 'Aktif: foto diekspor ulang bersih tanpa koordinat GPS, model HP, atau tanggal asli.'
                        : 'Dicatat: proses kompresi kanvas browser secara aman tetap menulis file baru tanpa data EXIF pribadi.'}
                    </span>
                  </span>
                </label>
              </div>
            </div>

            {/* Crop & Transform */}
            <div className="pt-5 border-t border-slate-100 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-slate-900">Potong Rasio & Orientasi</h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setImgSettings((s) => ({
                        ...s,
                        rotation: ((s.rotation + 90) % 360) as 0 | 90 | 180 | 270,
                      }))
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <RotateCw className="h-3.5 w-3.5" />
                    <span>Putar 90°</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setImgSettings((s) => ({ ...s, flipHorizontal: !s.flipHorizontal }))
                    }
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap ${
                      imgSettings.flipHorizontal
                        ? 'border-blue-700 bg-blue-50 text-blue-800'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <FlipHorizontal2 className="h-3.5 w-3.5" />
                    <span>Balik</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 'original', label: 'Asli' },
                    { id: '1:1', label: '1:1 Feed' },
                    { id: '4:5', label: '4:5 IG' },
                    { id: '16:9', label: '16:9 Slide' },
                    { id: '9:16', label: '9:16 Reels' },
                    { id: '3:2', label: '3:2 Foto' },
                  ] as { id: CropPreset; label: string }[]
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => setImgSettings((s) => ({ ...s, cropPreset: preset.id }))}
                    className={`rounded-lg border px-2.5 py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                      imgSettings.cropPreset === preset.id
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              {imgSettings.cropPreset !== 'original' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Fokus Area Potong
                  </label>
                  <select
                    value={imgSettings.cropGravity}
                    onChange={(e) =>
                      setImgSettings((s) => ({ ...s, cropGravity: e.target.value as CropGravity }))
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="center">Tengah</option>
                    <option value="top">Atas</option>
                    <option value="bottom">Bawah</option>
                    <option value="left">Kiri</option>
                    <option value="right">Kanan</option>
                  </select>
                </div>
              )}
            </div>

            {/* Watermark */}
            <div className="pt-5 border-t border-slate-100 space-y-3.5">
              <h2 className="text-sm font-semibold text-slate-900">Watermark Teks (Opsional)</h2>
              <input
                type="text"
                value={imgSettings.watermarkText}
                onChange={(e) => setImgSettings((s) => ({ ...s, watermarkText: e.target.value }))}
                placeholder="Contoh: © Nama Anda atau UNTUK VERIFIKASI"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
              />
              {imgSettings.watermarkText.trim() && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Posisi</label>
                    <select
                      value={imgSettings.watermarkPosition}
                      onChange={(e) =>
                        setImgSettings((s) => ({
                          ...s,
                          watermarkPosition: e.target.value as WatermarkPosition,
                        }))
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
                    >
                      <option value="bottom-right">Bawah Kanan</option>
                      <option value="bottom-left">Bawah Kiri</option>
                      <option value="center">Tengah</option>
                      <option value="tile">Pola Diagonal</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 mb-1">Warna</label>
                    <select
                      value={imgSettings.watermarkColor}
                      onChange={(e) =>
                        setImgSettings((s) => ({
                          ...s,
                          watermarkColor: e.target.value as 'white' | 'black',
                        }))
                      }
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
                    >
                      <option value="white">Putih</option>
                      <option value="black">Hitam Gelap</option>
                    </select>
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-600">Transparansi</span>
                      <span className="font-mono tabular-nums">
                        {Math.round(imgSettings.watermarkOpacity * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.1}
                      max={1}
                      step={0.05}
                      value={imgSettings.watermarkOpacity}
                      onChange={(e) =>
                        setImgSettings((s) => ({
                          ...s,
                          watermarkOpacity: parseFloat(e.target.value),
                        }))
                      }
                      className="w-full accent-blue-700"
                    />
                  </div>
                  <div>
                    <div className="flex justify-between text-xs mb-1">
                      <span className="text-slate-600">Ukuran Teks</span>
                      <span className="font-mono tabular-nums">{imgSettings.watermarkSize}</span>
                    </div>
                    <input
                      type="range"
                      min={14}
                      max={64}
                      step={2}
                      value={imgSettings.watermarkSize}
                      onChange={(e) =>
                        setImgSettings((s) => ({
                          ...s,
                          watermarkSize: parseInt(e.target.value, 10),
                        }))
                      }
                      className="w-full accent-blue-700"
                    />
                  </div>
                </div>
              )}
            </div>
          </aside>
        </div>
      )}

      {/* ================= SUB-TAB 2: KOMPRES PDF ANTI-PECAH ================= */}
      {subTab === 'kompres-pdf' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
          <input
            ref={compressPdfInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => {
              handleLoadCompressPdf(e.target.files);
              e.target.value = '';
            }}
          />

          {/* Left: Upload, Preview & Result */}
          <div className="space-y-4 xl:col-span-7">
            {!compressPdfFile ? (
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleLoadCompressPdf(e.dataTransfer.files);
                }}
                className="studio-dots rounded-2xl border-2 border-dashed border-slate-300/90 px-6 py-16 text-center shadow-sm"
              >
                <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200/80 bg-white text-blue-700 shadow-sm">
                  <FileArchive className="h-6 w-6" />
                </div>
                <h2 className="mt-4 text-base font-semibold text-slate-900">
                  Kompres File PDF Tanpa Bikin Teks & Gambar Pecah
                </h2>
                <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
                  Cocok untuk mengecilkan PDF scan ijazah, berkas lamaran, CPNS/BUMN, atau laporan bergambar besar agar lolos batas unggah dengan tetap tajam.
                </p>
                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => compressPdfInputRef.current?.click()}
                    className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap transition-colors shadow-xs"
                  >
                    <Upload className="h-4 w-4" />
                    <span>Pilih File PDF</span>
                  </button>
                  <button
                    type="button"
                    disabled={pdfBusy}
                    onClick={handleLoadSamplePdfForCompress}
                    className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap transition-colors"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{pdfBusy ? 'Menyiapkan...' : 'Coba Pakai PDF Contoh'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <section className="card-elevated overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {compressPdfFile.name}
                    </p>
                    <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                      {compressPdfFile.pageCount} halaman · Ukuran asli{' '}
                      {formatBytes(compressPdfFile.size)}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => compressPdfInputRef.current?.click()}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      Ganti PDF
                    </button>
                    {pdfCompResult && (
                      <button
                        type="button"
                        onClick={handleDownloadCompressedPdf}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Unduh PDF</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Progress Indicator */}
                {pdfCompProgress && (
                  <div className="border-b border-slate-100 bg-slate-50 px-5 py-4 space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-700">{pdfCompProgress.label}</span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums">
                        {pdfCompProgress.percent}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                      <div
                        className="h-full bg-blue-700 transition-all duration-150"
                        style={{ width: `${pdfCompProgress.percent}%` }}
                      />
                    </div>
                  </div>
                )}

                {/* Compression Result Summary */}
                {pdfCompResult && (
                  <div className="border-b border-slate-100 px-5 py-4 bg-slate-50/70">
                    <div className="grid grid-cols-3 gap-4">
                      <div>
                        <p className="text-xs text-slate-500">Ukuran Asli</p>
                        <p className="mt-0.5 font-mono text-base font-semibold text-slate-700 tabular-nums">
                          {formatBytes(pdfCompResult.originalSize)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Hasil Kompres</p>
                        <p className="mt-0.5 font-mono text-base font-semibold text-slate-900 tabular-nums">
                          {formatBytes(pdfCompResult.compressedSize)}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Penghematan</p>
                        <div className="mt-1">
                          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200/80 bg-emerald-50 px-2.5 py-1 font-mono text-xs font-semibold text-emerald-700 tabular-nums">
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                            <span>
                              {pdfCompResult.keptOriginalBecauseSmaller
                                ? '0% (Sudah optimal)'
                                : `Hemat ${pdfSavedPercent}%`}
                            </span>
                          </span>
                        </div>
                      </div>
                    </div>
                    <p className="mt-2.5 text-xs text-slate-600">
                      Metode: <span className="font-medium text-slate-900">{pdfCompResult.methodUsed}</span>
                    </p>
                  </div>
                )}

                {/* Visual Clarity Preview of Page 1 */}
                <div className="p-6 bg-slate-100/70">
                  <div className="flex items-center justify-between mb-3">
                    <p className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                      <Eye className="h-3.5 w-3.5" />
                      <span>
                        {pdfCompResult
                          ? 'Pratinjau Ketajaman Halaman 1 (Hasil Kompres)'
                          : 'Pratinjau Halaman 1 (Dokumen Asli)'}
                      </span>
                    </p>
                  </div>
                  <div className="flex min-h-[300px] max-h-[460px] items-center justify-center rounded-lg border border-slate-200 bg-white p-4 overflow-hidden">
                    {pdfCompResult?.previewDataUrl || compressPdfOrigPreview ? (
                      <img
                        src={pdfCompResult?.previewDataUrl || compressPdfOrigPreview || ''}
                        alt="Pratinjau halaman pertama PDF"
                        referrerPolicy="no-referrer"
                        className="max-h-[420px] max-w-full object-contain shadow-xs"
                      />
                    ) : (
                      <p className="text-xs text-slate-500">
                        Pratinjau halaman akan tampil di sini setelah file dimuat.
                      </p>
                    )}
                  </div>
                </div>
              </section>
            )}

            {pdfNotice && <p className="text-xs font-medium text-red-600">{pdfNotice}</p>}
          </div>

          {/* Right: PDF Compression Options */}
          <aside className="card-elevated p-6 space-y-5 xl:col-span-5">
            <div className="flex items-start gap-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700 shrink-0 mt-0.5">
                <FileArchive className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Pilih Profil Kompresi</h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Sistem otomatis membandingkan dengan file asli sehingga hasil tidak akan pernah lebih besar dari aslinya.
                </p>
              </div>
            </div>

            <div className="space-y-2.5">
              {(
                [
                  {
                    id: 'balanced',
                    title: 'Seimbang Anti-Pecah (Rekomendasi)',
                    desc: '150 DPI · Kualitas 82%. Cepat 1 kali proses, mengecilkan PDF scan/foto secara drastis dengan tulisan tetap tajam.',
                  },
                  {
                    id: 'target',
                    title: 'Target Ukuran Kustom (Atur KB / MB)',
                    desc: 'Tentukan ukuran hasil kompres yang kamu inginkan (misal 200 KB, 500 KB, 1.5 MB, atau 5 MB) dengan kalibrasi cepat.',
                  },
                  {
                    id: 'high-sharp',
                    title: 'Super Tajam untuk Cetak / Ijazah',
                    desc: '190 DPI · Kualitas 87%. Menjaga detail kecil, stempel, dan tanda tangan tetap sangat jernih.',
                  },
                  {
                    id: 'lossless',
                    title: 'Lossless Struktur (Teks 100% Vektor)',
                    desc: 'Membersihkan objek tak terpakai & memadatkan stream tanpa mengubah resolusi teks/gambar sedikit pun.',
                  },
                ] as { id: PdfCompressionMode; title: string; desc: string }[]
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setPdfCompMode(opt.id)}
                  className={`w-full rounded-lg border p-3.5 text-left transition-colors ${
                    pdfCompMode === opt.id
                      ? 'border-blue-700 bg-blue-50/50'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <p className="text-xs font-semibold text-slate-900">{opt.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">{opt.desc}</p>
                </button>
              ))}
            </div>

            {pdfCompMode === 'target' && (
              <div className="space-y-3 pt-3 border-t border-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <label className="block text-xs font-medium text-slate-700">
                    Target Ukuran Maksimal PDF
                  </label>
                  <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                    {pdfTargetKB >= 1024
                      ? `${(pdfTargetKB / 1024).toFixed(pdfTargetKB % 1024 === 0 ? 0 : 2)} MB`
                      : `${pdfTargetKB} KB`}
                  </span>
                </div>

                <div className="grid grid-cols-5 gap-1.5">
                  {[
                    { kb: 200, unit: 'KB' as const, text: '200', label: '200 KB' },
                    { kb: 500, unit: 'KB' as const, text: '500', label: '500 KB' },
                    { kb: 1024, unit: 'MB' as const, text: '1', label: '1 MB' },
                    { kb: 2048, unit: 'MB' as const, text: '2', label: '2 MB' },
                    { kb: 5120, unit: 'MB' as const, text: '5', label: '5 MB' },
                  ].map((p) => {
                    const isActive = Math.abs(pdfTargetKB - p.kb) < 15;
                    return (
                      <button
                        key={p.label}
                        type="button"
                        onClick={() => {
                          setPdfTargetKB(p.kb);
                          setPdfTargetUnit(p.unit);
                          setPdfTargetInput(p.text);
                        }}
                        className={`rounded-lg border py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                          isActive
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-600 shrink-0">Ukuran kustom:</span>
                  <div className="flex flex-1 items-center gap-1.5">
                    <input
                      type="number"
                      min={pdfTargetUnit === 'KB' ? 50 : 0.1}
                      max={pdfTargetUnit === 'KB' ? 51200 : 50}
                      step={pdfTargetUnit === 'KB' ? 50 : 0.1}
                      value={pdfTargetInput}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setPdfTargetInput(raw);
                        const num = parseFloat(raw);
                        if (!Number.isNaN(num) && num > 0) {
                          const nextKb =
                            pdfTargetUnit === 'MB' ? Math.round(num * 1024) : Math.round(num);
                          setPdfTargetKB(Math.min(51200, Math.max(50, nextKb)));
                        }
                      }}
                      onBlur={() => {
                        const clamped = Math.min(51200, Math.max(50, pdfTargetKB));
                        setPdfTargetKB(clamped);
                        setPdfTargetInput(
                          pdfTargetUnit === 'MB'
                            ? String(Number((clamped / 1024).toFixed(2)))
                            : String(clamped)
                        );
                      }}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-right font-mono text-xs tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                    <div className="inline-flex rounded-lg border border-slate-200 bg-slate-50 p-0.5 shrink-0">
                      {(['KB', 'MB'] as const).map((unit) => (
                        <button
                          key={unit}
                          type="button"
                          onClick={() => {
                            if (pdfTargetUnit === unit) return;
                            setPdfTargetUnit(unit);
                            setPdfTargetInput(
                              unit === 'MB'
                                ? String(Number((pdfTargetKB / 1024).toFixed(2)))
                                : String(pdfTargetKB)
                            );
                          }}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                            pdfTargetUnit === unit
                              ? 'bg-white text-slate-900 shadow-2xs'
                              : 'text-slate-500 hover:text-slate-800'
                          }`}
                        >
                          {unit}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {compressPdfFile && (
                  <p className="text-[11px] leading-relaxed text-slate-500 tabular-nums">
                    {compressPdfFile.size <= pdfTargetKB * 1024
                      ? `Ukuran file asli (${formatBytes(compressPdfFile.size)}) sudah berada di bawah target pilihanmu.`
                      : `Dari ${formatBytes(compressPdfFile.size)} → target ≤ ${
                          pdfTargetKB >= 1024
                            ? `${(pdfTargetKB / 1024).toFixed(pdfTargetKB % 1024 === 0 ? 0 : 2)} MB`
                            : `${pdfTargetKB} KB`
                        } (perlu hemat ~${Math.max(
                          1,
                          Math.round(
                            ((compressPdfFile.size - pdfTargetKB * 1024) /
                              compressPdfFile.size) *
                              100
                          )
                        )}%).`}
                  </p>
                )}
              </div>
            )}

            <label className="flex items-center gap-2.5 pt-2 border-t border-slate-100 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={pdfStripMeta}
                onChange={(e) => setPdfStripMeta(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>Hapus metadata tersembunyi (penulis & riwayat software)</span>
            </label>

            <button
              type="button"
              disabled={!compressPdfFile || pdfBusy}
              onClick={handleRunPdfCompress}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap transition-colors"
            >
              <FileArchive className="h-4 w-4" />
              <span>{pdfBusy ? 'Sedang Mengompres PDF...' : 'Kompres PDF Sekarang'}</span>
            </button>
          </aside>
        </div>
      )}

      {/* ================= SUB-TAB 3: GABUNG PDF ================= */}
      {subTab === 'gabung-pdf' && (
        <section className="card-elevated p-6 space-y-5">
          <input
            ref={mergePdfInputRef}
            type="file"
            accept="application/pdf"
            multiple
            className="hidden"
            onChange={(e) => {
              handleAddMergePdfs(e.target.files);
              e.target.value = '';
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700 shrink-0">
                <Layers className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Gabungkan Beberapa File PDF</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Atur urutan dokumen lalu gabungkan menjadi satu berkas PDF utuh langsung di browser.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => mergePdfInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <FilePlus2 className="h-3.5 w-3.5" />
                <span>Tambah PDF</span>
              </button>
              <button
                type="button"
                disabled={mergePdfs.length < 2 || pdfBusy}
                onClick={handleExecuteMergePdf}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap"
              >
                <Layers className="h-3.5 w-3.5" />
                <span>{pdfBusy ? 'Memproses...' : 'Gabungkan & Unduh'}</span>
              </button>
            </div>
          </div>

          {mergePdfs.length === 0 ? (
            <div className="py-12 text-center">
              <p className="text-sm text-slate-500 mb-4">
                Belum ada file PDF dipilih. Pilih minimal 2 file PDF untuk digabungkan.
              </p>
              <button
                type="button"
                onClick={() => mergePdfInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Upload className="h-4 w-4" />
                <span>Pilih File PDF</span>
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {mergePdfs.map((item, idx) => (
                <div key={item.id} className="flex items-center justify-between gap-4 py-3">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-900">
                      {idx + 1}. {item.name}
                    </p>
                    <p className="font-mono text-xs text-slate-500 tabular-nums">
                      {item.pageCount} halaman · {formatBytes(item.size)}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => moveMergePdf(idx, -1)}
                      aria-label="Naikkan urutan"
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === mergePdfs.length - 1}
                      onClick={() => moveMergePdf(idx, 1)}
                      aria-label="Turunkan urutan"
                      className="rounded p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-30"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setMergePdfs((p) => p.filter((x) => x.id !== item.id))}
                      aria-label="Hapus file"
                      className="rounded p-1.5 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {pdfNotice && <p className="text-xs font-medium text-blue-800">{pdfNotice}</p>}
        </section>
      )}

      {/* ================= SUB-TAB 4: PECAH PDF ================= */}
      {subTab === 'pecah-pdf' && (
        <section className="card-elevated p-6 space-y-5">
          <input
            ref={splitPdfInputRef}
            type="file"
            accept="application/pdf"
            className="hidden"
            onChange={(e) => {
              handleLoadSplitPdf(e.target.files);
              e.target.value = '';
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700 shrink-0">
                <Scissors className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Pecah / Ambil Halaman PDF</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih halaman tertentu dari dokumen PDF untuk diekspor menjadi berkas terpisah.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => splitPdfInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
            >
              <Upload className="h-3.5 w-3.5" />
              <span>{splitPdf ? 'Ganti File PDF' : 'Pilih File PDF'}</span>
            </button>
          </div>

          {!splitPdf ? (
            <div className="py-12 text-center">
              <p className="text-sm text-slate-500 mb-4">
                Unggah satu file PDF untuk mengambil rentang halaman tertentu.
              </p>
              <button
                type="button"
                onClick={() => splitPdfInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Upload className="h-4 w-4" />
                <span>Pilih File PDF</span>
              </button>
            </div>
          ) : (
            <div className="max-w-lg space-y-4">
              <div>
                <p className="text-sm font-medium text-slate-900">{splitPdf.name}</p>
                <p className="font-mono text-xs text-slate-500 tabular-nums">
                  Total {splitPdf.pageCount} halaman · {formatBytes(splitPdf.size)}
                </p>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Halaman yang ingin diambil (pisahkan dengan koma atau tanda hubung)
                </label>
                <input
                  type="text"
                  value={splitRange}
                  onChange={(e) => setSplitRange(e.target.value)}
                  placeholder="Contoh: 1-3, 5"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <button
                type="button"
                disabled={pdfBusy}
                onClick={handleExecuteSplitPdf}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap"
              >
                <Scissors className="h-3.5 w-3.5" />
                <span>{pdfBusy ? 'Mengekstrak...' : 'Ekstrak & Unduh PDF'}</span>
              </button>
            </div>
          )}

          {pdfNotice && <p className="text-xs font-medium text-blue-800">{pdfNotice}</p>}
        </section>
      )}

      {/* ================= SUB-TAB 5: GAMBAR KE PDF ================= */}
      {subTab === 'gambar-ke-pdf' && (
        <section className="card-elevated p-6 space-y-5">
          <input
            ref={imgToPdfInputRef}
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={(e) => {
              handleAddPdfImages(e.target.files);
              e.target.value = '';
            }}
          />

          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-100">
            <div className="flex items-start gap-3">
              <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-50 text-blue-700 shrink-0">
                <FilePlus2 className="h-4 w-4" />
              </div>
              <div>
                <h2 className="text-base font-semibold text-slate-900">Ubah Gambar Menjadi PDF</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Cocok untuk menggabungkan foto scan KTP, berkas lamaran, atau catatan menjadi satu PDF rapi.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => imgToPdfInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Tambah Gambar</span>
              </button>
              <button
                type="button"
                disabled={pdfImages.length === 0 || pdfBusy}
                onClick={handleExecuteImagesToPdf}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{pdfBusy ? 'Membuat PDF...' : 'Buat & Unduh PDF'}</span>
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 max-w-xl">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Ukuran Halaman
              </label>
              <select
                value={pdfPageMode}
                onChange={(e) =>
                  setPdfPageMode(e.target.value as 'a4-portrait' | 'a4-landscape' | 'fit')
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value="a4-portrait">A4 Vertikal (Portrait)</option>
                <option value="a4-landscape">A4 Mendatar (Landscape)</option>
                <option value="fit">Sesuai Dimensi Asli Gambar</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">Margin Tepi</label>
              <select
                value={pdfMargin}
                onChange={(e) => setPdfMargin(Number(e.target.value))}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900"
              >
                <option value={0}>Tanpa Margin (Penuh)</option>
                <option value={16}>Tipis (16 pt)</option>
                <option value={24}>Standar (24 pt)</option>
                <option value={40}>Lebar (40 pt)</option>
              </select>
            </div>
          </div>

          {pdfImages.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-slate-500 mb-4">
                Belum ada gambar. Pilih satu atau beberapa foto untuk dikonversi menjadi PDF.
              </p>
              <button
                type="button"
                onClick={() => imgToPdfInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-xs font-medium text-white hover:bg-slate-800"
              >
                <Upload className="h-4 w-4" />
                <span>Pilih Gambar</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              {pdfImages.map((img, idx) => (
                <div
                  key={img.id}
                  className="overflow-hidden rounded-lg border border-slate-200 bg-slate-50"
                >
                  <div className="aspect-[4/3] bg-slate-100 overflow-hidden">
                    <img
                      src={img.url}
                      alt={img.name}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 px-3 py-2 bg-white border-t border-slate-100">
                    <p className="truncate text-xs font-medium text-slate-800">
                      {idx + 1}. {img.name}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        URL.revokeObjectURL(img.url);
                        setPdfImages((p) => p.filter((x) => x.id !== img.id));
                      }}
                      aria-label={`Hapus ${img.name}`}
                      className="text-slate-400 hover:text-red-600 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {pdfNotice && <p className="text-xs font-medium text-blue-800">{pdfNotice}</p>}
        </section>
      )}
    </div>
  );
};
