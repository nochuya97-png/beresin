import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Eraser,
  EyeOff,
  ImagePlus,
  RotateCcw,
  ShieldAlert,
  Stamp,
  Upload,
} from 'lucide-react';

interface WatermarkSensorPanelProps {
  isActive: boolean;
  onDownloadReady?: (action: { label: string; onClick: () => void } | null) => void;
}

type BrushMode = 'none' | 'black' | 'blur' | 'white';
type LogoPosition = 'bottom-right' | 'bottom-left' | 'top-right' | 'center' | 'tile';

interface RedactStroke {
  mode: Exclude<BrushMode, 'none'>;
  size: number; // normalized fraction of min(w,h)
  points: { x: number; y: number }[]; // normalized 0..1
}

export const WatermarkSensorPanel: React.FC<WatermarkSensorPanelProps> = ({
  isActive,
  onDownloadReady,
}) => {
  const mainFileRef = useRef<HTMLInputElement | null>(null);
  const logoFileRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const sourceImgRef = useRef<HTMLImageElement | null>(null);
  const logoImgRef = useRef<HTMLImageElement | null>(null);

  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState('dokumen-aman');
  const [sourceDims, setSourceDims] = useState({ w: 0, h: 0 });

  // Watermark Teks Diagonal Verifikasi
  const [wmText, setWmText] = useState('UNTUK VERIFIKASI ADMIN · JANGAN DISALAHGUNAKAN');
  const [wmPattern, setWmPattern] = useState<'diagonal-repeat' | 'single-center'>(
    'diagonal-repeat'
  );
  const [wmColor, setWmColor] = useState<'slate' | 'white' | 'red' | 'blue'>('red');
  const [wmOpacity, setWmOpacity] = useState(0.32);
  const [wmFontScale, setWmFontScale] = useState(26);

  // Logo Watermark
  const [logoUrl, setLogoUrl] = useState<string | null>(null);
  const [logoPos, setLogoPos] = useState<LogoPosition>('bottom-right');
  const [logoScale, setLogoScale] = useState(0.18);
  const [logoOpacity, setLogoOpacity] = useState(0.65);

  // Sensor Brush
  const [brushMode, setBrushMode] = useState<BrushMode>('blur');
  const [brushSizePx, setBrushSizePx] = useState(34);
  const [strokes, setStrokes] = useState<RedactStroke[]>([]);
  const [activeStroke, setActiveStroke] = useState<RedactStroke | null>(null);

  const handleLoadMain = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      const img = new Image();
      img.onload = () => {
        sourceImgRef.current = img;
        setSourceUrl(url);
        setSourceName(file.name.replace(/\.[^/.]+$/, ''));
        setSourceDims({ w: img.naturalWidth, h: img.naturalHeight });
        setStrokes([]);
      };
      img.src = url;
    };
    reader.readAsDataURL(file);
  };

  const handleLoadLogo = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const url = reader.result as string;
      const img = new Image();
      img.onload = () => {
        logoImgRef.current = img;
        setLogoUrl(url);
      };
      img.src = url;
    };
    reader.readAsDataURL(file);
  };

  const renderCompositeToCanvas = (canvas: HTMLCanvasElement, targetWidth: number) => {
    const img = sourceImgRef.current;
    if (!img || !sourceDims.w) return;
    const ratio = img.naturalHeight / img.naturalWidth;
    const w = Math.max(1, Math.round(targetWidth));
    const h = Math.max(1, Math.round(w * ratio));
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);

    // 1. Apply Redaction / Sensor Strokes
    const allStrokes = activeStroke ? [...strokes, activeStroke] : strokes;
    if (allStrokes.length > 0) {
      // Create pixelated/blurred version once if needed
      let blurredCanvas: HTMLCanvasElement | null = null;
      if (allStrokes.some((s) => s.mode === 'blur')) {
        blurredCanvas = document.createElement('canvas');
        const pw = Math.max(12, Math.round(w / 18));
        const ph = Math.max(12, Math.round(h / 18));
        blurredCanvas.width = pw;
        blurredCanvas.height = ph;
        const bCtx = blurredCanvas.getContext('2d');
        if (bCtx) {
          bCtx.drawImage(img, 0, 0, pw, ph);
        }
      }

      const minDim = Math.min(w, h);
      for (const stroke of allStrokes) {
        if (stroke.points.length === 0) continue;
        const radius = Math.max(6, stroke.size * minDim);

        if (stroke.mode === 'blur' && blurredCanvas) {
          ctx.save();
          ctx.beginPath();
          if (stroke.points.length === 1) {
            ctx.arc(stroke.points[0].x * w, stroke.points[0].y * h, radius / 2, 0, Math.PI * 2);
          } else {
            ctx.lineCap = 'round';
            ctx.lineJoin = 'round';
            for (const pt of stroke.points) {
              ctx.moveTo(pt.x * w + radius / 2, pt.y * h);
              ctx.arc(pt.x * w, pt.y * h, radius / 2, 0, Math.PI * 2);
            }
          }
          ctx.clip();
          ctx.imageSmoothingEnabled = false;
          ctx.drawImage(blurredCanvas, 0, 0, w, h);
          ctx.restore();
        } else {
          ctx.save();
          ctx.strokeStyle = stroke.mode === 'black' ? '#090D16' : '#FFFFFF';
          ctx.fillStyle = ctx.strokeStyle;
          ctx.lineWidth = radius;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          if (stroke.points.length === 1) {
            ctx.beginPath();
            ctx.arc(stroke.points[0].x * w, stroke.points[0].y * h, radius / 2, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.beginPath();
            ctx.moveTo(stroke.points[0].x * w, stroke.points[0].y * h);
            for (let i = 1; i < stroke.points.length; i++) {
              ctx.lineTo(stroke.points[i].x * w, stroke.points[i].y * h);
            }
            ctx.stroke();
          }
          ctx.restore();
        }
      }
    }

    // 2. Logo Watermark
    const logo = logoImgRef.current;
    if (logo && logoUrl) {
      ctx.save();
      ctx.globalAlpha = logoOpacity;
      const lw = Math.round(w * logoScale);
      const lh = Math.round(lw * (logo.naturalHeight / logo.naturalWidth));
      const pad = Math.round(w * 0.03);
      if (logoPos === 'tile') {
        const stepX = Math.max(lw + 80, Math.round(w * 0.34));
        const stepY = Math.max(lh + 70, Math.round(h * 0.28));
        for (let y = pad; y < h; y += stepY) {
          for (let x = pad; x < w; x += stepX) {
            ctx.drawImage(logo, x, y, lw, lh);
          }
        }
      } else {
        let lx = w - lw - pad;
        let ly = h - lh - pad;
        if (logoPos === 'bottom-left') {
          lx = pad;
          ly = h - lh - pad;
        } else if (logoPos === 'top-right') {
          lx = w - lw - pad;
          ly = pad;
        } else if (logoPos === 'center') {
          lx = (w - lw) / 2;
          ly = (h - lh) / 2;
        }
        ctx.drawImage(logo, lx, ly, lw, lh);
      }
      ctx.restore();
    }

    // 3. Text Watermark
    const txt = wmText.trim();
    if (txt) {
      const fontSize = Math.max(12, Math.round((wmFontScale * w) / 1000));
      const rgbaMap = {
        red: `rgba(185, 28, 28, ${wmOpacity})`,
        blue: `rgba(29, 78, 216, ${wmOpacity})`,
        slate: `rgba(15, 23, 42, ${wmOpacity})`,
        white: `rgba(255, 255, 255, ${wmOpacity})`,
      };
      ctx.save();
      ctx.font = `700 ${fontSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.fillStyle = rgbaMap[wmColor];
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (wmPattern === 'single-center') {
        ctx.translate(w / 2, h / 2);
        ctx.rotate(-Math.PI / 8);
        ctx.fillText(txt, 0, 0);
      } else {
        const tw = ctx.measureText(txt).width;
        const stepX = Math.max(tw + 70, 220);
        const stepY = Math.max(fontSize * 3.8, 110);
        ctx.translate(w / 2, h / 2);
        ctx.rotate(-Math.PI / 6);
        const span = Math.max(w, h) * 1.45;
        for (let y = -span; y <= span; y += stepY) {
          for (let x = -span; x <= span; x += stepX) {
            ctx.fillText(txt, x, y);
          }
        }
      }
      ctx.restore();
    }
  };

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas || !sourceUrl) return;
    renderCompositeToCanvas(canvas, Math.min(960, sourceDims.w || 960));
  }, [
    sourceUrl,
    sourceDims,
    strokes,
    activeStroke,
    logoUrl,
    logoPos,
    logoScale,
    logoOpacity,
    wmText,
    wmPattern,
    wmColor,
    wmOpacity,
    wmFontScale,
  ]);

  const getNormalizedPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleDownloadProtected = (mime: 'image/jpeg' | 'image/png') => {
    if (!sourceImgRef.current || !sourceDims.w) return;
    const outCanvas = document.createElement('canvas');
    renderCompositeToCanvas(outCanvas, Math.min(2048, sourceDims.w));
    const url = outCanvas.toDataURL(mime, mime === 'image/jpeg' ? 0.92 : undefined);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${sourceName}-terlindungi.${mime === 'image/png' ? 'png' : 'jpg'}`;
    link.click();
  };

  useEffect(() => {
    if (!isActive || !onDownloadReady) return;
    if (sourceUrl) {
      onDownloadReady({
        label: 'Unduh Hasil Terlindungi',
        onClick: () => handleDownloadProtected('image/jpeg'),
      });
    } else {
      onDownloadReady(null);
    }
  }, [
    isActive,
    sourceUrl,
    sourceName,
    sourceDims,
    strokes,
    logoUrl,
    logoPos,
    logoScale,
    logoOpacity,
    wmText,
    wmPattern,
    wmColor,
    wmOpacity,
    wmFontScale,
    onDownloadReady,
  ]);

  return (
    <div className="space-y-6">
      <input
        ref={mainFileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleLoadMain(e.target.files?.[0]);
          e.target.value = '';
        }}
      />
      <input
        ref={logoFileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleLoadLogo(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {!sourceUrl ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleLoadMain(e.dataTransfer.files?.[0]);
          }}
          className="studio-dots rounded-2xl border-2 border-dashed border-slate-300 px-6 py-16 text-center"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-white border border-slate-200 text-blue-700 shadow-sm">
            <Stamp className="h-6 w-6" />
          </div>
          <h2 className="mt-4 font-display text-lg font-bold text-slate-900">
            Watermark Verifikasi & Sensor Data Sensitif
          </h2>
          <p className="mt-1 text-sm text-slate-500 max-w-lg mx-auto">
            Pasang teks diagonal berulang untuk KTP/KK/ijazah, tambahkan logo toko, dan usap kuas blur atau blok hitam untuk menutup NIK/rekening sebelum dikirim.
          </p>
          <button
            type="button"
            onClick={() => mainFileRef.current?.click()}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-blue-700 px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800"
          >
            <Upload className="h-4 w-4" />
            Pilih Foto / Dokumen
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Left Canvas Workspace */}
          <div className="xl:col-span-7 card-elevated p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <EyeOff className="h-4 w-4 text-blue-700" />
                <span className="text-xs font-bold text-slate-800">
                  {brushMode === 'none'
                    ? 'Mode Pratinjau'
                    : 'Seret di atas gambar untuk menyensor area'}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={strokes.length === 0}
                  onClick={() => setStrokes((prev) => prev.slice(0, -1))}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <RotateCcw className="h-3 w-3" />
                  Urungkan Sensor
                </button>
                <button
                  type="button"
                  disabled={strokes.length === 0}
                  onClick={() => setStrokes([])}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <Eraser className="h-3 w-3" />
                  Reset Sensor
                </button>
                <button
                  type="button"
                  onClick={() => mainFileRef.current?.click()}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Ganti Foto
                </button>
              </div>
            </div>

            <div className="studio-dots rounded-xl border border-slate-200 p-3 flex justify-center overflow-hidden">
              <canvas
                ref={previewCanvasRef}
                onPointerDown={(e) => {
                  if (brushMode === 'none') return;
                  e.currentTarget.setPointerCapture(e.pointerId);
                  const pt = getNormalizedPointer(e);
                  setActiveStroke({
                    mode: brushMode,
                    size: brushSizePx / 650,
                    points: [pt],
                  });
                }}
                onPointerMove={(e) => {
                  if (!activeStroke) return;
                  const pt = getNormalizedPointer(e);
                  setActiveStroke((prev) =>
                    prev ? { ...prev, points: [...prev.points, pt] } : null
                  );
                }}
                onPointerUp={() => {
                  if (activeStroke) {
                    setStrokes((prev) => [...prev, activeStroke]);
                    setActiveStroke(null);
                  }
                }}
                className={`max-w-full max-h-[520px] h-auto rounded shadow-sm touch-none ${
                  brushMode === 'none' ? 'cursor-default' : 'cursor-crosshair'
                }`}
              />
            </div>

            <div className="rounded-xl bg-emerald-50 border border-emerald-200/80 px-3.5 py-2.5 text-xs text-emerald-800 flex items-center gap-2">
              <ShieldAlert className="h-4 w-4 shrink-0 text-emerald-700" />
              <span>
                Metadata EXIF/GPS otomatis terhapus saat diekspor dari kanvas ini sehingga lokasi foto tidak ikut terbawa.
              </span>
            </div>
          </div>

          {/* Right Controls */}
          <aside className="xl:col-span-5 space-y-5">
            {/* Sensor Brush */}
            <div className="card-elevated p-5 space-y-4">
              <h3 className="font-display text-sm font-bold text-slate-900">
                1. Kuas Sensor Data Sensitif
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: 'blur', label: 'Blur Piksel' },
                    { id: 'black', label: 'Blok Hitam' },
                    { id: 'white', label: 'Blok Putih' },
                    { id: 'none', label: 'Geser Saja' },
                  ] as const
                ).map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    onClick={() => setBrushMode(b.id)}
                    className={`rounded-xl border px-2.5 py-2 text-xs font-semibold ${
                      brushMode === b.id
                        ? 'border-blue-600 bg-blue-50 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
              {brushMode !== 'none' && (
                <div>
                  <div className="flex justify-between text-xs mb-1">
                    <span className="text-slate-600">Ukuran Kuas Sensor</span>
                    <span className="font-mono tabular-nums">{brushSizePx} px</span>
                  </div>
                  <input
                    type="range"
                    min={14}
                    max={80}
                    value={brushSizePx}
                    onChange={(e) => setBrushSizePx(Number(e.target.value))}
                    className="w-full accent-blue-700"
                  />
                </div>
              )}
            </div>

            {/* Watermark Text */}
            <div className="card-elevated p-5 space-y-3.5">
              <h3 className="font-display text-sm font-bold text-slate-900">
                2. Watermark Teks Verifikasi
              </h3>
              <input
                type="text"
                value={wmText}
                onChange={(e) => setWmText(e.target.value)}
                placeholder="Misal: UNTUK VERIFIKASI KPR · 12 DES 2026"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium focus:border-blue-600 focus:bg-white focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Pola Teks
                  </label>
                  <select
                    value={wmPattern}
                    onChange={(e) =>
                      setWmPattern(e.target.value as 'diagonal-repeat' | 'single-center')
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="diagonal-repeat">Diagonal Berulang</option>
                    <option value="single-center">Tunggal di Tengah</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Warna Teks
                  </label>
                  <select
                    value={wmColor}
                    onChange={(e) =>
                      setWmColor(e.target.value as 'slate' | 'white' | 'red' | 'blue')
                    }
                    className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs"
                  >
                    <option value="red">Merah Cap</option>
                    <option value="blue">Biru Resmi</option>
                    <option value="slate">Hitam Gelap</option>
                    <option value="white">Putih</option>
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                    <span>Transparansi</span>
                    <span className="tabular-nums">{Math.round(wmOpacity * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min={0.1}
                    max={0.85}
                    step={0.05}
                    value={wmOpacity}
                    onChange={(e) => setWmOpacity(parseFloat(e.target.value))}
                    className="w-full accent-blue-700"
                  />
                </div>
                <div>
                  <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                    <span>Ukuran Huruf</span>
                    <span className="tabular-nums">{wmFontScale}</span>
                  </div>
                  <input
                    type="range"
                    min={14}
                    max={52}
                    step={2}
                    value={wmFontScale}
                    onChange={(e) => setWmFontScale(Number(e.target.value))}
                    className="w-full accent-blue-700"
                  />
                </div>
              </div>
            </div>

            {/* Logo Watermark */}
            <div className="card-elevated p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  3. Watermark Logo Toko (Opsional)
                </h3>
                {logoUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setLogoUrl(null);
                      logoImgRef.current = null;
                    }}
                    className="text-xs font-semibold text-rose-600 hover:underline"
                  >
                    Hapus Logo
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => logoFileRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <ImagePlus className="h-4 w-4 text-blue-700" />
                {logoUrl ? 'Ganti Gambar Logo' : 'Unggah Logo Toko (PNG/JPG)'}
              </button>

              {logoUrl && (
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">Posisi</label>
                    <select
                      value={logoPos}
                      onChange={(e) => setLogoPos(e.target.value as LogoPosition)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                    >
                      <option value="bottom-right">Kanan Bawah</option>
                      <option value="bottom-left">Kiri Bawah</option>
                      <option value="top-right">Kanan Atas</option>
                      <option value="center">Tengah</option>
                      <option value="tile">Berulang</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Ukuran ({Math.round(logoScale * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0.08}
                      max={0.45}
                      step={0.02}
                      value={logoScale}
                      onChange={(e) => setLogoScale(parseFloat(e.target.value))}
                      className="w-full accent-blue-700 mt-1"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-500 mb-1">
                      Opasitas ({Math.round(logoOpacity * 100)}%)
                    </label>
                    <input
                      type="range"
                      min={0.15}
                      max={1}
                      step={0.05}
                      value={logoOpacity}
                      onChange={(e) => setLogoOpacity(parseFloat(e.target.value))}
                      className="w-full accent-blue-700 mt-1"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => handleDownloadProtected('image/jpeg')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-3 py-2.5 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  <Download className="h-4 w-4" />
                  Unduh JPG
                </button>
                <button
                  type="button"
                  onClick={() => handleDownloadProtected('image/png')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Download className="h-4 w-4" />
                  Unduh PNG
                </button>
              </div>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
};
