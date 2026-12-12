import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Image as ImageIcon,
  RotateCcw,
  Trash2,
  Upload,
  UserSquare2,
} from 'lucide-react';
import { ImageOutputFormat } from '../types';
import { createId, formatBytes } from '../utils/format';

const SAMPLE_IMAGE_URL = '/src/assets/images/sample_studio_photo_1795887848370.jpg';

type PassSizeId = '3x4' | '4x6' | '2x3';
type BgColorMode = 'original' | 'red' | 'blue' | 'white' | 'custom';
type ExportLayoutMode = 'single' | 'sheet-4r';

interface PassSizePreset {
  id: PassSizeId;
  label: string;
  desc: string;
  widthPx: number; // ~300 DPI equivalent
  heightPx: number;
  mmLabel: string;
}

const PASS_SIZES: PassSizePreset[] = [
  {
    id: '3x4',
    label: '3 × 4 cm',
    desc: 'Lamaran, KTP/SKCK, ijazah',
    widthPx: 354,
    heightPx: 472,
    mmLabel: '28 × 38 mm',
  },
  {
    id: '4x6',
    label: '4 × 6 cm',
    desc: 'CPNS, paspor, administrasi',
    widthPx: 472,
    heightPx: 709,
    mmLabel: '38 × 56 mm',
  },
  {
    id: '2x3',
    label: '2 × 3 cm',
    desc: 'Kartu anggota, buku nikah',
    widthPx: 236,
    heightPx: 354,
    mmLabel: '20 × 30 mm',
  },
];

const BG_OPTIONS: { id: BgColorMode; label: string; hex?: string }[] = [
  { id: 'original', label: 'Asli' },
  { id: 'red', label: 'Merah', hex: '#d61f26' },
  { id: 'blue', label: 'Biru', hex: '#1d4ed8' },
  { id: 'white', label: 'Putih', hex: '#ffffff' },
  { id: 'custom', label: 'Kustom' },
];

interface LoadedPassPhoto {
  id: string;
  name: string;
  size: number;
  imgEl: HTMLImageElement;
  width: number;
  height: number;
}

interface PhotoPassToolProps {
  isActive?: boolean;
  onDownloadReady?: (action: { label: string; onClick: () => void } | null) => void;
}

function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('Gagal membaca data gambar.'));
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
    el.onerror = () => reject(new Error('Format gambar tidak didukung.'));
    el.src = src;
  });
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0');
  const num = parseInt(full, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
}

/**
 * Replaces uniform background connected from the top/left/right borders with the selected
 * background color, preserving interior subject details (eyes, teeth, shirt collars).
 */
function replaceEdgeConnectedBackground(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  targetHex: string,
  tolerance: number
) {
  const imageData = ctx.getImageData(0, 0, width, height);
  const data = imageData.data;
  const totalPixels = width * height;

  // Sample average border color along top, left-top, and right-top edges
  let rSum = 0;
  let gSum = 0;
  let bSum = 0;
  let sampleCount = 0;

  const sampleAt = (x: number, y: number) => {
    const idx = (y * width + x) * 4;
    rSum += data[idx];
    gSum += data[idx + 1];
    bSum += data[idx + 2];
    sampleCount++;
  };

  const padX = Math.max(2, Math.floor(width * 0.08));
  for (let x = 2; x < width - 2; x += 4) {
    if (x < padX || x > width - padX) {
      sampleAt(x, 2);
      sampleAt(x, Math.min(height - 1, 6));
    }
  }
  for (let y = 2; y < Math.floor(height * 0.45); y += 5) {
    sampleAt(2, y);
    sampleAt(width - 3, y);
  }

  if (sampleCount === 0) return;
  const bgR = rSum / sampleCount;
  const bgG = gSum / sampleCount;
  const bgB = bSum / sampleCount;

  const [newR, newG, newB] = hexToRgb(targetHex);
  const maxDist = Math.max(12, tolerance * 2.35);
  const softStart = maxDist * 0.65;

  const visited = new Uint8Array(totalPixels);
  const alphaMask = new Float32Array(totalPixels); // 1 = background, 0 = foreground
  const queue = new Int32Array(totalPixels);
  let head = 0;
  let tail = 0;

  const colorDist = (pixelIdx: number) => {
    const off = pixelIdx * 4;
    const dr = data[off] - bgR;
    const dg = data[off + 1] - bgG;
    const db = data[off + 2] - bgB;
    return Math.sqrt(dr * dr + dg * dg + db * db);
  };

  const enqueueSeed = (x: number, y: number) => {
    const p = y * width + x;
    if (visited[p]) return;
    if (colorDist(p) <= maxDist) {
      visited[p] = 1;
      queue[tail++] = p;
    }
  };

  for (let x = 0; x < width; x++) {
    enqueueSeed(x, 0);
    enqueueSeed(x, Math.min(height - 1, 2));
  }
  for (let y = 0; y < Math.floor(height * 0.85); y++) {
    enqueueSeed(0, y);
    enqueueSeed(width - 1, y);
  }

  while (head < tail) {
    const p = queue[head++];
    const dist = colorDist(p);
    if (dist <= softStart) {
      alphaMask[p] = 1;
    } else {
      alphaMask[p] = Math.max(0, 1 - (dist - softStart) / Math.max(1, maxDist - softStart));
    }

    const px = p % width;
    const py = (p - px) / width;

    if (px > 0) {
      const n = p - 1;
      if (!visited[n] && colorDist(n) <= maxDist) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
    if (px + 1 < width) {
      const n = p + 1;
      if (!visited[n] && colorDist(n) <= maxDist) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
    if (py > 0) {
      const n = p - width;
      if (!visited[n] && colorDist(n) <= maxDist) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
    if (py + 1 < height) {
      const n = p + width;
      if (!visited[n] && colorDist(n) <= maxDist) {
        visited[n] = 1;
        queue[tail++] = n;
      }
    }
  }

  for (let i = 0; i < totalPixels; i++) {
    const blend = alphaMask[i];
    if (blend <= 0) continue;
    const off = i * 4;
    const inv = 1 - blend;
    data[off] = Math.round(data[off] * inv + newR * blend);
    data[off + 1] = Math.round(data[off + 1] * inv + newG * blend);
    data[off + 2] = Math.round(data[off + 2] * inv + newB * blend);
  }

  ctx.putImageData(imageData, 0, 0);
}

function renderPassPhotoCanvas(
  canvas: HTMLCanvasElement,
  photo: LoadedPassPhoto,
  options: {
    preset: PassSizePreset;
    zoom: number;
    offsetX: number; // -50 to 50 %
    offsetY: number; // -50 to 50 %
    bgMode: BgColorMode;
    customBgHex: string;
    tolerance: number;
    brightness: number;
    contrast: number;
    layoutMode: ExportLayoutMode;
    scaleMultiplier?: number;
  }
) {
  const {
    preset,
    zoom,
    offsetX,
    offsetY,
    bgMode,
    customBgHex,
    tolerance,
    brightness,
    contrast,
    layoutMode,
    scaleMultiplier = 1,
  } = options;

  const singleW = Math.round(preset.widthPx * scaleMultiplier);
  const singleH = Math.round(preset.heightPx * scaleMultiplier);

  // Build single pass photo on offscreen canvas first
  const singleCanvas = document.createElement('canvas');
  singleCanvas.width = singleW;
  singleCanvas.height = singleH;
  const sCtx = singleCanvas.getContext('2d');
  if (!sCtx) return;

  sCtx.fillStyle = '#ffffff';
  sCtx.fillRect(0, 0, singleW, singleH);

  sCtx.save();
  if (brightness !== 0 || contrast !== 0) {
    sCtx.filter = `brightness(${100 + brightness}%) contrast(${100 + contrast}%)`;
  }
  sCtx.imageSmoothingEnabled = true;
  sCtx.imageSmoothingQuality = 'high';

  const imgRatio = photo.width / photo.height;
  const boxRatio = singleW / singleH;

  let baseW = singleW;
  let baseH = singleH;
  if (imgRatio > boxRatio) {
    baseH = singleH;
    baseW = singleH * imgRatio;
  } else {
    baseW = singleW;
    baseH = singleW / imgRatio;
  }

  const drawW = baseW * zoom;
  const drawH = baseH * zoom;
  const maxShiftX = Math.max(20, drawW * 0.45);
  const maxShiftY = Math.max(20, drawH * 0.45);
  const dx = (singleW - drawW) / 2 + (offsetX / 100) * maxShiftX;
  const dy = (singleH - drawH) / 2 + (offsetY / 100) * maxShiftY;

  sCtx.drawImage(photo.imgEl, dx, dy, drawW, drawH);
  sCtx.restore();

  if (bgMode !== 'original') {
    const selectedBg =
      bgMode === 'custom'
        ? customBgHex
        : BG_OPTIONS.find((b) => b.id === bgMode)?.hex || '#d61f26';
    replaceEdgeConnectedBackground(sCtx, singleW, singleH, selectedBg, tolerance);
  }

  if (layoutMode === 'single') {
    canvas.width = singleW;
    canvas.height = singleH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(singleCanvas, 0, 0);
    return;
  }

  // 4R Print Sheet (1800 x 1200 px at 300 DPI landscape)
  const sheetW = Math.round(900 * scaleMultiplier);
  const sheetH = Math.round(600 * scaleMultiplier);
  canvas.width = sheetW;
  canvas.height = sheetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, sheetW, sheetH);

  // Fit as many photos cleanly as possible in a balanced grid
  const margin = Math.round(24 * scaleMultiplier);
  const gap = Math.round(16 * scaleMultiplier);
  const scaleToSheet = Math.min(
    1,
    (sheetH - margin * 2 - gap) / (singleH * 1.15)
  );
  const tileW = Math.round(singleW * Math.min(0.88, scaleToSheet));
  const tileH = Math.round(singleH * Math.min(0.88, scaleToSheet));

  const cols = Math.max(1, Math.floor((sheetW - margin * 2 + gap) / (tileW + gap)));
  const rows = Math.max(1, Math.floor((sheetH - margin * 2 + gap) / (tileH + gap)));

  const gridW = cols * tileW + (cols - 1) * gap;
  const gridH = rows * tileH + (rows - 1) * gap;
  const startX = Math.round((sheetW - gridW) / 2);
  const startY = Math.round((sheetH - gridH) / 2);

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const tx = startX + c * (tileW + gap);
      const ty = startY + r * (tileH + gap);
      ctx.drawImage(singleCanvas, tx, ty, tileW, tileH);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = Math.max(1, scaleMultiplier);
      ctx.strokeRect(tx, ty, tileW, tileH);
    }
  }
}

export const PhotoPassTool: React.FC<PhotoPassToolProps> = ({
  isActive = true,
  onDownloadReady,
}) => {
  const [photo, setPhoto] = useState<LoadedPassPhoto | null>(null);
  const [sizeId, setSizeId] = useState<PassSizeId>('3x4');
  const [bgMode, setBgMode] = useState<BgColorMode>('red');
  const [customBgHex, setCustomBgHex] = useState('#d61f26');
  const [tolerance, setTolerance] = useState(32);
  const [zoom, setZoom] = useState(1.05);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [brightness, setBrightness] = useState(4);
  const [contrast, setContrast] = useState(4);
  const [layoutMode, setLayoutMode] = useState<ExportLayoutMode>('single');
  const [format, setFormat] = useState<ImageOutputFormat>('image/jpeg');
  const [estimatedBytes, setEstimatedBytes] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const activePreset = useMemo(
    () => PASS_SIZES.find((p) => p.id === sizeId) || PASS_SIZES[0],
    [sizeId]
  );

  const handleSelectFile = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    const file = files[0];
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Pilih file foto JPG, PNG, atau WebP.');
      return;
    }
    setErrorMsg(null);
    try {
      const dataUrl = await fileToDataUrl(file);
      const imgEl = await loadImgElement(dataUrl);
      setPhoto({
        id: createId('pas'),
        name: file.name,
        size: file.size,
        imgEl,
        width: imgEl.naturalWidth || 0,
        height: imgEl.naturalHeight || 0,
      });
      setZoom(1.05);
      setOffsetX(0);
      setOffsetY(0);
    } catch {
      setErrorMsg('Gagal membaca foto. Coba file JPG atau PNG lain.');
    }
  };

  const handleLoadSample = async () => {
    setErrorMsg(null);
    try {
      const resp = await fetch(SAMPLE_IMAGE_URL);
      const blob = await resp.blob();
      const dataUrl = await fileToDataUrl(blob);
      const imgEl = await loadImgElement(dataUrl);
      setPhoto({
        id: createId('pas_sample'),
        name: 'contoh-pas-foto.jpg',
        size: blob.size,
        imgEl,
        width: imgEl.naturalWidth || 0,
        height: imgEl.naturalHeight || 0,
      });
    } catch {
      setErrorMsg('Gagal memuat foto contoh.');
    }
  };

  useEffect(() => {
    if (!photo) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    renderPassPhotoCanvas(canvas, photo, {
      preset: activePreset,
      zoom,
      offsetX,
      offsetY,
      bgMode,
      customBgHex,
      tolerance,
      brightness,
      contrast,
      layoutMode,
      scaleMultiplier: 1,
    });
  }, [
    photo,
    activePreset,
    zoom,
    offsetX,
    offsetY,
    bgMode,
    customBgHex,
    tolerance,
    brightness,
    contrast,
    layoutMode,
  ]);

  useEffect(() => {
    if (!photo) {
      setEstimatedBytes(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const offscreen = document.createElement('canvas');
        renderPassPhotoCanvas(offscreen, photo, {
          preset: activePreset,
          zoom,
          offsetX,
          offsetY,
          bgMode,
          customBgHex,
          tolerance,
          brightness,
          contrast,
          layoutMode,
          scaleMultiplier: 2,
        });
        const blob = await new Promise<Blob | null>((resolve) =>
          offscreen.toBlob(resolve, format, format === 'image/png' ? undefined : 0.94)
        );
        if (!cancelled && blob) setEstimatedBytes(blob.size);
      } catch {
        // Ignore silent size estimate errors
      }
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    photo,
    activePreset,
    zoom,
    offsetX,
    offsetY,
    bgMode,
    customBgHex,
    tolerance,
    brightness,
    contrast,
    layoutMode,
    format,
  ]);

  const handleDownload = useCallback(async () => {
    if (!photo) return;
    const outCanvas = document.createElement('canvas');
    renderPassPhotoCanvas(outCanvas, photo, {
      preset: activePreset,
      zoom,
      offsetX,
      offsetY,
      bgMode,
      customBgHex,
      tolerance,
      brightness,
      contrast,
      layoutMode,
      scaleMultiplier: 2,
    });
    const blob = await new Promise<Blob | null>((resolve) =>
      outCanvas.toBlob(resolve, format, format === 'image/png' ? undefined : 0.95)
    );
    if (!blob) return;
    const ext = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg';
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pas-foto-${activePreset.id}-${layoutMode === 'sheet-4r' ? 'cetak-4r' : 'satuan'}.${ext}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }, [
    photo,
    activePreset,
    zoom,
    offsetX,
    offsetY,
    bgMode,
    customBgHex,
    tolerance,
    brightness,
    contrast,
    layoutMode,
    format,
  ]);

  useEffect(() => {
    if (!onDownloadReady || !isActive) return;
    if (photo) {
      onDownloadReady({
        label: layoutMode === 'sheet-4r' ? 'Unduh Lembar Cetak 4R' : `Unduh Pas Foto ${activePreset.id}`,
        onClick: handleDownload,
      });
    } else {
      onDownloadReady(null);
    }
    return () => onDownloadReady(null);
  }, [isActive, photo, layoutMode, activePreset.id, handleDownload, onDownloadReady]);

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleSelectFile(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Left: Live Pass Photo Preview */}
      <div className="space-y-4 xl:col-span-7">
        {!photo ? (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleSelectFile(e.dataTransfer.files);
            }}
            className="studio-dots rounded-2xl border-2 border-dashed border-slate-300/90 px-6 py-16 text-center shadow-sm"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200/80 bg-white text-blue-700 shadow-sm">
              <UserSquare2 className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              Buat Pas Foto 3×4, 4×6, atau 2×3 + Ganti Latar
            </h2>
            <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
              Potong otomatis ke rasio pas foto resmi, atur posisi wajah, ganti latar merah atau biru untuk foto berlatar polos, lalu ekspor satuan atau lembar cetak 4R.
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap transition-colors shadow-xs"
              >
                <Upload className="h-4 w-4" />
                <span>Pilih Foto</span>
              </button>
              <button
                type="button"
                onClick={handleLoadSample}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap transition-colors"
              >
                <span>Coba Pakai Foto Contoh</span>
              </button>
            </div>
          </div>
        ) : (
          <section className="card-elevated overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold text-slate-900">
                    Pas Foto {activePreset.label}
                  </p>
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200/70 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                    <CheckCircle2 className="h-3 w-3" />
                    <span>{layoutMode === 'sheet-4r' ? 'Siap Cetak 4R' : 'Siap Unggah'}</span>
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                  {activePreset.widthPx * 2}×{activePreset.heightPx * 2} px (HD 600 DPI)
                  {estimatedBytes !== null && ` · ~${formatBytes(estimatedBytes)}`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => inputRef.current?.click()}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Ganti Foto
                </button>
                <button
                  type="button"
                  onClick={handleDownload}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh</span>
                </button>
              </div>
            </div>

            <div className="studio-mat relative flex min-h-[380px] items-center justify-center p-6">
              <canvas
                ref={previewCanvasRef}
                aria-label="Pratinjau pas foto"
                className="max-h-[450px] max-w-full h-auto w-auto rounded-md shadow-xl"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 px-5 py-2.5 text-xs text-slate-500">
              <span>
                Tip: Untuk ganti latar merah/biru paling bersih, gunakan foto dengan latar belakang polos.
              </span>
              <button
                type="button"
                onClick={() => setPhoto(null)}
                className="inline-flex items-center gap-1 text-slate-500 hover:text-red-600"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Hapus Foto</span>
              </button>
            </div>
          </section>
        )}

        {errorMsg && <p className="text-xs font-medium text-red-600">{errorMsg}</p>}
      </div>

      {/* Right: Pas Foto Controls */}
      <aside className="card-elevated p-6 space-y-5 xl:col-span-5">
        <div className="space-y-3">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-50 font-mono text-xs font-bold text-blue-700">
              1
            </span>
            <h3 className="text-sm font-semibold text-slate-900">Ukuran Pas Foto Standar</h3>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {PASS_SIZES.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => setSizeId(preset.id)}
                className={`rounded-lg border p-2.5 text-left transition-colors ${
                  sizeId === preset.id
                    ? 'border-blue-700 bg-blue-50/70 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <p className="font-mono text-xs font-bold">{preset.label}</p>
                <p className="mt-0.5 text-[11px] text-slate-500 leading-snug">{preset.desc}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 space-y-3.5">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-50 font-mono text-xs font-bold text-blue-700">
              2
            </span>
            <h3 className="text-sm font-semibold text-slate-900">Warna Latar Belakang</h3>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {BG_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setBgMode(opt.id)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  bgMode === opt.id
                    ? 'border-blue-700 bg-blue-50 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                {opt.hex ? (
                  <span
                    className="h-3.5 w-3.5 rounded-sm border border-slate-300"
                    style={{ backgroundColor: opt.hex }}
                  />
                ) : (
                  <ImageIcon className="h-3.5 w-3.5 text-slate-500" />
                )}
                <span>{opt.label}</span>
              </button>
            ))}
            {bgMode === 'custom' && (
              <input
                type="color"
                value={customBgHex}
                onChange={(e) => setCustomBgHex(e.target.value)}
                aria-label="Warna latar kustom"
                className="h-8 w-9 cursor-pointer rounded border border-slate-200 bg-white p-0.5"
              />
            )}
          </div>

          {bgMode !== 'original' && (
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-medium text-slate-600">Toleransi Deteksi Latar Polos</span>
                <span className="font-mono font-semibold tabular-nums">{tolerance}</span>
              </div>
              <input
                type="range"
                min={10}
                max={80}
                step={2}
                value={tolerance}
                onChange={(e) => setTolerance(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-slate-100 space-y-3.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-50 font-mono text-xs font-bold text-blue-700">
                3
              </span>
              <h3 className="text-sm font-semibold text-slate-900">Posisi Wajah & Cahaya</h3>
            </div>
            <button
              type="button"
              onClick={() => {
                setZoom(1.05);
                setOffsetX(0);
                setOffsetY(0);
                setBrightness(4);
                setContrast(4);
              }}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset</span>
            </button>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="font-medium text-slate-600">Perbesar (Zoom)</span>
              <span className="font-mono font-semibold tabular-nums">{zoom.toFixed(2)}×</span>
            </div>
            <input
              type="range"
              min={0.85}
              max={2.2}
              step={0.05}
              value={zoom}
              onChange={(e) => setZoom(parseFloat(e.target.value))}
              className="w-full accent-blue-700"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600">Geser Kiri/Kanan</span>
                <span className="font-mono tabular-nums">{offsetX}%</span>
              </div>
              <input
                type="range"
                min={-50}
                max={50}
                step={2}
                value={offsetX}
                onChange={(e) => setOffsetX(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600">Geser Atas/Bawah</span>
                <span className="font-mono tabular-nums">{offsetY}%</span>
              </div>
              <input
                type="range"
                min={-50}
                max={50}
                step={2}
                value={offsetY}
                onChange={(e) => setOffsetY(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600">Kecerahan</span>
                <span className="font-mono tabular-nums">{brightness}%</span>
              </div>
              <input
                type="range"
                min={-25}
                max={30}
                step={1}
                value={brightness}
                onChange={(e) => setBrightness(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-slate-600">Kontras</span>
                <span className="font-mono tabular-nums">{contrast}%</span>
              </div>
              <input
                type="range"
                min={-20}
                max={30}
                step={1}
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>
          </div>
        </div>

        <div className="pt-4 border-t border-slate-100 space-y-3">
          <label className="block text-xs font-medium text-slate-600">Tata Letak & Format</label>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setLayoutMode('single')}
              className={`rounded-lg border py-2 text-xs font-medium transition-colors ${
                layoutMode === 'single'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              1 Foto Satuan
            </button>
            <button
              type="button"
              onClick={() => setLayoutMode('sheet-4r')}
              className={`rounded-lg border py-2 text-xs font-medium transition-colors ${
                layoutMode === 'sheet-4r'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Lembar Cetak 4R
            </button>
          </div>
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
                onClick={() => setFormat(f.value)}
                className={`rounded-lg border py-1.5 text-xs font-medium ${
                  format === f.value
                    ? 'border-blue-700 bg-blue-700 text-white'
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
  );
};
