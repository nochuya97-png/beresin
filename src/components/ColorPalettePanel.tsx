import React, { useEffect, useRef, useState } from 'react';
import { Check, Copy, Download, Palette, Pipette, Upload } from 'lucide-react';

interface ColorPalettePanelProps {
  isActive: boolean;
  onDownloadReady?: (action: { label: string; onClick: () => void } | null) => void;
}

interface ExtractedSwatch {
  hex: string;
  rgb: string;
  hsl: string;
  pct: number;
  r: number;
  g: number;
  b: number;
}

function rgbToHex(r: number, g: number, b: number): string {
  const toHex = (v: number) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${toHex(r)}${toHex(g)}${toHex(b)}`.toUpperCase();
}

function rgbToHslString(r: number, g: number, b: number): string {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case rn:
        h = (gn - bn) / d + (gn < bn ? 6 : 0);
        break;
      case gn:
        h = (bn - rn) / d + 2;
        break;
      default:
        h = (rn - gn) / d + 4;
        break;
    }
    h /= 6;
  }
  return `hsl(${Math.round(h * 360)}, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%)`;
}

function isLightColor(r: number, g: number, b: number): boolean {
  return 0.299 * r + 0.587 * g + 0.114 * b > 155;
}

function extractPaletteFromImage(img: HTMLImageElement, count = 6): ExtractedSwatch[] {
  const size = 96;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return [];
  ctx.drawImage(img, 0, 0, size, size);
  const data = ctx.getImageData(0, 0, size, size).data;

  // Quantize into 24x24x24 coarse buckets, then merge nearby colors
  const buckets = new Map<string, { rSum: number; gSum: number; bSum: number; count: number }>();
  let totalPixels = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 128) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const qr = Math.floor(r / 24);
    const qg = Math.floor(g / 24);
    const qb = Math.floor(b / 24);
    const key = `${qr},${qg},${qb}`;
    const existing = buckets.get(key);
    if (existing) {
      existing.rSum += r;
      existing.gSum += g;
      existing.bSum += b;
      existing.count += 1;
    } else {
      buckets.set(key, { rSum: r, gSum: g, bSum: b, count: 1 });
    }
    totalPixels++;
  }

  const candidates = Array.from(buckets.values())
    .map((b) => ({
      r: Math.round(b.rSum / b.count),
      g: Math.round(b.gSum / b.count),
      b: Math.round(b.bSum / b.count),
      count: b.count,
    }))
    .sort((a, b) => b.count - a.count);

  const distinct: typeof candidates = [];
  for (const c of candidates) {
    const tooClose = distinct.some(
      (d) => Math.hypot(d.r - c.r, d.g - c.g, d.b - c.b) < 48
    );
    if (!tooClose) {
      distinct.push(c);
      if (distinct.length >= count) break;
    }
  }

  // Fill remaining slots with relaxed threshold if image is nearly monochrome
  if (distinct.length < count) {
    for (const c of candidates) {
      const exists = distinct.some((d) => Math.hypot(d.r - c.r, d.g - c.g, d.b - c.b) < 16);
      if (!exists) {
        distinct.push(c);
        if (distinct.length >= count) break;
      }
    }
  }

  const safeTotal = Math.max(1, totalPixels);
  return distinct.map((d) => ({
    hex: rgbToHex(d.r, d.g, d.b),
    rgb: `rgb(${d.r}, ${d.g}, ${d.b})`,
    hsl: rgbToHslString(d.r, d.g, d.b),
    pct: Math.max(1, Math.round((d.count / safeTotal) * 100)),
    r: d.r,
    g: d.g,
    b: d.b,
  }));
}

export const ColorPalettePanel: React.FC<ColorPalettePanelProps> = ({
  isActive,
  onDownloadReady,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewImgRef = useRef<HTMLImageElement | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState('palet-warna');
  const [swatches, setSwatches] = useState<ExtractedSwatch[]>([]);
  const [pickedColor, setPickedColor] = useState<ExtractedSwatch | null>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const loadImage = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const url = reader.result;
      const img = new Image();
      img.onload = () => {
        setSourceUrl(url);
        setSourceName(file.name.replace(/\.[^/.]+$/, '') || 'palet-warna');
        setSwatches(extractPaletteFromImage(img, 6));
        setPickedColor(null);
      };
      img.src = url;
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    if (!isActive) return;
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) {
            loadImage(f);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [isActive]);

  const handlePickPixel = (e: React.MouseEvent<HTMLImageElement>) => {
    const img = previewImgRef.current;
    if (!img || !img.naturalWidth) return;
    const rect = img.getBoundingClientRect();
    const rx = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const ry = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));

    const c = document.createElement('canvas');
    c.width = img.naturalWidth;
    c.height = img.naturalHeight;
    const ctx = c.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(img, 0, 0);
    const px = Math.min(c.width - 1, Math.floor(rx * c.width));
    const py = Math.min(c.height - 1, Math.floor(ry * c.height));
    const d = ctx.getImageData(px, py, 1, 1).data;
    setPickedColor({
      hex: rgbToHex(d[0], d[1], d[2]),
      rgb: `rgb(${d[0]}, ${d[1]}, ${d[2]})`,
      hsl: rgbToHslString(d[0], d[1], d[2]),
      pct: 0,
      r: d[0],
      g: d[1],
      b: d[2],
    });
  };

  const copyValue = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedCode(val);
      window.setTimeout(() => setCopiedCode(null), 1600);
    } catch {
      // Ignore
    }
  };

  const handleDownloadPaletteCard = () => {
    if (!sourceUrl || swatches.length === 0 || !previewImgRef.current) return;
    const img = previewImgRef.current;
    const outW = 1080;
    const outH = 1080;
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#F8FAFC';
    ctx.fillRect(0, 0, outW, outH);

    // Draw photo frame at top
    const pad = 64;
    const imgBoxW = outW - pad * 2;
    const imgBoxH = 640;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(pad, pad, imgBoxW, imgBoxH, 28);
    ctx.clip();

    const scale = Math.max(imgBoxW / img.naturalWidth, imgBoxH / img.naturalHeight);
    const dw = img.naturalWidth * scale;
    const dh = img.naturalHeight * scale;
    ctx.drawImage(img, pad + (imgBoxW - dw) / 2, pad + (imgBoxH - dh) / 2, dw, dh);
    ctx.restore();

    // Swatch strip at bottom
    const stripY = pad + imgBoxH + 40;
    const swGap = 18;
    const swW = (imgBoxW - swGap * (swatches.length - 1)) / swatches.length;
    const swH = 220;

    swatches.forEach((sw, idx) => {
      const sx = pad + idx * (swW + swGap);
      ctx.fillStyle = sw.hex;
      ctx.beginPath();
      ctx.roundRect(sx, stripY, swW, swH, 20);
      ctx.fill();

      ctx.fillStyle = '#0F172A';
      ctx.font = '700 22px "Plus Jakarta Sans", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(sw.hex, sx + swW / 2, stripY + swH + 42);
    });

    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `${sourceName}-palet.png`;
    link.click();
  };

  useEffect(() => {
    if (!isActive || !onDownloadReady) return;
    if (swatches.length > 0) {
      onDownloadReady({
        label: 'Unduh Kartu Palet PNG',
        onClick: handleDownloadPaletteCard,
      });
    } else {
      onDownloadReady(null);
    }
  }, [isActive, swatches, sourceUrl, sourceName, onDownloadReady]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => loadImage(e.target.files?.[0])}
      />

      <div className="xl:col-span-7 card-elevated p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Pipette className="h-5 w-5 text-blue-700" />
              Foto Referensi (Klik Titik Mana Saja untuk Ambil Warna)
            </h2>
            <p className="text-xs text-slate-500">
              Ekstrak otomatis 6 warna dominan atau gunakan pipet klik langsung pada foto.
            </p>
          </div>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Upload className="h-3.5 w-3.5" />
            {sourceUrl ? 'Ganti Foto' : 'Pilih Foto'}
          </button>
        </div>

        {!sourceUrl ? (
          <div
            onClick={() => fileInputRef.current?.click()}
            className="cursor-pointer rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 hover:bg-blue-50/40 hover:border-blue-400 transition-colors p-12 text-center space-y-2.5"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
              <Palette className="h-7 w-7" />
            </div>
            <p className="font-display text-base font-bold text-slate-900">
              Unggah Foto Referensi Desain / Feed
            </p>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              Klik di sini atau tempel gambar (Ctrl+V). Kode HEX, RGB, dan HSL siap disalin untuk Canva, Figma, atau CSS.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="rounded-2xl border border-slate-200 bg-slate-100 p-3 flex justify-center">
              <img
                ref={previewImgRef}
                src={sourceUrl}
                alt="Referensi warna"
                onClick={handlePickPixel}
                className="max-h-[420px] w-auto rounded-xl object-contain cursor-crosshair shadow-sm"
              />
            </div>
            {pickedColor && (
              <div className="rounded-xl border border-blue-200 bg-blue-50/60 p-3 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span
                    className="h-10 w-10 rounded-xl border border-slate-300 shrink-0 shadow-xs"
                    style={{ backgroundColor: pickedColor.hex }}
                  />
                  <div className="text-xs">
                    <p className="font-bold text-slate-900">Warna Pilihan Pipet: {pickedColor.hex}</p>
                    <p className="text-slate-600 tabular-nums">
                      {pickedColor.rgb} · {pickedColor.hsl}
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => copyValue(pickedColor.hex)}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  {copiedCode === pickedColor.hex ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedCode === pickedColor.hex ? 'Tersalin' : 'Salin HEX'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Right Swatches List */}
      <div className="xl:col-span-5 card-elevated p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-base font-bold text-slate-900">
            Palet Warna Dominan
          </h3>
          {swatches.length > 0 && (
            <button
              type="button"
              onClick={() => copyValue(swatches.map((s) => s.hex).join(', '))}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {copiedCode === swatches.map((s) => s.hex).join(', ') ? (
                <Check className="h-3.5 w-3.5" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
              Salin Semua HEX
            </button>
          )}
        </div>

        {swatches.length === 0 ? (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-6 text-center text-xs text-slate-500">
            Palet warna otomatis akan tampil di sini setelah Anda mengunggah foto.
          </div>
        ) : (
          <div className="space-y-2.5">
            {swatches.map((sw) => {
              const light = isLightColor(sw.r, sw.g, sw.b);
              return (
                <div
                  key={sw.hex}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-2.5 shadow-2xs"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div
                      className={`flex h-12 w-14 shrink-0 items-center justify-center rounded-lg border border-black/10 text-[10px] font-bold tabular-nums ${
                        light ? 'text-slate-900' : 'text-white'
                      }`}
                      style={{ backgroundColor: sw.hex }}
                    >
                      {sw.pct}%
                    </div>
                    <div className="min-w-0">
                      <p className="font-display text-sm font-bold text-slate-900 tabular-nums">
                        {sw.hex}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate tabular-nums">
                        {sw.rgb} · {sw.hsl}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyValue(sw.hex)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 shrink-0"
                  >
                    {copiedCode === sw.hex ? 'Tersalin!' : 'HEX'}
                  </button>
                </div>
              );
            })}

            <button
              type="button"
              onClick={handleDownloadPaletteCard}
              className="w-full mt-2 inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white hover:bg-slate-800 transition-colors"
            >
              <Download className="h-4 w-4" />
              Unduh Kartu Palet PNG (1080×1080)
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
