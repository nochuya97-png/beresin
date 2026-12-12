import React, { useEffect, useRef, useState } from 'react';
import { Download, ImagePlus, Quote, Trash2 } from 'lucide-react';

interface QuoteCardPanelProps {
  isActive: boolean;
  onDownloadReady?: (action: { label: string; onClick: () => void } | null) => void;
}

type QuoteRatio = '1:1' | '9:16' | '4:5';
type QuoteAlign = 'left' | 'center';
type QuoteFont = 'serif' | 'sans';

interface QuoteTheme {
  id: string;
  label: string;
  bg: string;
  bgEnd: string;
  text: string;
  muted: string;
  accent: string;
  border: string;
}

const QUOTE_THEMES: QuoteTheme[] = [
  {
    id: 'midnight',
    label: 'Midnight Ink',
    bg: '#0B1120',
    bgEnd: '#1E293B',
    text: '#F8FAFC',
    muted: '#94A3B8',
    accent: '#60A5FA',
    border: 'rgba(255,255,255,0.16)',
  },
  {
    id: 'cream',
    label: 'Kertas Hangat',
    bg: '#FAF6EE',
    bgEnd: '#F3EBDD',
    text: '#1C1917',
    muted: '#78716C',
    accent: '#B45309',
    border: 'rgba(28,25,23,0.14)',
  },
  {
    id: 'sage',
    label: 'Forest Sage',
    bg: '#11221B',
    bgEnd: '#1E3A2F',
    text: '#ECFDF5',
    muted: '#A7F3D0',
    accent: '#34D399',
    border: 'rgba(255,255,255,0.16)',
  },
  {
    id: 'royal',
    label: 'Deep Navy',
    bg: '#172554',
    bgEnd: '#1D4ED8',
    text: '#FFFFFF',
    muted: '#BFDBFE',
    accent: '#FACC15',
    border: 'rgba(255,255,255,0.18)',
  },
  {
    id: 'clay',
    label: 'Terracotta',
    bg: '#431407',
    bgEnd: '#7C2D12',
    text: '#FFF7ED',
    muted: '#FED7AA',
    accent: '#FDBA74',
    border: 'rgba(255,255,255,0.16)',
  },
  {
    id: 'minimal',
    label: 'Putih Bersih',
    bg: '#FFFFFF',
    bgEnd: '#F1F5F9',
    text: '#0F172A',
    muted: '#64748B',
    accent: '#1D4ED8',
    border: 'rgba(15,23,42,0.12)',
  },
];

function wrapLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const candidate = `${current} ${words[i]}`;
      if (ctx.measureText(candidate).width <= maxWidth) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

export const QuoteCardPanel: React.FC<QuoteCardPanelProps> = ({
  isActive,
  onDownloadReady,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgFileRef = useRef<HTMLInputElement | null>(null);
  const bgImgRef = useRef<HTMLImageElement | null>(null);

  const [quoteText, setQuoteText] = useState(
    'Hal besar jarang datang dari satu langkah raksasa. Ia tumbuh dari kebiasaan kecil yang dijaga setiap hari dengan tenang.'
  );
  const [authorName, setAuthorName] = useState('Catatan Pagi');
  const [handleText, setHandleText] = useState('@beresin.harian');
  const [categoryTag, setCategoryTag] = useState('REFLEKSI HARIAN');
  const [ratio, setRatio] = useState<QuoteRatio>('1:1');
  const [themeId, setThemeId] = useState<string>('midnight');
  const [fontStyle, setFontStyle] = useState<QuoteFont>('serif');
  const [align, setAlign] = useState<QuoteAlign>('left');
  const [fontSizeScale, setFontSizeScale] = useState<number>(52);
  const [showFrame, setShowFrame] = useState<boolean>(true);
  const [bgPhotoUrl, setBgPhotoUrl] = useState<string | null>(null);
  const [bgOverlayOpacity, setBgOverlayOpacity] = useState<number>(0.58);

  const activeTheme = QUOTE_THEMES.find((t) => t.id === themeId) || QUOTE_THEMES[0];

  const getDims = (r: QuoteRatio) => {
    if (r === '9:16') return { w: 1080, h: 1920 };
    if (r === '4:5') return { w: 1080, h: 1350 };
    return { w: 1080, h: 1080 };
  };

  const handleLoadBgPhoto = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const url = reader.result;
      const img = new Image();
      img.onload = () => {
        bgImgRef.current = img;
        setBgPhotoUrl(url);
      };
      img.src = url;
    };
    reader.readAsDataURL(file);
  };

  const renderCardToCanvas = (canvas: HTMLCanvasElement, targetW: number, targetH: number) => {
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const usingPhoto = Boolean(bgPhotoUrl && bgImgRef.current);

    if (usingPhoto && bgImgRef.current) {
      const img = bgImgRef.current;
      const scale = Math.max(targetW / img.naturalWidth, targetH / img.naturalHeight);
      const dw = img.naturalWidth * scale;
      const dh = img.naturalHeight * scale;
      ctx.drawImage(img, (targetW - dw) / 2, (targetH - dh) / 2, dw, dh);
      ctx.fillStyle = `rgba(9, 13, 22, ${bgOverlayOpacity})`;
      ctx.fillRect(0, 0, targetW, targetH);
    } else {
      const grad = ctx.createLinearGradient(0, 0, targetW, targetH);
      grad.addColorStop(0, activeTheme.bg);
      grad.addColorStop(1, activeTheme.bgEnd);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, targetW, targetH);
    }

    const textColor = usingPhoto ? '#FFFFFF' : activeTheme.text;
    const mutedColor = usingPhoto ? 'rgba(255,255,255,0.72)' : activeTheme.muted;
    const accentColor = usingPhoto ? '#93C5FD' : activeTheme.accent;
    const borderColor = usingPhoto ? 'rgba(255,255,255,0.22)' : activeTheme.border;

    const outerPad = Math.round(targetW * 0.085);
    if (showFrame) {
      ctx.save();
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = Math.max(2, Math.round(targetW * 0.0025));
      ctx.strokeRect(
        outerPad * 0.65,
        outerPad * 0.65,
        targetW - outerPad * 1.3,
        targetH - outerPad * 1.3
      );
      ctx.restore();
    }

    const innerX = outerPad * 1.15;
    const contentW = targetW - innerX * 2;
    const anchorX = align === 'center' ? targetW / 2 : innerX;

    ctx.textAlign = align;
    ctx.textBaseline = 'top';

    // Top tag
    const tag = categoryTag.trim().toUpperCase();
    if (tag) {
      const tagSize = Math.round(targetW * 0.024);
      ctx.fillStyle = accentColor;
      ctx.font = `700 ${tagSize}px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.fillText(tag, anchorX, outerPad * 1.25);
    }

    // Quote Body
    const bodySize = Math.round((fontSizeScale * targetW) / 1080);
    const lineHeight = bodySize * 1.44;
    const fontFamily =
      fontStyle === 'serif'
        ? 'Georgia, "Times New Roman", serif'
        : '"Plus Jakarta Sans", system-ui, sans-serif';
    ctx.font = `${fontStyle === 'serif' ? '500' : '600'} ${bodySize}px ${fontFamily}`;

    const lines = wrapLines(ctx, quoteText.trim() || 'Tulis kutipan Anda di sini...', contentW);
    const blockH = lines.length * lineHeight;
    const startY = Math.max(outerPad * 2.1, (targetH - blockH) / 2 - bodySize * 0.35);

    // Decorative quote mark
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = 0.35;
    ctx.font = `700 ${Math.round(bodySize * 1.7)}px Georgia, serif`;
    ctx.fillText('“', anchorX, startY - bodySize * 1.2);
    ctx.globalAlpha = 1;

    ctx.fillStyle = textColor;
    ctx.font = `${fontStyle === 'serif' ? '500' : '600'} ${bodySize}px ${fontFamily}`;
    lines.forEach((line, i) => {
      ctx.fillText(line, anchorX, startY + i * lineHeight);
    });

    // Bottom Author & Handle
    const footerY = targetH - outerPad * 1.65;
    ctx.fillStyle = accentColor;
    if (align === 'center') {
      ctx.fillRect(targetW / 2 - 28, footerY - 24, 56, 3);
    } else {
      ctx.fillRect(innerX, footerY - 24, 56, 3);
    }

    if (authorName.trim()) {
      ctx.fillStyle = textColor;
      ctx.font = `700 ${Math.round(targetW * 0.032)}px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.fillText(authorName.trim(), anchorX, footerY);
    }
    if (handleText.trim()) {
      ctx.fillStyle = mutedColor;
      ctx.font = `500 ${Math.round(targetW * 0.025)}px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.fillText(handleText.trim(), anchorX, footerY + Math.round(targetW * 0.044));
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const { w, h } = getDims(ratio);
    renderCardToCanvas(canvas, w, h);
  }, [
    quoteText,
    authorName,
    handleText,
    categoryTag,
    ratio,
    themeId,
    fontStyle,
    align,
    fontSizeScale,
    showFrame,
    bgPhotoUrl,
    bgOverlayOpacity,
  ]);

  const handleDownloadPng = () => {
    const { w, h } = getDims(ratio);
    const outCanvas = document.createElement('canvas');
    renderCardToCanvas(outCanvas, w, h);
    const link = document.createElement('a');
    link.href = outCanvas.toDataURL('image/png');
    link.download = `beresin-quote-${ratio.replace(':', 'x')}.png`;
    link.click();
  };

  useEffect(() => {
    if (!isActive || !onDownloadReady) return;
    onDownloadReady({
      label: 'Unduh Quote Card PNG',
      onClick: handleDownloadPng,
    });
  }, [
    isActive,
    quoteText,
    authorName,
    handleText,
    categoryTag,
    ratio,
    themeId,
    fontStyle,
    align,
    fontSizeScale,
    showFrame,
    bgPhotoUrl,
    bgOverlayOpacity,
    onDownloadReady,
  ]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <input
        ref={bgFileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleLoadBgPhoto(e.target.files?.[0])}
      />

      {/* Left Controls */}
      <div className="xl:col-span-5 card-elevated p-5 space-y-4">
        <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
          <Quote className="h-5 w-5 text-blue-700" />
          Isi & Gaya Quote Card
        </h2>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Teks Kutipan / Pengumuman
          </label>
          <textarea
            rows={4}
            value={quoteText}
            onChange={(e) => setQuoteText(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Nama Penulis / Judul
            </label>
            <input
              type="text"
              value={authorName}
              onChange={(e) => setAuthorName(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              Akun / Handle
            </label>
            <input
              type="text"
              value={handleText}
              onChange={(e) => setHandleText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 mb-1">
            Label Atas (Opsional)
          </label>
          <input
            type="text"
            value={categoryTag}
            onChange={(e) => setCategoryTag(e.target.value)}
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
          />
        </div>

        <div className="grid grid-cols-3 gap-2">
          {(
            [
              { id: '1:1', label: '1:1 Feed/WA' },
              { id: '9:16', label: '9:16 Story' },
              { id: '4:5', label: '4:5 IG Port.' },
            ] as const
          ).map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRatio(r.id)}
              className={`rounded-xl border py-2 text-xs font-semibold ${
                ratio === r.id
                  ? 'border-blue-600 bg-blue-50 text-blue-800'
                  : 'border-slate-200 bg-slate-50 text-slate-700'
              }`}
            >
              {r.label}
            </button>
          ))}
        </div>

        <div>
          <p className="text-xs font-semibold text-slate-700 mb-2">Pilih Tema Latar</p>
          <div className="grid grid-cols-3 gap-2">
            {QUOTE_THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setThemeId(t.id);
                  setBgPhotoUrl(null);
                  bgImgRef.current = null;
                }}
                className={`flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-[11px] font-semibold ${
                  !bgPhotoUrl && themeId === t.id
                    ? 'border-blue-600 ring-1 ring-blue-600 bg-blue-50/40 text-slate-900'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <span
                  className="h-4 w-4 rounded-full border border-black/15 shrink-0"
                  style={{ backgroundColor: t.bg }}
                />
                <span className="truncate">{t.label}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-800">
              Atau Pakai Foto Latar Sendiri
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => bgFileRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                <ImagePlus className="h-3.5 w-3.5" />
                {bgPhotoUrl ? 'Ganti' : 'Upload Foto'}
              </button>
              {bgPhotoUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setBgPhotoUrl(null);
                    bgImgRef.current = null;
                  }}
                  className="rounded-lg border border-rose-200 bg-rose-50 p-1 text-rose-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
          {bgPhotoUrl && (
            <div>
              <div className="flex justify-between text-[11px] text-slate-600 mb-1">
                <span>Gelapkan Foto Agar Teks Terbaca</span>
                <span>{Math.round(bgOverlayOpacity * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.2}
                max={0.85}
                step={0.05}
                value={bgOverlayOpacity}
                onChange={(e) => setBgOverlayOpacity(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Gaya Huruf
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setFontStyle('serif')}
                className={`rounded-lg border py-1.5 text-xs font-semibold ${
                  fontStyle === 'serif'
                    ? 'border-blue-600 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                Serif
              </button>
              <button
                type="button"
                onClick={() => setFontStyle('sans')}
                className={`rounded-lg border py-1.5 text-xs font-semibold ${
                  fontStyle === 'sans'
                    ? 'border-blue-600 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                Sans
              </button>
            </div>
          </div>
          <div>
            <label className="block text-[11px] font-semibold text-slate-600 mb-1">
              Perataan Teks
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setAlign('left')}
                className={`rounded-lg border py-1.5 text-xs font-semibold ${
                  align === 'left'
                    ? 'border-blue-600 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                Rata Kiri
              </button>
              <button
                type="button"
                onClick={() => setAlign('center')}
                className={`rounded-lg border py-1.5 text-xs font-semibold ${
                  align === 'center'
                    ? 'border-blue-600 bg-blue-50 text-blue-800'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                Tengah
              </button>
            </div>
          </div>
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="font-semibold text-slate-700">Ukuran Teks Kutipan</span>
            <span className="font-bold tabular-nums">{fontSizeScale} px</span>
          </div>
          <input
            type="range"
            min={34}
            max={74}
            step={2}
            value={fontSizeScale}
            onChange={(e) => setFontSizeScale(Number(e.target.value))}
            className="w-full accent-blue-700"
          />
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
          <input
            type="checkbox"
            checked={showFrame}
            onChange={(e) => setShowFrame(e.target.checked)}
            className="rounded border-slate-300 text-blue-700"
          />
          Tampilkan bingkai garis tipis editorial
        </label>

        <button
          type="button"
          onClick={handleDownloadPng}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-xs font-semibold text-white hover:bg-blue-800 transition-colors"
        >
          <Download className="h-4 w-4" />
          Unduh Quote Card HD (.PNG)
        </button>
      </div>

      {/* Right Live Canvas Preview */}
      <div className="xl:col-span-7 card-elevated p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="font-display text-sm font-bold text-slate-900">
            Pratinjau Kartu Siap Unggah
          </h3>
          <span className="rounded-md bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 tabular-nums">
            {getDims(ratio).w} × {getDims(ratio).h} px
          </span>
        </div>
        <div className="rounded-2xl bg-slate-100 border border-slate-200 p-4 flex items-center justify-center">
          <canvas
            ref={canvasRef}
            className="max-h-[540px] w-auto max-w-full rounded-xl shadow-md"
          />
        </div>
      </div>
    </div>
  );
};
