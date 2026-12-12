import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  Loader2,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { ImageOutputFormat } from '../types';
import { createId, formatBytes } from '../utils/format';
import {
  DEFAULT_ENHANCE_SETTINGS,
  ENHANCE_PRESETS,
  enhanceImageOnCanvas,
  EnhanceSettings,
} from '../utils/imageEnhance';

const SAMPLE_IMAGE_URL = '/src/assets/images/sample_studio_photo_1795887848370.jpg';

interface EnhanceSourcePhoto {
  id: string;
  name: string;
  originalSize: number;
  originalWidth: number;
  originalHeight: number;
  sourceUrl: string;
}

interface PhotoEnhancePanelProps {
  isActive?: boolean;
  onDownloadReady?: (action: { label: string; onClick: () => void } | null) => void;
}

function getExt(mime: ImageOutputFormat): string {
  if (mime === 'image/webp') return 'webp';
  if (mime === 'image/png') return 'png';
  return 'jpg';
}

function stripExt(name: string): string {
  return name.replace(/\.[^/.]+$/, '');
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

export const PhotoEnhancePanel: React.FC<PhotoEnhancePanelProps> = ({
  isActive = true,
  onDownloadReady,
}) => {
  const [photo, setPhoto] = useState<EnhanceSourcePhoto | null>(null);
  const [settings, setSettings] = useState<EnhanceSettings>(DEFAULT_ENHANCE_SETTINGS);
  const [enhancedResult, setEnhancedResult] = useState<{
    url: string;
    blob: Blob;
    width: number;
    height: number;
  } | null>(null);
  const [viewMode, setViewMode] = useState<'split' | 'after' | 'before'>('split');
  const [splitPercent, setSplitPercent] = useState<number>(50);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const lastEnhancedUrlRef = useRef<string | null>(null);

  useEffect(() => {
    if (!photo) return;
    let cancelled = false;

    const run = async () => {
      setIsProcessing(true);
      setErrorMsg(null);
      try {
        const res = await enhanceImageOnCanvas(photo.sourceUrl, settings);
        if (cancelled) {
          URL.revokeObjectURL(res.url);
          return;
        }
        const prevUrl = lastEnhancedUrlRef.current;
        lastEnhancedUrlRef.current = res.url;
        setEnhancedResult(res);
        if (prevUrl && prevUrl !== res.url) {
          window.setTimeout(() => URL.revokeObjectURL(prevUrl), 300);
        }
      } catch (err) {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : 'Gagal memproses enhance foto.');
        }
      } finally {
        if (!cancelled) setIsProcessing(false);
      }
    };

    const timer = window.setTimeout(run, 110);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [photo?.id, photo?.sourceUrl, settings]);

  const handleSelectFile = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    const file = files[0];
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Pilih file gambar (JPG, PNG, atau WebP).');
      return;
    }
    setErrorMsg(null);
    const sourceUrl = URL.createObjectURL(file);
    const dims = await new Promise<{ w: number; h: number }>((resolve) => {
      const el = new Image();
      el.onload = () => resolve({ w: el.naturalWidth, h: el.naturalHeight });
      el.onerror = () => resolve({ w: 0, h: 0 });
      el.src = sourceUrl;
    });
    if (photo?.sourceUrl) URL.revokeObjectURL(photo.sourceUrl);
    setPhoto({
      id: createId('enh'),
      name: file.name,
      originalSize: file.size,
      originalWidth: dims.w,
      originalHeight: dims.h,
      sourceUrl,
    });
  };

  const handleLoadSample = async () => {
    setErrorMsg(null);
    try {
      const resp = await fetch(SAMPLE_IMAGE_URL);
      const blob = await resp.blob();
      const sourceUrl = URL.createObjectURL(blob);
      const dims = await new Promise<{ w: number; h: number }>((resolve) => {
        const el = new Image();
        el.onload = () => resolve({ w: el.naturalWidth, h: el.naturalHeight });
        el.onerror = () => resolve({ w: 1200, h: 900 });
        el.src = sourceUrl;
      });
      if (photo?.sourceUrl) URL.revokeObjectURL(photo.sourceUrl);
      setPhoto({
        id: createId('enh_sample'),
        name: 'foto-kafe-jakarta.jpg',
        originalSize: blob.size,
        originalWidth: dims.w,
        originalHeight: dims.h,
        sourceUrl,
      });
    } catch {
      setErrorMsg('Gagal memuat foto contoh.');
    }
  };

  const handleDownload = () => {
    if (!photo || !enhancedResult) return;
    triggerDownload(
      enhancedResult.blob,
      `${stripExt(photo.name)}-enhance.${getExt(settings.format)}`
    );
  };

  useEffect(() => {
    if (!onDownloadReady || !isActive) return;
    if (photo && enhancedResult) {
      onDownloadReady({
        label: 'Unduh Hasil Enhance',
        onClick: handleDownload,
      });
    } else {
      onDownloadReady(null);
    }
    return () => onDownloadReady(null);
  }, [isActive, photo, enhancedResult, settings.format, onDownloadReady]);

  const applyPreset = (presetId: Exclude<EnhanceSettings['preset'], 'custom'>) => {
    const found = ENHANCE_PRESETS.find((p) => p.id === presetId);
    if (!found) return;
    setSettings((prev) => ({
      ...prev,
      ...found.patch,
      preset: presetId,
    }));
  };

  const resetAdjustments = () => {
    setSettings({
      ...DEFAULT_ENHANCE_SETTINGS,
      preset: 'custom',
      autoContrast: false,
      sharpness: 0,
      brightness: 0,
      contrast: 0,
      saturation: 0,
      warmth: 0,
      grayscale: false,
      upscaleFactor: 1,
    });
  };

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

      {/* Left: Interactive Before / After Canvas Preview */}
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
              <Sparkles className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              Enhance & Tajamkan Kualitas Foto
            </h2>
            <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
              Perbaiki foto yang kusam, kurang tajam, atau buram ringan dengan pengatur kontras otomatis, penajam detail, dan perbesaran resolusi hingga 2×.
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
            {/* Top Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold text-slate-900">{photo.name}</p>
                  {isProcessing ? (
                    <span className="inline-flex items-center gap-1 rounded-md border border-blue-200/70 bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-700">
                      <Loader2 className="h-3 w-3 animate-spin" />
                      <span>Memproses...</span>
                    </span>
                  ) : (
                    enhancedResult && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200/70 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3 w-3" />
                        <span>
                          {settings.upscaleFactor > 1
                            ? `Upscale ${settings.upscaleFactor}× Siap`
                            : 'Siap Unduh'}
                        </span>
                      </span>
                    )
                  )}
                </div>
                <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                  Asli: {photo.originalWidth}×{photo.originalHeight} ({formatBytes(photo.originalSize)})
                  {enhancedResult && (
                    <span>
                      {' '}
                      · Hasil:{' '}
                      <strong className="text-slate-900">
                        {enhancedResult.width}×{enhancedResult.height}
                      </strong>{' '}
                      ({formatBytes(enhancedResult.blob.size)})
                    </span>
                  )}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <div className="inline-flex items-center rounded-lg bg-slate-100 p-0.5">
                  {(
                    [
                      { id: 'split', label: 'Bandingkan' },
                      { id: 'after', label: 'Hasil' },
                      { id: 'before', label: 'Asli' },
                    ] as { id: 'split' | 'after' | 'before'; label: string }[]
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setViewMode(m.id)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${
                        viewMode === m.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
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
                  disabled={!enhancedResult}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh</span>
                </button>
              </div>
            </div>

            {/* Preview Viewport */}
            <div className="studio-mat p-5">
              <div className="relative mx-auto flex max-h-[500px] min-h-[360px] items-center justify-center overflow-hidden rounded-lg">
                {viewMode === 'split' && enhancedResult ? (
                  <div className="relative inline-block max-h-[480px] select-none">
                    {/* Base: Enhanced Result */}
                    <img
                      src={enhancedResult.url}
                      alt="Hasil Enhance"
                      referrerPolicy="no-referrer"
                      className={`block max-h-[480px] max-w-full rounded-lg object-contain ${
                        isProcessing ? 'opacity-70' : 'opacity-100'
                      }`}
                    />
                    {/* Overlay: Original clipped from left */}
                    <img
                      src={photo.sourceUrl}
                      alt="Foto Asli"
                      referrerPolicy="no-referrer"
                      style={{
                        clipPath: `inset(0 ${100 - splitPercent}% 0 0)`,
                      }}
                      className="pointer-events-none absolute inset-0 h-full w-full rounded-lg object-contain"
                    />
                    {/* Divider line */}
                    <div
                      style={{ left: `${splitPercent}%` }}
                      className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-[0_0_6px_rgba(0,0,0,0.45)]"
                    />
                    {/* Labels */}
                    <span className="pointer-events-none absolute left-3 top-3 rounded bg-slate-900/75 px-2 py-0.5 text-[11px] font-medium text-white">
                      Asli
                    </span>
                    <span className="pointer-events-none absolute right-3 top-3 rounded bg-blue-700/90 px-2 py-0.5 text-[11px] font-medium text-white">
                      Enhance
                    </span>
                  </div>
                ) : (
                  <img
                    src={
                      viewMode === 'before'
                        ? photo.sourceUrl
                        : enhancedResult?.url || photo.sourceUrl
                    }
                    alt={`Pratinjau ${photo.name}`}
                    referrerPolicy="no-referrer"
                    className={`max-h-[480px] max-w-full rounded-lg object-contain shadow-sm ${
                      isProcessing ? 'opacity-65' : 'opacity-100'
                    }`}
                  />
                )}
              </div>

              {viewMode === 'split' && enhancedResult && (
                <div className="mt-4 flex items-center gap-3 max-w-md mx-auto">
                  <span className="text-xs font-medium text-slate-200 whitespace-nowrap">
                    Geser Pembanding
                  </span>
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={splitPercent}
                    onChange={(e) => setSplitPercent(Number(e.target.value))}
                    aria-label="Geser pembanding sebelum dan sesudah"
                    className="w-full accent-blue-500"
                  />
                  <span className="font-mono text-xs text-slate-300 tabular-nums w-9 text-right">
                    {splitPercent}%
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-2.5 text-xs text-slate-500">
              <span>Semua pemrosesan piksel berjalan lokal di perangkat Anda.</span>
              <button
                type="button"
                onClick={() => {
                  if (photo.sourceUrl) URL.revokeObjectURL(photo.sourceUrl);
                  if (enhancedResult?.url) URL.revokeObjectURL(enhancedResult.url);
                  setPhoto(null);
                  setEnhancedResult(null);
                }}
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

      {/* Right: Enhance Presets & Sliders */}
      <aside className="card-elevated p-6 space-y-6 xl:col-span-5">
        {/* Presets */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                <Sparkles className="h-3.5 w-3.5" />
              </div>
              <h2 className="text-sm font-semibold text-slate-900">Preset Enhance Instan</h2>
            </div>
            <button
              type="button"
              onClick={resetAdjustments}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Nol</span>
            </button>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {ENHANCE_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyPreset(preset.id)}
                className={`rounded-lg border p-3 text-left transition-colors ${
                  settings.preset === preset.id
                    ? 'border-blue-700 bg-blue-50/50'
                    : 'border-slate-200 bg-white hover:bg-slate-50'
                }`}
              >
                <p className="text-xs font-semibold text-slate-900">{preset.label}</p>
                <p className="mt-0.5 text-[11px] leading-snug text-slate-500">{preset.desc}</p>
              </button>
            ))}
          </div>
        </div>

        {/* Fine Sliders */}
        <div className="pt-5 border-t border-slate-100 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900">
              <SlidersHorizontal className="h-4 w-4 text-slate-500" />
              <span>Penyesuaian Detail</span>
            </h2>
            <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.autoContrast}
                onChange={(e) =>
                  setSettings((s) => ({
                    ...s,
                    preset: 'custom',
                    autoContrast: e.target.checked,
                  }))
                }
                className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>Auto Kontras</span>
            </label>
          </div>

          {[
            {
              key: 'sharpness' as const,
              label: 'Ketajaman Detail (Sharpen)',
              min: 0,
              max: 100,
              suffix: '%',
            },
            {
              key: 'brightness' as const,
              label: 'Kecerahan (Brightness)',
              min: -50,
              max: 50,
              suffix: '',
            },
            {
              key: 'contrast' as const,
              label: 'Kontras',
              min: -50,
              max: 50,
              suffix: '',
            },
            {
              key: 'saturation' as const,
              label: 'Saturasi Warna',
              min: -100,
              max: 100,
              suffix: '',
            },
            {
              key: 'warmth' as const,
              label: 'Kehangatan Warna (Warmth)',
              min: -50,
              max: 50,
              suffix: '',
            },
          ].map((slider) => {
            const val = settings[slider.key];
            return (
              <div key={slider.key}>
                <div className="flex items-center justify-between text-xs mb-1">
                  <span className="font-medium text-slate-600">{slider.label}</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {val > 0 && slider.min < 0 ? `+${val}` : val}
                    {slider.suffix}
                  </span>
                </div>
                <input
                  type="range"
                  min={slider.min}
                  max={slider.max}
                  step={1}
                  value={val}
                  onChange={(e) =>
                    setSettings((s) => ({
                      ...s,
                      preset: 'custom',
                      [slider.key]: Number(e.target.value),
                    }))
                  }
                  className="w-full accent-blue-700"
                />
              </div>
            );
          })}

          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer pt-1">
            <input
              type="checkbox"
              checked={settings.grayscale}
              onChange={(e) =>
                setSettings((s) => ({
                  ...s,
                  preset: 'custom',
                  grayscale: e.target.checked,
                }))
              }
              className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
            />
            <span>Mode Hitam-Putih Tajam (cocok untuk foto dokumen/catatan)</span>
          </label>
        </div>

        {/* Resolution Upscale & Export Format */}
        <div className="pt-5 border-t border-slate-100 space-y-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Resolusi Output (Perbesar Halus)
            </label>
            <div className="grid grid-cols-3 gap-2">
              {([1, 1.5, 2] as const).map((factor) => (
                <button
                  key={factor}
                  type="button"
                  onClick={() => setSettings((s) => ({ ...s, upscaleFactor: factor }))}
                  className={`rounded-lg border py-2 text-xs font-medium whitespace-nowrap transition-colors ${
                    settings.upscaleFactor === factor
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {factor === 1 ? '1× Asli' : `${factor}× Tajam`}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Format File
              </label>
              <select
                value={settings.format}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, format: e.target.value as ImageOutputFormat }))
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
              >
                <option value="image/jpeg">JPG (Standar)</option>
                <option value="image/png">PNG (Lossless)</option>
                <option value="image/webp">WebP (Ringan)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1.5">
                Kualitas Ekspor
              </label>
              <select
                value={settings.quality}
                disabled={settings.format === 'image/png'}
                onChange={(e) =>
                  setSettings((s) => ({ ...s, quality: parseFloat(e.target.value) }))
                }
                className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 disabled:opacity-50"
              >
                <option value={0.96}>Maksimal (96%)</option>
                <option value={0.92}>Tinggi (92%)</option>
                <option value={0.85}>Seimbang (85%)</option>
              </select>
            </div>
          </div>
        </div>
      </aside>
    </div>
  );
};
