import React, { useEffect, useRef, useState } from 'react';
import Tesseract from 'tesseract.js';
import {
  Check,
  Copy,
  Download,
  Eraser,
  FileSearch,
  RefreshCw,
  Sparkles,
  Upload,
} from 'lucide-react';

interface OcrExtractPanelProps {
  isActive: boolean;
  onDownloadReady?: (action: { label: string; onClick: () => void } | null) => void;
}

type OcrLang = 'ind+eng' | 'ind' | 'eng';

function formatTesseractStatus(raw: string): string {
  const s = raw.toLowerCase();
  if (s.includes('loading tesseract core')) return 'Menyiapkan mesin OCR lokal...';
  if (s.includes('initializing tesseract')) return 'Menginisialisasi pemindai teks...';
  if (s.includes('loading language traineddata')) return 'Mengunduh data bahasa ke cache browser...';
  if (s.includes('initializing api')) return 'Mempersiapkan pengenalan huruf...';
  if (s.includes('recognizing text')) return 'Membaca & mengekstrak teks dari gambar...';
  return 'Memproses gambar...';
}

export const OcrExtractPanel: React.FC<OcrExtractPanelProps> = ({
  isActive,
  onDownloadReady,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [sourceUrl, setSourceUrl] = useState<string | null>(null);
  const [sourceName, setSourceName] = useState('dokumen-ocr');
  const [lang, setLang] = useState<OcrLang>('ind+eng');
  const [highContrastPreprocess, setHighContrastPreprocess] = useState(true);
  const [isScanning, setIsScanning] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [statusLabel, setStatusLabel] = useState('');
  const [ocrText, setOcrText] = useState('');
  const [confidence, setConfidence] = useState<number | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const loadFile = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setSourceUrl(reader.result);
        setSourceName(file.name.replace(/\.[^/.]+$/, '') || 'dokumen-ocr');
        setErrorMsg(null);
        setConfidence(null);
      }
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
            loadFile(f);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [isActive]);

  const buildPreprocessedCanvas = async (dataUrl: string): Promise<HTMLCanvasElement> => {
    const img = new Image();
    img.src = dataUrl;
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error('Gagal memuat gambar sumber.'));
    });

    const maxDim = 2200;
    const scale = Math.min(1.5, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * Math.max(1, scale)));
    const h = Math.max(1, Math.round(img.naturalHeight * Math.max(1, scale)));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Kanvas browser tidak tersedia.');
    ctx.drawImage(img, 0, 0, w, h);

    if (highContrastPreprocess) {
      const imgData = ctx.getImageData(0, 0, w, h);
      const data = imgData.data;
      for (let i = 0; i < data.length; i += 4) {
        const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        // Mild contrast boost keeping soft anti-aliasing for cleaner OCR
        const stretched = Math.max(0, Math.min(255, (lum - 128) * 1.45 + 132));
        data[i] = stretched;
        data[i + 1] = stretched;
        data[i + 2] = stretched;
      }
      ctx.putImageData(imgData, 0, 0);
    }
    return canvas;
  };

  const handleRunOcr = async () => {
    if (!sourceUrl || isScanning) return;
    setIsScanning(true);
    setProgressPct(4);
    setStatusLabel('Menyiapkan gambar...');
    setErrorMsg(null);

    try {
      const canvas = await buildPreprocessedCanvas(sourceUrl);
      const result = await Tesseract.recognize(canvas, lang, {
        logger: (m) => {
          if (typeof m.progress === 'number') {
            setProgressPct(Math.max(5, Math.round(m.progress * 100)));
          }
          if (m.status) {
            setStatusLabel(formatTesseractStatus(m.status));
          }
        },
      });
      const extracted = (result.data.text || '').trim();
      setOcrText(extracted);
      setConfidence(
        typeof result.data.confidence === 'number' ? Math.round(result.data.confidence) : null
      );
      if (!extracted) {
        setErrorMsg(
          'Tidak ditemukan teks yang jelas pada gambar. Coba foto ulang dengan pencahayaan lebih terang.'
        );
      }
    } catch {
      setErrorMsg(
        'Gagal memindai teks. Pastikan koneksi internet aktif saat pertama kali mengunduh paket bahasa OCR, lalu coba lagi.'
      );
    } finally {
      setIsScanning(false);
    }
  };

  const handleTidyText = () => {
    setOcrText((prev) =>
      prev
        .replace(/[ \t]+/g, ' ')
        .replace(/\r\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .split('\n')
        .map((line) => line.trim())
        .join('\n')
        .trim()
    );
  };

  const handleCopyText = async () => {
    if (!ocrText.trim()) return;
    try {
      await navigator.clipboard.writeText(ocrText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleDownloadTxt = () => {
    if (!ocrText.trim()) return;
    const blob = new Blob([ocrText], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${sourceName}-ocr.txt`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  useEffect(() => {
    if (!isActive || !onDownloadReady) return;
    if (ocrText.trim()) {
      onDownloadReady({
        label: copied ? 'Teks Tersalin' : 'Salin Teks OCR',
        onClick: handleCopyText,
      });
    } else if (sourceUrl && !isScanning) {
      onDownloadReady({
        label: 'Ekstrak Teks Sekarang',
        onClick: handleRunOcr,
      });
    } else {
      onDownloadReady(null);
    }
  }, [isActive, ocrText, copied, sourceUrl, isScanning, lang, highContrastPreprocess, onDownloadReady]);

  const wordCount = ocrText.trim() ? ocrText.trim().split(/\s+/).length : 0;

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => loadFile(e.target.files?.[0])}
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Upload & OCR Controls */}
        <div className="xl:col-span-5 card-elevated p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <FileSearch className="h-5 w-5 text-blue-700" />
              Sumber Foto / Struk / Catatan
            </h2>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Pilih Gambar
            </button>
          </div>

          {!sourceUrl ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="cursor-pointer rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 hover:bg-blue-50/40 hover:border-blue-400 transition-colors p-8 text-center space-y-2"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                <FileSearch className="h-6 w-6" />
              </div>
              <p className="font-display text-sm font-bold text-slate-900">
                Unggah Foto Struk, Buku, atau Papan Tulis
              </p>
              <p className="text-xs text-slate-500 max-w-xs mx-auto">
                Klik di sini untuk memilih foto atau langsung tempel screenshot dengan Ctrl+V. Diproses di browser Anda.
              </p>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-950/5 p-3 flex items-center justify-center">
              <img
                src={sourceUrl}
                alt="Pratinjau foto OCR"
                className="max-h-72 w-auto rounded-lg object-contain shadow-sm"
              />
            </div>
          )}

          <div className="space-y-3 pt-1">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Bahasa Teks di Gambar
              </label>
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value as OcrLang)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-semibold text-slate-900"
              >
                <option value="ind+eng">Indonesia + Inggris (Disarankan)</option>
                <option value="ind">Bahasa Indonesia Saja</option>
                <option value="eng">Bahasa Inggris Saja</option>
              </select>
            </div>

            <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={highContrastPreprocess}
                onChange={(e) => setHighContrastPreprocess(e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-700"
              />
              <span>
                <span className="font-semibold text-slate-900 block">
                  Tingkatkan Kontras & Ketajaman Teks
                </span>
                <span className="text-[11px] text-slate-500">
                  Membantu huruf pudar pada struk belanja atau foto papan tulis terbaca lebih akurat.
                </span>
              </span>
            </label>

            <button
              type="button"
              onClick={handleRunOcr}
              disabled={!sourceUrl || isScanning}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-45 transition-colors"
            >
              {isScanning ? (
                <>
                  <RefreshCw className="h-4 w-4 animate-spin" />
                  Memindai ({progressPct}%)...
                </>
              ) : (
                <>
                  <Sparkles className="h-4 w-4" />
                  Mulai Ekstrak Teks dari Foto
                </>
              )}
            </button>

            {isScanning && (
              <div className="space-y-1.5">
                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full bg-blue-600 transition-all duration-200"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500">{statusLabel}</p>
              </div>
            )}

            {errorMsg && (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {errorMsg}
              </p>
            )}
          </div>
        </div>

        {/* Right: Extracted Editable Result */}
        <div className="xl:col-span-7 card-elevated p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-base font-bold text-slate-900">
                Hasil Ekstrak Teks (Siap Edit & Salin)
              </h3>
              <p className="text-xs text-slate-500 tabular-nums">
                {wordCount} kata · {ocrText.length} karakter
                {confidence !== null && ` · Akurasi estimasi ${confidence}%`}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleTidyText}
                disabled={!ocrText.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <Eraser className="h-3.5 w-3.5" />
                Rapikan Baris
              </button>
              <button
                type="button"
                onClick={handleDownloadTxt}
                disabled={!ocrText.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                .TXT
              </button>
              <button
                type="button"
                onClick={handleCopyText}
                disabled={!ocrText.trim()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {copied ? 'Tersalin!' : 'Salin Teks'}
              </button>
            </div>
          </div>

          <textarea
            rows={15}
            value={ocrText}
            onChange={(e) => setOcrText(e.target.value)}
            placeholder="Unggah gambar di panel kiri lalu klik 'Mulai Ekstrak Teks dari Foto'. Teks hasil pindaian akan muncul di sini dan bisa langsung Anda rapikan..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-900 leading-relaxed focus:border-blue-600 focus:bg-white focus:outline-none"
          />
        </div>
      </div>
    </div>
  );
};
