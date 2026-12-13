import React, { useEffect, useMemo, useRef, useState } from 'react';
import jsQR, { QRCode as DecodedQr } from 'jsqr';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  CreditCard,
  Download,
  Maximize2,
  QrCode,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { formatRupiah } from '../utils/format';

interface QrisDynamicPanelProps {
  onRegisterPrimaryAction?: (action: { label: string; onClick: () => void } | null) => void;
}

interface TlvEntry {
  tag: string;
  value: string;
}

interface ParsedQrisInfo {
  valid: boolean;
  error: string | null;
  entries: TlvEntry[];
  merchantName: string;
  acquirerName: string;
  originalAmount: number | null;
  isInitiallyDynamic: boolean;
  crcValid: boolean;
}

const STORAGE_KEY = 'beresin_saved_static_qris_v1';

// Valid demo static QRIS payload (safe sample merchant) for quick testing
const DEMO_STATIC_QRIS_BASE =
  '00020101021126590014ID.CO.QRIS.WWW01189360091400001234560210ID102001230303UMI51440014ID.CO.QRIS.WWW0215ID10200123456780303UMI5204581253033605802ID5917KOPI SENJA BERESIN6015JAKARTA SELATAN61051273062070703A01';

function crc16CcittFalse(payload: string): string {
  const bytes = new TextEncoder().encode(payload);
  let crc = 0xffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i] << 8;
    for (let j = 0; j < 8; j++) {
      crc = (crc & 0x8000) !== 0 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).toUpperCase().padStart(4, '0');
}

function buildDemoStaticQris(): string {
  const withTag = `${DEMO_STATIC_QRIS_BASE}6304`;
  return `${withTag}${crc16CcittFalse(withTag)}`;
}

function parseEmvcoTlvList(raw: string): TlvEntry[] {
  const entries: TlvEntry[] = [];
  let i = 0;
  while (i + 4 <= raw.length) {
    const tag = raw.slice(i, i + 2);
    const lenStr = raw.slice(i + 2, i + 4);
    const len = parseInt(lenStr, 10);
    if (!/^\d{2}$/.test(tag) || Number.isNaN(len) || len < 0 || i + 4 + len > raw.length) {
      return [];
    }
    entries.push({ tag, value: raw.slice(i + 4, i + 4 + len) });
    i += 4 + len;
  }
  return i === raw.length ? entries : [];
}

function serializeTlv(tag: string, value: string): string {
  const byteLen = new TextEncoder().encode(value).length;
  return `${tag}${String(byteLen).padStart(2, '0')}${value}`;
}

const ACQUIRER_MATCHERS: { pattern: RegExp; name: string }[] = [
  { pattern: /GOPAY|GOJEK/i, name: 'GoPay' },
  { pattern: /DANA/i, name: 'DANA' },
  { pattern: /SHOPEE|SPAY|AIRPAY/i, name: 'ShopeePay' },
  { pattern: /OVO/i, name: 'OVO' },
  { pattern: /LINKAJA|FINNET|TELKOMSEL/i, name: 'LinkAja' },
  { pattern: /BCA/i, name: 'BCA' },
  { pattern: /MANDIRI/i, name: 'Bank Mandiri' },
  { pattern: /BRI/i, name: 'BRI' },
  { pattern: /BNI/i, name: 'BNI' },
  { pattern: /CIMB/i, name: 'CIMB Niaga' },
  { pattern: /NOBU/i, name: 'Nobu Bank' },
  { pattern: /PERMATA/i, name: 'PermataBank' },
  { pattern: /DANAMON/i, name: 'Bank Danamon' },
  { pattern: /BSI|SYARIAHINDONESIA/i, name: 'BSI' },
  { pattern: /JAGO|ARTOS/i, name: 'Bank Jago' },
  { pattern: /SEABANK/i, name: 'SeaBank' },
  { pattern: /DOKU/i, name: 'DOKU' },
  { pattern: /MIDTRANS/i, name: 'Midtrans' },
  { pattern: /XENDIT/i, name: 'Xendit' },
  { pattern: /ALTO/i, name: 'ALTO QRIS' },
  { pattern: /ARTAJASA/i, name: 'Artajasa' },
  { pattern: /JALIN/i, name: 'Jalin' },
  { pattern: /RINTIS/i, name: 'Rintis / PRIMA' },
];

function detectAcquirerName(entries: TlvEntry[]): string {
  const merchantAccountTags = entries.filter((e) => {
    const num = Number(e.tag);
    return (num >= 26 && num <= 45) || num === 51;
  });

  // Prefer specific acquirer tags (26..45) before global tag 51
  const sorted = [...merchantAccountTags].sort((a, b) => Number(a.tag) - Number(b.tag));
  for (const tagEntry of sorted) {
    const subEntries = parseEmvcoTlvList(tagEntry.value);
    const domain = subEntries.find((s) => s.tag === '00')?.value || tagEntry.value;
    for (const matcher of ACQUIRER_MATCHERS) {
      if (matcher.pattern.test(domain)) {
        return matcher.name;
      }
    }
    if (domain && !/ID\.CO\.QRIS\.WWW/i.test(domain)) {
      const cleaned = domain
        .replace(/^COM\.|^ID\.CO\.|^ID\./i, '')
        .replace(/\.WWW$/i, '')
        .split('.')[0];
      if (cleaned && cleaned.length >= 2) {
        return cleaned.charAt(0).toUpperCase() + cleaned.slice(1).toLowerCase();
      }
    }
  }
  return 'QRIS Nasional';
}

function analyzeQrisPayload(rawInput: string): ParsedQrisInfo {
  const raw = rawInput.trim();
  if (!raw) {
    return {
      valid: false,
      error: null,
      entries: [],
      merchantName: '',
      acquirerName: '',
      originalAmount: null,
      isInitiallyDynamic: false,
      crcValid: false,
    };
  }

  const entries = parseEmvcoTlvList(raw);
  if (entries.length === 0) {
    return {
      valid: false,
      error: 'Format string QRIS tidak dikenali (struktur EMVCo TLV tidak lengkap).',
      entries: [],
      merchantName: '',
      acquirerName: '',
      originalAmount: null,
      isInitiallyDynamic: false,
      crcValid: false,
    };
  }

  const map = new Map(entries.map((e) => [e.tag, e.value]));
  if (map.get('00') !== '01' || (!map.has('58') && !raw.includes('QRIS'))) {
    return {
      valid: false,
      error: 'QR ini bukan standar QRIS Indonesia (EMVCo 000201).',
      entries: [],
      merchantName: '',
      acquirerName: '',
      originalAmount: null,
      isInitiallyDynamic: false,
      crcValid: false,
    };
  }

  const crcIdx = raw.lastIndexOf('6304');
  let crcValid = false;
  if (crcIdx !== -1 && crcIdx + 8 === raw.length) {
    const expected = crc16CcittFalse(raw.slice(0, crcIdx + 4));
    crcValid = expected === raw.slice(crcIdx + 4).toUpperCase();
  }

  const amtVal = map.get('54') ? Number(map.get('54')) : NaN;
  return {
    valid: true,
    error: null,
    entries,
    merchantName: map.get('59') || 'Merchant QRIS',
    acquirerName: detectAcquirerName(entries),
    originalAmount: !Number.isNaN(amtVal) && amtVal > 0 ? amtVal : null,
    isInitiallyDynamic: map.get('01') === '12',
    crcValid,
  };
}

function buildDynamicQris(baseEntries: TlvEntry[], finalAmount: number): string {
  if (baseEntries.length === 0) return '';

  // Remove old 01 (Point of Initiation), 54 (Amount), 55/56/57 (Fee tags), 63 (CRC)
  const filtered = baseEntries.filter(
    (e) => !['01', '54', '55', '56', '57', '63'].includes(e.tag)
  );

  // Set Tag 01 to '12' (Dynamic QRIS) when amount > 0, else keep '11' (Static)
  filtered.push({ tag: '01', value: finalAmount > 0 ? '12' : '11' });

  if (finalAmount > 0) {
    filtered.push({ tag: '54', value: String(Math.round(finalAmount)) });
  }

  // Keep EMVCo numeric tag ascending order (CRC 63 appended at end)
  filtered.sort((a, b) => Number(a.tag) - Number(b.tag));

  const body = filtered.map((e) => serializeTlv(e.tag, e.value)).join('');
  const withCrcPrefix = `${body}6304`;
  const crc = crc16CcittFalse(withCrcPrefix);
  return `${withCrcPrefix}${crc}`;
}

export const QrisDynamicPanel: React.FC<QrisDynamicPanelProps> = ({
  onRegisterPrimaryAction,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [rawStaticQris, setRawStaticQris] = useState<string>(() => {
    try {
      return localStorage.getItem(STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [showRawInput, setShowRawInput] = useState(false);
  const [scanError, setScanError] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);

  const [baseAmountInput, setBaseAmountInput] = useState<string>('47500');
  const [feeMode, setFeeMode] = useState<'none' | 'fixed' | 'percent'>('none');
  const [feeValueInput, setFeeValueInput] = useState<string>('0.7');
  const [orderNote, setOrderNote] = useState<string>('');
  const [showAcquirer, setShowAcquirer] = useState<boolean>(true);
  const [customAcquirer, setCustomAcquirer] = useState<string>('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [fullscreenOpen, setFullscreenOpen] = useState(false);

  const parsedBase = useMemo(() => analyzeQrisPayload(rawStaticQris), [rawStaticQris]);
  const displayAcquirer = customAcquirer.trim() || parsedBase.acquirerName;

  useEffect(() => {
    try {
      if (parsedBase.valid) {
        localStorage.setItem(STORAGE_KEY, rawStaticQris.trim());
      } else if (!rawStaticQris.trim()) {
        localStorage.removeItem(STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota errors
    }
  }, [rawStaticQris, parsedBase.valid]);

  const baseAmount = useMemo(() => {
    const num = Number(baseAmountInput.replace(/\D/g, ''));
    return Number.isFinite(num) && num > 0 ? Math.min(999999999, Math.round(num)) : 0;
  }, [baseAmountInput]);

  const feeAmount = useMemo(() => {
    if (baseAmount <= 0 || feeMode === 'none') return 0;
    const val = parseFloat(feeValueInput.replace(',', '.'));
    if (Number.isNaN(val) || val <= 0) return 0;
    if (feeMode === 'fixed') return Math.round(val);
    return Math.round((baseAmount * val) / 100);
  }, [baseAmount, feeMode, feeValueInput]);

  const totalAmount = baseAmount + feeAmount;

  const dynamicQrisPayload = useMemo(() => {
    if (!parsedBase.valid) return '';
    return buildDynamicQris(parsedBase.entries, totalAmount);
  }, [parsedBase, totalAmount]);

  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    if (!dynamicQrisPayload) {
      const ctx = canvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    QRCode.toCanvas(canvas, dynamicQrisPayload, {
      width: 248,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0F172A', light: '#FFFFFF' },
    }).catch(() => {});
  }, [dynamicQrisPayload]);

  const decodeQrisFromFile = async (file: File) => {
    setIsScanning(true);
    setScanError(null);
    try {
      const dataUrl = await new Promise<string>((res, rej) => {
        const reader = new FileReader();
        reader.onload = () => res(String(reader.result || ''));
        reader.onerror = () => rej(new Error('Gagal membaca file gambar.'));
        reader.readAsDataURL(file);
      });

      const img = new Image();
      img.src = dataUrl;
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej(new Error('Format gambar tidak valid.'));
      });

      const tryDecode = (scaleTarget: number, padding: number, contrast: boolean): DecodedQr | null => {
        const maxDim = Math.max(img.naturalWidth, img.naturalHeight, 1);
        const scale = Math.min(2.5, scaleTarget / maxDim);
        const drawW = Math.max(1, Math.round(img.naturalWidth * scale));
        const drawH = Math.max(1, Math.round(img.naturalHeight * scale));
        const off = document.createElement('canvas');
        off.width = drawW + padding * 2;
        off.height = drawH + padding * 2;
        const ctx = off.getContext('2d');
        if (!ctx) return null;

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, off.width, off.height);
        ctx.drawImage(img, padding, padding, drawW, drawH);

        const imgData = ctx.getImageData(0, 0, off.width, off.height);
        if (contrast) {
          const d = imgData.data;
          for (let i = 0; i < d.length; i += 4) {
            const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            const bw = lum < 145 ? 0 : 255;
            d[i] = bw;
            d[i + 1] = bw;
            d[i + 2] = bw;
          }
        }
        return jsQR(imgData.data, off.width, off.height, { inversionAttempts: 'attemptBoth' });
      };

      const found =
        tryDecode(1100, 28, false) ||
        tryDecode(1500, 40, false) ||
        tryDecode(1200, 32, true) ||
        tryDecode(750, 24, false);

      if (!found || !found.data) {
        setScanError(
          'QRIS tidak terbaca dari gambar ini. Pastikan gambar jelas, tidak terpotong, atau tempel teks QRIS secara langsung.'
        );
        return;
      }

      const check = analyzeQrisPayload(found.data);
      if (!check.valid) {
        setScanError(check.error || 'QR yang terbaca bukan QRIS pembayaran Indonesia.');
        return;
      }

      setRawStaticQris(found.data.trim());
    } catch (err) {
      setScanError(err instanceof Error ? err.message : 'Gagal membaca gambar QRIS.');
    } finally {
      setIsScanning(false);
    }
  };

  const handleDownloadQrisCardPng = async () => {
    if (!dynamicQrisPayload || !parsedBase.valid) return;
    try {
      const qrSize = 640;
      const qrCanvas = document.createElement('canvas');
      await QRCode.toCanvas(qrCanvas, dynamicQrisPayload, {
        width: qrSize,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#0F172A', light: '#FFFFFF' },
      });

      const w = 820;
      const hasNote = Boolean(orderNote.trim());
      const hasAcq = showAcquirer && Boolean(displayAcquirer);
      const h = 920 + (hasNote ? 42 : 0) + (hasAcq ? 38 : 0);
      const card = document.createElement('canvas');
      card.width = w;
      card.height = h;
      const ctx = card.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(0, 0, w, h);

      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.roundRect(28, 28, w - 56, h - 56, 28);
      ctx.fill();
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.textAlign = 'center';

      // Direct Nominal Pembayaran at top (clean, minimalist)
      ctx.fillStyle = '#64748B';
      ctx.font = '600 22px "DM Sans", sans-serif';
      ctx.fillText('Nominal Pembayaran', w / 2, 92);

      ctx.fillStyle = '#0F172A';
      ctx.font = '800 52px "JetBrains Mono", monospace';
      ctx.fillText(
        totalAmount > 0 ? formatRupiah(totalAmount) : 'Input Manual',
        w / 2,
        152
      );

      // QR Code directly below
      const qrTop = 186;
      ctx.drawImage(qrCanvas, (w - qrSize) / 2, qrTop);

      let yCursor = qrTop + qrSize + 28;

      if (hasAcq) {
        ctx.fillStyle = '#334155';
        ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(`Acquirer: ${displayAcquirer}`, w / 2, yCursor);
        yCursor += 38;
      }

      if (hasNote) {
        ctx.fillStyle = '#0F172A';
        ctx.font = '600 22px "DM Sans", sans-serif';
        ctx.fillText(orderNote.trim().slice(0, 48), w / 2, yCursor);
      }

      const url = card.toDataURL('image/png');
      const a = document.createElement('a');
      a.href = url;
      a.download = `qris-${totalAmount > 0 ? totalAmount : 'bayar'}.png`;
      a.click();
    } catch {
      setScanError('Gagal membuat kartu QRIS PNG.');
    }
  };

  useEffect(() => {
    if (!onRegisterPrimaryAction) return;
    if (dynamicQrisPayload) {
      onRegisterPrimaryAction({
        label: 'Unduh Kartu QRIS PNG',
        onClick: handleDownloadQrisCardPng,
      });
    } else {
      onRegisterPrimaryAction(null);
    }
    return () => onRegisterPrimaryAction(null);
  }, [dynamicQrisPayload, totalAmount, orderNote, showAcquirer, displayAcquirer]);

  const copyText = async (val: string, key: string) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) decodeQrisFromFile(f);
          e.target.value = '';
        }}
      />

      {/* Left: Merchant QRIS Source + Nominal Input */}
      <div className="lg:col-span-7 space-y-5">
        <div className="card-elevated p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                1. Sumber QRIS Statis Merchant
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Unggah gambar/screenshot QRIS tokomu sekali—otomatis tersimpan lokal di perangkat untuk dipakai kapan saja.
              </p>
            </div>
            {parsedBase.valid && (
              <button
                type="button"
                onClick={() => {
                  setRawStaticQris('');
                  setScanError(null);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-rose-600 whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Ganti QRIS
              </button>
            )}
          </div>

          {!parsedBase.valid ? (
            <div
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                const f = e.dataTransfer.files?.[0];
                if (f) decodeQrisFromFile(f);
              }}
              className="studio-dots rounded-2xl border-2 border-dashed border-slate-300 px-5 py-8 text-center space-y-4"
            >
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl border border-slate-200 bg-white text-blue-700 shadow-xs">
                <CreditCard className="h-5 w-5" />
              </div>
              <div>
                <p className="text-sm font-semibold text-slate-900">
                  Pilih Screenshot atau Foto QRIS Statis Tokomu
                </p>
                <p className="mt-1 text-xs text-slate-500 max-w-md mx-auto">
                  Mendukung QRIS GoPay Merchant, DANA Bisnis, ShopeePay, QRIS BCA/Mandiri/BRI/BNI, dan seluruh penyedia QRIS resmi Indonesia.
                </p>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                >
                  <Upload className="h-4 w-4" />
                  {isScanning ? 'Membaca QRIS...' : 'Unggah Gambar QRIS'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRawStaticQris(buildDemoStaticQris());
                    setScanError(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Coba Pakai QRIS Demo
                </button>
              </div>
              <div>
                <button
                  type="button"
                  onClick={() => setShowRawInput((v) => !v)}
                  className="text-xs font-medium text-blue-700 hover:underline"
                >
                  {showRawInput ? 'Tutup input teks mentah' : 'Atau tempel string QRIS (000201...) secara manual'}
                </button>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700">
                  QRIS Terhubung & Tersimpan Lokal
                </p>
                <p className="mt-0.5 truncate text-sm font-bold text-slate-900">
                  {parsedBase.merchantName}
                </p>
                <p className="text-xs text-slate-600">
                  Acquirer: {parsedBase.acquirerName} ·{' '}
                  {parsedBase.isInitiallyDynamic ? 'Sumber Dinamis' : 'Sumber Statis'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-lg border border-emerald-300 bg-white px-3 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-50 whitespace-nowrap"
              >
                Scan Ulang Gambar
              </button>
            </div>
          )}

          {(showRawInput || parsedBase.error) && (
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                String Payload QRIS (Opsional)
              </label>
              <textarea
                rows={3}
                value={rawStaticQris}
                onChange={(e) => {
                  setRawStaticQris(e.target.value);
                  setScanError(null);
                }}
                placeholder="Tempel teks hasil baca QRIS yang berawalan 000201..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>
          )}

          {(scanError || parsedBase.error) && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-700">
              {scanError || parsedBase.error}
            </p>
          )}
        </div>

        {/* Step 2: Nominal & Optional Fee */}
        <div className="card-elevated p-5 sm:p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            2. Masukkan Nominal Tagihan
          </h2>

          <div className="space-y-2.5">
            <label className="block text-xs font-semibold text-slate-700">
              Nominal Pokok (Rupiah)
            </label>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 font-mono text-sm font-bold text-slate-400">
                Rp
              </span>
              <input
                type="text"
                inputMode="numeric"
                value={baseAmountInput}
                onChange={(e) => setBaseAmountInput(e.target.value.replace(/\D/g, ''))}
                placeholder="47500"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-3 font-mono text-lg font-bold text-slate-900 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap gap-2">
              {[10000, 25000, 50000, 100000, 150000, 250000].map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => setBaseAmountInput(String(amt))}
                  className={`rounded-lg border px-2.5 py-1.5 font-mono text-xs font-semibold tabular-nums whitespace-nowrap transition-colors ${
                    baseAmount === amt
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {formatRupiah(amt)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div className="space-y-1.5">
              <label className="block text-xs font-semibold text-slate-700">
                Biaya Layanan / MDR (Opsional)
              </label>
              <div className="grid grid-cols-3 rounded-lg bg-slate-100 p-0.5 gap-0.5">
                {[
                  { id: 'none' as const, label: 'Tanpa Biaya' },
                  { id: 'percent' as const, label: 'Persen %' },
                  { id: 'fixed' as const, label: 'Nominal Rp' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setFeeMode(opt.id);
                      if (opt.id === 'percent' && (feeValueInput === '0' || Number(feeValueInput) > 10)) {
                        setFeeValueInput('0.7');
                      } else if (opt.id === 'fixed' && Number(feeValueInput) < 100) {
                        setFeeValueInput('1000');
                      }
                    }}
                    className={`rounded-md py-1.5 text-[11px] font-semibold whitespace-nowrap ${
                      feeMode === opt.id
                        ? 'bg-white text-slate-900 shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {feeMode !== 'none' && (
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="number"
                    min={0}
                    step={feeMode === 'percent' ? 0.1 : 500}
                    value={feeValueInput}
                    onChange={(e) => setFeeValueInput(e.target.value)}
                    className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-right font-mono text-xs font-bold tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                  <span className="text-xs text-slate-500 tabular-nums">
                    {feeMode === 'percent' ? '%' : 'Rp'} (+{formatRupiah(feeAmount)})
                  </span>
                </div>
              )}
            </div>

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-slate-700">
                  Keterangan Kartu Tagihan (Opsional)
                </label>
                <input
                  type="text"
                  value={orderNote}
                  onChange={(e) => setOrderNote(e.target.value)}
                  placeholder="Contoh: Order #104 · Meja 3"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showAcquirer}
                    onChange={(e) => setShowAcquirer(e.target.checked)}
                    className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                  />
                  <span>Tampilkan nama acquirer di kartu</span>
                </label>
                {showAcquirer && (
                  <input
                    type="text"
                    value={customAcquirer}
                    onChange={(e) => setCustomAcquirer(e.target.value)}
                    placeholder={
                      parsedBase.acquirerName
                        ? `Otomatis: ${parsedBase.acquirerName}`
                        : 'Contoh: GoPay / BCA / DANA'
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Clean Minimalist QRIS Payment Card */}
      <div className="lg:col-span-5">
        <div className="card-elevated p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-slate-900">
              Kartu Pembayaran QRIS
            </h2>
            {dynamicQrisPayload && (
              <button
                type="button"
                onClick={() => setFullscreenOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Layar Kasir
              </button>
            )}
          </div>

          <div className="studio-dots rounded-2xl border border-slate-200 p-5 flex items-center justify-center min-h-[340px]">
            {dynamicQrisPayload ? (
              <div className="w-full max-w-[300px] rounded-2xl border border-slate-200 bg-white px-5 py-6 shadow-sm text-center space-y-3">
                <div>
                  <p className="text-[11px] font-medium text-slate-500">Nominal Pembayaran</p>
                  <p className="mt-0.5 font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
                    {totalAmount > 0 ? formatRupiah(totalAmount) : 'Input Manual'}
                  </p>
                  {feeAmount > 0 && (
                    <p className="mt-0.5 text-[10.5px] text-slate-500 tabular-nums">
                      Pokok {formatRupiah(baseAmount)} + Biaya {formatRupiah(feeAmount)}
                    </p>
                  )}
                </div>

                <canvas ref={previewCanvasRef} className="mx-auto block max-w-full h-auto" />

                {(showAcquirer && displayAcquirer) || orderNote.trim() ? (
                  <div className="space-y-1 pt-0.5">
                    {showAcquirer && displayAcquirer && (
                      <p className="text-xs font-semibold text-slate-700">
                        Acquirer: {displayAcquirer}
                      </p>
                    )}
                    {orderNote.trim() && (
                      <p className="text-xs text-slate-600">{orderNote.trim()}</p>
                    )}
                  </div>
                ) : null}
              </div>
            ) : (
              <div className="text-center max-w-xs space-y-2">
                <QrCode className="h-9 w-9 text-slate-300 mx-auto" />
                <p className="text-xs text-slate-500">
                  Unggah gambar QRIS statis tokomu atau klik tombol <strong>Coba Pakai QRIS Demo</strong> di sebelah kiri untuk membuat QRIS ber-nominal.
                </p>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <button
              type="button"
              disabled={!dynamicQrisPayload}
              onClick={handleDownloadQrisCardPng}
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              Unduh Kartu PNG
            </button>
            <button
              type="button"
              disabled={!dynamicQrisPayload}
              onClick={() => copyText(dynamicQrisPayload, 'qris-raw')}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
            >
              {copiedKey === 'qris-raw' ? (
                <Check className="h-4 w-4 text-emerald-600" />
              ) : (
                <Copy className="h-4 w-4" />
              )}
              {copiedKey === 'qris-raw' ? 'Tersalin!' : 'Salin String QRIS'}
            </button>
          </div>
        </div>
      </div>

      {/* Fullscreen Cashier Display Modal */}
      {fullscreenOpen && dynamicQrisPayload && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/95 p-4"
          onClick={() => setFullscreenOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Nominal Pembayaran</span>
              <button
                type="button"
                onClick={() => setFullscreenOpen(false)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div>
              <p className="font-mono text-3xl font-extrabold text-slate-900 tabular-nums">
                {totalAmount > 0 ? formatRupiah(totalAmount) : 'Input Manual'}
              </p>
              {orderNote.trim() && (
                <p className="mt-1 text-xs font-medium text-slate-600">{orderNote.trim()}</p>
              )}
            </div>
            <FullscreenQrisCanvas payload={dynamicQrisPayload} />
            {showAcquirer && displayAcquirer && (
              <p className="text-xs font-semibold text-slate-700">
                Acquirer: {displayAcquirer}
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const FullscreenQrisCanvas: React.FC<{ payload: string }> = ({ payload }) => {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    if (!ref.current || !payload) return;
    QRCode.toCanvas(ref.current, payload, {
      width: 280,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: { dark: '#0F172A', light: '#FFFFFF' },
    }).catch(() => {});
  }, [payload]);
  return <canvas ref={ref} className="mx-auto block rounded-xl border border-slate-200 p-2" />;
};
