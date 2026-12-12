import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  ArrowDown,
  ArrowUp,
  Download,
  FilePlus2,
  Plus,
  RotateCcw,
  ScanLine,
  Trash2,
  Upload,
} from 'lucide-react';
import { createId } from '../utils/format';

interface DocScanPanelProps {
  isActive: boolean;
  onDownloadReady?: (action: { label: string; onClick: () => void } | null) => void;
}

type ScanFilter = 'original' | 'magic-color' | 'bw-sharp' | 'grayscale';
type ScanPaperPreset = 'auto' | 'ktp' | 'a4-portrait' | 'f4-portrait' | 'a4-landscape';

interface Point2D {
  x: number; // normalized 0..1
  y: number; // normalized 0..1
}

interface ScannedPage {
  id: string;
  name: string;
  dataUrl: string;
  width: number;
  height: number;
}

const DEFAULT_CORNERS: [Point2D, Point2D, Point2D, Point2D] = [
  { x: 0.08, y: 0.08 }, // top-left
  { x: 0.92, y: 0.08 }, // top-right
  { x: 0.92, y: 0.92 }, // bottom-right
  { x: 0.08, y: 0.92 }, // bottom-left
];

function solveLinear8(A: number[][], b: number[]): number[] | null {
  const n = 8;
  const M = A.map((row, i) => [...row, b[i]]);
  for (let col = 0; col < n; col++) {
    let maxRow = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[maxRow][col])) maxRow = r;
    }
    if (Math.abs(M[maxRow][col]) < 1e-10) return null;
    [M[col], M[maxRow]] = [M[maxRow], M[col]];
    const pivot = M[col][col];
    for (let j = col; j <= n; j++) M[col][j] /= pivot;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j <= n; j++) M[r][j] -= factor * M[col][j];
    }
  }
  return M.map((row) => row[n]);
}

/**
 * Computes homography mapping destination (u,v) -> source (x,y)
 */
function computeHomographyDstToSrc(
  dstW: number,
  dstH: number,
  srcPts: [Point2D, Point2D, Point2D, Point2D]
): number[] | null {
  const dstPts = [
    { x: 0, y: 0 },
    { x: dstW, y: 0 },
    { x: dstW, y: dstH },
    { x: 0, y: dstH },
  ];
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const u = dstPts[i].x;
    const v = dstPts[i].y;
    const x = srcPts[i].x;
    const y = srcPts[i].y;
    A.push([u, v, 1, 0, 0, 0, -x * u, -x * v]);
    b.push(x);
    A.push([0, 0, 0, u, v, 1, -y * u, -y * v]);
    b.push(y);
  }
  const h = solveLinear8(A, b);
  if (!h) return null;
  return [...h, 1];
}

function getTargetDimensions(
  srcW: number,
  srcH: number,
  corners: [Point2D, Point2D, Point2D, Point2D],
  preset: ScanPaperPreset
): { outW: number; outH: number } {
  const px = corners.map((c) => ({ x: c.x * srcW, y: c.y * srcH }));
  const topW = Math.hypot(px[1].x - px[0].x, px[1].y - px[0].y);
  const botW = Math.hypot(px[2].x - px[3].x, px[2].y - px[3].y);
  const leftH = Math.hypot(px[3].x - px[0].x, px[3].y - px[0].y);
  const rightH = Math.hypot(px[2].x - px[1].x, px[2].y - px[1].y);

  const avgW = Math.max(200, (topW + botW) / 2);
  const avgH = Math.max(200, (leftH + rightH) / 2);

  let ratio = avgW / avgH;
  if (preset === 'ktp') ratio = 85.6 / 54;
  else if (preset === 'a4-portrait') ratio = 210 / 297;
  else if (preset === 'f4-portrait') ratio = 215 / 330;
  else if (preset === 'a4-landscape') ratio = 297 / 210;

  const longSide = Math.min(1600, Math.max(960, Math.round(Math.max(avgW, avgH))));
  if (ratio >= 1) {
    return { outW: longSide, outH: Math.max(120, Math.round(longSide / ratio)) };
  }
  return { outW: Math.max(120, Math.round(longSide * ratio)), outH: longSide };
}

function applyScanFilter(imageData: ImageData, filter: ScanFilter, contrastBoost: number) {
  if (filter === 'original') return;
  const { width, height, data } = imageData;
  const n = width * height;

  if (filter === 'bw-sharp') {
    const gray = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      const idx = i * 4;
      gray[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
    }

    // Integral image for fast local adaptive thresholding (shadow removal)
    const integral = new Float64Array((width + 1) * (height + 1));
    for (let y = 1; y <= height; y++) {
      let rowSum = 0;
      for (let x = 1; x <= width; x++) {
        rowSum += gray[(y - 1) * width + (x - 1)];
        integral[y * (width + 1) + x] = integral[(y - 1) * (width + 1) + x] + rowSum;
      }
    }

    const r = Math.max(10, Math.round(Math.min(width, height) * 0.035));
    const bias = 10 + (1 - contrastBoost) * 14;
    for (let y = 0; y < height; y++) {
      const y0 = Math.max(0, y - r);
      const y1 = Math.min(height, y + r + 1);
      for (let x = 0; x < width; x++) {
        const x0 = Math.max(0, x - r);
        const x1 = Math.min(width, x + r + 1);
        const count = (x1 - x0) * (y1 - y0);
        const sum =
          integral[y1 * (width + 1) + x1] -
          integral[y0 * (width + 1) + x1] -
          integral[y1 * (width + 1) + x0] +
          integral[y0 * (width + 1) + x0];
        const localMean = sum / count;
        const val = gray[y * width + x];
        const diff = localMean - val;
        let out = 255;
        if (diff > bias) {
          out = Math.max(0, Math.round(255 - (diff - bias) * (8 + contrastBoost * 10)));
        }
        const idx = (y * width + x) * 4;
        data[idx] = out;
        data[idx + 1] = out;
        data[idx + 2] = out;
      }
    }
    return;
  }

  // Magic Color or Grayscale document enhancement (shadow normalization via local white point)
  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const idx = i * 4;
    lum[i] = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
  }

  // Downsampled background estimate (block grid)
  const block = Math.max(16, Math.round(Math.min(width, height) / 24));
  const gw = Math.ceil(width / block);
  const gh = Math.ceil(height / block);
  const bgGrid = new Float32Array(gw * gh);
  for (let gy = 0; gy < gh; gy++) {
    for (let gx = 0; gx < gw; gx++) {
      let maxLum = 120;
      const yStart = gy * block;
      const yEnd = Math.min(height, yStart + block);
      const xStart = gx * block;
      const xEnd = Math.min(width, xStart + block);
      for (let y = yStart; y < yEnd; y += 2) {
        for (let x = xStart; x < xEnd; x += 2) {
          const v = lum[y * width + x];
          if (v > maxLum) maxLum = v;
        }
      }
      bgGrid[gy * gw + gx] = maxLum;
    }
  }

  const contrast = 1.15 + contrastBoost * 0.45;
  for (let y = 0; y < height; y++) {
    const gy = Math.min(gh - 1, Math.floor(y / block));
    for (let x = 0; x < width; x++) {
      const gx = Math.min(gw - 1, Math.floor(x / block));
      const localWhite = Math.max(95, bgGrid[gy * gw + gx]);
      const idx = (y * width + x) * 4;
      const gain = 250 / localWhite;

      if (filter === 'grayscale') {
        const g = Math.min(255, Math.max(0, (lum[y * width + x] * gain - 128) * contrast + 136));
        data[idx] = g;
        data[idx + 1] = g;
        data[idx + 2] = g;
      } else {
        // Magic Color: preserve ink hue while lifting paper background cleanly to bright white
        let r = data[idx] * gain;
        let g = data[idx + 1] * gain;
        let b = data[idx + 2] * gain;
        r = (r - 128) * contrast + 135;
        g = (g - 128) * contrast + 135;
        b = (b - 128) * contrast + 135;
        data[idx] = Math.min(255, Math.max(0, r));
        data[idx + 1] = Math.min(255, Math.max(0, g));
        data[idx + 2] = Math.min(255, Math.max(0, b));
      }
    }
  }
}

export const DocScanPanel: React.FC<DocScanPanelProps> = ({ isActive, onDownloadReady }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const sourceImgRef = useRef<HTMLImageElement | null>(null);

  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState<string>('dokumen-scan');
  const [sourceDims, setSourceDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [corners, setCorners] = useState<[Point2D, Point2D, Point2D, Point2D]>(DEFAULT_CORNERS);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);

  const [filter, setFilter] = useState<ScanFilter>('magic-color');
  const [paperPreset, setPaperPreset] = useState<ScanPaperPreset>('a4-portrait');
  const [contrastBoost, setContrastBoost] = useState<number>(0.65);

  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultDims, setResultDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [busy, setBusy] = useState(false);

  const handleLoadImage = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result as string;
      const img = new Image();
      img.onload = () => {
        sourceImgRef.current = img;
        setSourceUrl(dataUrl);
        setSourceName(file.name.replace(/\.[^/.]+$/, ''));
        setSourceDims({ w: img.naturalWidth, h: img.naturalHeight });
        setCorners(DEFAULT_CORNERS);
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  // Re-render warped scan result whenever corners/filter/preset change
  useEffect(() => {
    const img = sourceImgRef.current;
    if (!sourceUrl || !img || !sourceDims.w) return;

    let cancelled = false;
    const timer = window.setTimeout(() => {
      // Draw source to offscreen canvas
      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = img.naturalWidth;
      srcCanvas.height = img.naturalHeight;
      const sCtx = srcCanvas.getContext('2d');
      if (!sCtx) return;
      sCtx.drawImage(img, 0, 0);
      const srcData = sCtx.getImageData(0, 0, srcCanvas.width, srcCanvas.height);

      const { outW, outH } = getTargetDimensions(
        srcCanvas.width,
        srcCanvas.height,
        corners,
        paperPreset
      );
      const srcPts: [Point2D, Point2D, Point2D, Point2D] = [
        { x: corners[0].x * srcCanvas.width, y: corners[0].y * srcCanvas.height },
        { x: corners[1].x * srcCanvas.width, y: corners[1].y * srcCanvas.height },
        { x: corners[2].x * srcCanvas.width, y: corners[2].y * srcCanvas.height },
        { x: corners[3].x * srcCanvas.width, y: corners[3].y * srcCanvas.height },
      ];
      const H = computeHomographyDstToSrc(outW, outH, srcPts);
      if (!H) return;

      const outCanvas = document.createElement('canvas');
      outCanvas.width = outW;
      outCanvas.height = outH;
      const oCtx = outCanvas.getContext('2d');
      if (!oCtx) return;
      const outImg = oCtx.createImageData(outW, outH);

      const sW = srcCanvas.width;
      const sH = srcCanvas.height;
      const sBuf = srcData.data;
      const dBuf = outImg.data;

      for (let v = 0; v < outH; v++) {
        for (let u = 0; u < outW; u++) {
          const denom = H[6] * u + H[7] * v + 1;
          const sx = (H[0] * u + H[1] * v + H[2]) / denom;
          const sy = (H[3] * u + H[4] * v + H[5]) / denom;

          const x0 = Math.floor(sx);
          const y0 = Math.floor(sy);
          const dstIdx = (v * outW + u) * 4;

          if (x0 >= 0 && x0 < sW - 1 && y0 >= 0 && y0 < sH - 1) {
            const fx = sx - x0;
            const fy = sy - y0;
            const i00 = (y0 * sW + x0) * 4;
            const i10 = i00 + 4;
            const i01 = i00 + sW * 4;
            const i11 = i01 + 4;

            const w00 = (1 - fx) * (1 - fy);
            const w10 = fx * (1 - fy);
            const w01 = (1 - fx) * fy;
            const w11 = fx * fy;

            dBuf[dstIdx] =
              sBuf[i00] * w00 + sBuf[i10] * w10 + sBuf[i01] * w01 + sBuf[i11] * w11;
            dBuf[dstIdx + 1] =
              sBuf[i00 + 1] * w00 +
              sBuf[i10 + 1] * w10 +
              sBuf[i01 + 1] * w01 +
              sBuf[i11 + 1] * w11;
            dBuf[dstIdx + 2] =
              sBuf[i00 + 2] * w00 +
              sBuf[i10 + 2] * w10 +
              sBuf[i01 + 2] * w01 +
              sBuf[i11 + 2] * w11;
            dBuf[dstIdx + 3] = 255;
          } else {
            dBuf[dstIdx] = 255;
            dBuf[dstIdx + 1] = 255;
            dBuf[dstIdx + 2] = 255;
            dBuf[dstIdx + 3] = 255;
          }
        }
      }

      applyScanFilter(outImg, filter, contrastBoost);
      oCtx.putImageData(outImg, 0, 0);

      if (!cancelled) {
        setResultUrl(outCanvas.toDataURL('image/jpeg', 0.92));
        setResultDims({ w: outW, h: outH });
      }
    }, 60);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [sourceUrl, sourceDims, corners, filter, paperPreset, contrastBoost]);

  const handlePointerMoveCorner = (clientX: number, clientY: number) => {
    if (draggingIdx === null || !overlayRef.current) return;
    const rect = overlayRef.current.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = Math.max(0.01, Math.min(0.99, (clientX - rect.left) / rect.width));
    const ny = Math.max(0.01, Math.min(0.99, (clientY - rect.top) / rect.height));
    setCorners((prev) => {
      const copy = [...prev] as [Point2D, Point2D, Point2D, Point2D];
      copy[draggingIdx] = { x: nx, y: ny };
      return copy;
    });
  };

  const handleDownloadResultJpg = () => {
    if (!resultUrl) return;
    const link = document.createElement('a');
    link.href = resultUrl;
    link.download = `${sourceName}-scan.jpg`;
    link.click();
  };

  const handleAddCurrentToPages = () => {
    if (!resultUrl) return;
    setPages((prev) => [
      ...prev,
      {
        id: createId('scanpage'),
        name: `${sourceName} (Hal. ${prev.length + 1})`,
        dataUrl: resultUrl,
        width: resultDims.w,
        height: resultDims.h,
      },
    ]);
  };

  const handleExportPagesPdf = async () => {
    const list =
      pages.length > 0
        ? pages
        : resultUrl
          ? [{ id: 'single', name: sourceName, dataUrl: resultUrl, width: resultDims.w, height: resultDims.h }]
          : [];
    if (list.length === 0) return;
    setBusy(true);
    try {
      const pdf = await PDFDocument.create();
      for (const pg of list) {
        const res = await fetch(pg.dataUrl);
        const bytes = new Uint8Array(await res.arrayBuffer());
        const embedded = await pdf.embedJpg(bytes);

        let pageW = 595.28;
        let pageH = 841.89;
        if (paperPreset === 'f4-portrait') {
          pageW = 609.45;
          pageH = 935.43;
        } else if (paperPreset === 'a4-landscape') {
          pageW = 841.89;
          pageH = 595.28;
        } else if (paperPreset === 'ktp' || paperPreset === 'auto') {
          const aspect = embedded.width / embedded.height;
          pageW = 595.28;
          pageH = Math.round(pageW / aspect);
        }

        const page = pdf.addPage([pageW, pageH]);
        const scale = Math.min((pageW - 24) / embedded.width, (pageH - 24) / embedded.height);
        const dw = embedded.width * scale;
        const dh = embedded.height * scale;
        page.drawImage(embedded, {
          x: (pageW - dw) / 2,
          y: (pageH - dh) / 2,
          width: dw,
          height: dh,
        });
      }
      const outBytes = await pdf.save({ useObjectStreams: true });
      const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `scan-dokumen-${Date.now()}.pdf`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1500);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (!isActive || !onDownloadReady) return;
    if (pages.length > 0 || resultUrl) {
      onDownloadReady({
        label: pages.length > 0 ? `Unduh PDF (${pages.length} Hal.)` : 'Unduh Hasil Scan JPG',
        onClick: pages.length > 0 ? handleExportPagesPdf : handleDownloadResultJpg,
      });
    } else {
      onDownloadReady(null);
    }
  }, [isActive, pages, resultUrl, sourceName, onDownloadReady]);

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleLoadImage(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {!sourceUrl ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleLoadImage(e.dataTransfer.files?.[0]);
          }}
          className="studio-dots rounded-2xl border-2 border-dashed border-slate-300 px-6 py-16 text-center"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white border border-slate-200 text-blue-700 shadow-sm">
            <ScanLine className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-display text-lg font-bold text-slate-900">
            Scan Dokumen & Luruskan Foto Kertas Miring
          </h2>
          <p className="mt-1 text-sm text-slate-500 max-w-lg mx-auto">
            Geser 4 titik sudut kertas untuk meluruskan perspektif miring, hilangkan bayangan dengan filter Hitam-Putih Tajam atau Magic Color, lalu gabung ke PDF.
          </p>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 shadow-xs"
          >
            <Upload className="h-4 w-4" />
            Pilih Foto Dokumen / Kertas
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left: 4-Point Corner Crop + Live Result */}
          <div className="xl:col-span-8 space-y-5">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {/* Source + 4-corner handles */}
              <div className="card-elevated p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-800">
                    1. Geser 4 Titik Sudut Kertas
                  </p>
                  <button
                    type="button"
                    onClick={() => setCorners(DEFAULT_CORNERS)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 hover:underline"
                  >
                    <RotateCcw className="h-3 w-3" />
                    Reset Sudut
                  </button>
                </div>

                <div
                  ref={overlayRef}
                  onPointerMove={(e) => handlePointerMoveCorner(e.clientX, e.clientY)}
                  onPointerUp={() => setDraggingIdx(null)}
                  onPointerLeave={() => setDraggingIdx(null)}
                  className="relative select-none touch-none rounded-xl overflow-hidden bg-slate-900"
                >
                  <img
                    src={sourceUrl}
                    alt="Foto dokumen asli"
                    referrerPolicy="no-referrer"
                    className="block w-full h-auto pointer-events-none"
                  />
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full pointer-events-none"
                  >
                    <polygon
                      points={corners.map((c) => `${c.x * 100},${c.y * 100}`).join(' ')}
                      fill="rgba(37, 99, 235, 0.14)"
                      stroke="#3B82F6"
                      strokeWidth="0.8"
                    />
                  </svg>
                  {corners.map((c, idx) => (
                    <button
                      key={idx}
                      type="button"
                      aria-label={`Sudut ${idx + 1}`}
                      onPointerDown={(e) => {
                        e.currentTarget.setPointerCapture(e.pointerId);
                        setDraggingIdx(idx);
                      }}
                      style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%` }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 h-6 w-6 rounded-full border-2 border-white bg-blue-600 shadow-md cursor-grab active:cursor-grabbing"
                    />
                  ))}
                </div>
              </div>

              {/* Warped & Filtered Preview */}
              <div className="card-elevated p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-slate-800">
                    2. Hasil Scan ({resultDims.w}×{resultDims.h}px)
                  </p>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="text-[11px] font-semibold text-slate-600 hover:text-slate-900"
                  >
                    Ganti Foto
                  </button>
                </div>

                <div className="studio-dots rounded-xl border border-slate-200 p-3 flex items-center justify-center min-h-[260px]">
                  {resultUrl ? (
                    <img
                      src={resultUrl}
                      alt="Hasil scan dokumen"
                      referrerPolicy="no-referrer"
                      className="max-h-[380px] w-auto object-contain rounded shadow-sm"
                    />
                  ) : (
                    <p className="text-xs text-slate-500">Memproses...</p>
                  )}
                </div>
              </div>
            </div>

            {/* Scanned Multi-page Queue */}
            <div className="card-elevated p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-display text-sm font-bold text-slate-900">
                    Halaman PDF Terkumpul ({pages.length})
                  </p>
                  <p className="text-xs text-slate-500">
                    Tambahkan beberapa foto kertas lalu gabungkan langsung menjadi 1 file PDF.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!resultUrl}
                    onClick={handleAddCurrentToPages}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah ke PDF
                  </button>
                  <button
                    type="button"
                    disabled={busy || (pages.length === 0 && !resultUrl)}
                    onClick={handleExportPagesPdf}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-40"
                  >
                    <FilePlus2 className="h-3.5 w-3.5" />
                    {busy ? 'Menyusun PDF...' : 'Unduh PDF'}
                  </button>
                </div>
              </div>

              {pages.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                  {pages.map((pg, idx) => (
                    <div
                      key={pg.id}
                      className="rounded-xl border border-slate-200 bg-slate-50 p-2 space-y-2"
                    >
                      <img
                        src={pg.dataUrl}
                        alt={pg.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-28 object-cover rounded-lg border border-slate-200 bg-white"
                      />
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-semibold text-slate-700 truncate">
                          Hal. {idx + 1}
                        </span>
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() =>
                              setPages((prev) => {
                                const arr = [...prev];
                                [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
                                return arr;
                              })
                            }
                            className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                            aria-label="Naikkan"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === pages.length - 1}
                            onClick={() =>
                              setPages((prev) => {
                                const arr = [...prev];
                                [arr[idx + 1], arr[idx]] = [arr[idx], arr[idx + 1]];
                                return arr;
                              })
                            }
                            className="p-1 text-slate-500 hover:text-slate-900 disabled:opacity-30"
                            aria-label="Turunkan"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPages((prev) => prev.filter((x) => x.id !== pg.id))}
                            className="p-1 text-slate-400 hover:text-rose-600"
                            aria-label="Hapus halaman"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Right Controls */}
          <aside className="xl:col-span-4 card-elevated p-5 space-y-5">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900 mb-2.5">
                Filter Pembersih Bayangan
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: 'magic-color', label: 'Magic Color' },
                    { id: 'bw-sharp', label: 'Hitam-Putih Tajam' },
                    { id: 'grayscale', label: 'Abu-Abu Bersih' },
                    { id: 'original', label: 'Warna Asli' },
                  ] as const
                ).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setFilter(item.id)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                      filter === item.id
                        ? 'border-blue-600 bg-blue-50 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            {filter !== 'original' && (
              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="font-semibold text-slate-700">Ketajaman & Kontras Tinta</span>
                  <span className="font-mono tabular-nums text-slate-600">
                    {Math.round(contrastBoost * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.1}
                  max={1}
                  step={0.05}
                  value={contrastBoost}
                  onChange={(e) => setContrastBoost(parseFloat(e.target.value))}
                  className="w-full accent-blue-700"
                />
              </div>
            )}

            <div className="border-t border-slate-100 pt-4">
              <h3 className="font-display text-sm font-bold text-slate-900 mb-2">
                Preset Rasio & Ukuran Kertas
              </h3>
              <select
                value={paperPreset}
                onChange={(e) => setPaperPreset(e.target.value as ScanPaperPreset)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-900"
              >
                <option value="a4-portrait">A4 Tegak (210 × 297 mm)</option>
                <option value="f4-portrait">F4 / Folio Tegak (215 × 330 mm)</option>
                <option value="ktp">KTP / Kartu Identitas (85.6 × 54 mm)</option>
                <option value="a4-landscape">A4 Mendatar (297 × 210 mm)</option>
                <option value="auto">Otomatis Ikuti Sudut Kertas</option>
              </select>
            </div>

            <div className="border-t border-slate-100 pt-4 space-y-2">
              <button
                type="button"
                disabled={!resultUrl}
                onClick={handleDownloadResultJpg}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-40"
              >
                <Download className="h-4 w-4" />
                Unduh Halaman Ini (JPG)
              </button>
              <button
                type="button"
                disabled={!resultUrl}
                onClick={handleAddCurrentToPages}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <Plus className="h-4 w-4" />
                Simpan ke Daftar Halaman PDF
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
