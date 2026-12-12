import React, { useEffect, useRef, useState } from 'react';
import Tesseract from 'tesseract.js';
import {
  Camera,
  Check,
  Plus,
  RefreshCw,
  ScanLine,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { createId, formatRupiah } from '../utils/format';

export interface ParsedReceiptDraftItem {
  id: string;
  name: string;
  qty: number;
  amount: number; // raw parsed number from receipt line
}

export interface ReceiptImportPayload {
  items: { name: string; qty: number; unitPrice: number }[];
  detectedTaxPct?: number;
  detectedServicePct?: number;
  detectedDiscountRp?: number;
  detectedDeliveryRp?: number;
}

interface ReceiptOcrImporterProps {
  onImport: (payload: ReceiptImportPayload, mode: 'append' | 'replace') => void;
  onClose: () => void;
}

function parseIndoNumber(raw: string): number {
  let cleaned = raw.replace(/rp/gi, '').replace(/\s+/g, '').trim();
  // Strip trailing non-digits
  cleaned = cleaned.replace(/[^0-9.,]/g, '');
  if (!cleaned) return 0;

  // Indonesian receipt prices: 25.000 or 25,000 or 125.000,00
  if (/^\d{1,3}([.,]\d{3})+$/.test(cleaned)) {
    return parseInt(cleaned.replace(/[.,]/g, ''), 10) || 0;
  }
  // e.g. 25.000,00 or 25,000.00
  if (/^\d{1,3}(\.\d{3})+,\d{1,2}$/.test(cleaned)) {
    const intPart = cleaned.split(',')[0].replace(/\./g, '');
    return parseInt(intPart, 10) || 0;
  }
  if (/^\d{1,3}(,\d{3})+\.\d{1,2}$/.test(cleaned)) {
    const intPart = cleaned.split('.')[0].replace(/,/g, '');
    return parseInt(intPart, 10) || 0;
  }
  // Plain digits
  const digits = cleaned.replace(/[.,]/g, '');
  return parseInt(digits, 10) || 0;
}

function parseReceiptText(rawText: string): {
  items: ParsedReceiptDraftItem[];
  taxRp: number;
  serviceRp: number;
  discountRp: number;
  deliveryRp: number;
} {
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length >= 3);

  const items: ParsedReceiptDraftItem[] = [];
  let taxRp = 0;
  let serviceRp = 0;
  let discountRp = 0;
  let deliveryRp = 0;

  const ignoreRegex =
    /\b(sub\s*total|subtotal|grand\s*total|total\s*bayar|total\s*tagihan|total\s*belanja|^total\b|tunai|cash|kembali|kembalian|change|qris|debit|kredit|transfer|bca|mandiri|bri|bni|gopay|ovo|dana|shopeepay|terima\s*kasih|thank\s*you|kasir|cashier|meja|table|no\.?\s*nota|invoice|order\s*id|jl\.|jalan|telp|npwp|wifi|password|pw:)\b/i;

  for (const line of lines) {
    // Match trailing price token (e.g. "Rp 45.000", "45.000", "45,000", "45000")
    const priceMatch = line.match(
      /(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d{4,7})(?:[.,]\d{2})?\s*$/i
    );
    if (!priceMatch) continue;

    const amount = parseIndoNumber(priceMatch[1]);
    if (amount < 500 || amount > 50_000_000) continue;

    let labelPart = line.slice(0, priceMatch.index).trim();
    labelPart = labelPart.replace(/[-:@*]+$/, '').trim();
    if (!labelPart || labelPart.length < 2) continue;

    const lowerLabel = labelPart.toLowerCase();

    if (/\b(pb1|ppn|pajak|tax)\b/i.test(lowerLabel)) {
      taxRp += amount;
      continue;
    }
    if (/\b(service|servis|svc)\b/i.test(lowerLabel)) {
      serviceRp += amount;
      continue;
    }
    if (/\b(ongkir|ongkos\s*kirim|delivery|biaya\s*kirim)\b/i.test(lowerLabel)) {
      deliveryRp += amount;
      continue;
    }
    if (/\b(diskon|discount|potongan|voucher|promo)\b/i.test(lowerLabel)) {
      discountRp += amount;
      continue;
    }
    if (ignoreRegex.test(lowerLabel)) {
      continue;
    }

    // Extract qty from patterns like: "2x Nasi", "2 x Nasi", "2 Nasi", "Nasi x2", "Nasi 2x @15.000"
    let qty = 1;
    let cleanName = labelPart;

    // Strip "@ 25.000" unit price suffix if line has both "@unit" and trailing total
    cleanName = cleanName.replace(/@\s*(?:rp\.?\s*)?[\d.,]+$/i, '').trim();

    const leadingQty = cleanName.match(/^(\d{1,2})\s*[x×*]?\s+(.+)$/i);
    const trailingQty = cleanName.match(/^(.+?)\s+[x×*]\s*(\d{1,2})$/i);

    if (leadingQty) {
      const parsedQ = parseInt(leadingQty[1], 10);
      if (parsedQ >= 1 && parsedQ <= 50) {
        qty = parsedQ;
        cleanName = leadingQty[2].trim();
      }
    } else if (trailingQty) {
      const parsedQ = parseInt(trailingQty[2], 10);
      if (parsedQ >= 1 && parsedQ <= 50) {
        qty = parsedQ;
        cleanName = trailingQty[1].trim();
      }
    }

    // Remove stray leading bullet or item code
    cleanName = cleanName.replace(/^[•\-*]+\s*/, '').trim();
    if (!cleanName) continue;

    items.push({
      id: createId('ocr_item'),
      name: cleanName,
      qty,
      amount,
    });
  }

  return { items, taxRp, serviceRp, discountRp, deliveryRp };
}

export const ReceiptOcrImporter: React.FC<ReceiptOcrImporterProps> = ({
  onImport,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [isScanning, setIsScanning] = useState(false);
  const [progressPct, setProgressPct] = useState(0);
  const [statusLabel, setStatusLabel] = useState('');
  const [rawOcrText, setRawOcrText] = useState('');
  const [showRawText, setShowRawText] = useState(false);
  const [draftItems, setDraftItems] = useState<ParsedReceiptDraftItem[]>([]);
  const [priceIsLineTotal, setPriceIsLineTotal] = useState(true);
  const [detectedExtras, setDetectedExtras] = useState({
    taxRp: 0,
    serviceRp: 0,
    discountRp: 0,
    deliveryRp: 0,
  });
  const [applyDetectedExtras, setApplyDetectedExtras] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadReceiptFile = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
        setErrorMsg(null);
        runOcr(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) {
            loadReceiptFile(f);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  const preprocessReceipt = async (dataUrl: string): Promise<HTMLCanvasElement> => {
    const img = new Image();
    img.src = dataUrl;
    await new Promise<void>((res, rej) => {
      img.onload = () => res();
      img.onerror = () => rej(new Error('Gagal memuat foto struk.'));
    });

    const scale = Math.max(1, Math.min(2, 1800 / Math.max(img.naturalWidth, img.naturalHeight)));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Kanvas tidak tersedia.');
    ctx.drawImage(img, 0, 0, w, h);

    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      const boosted = Math.max(0, Math.min(255, (lum - 125) * 1.5 + 135));
      d[i] = boosted;
      d[i + 1] = boosted;
      d[i + 2] = boosted;
    }
    ctx.putImageData(imgData, 0, 0);
    return canvas;
  };

  const runOcr = async (urlOverride?: string) => {
    const target = urlOverride || imageUrl;
    if (!target || isScanning) return;
    setIsScanning(true);
    setProgressPct(6);
    setStatusLabel('Menyiapkan foto struk...');
    setErrorMsg(null);

    try {
      const canvas = await preprocessReceipt(target);
      const res = await Tesseract.recognize(canvas, 'ind+eng', {
        logger: (m) => {
          if (typeof m.progress === 'number') {
            setProgressPct(Math.max(6, Math.round(m.progress * 100)));
          }
          if (m.status) {
            const s = m.status.toLowerCase();
            if (s.includes('recognizing')) setStatusLabel('Membaca baris menu & harga...');
            else if (s.includes('loading language')) setStatusLabel('Memuat kamus teks lokal...');
            else setStatusLabel('Memproses gambar struk...');
          }
        },
      });
      const text = (res.data.text || '').trim();
      setRawOcrText(text);
      const parsed = parseReceiptText(text);
      setDraftItems(parsed.items);
      setDetectedExtras({
        taxRp: parsed.taxRp,
        serviceRp: parsed.serviceRp,
        discountRp: parsed.discountRp,
        deliveryRp: parsed.deliveryRp,
      });
      if (parsed.items.length === 0) {
        setShowRawText(true);
        setErrorMsg(
          'Teks terbaca, tetapi baris menu + harga belum terdeteksi otomatis. Cek "Teks Mentah Struk" atau tambah baris manual di bawah.'
        );
      }
    } catch {
      setErrorMsg('Gagal memindai foto struk. Coba unggah foto yang lebih terang & tegak.');
    } finally {
      setIsScanning(false);
    }
  };

  const draftSubtotal = draftItems.reduce((sum, item) => {
    const lineTotal = priceIsLineTotal ? item.amount : item.amount * item.qty;
    return sum + Math.max(0, lineTotal);
  }, 0);

  const handleConfirmImport = (mode: 'append' | 'replace') => {
    const valid = draftItems
      .filter((d) => d.name.trim() && d.amount > 0)
      .map((d) => {
        const qty = Math.max(1, d.qty);
        const unitPrice = priceIsLineTotal ? Math.round(d.amount / qty) : Math.round(d.amount);
        return {
          name: d.name.trim(),
          qty,
          unitPrice,
        };
      });
    if (valid.length === 0) return;

    const subtotal = valid.reduce((s, x) => s + x.unitPrice * x.qty, 0);
    const payload: ReceiptImportPayload = { items: valid };

    if (applyDetectedExtras && subtotal > 0) {
      if (detectedExtras.serviceRp > 0) {
        payload.detectedServicePct = Math.round((detectedExtras.serviceRp / subtotal) * 1000) / 10;
      }
      if (detectedExtras.taxRp > 0) {
        const base = subtotal + detectedExtras.serviceRp;
        payload.detectedTaxPct = Math.round((detectedExtras.taxRp / Math.max(1, base)) * 1000) / 10;
      }
      if (detectedExtras.discountRp > 0) {
        payload.detectedDiscountRp = detectedExtras.discountRp;
      }
      if (detectedExtras.deliveryRp > 0) {
        payload.detectedDeliveryRp = detectedExtras.deliveryRp;
      }
    }

    onImport(payload, mode);
  };

  return (
    <section className="card-elevated p-5 sm:p-6 border-blue-200/90 bg-gradient-to-br from-blue-50/50 via-white to-slate-50 space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => loadReceiptFile(e.target.files?.[0])}
      />

      <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-slate-200/80">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-700 text-white shadow-xs">
            <ScanLine className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Foto Struk → Draf Split Bill (OCR Lokal)
            </h2>
            <p className="text-xs text-slate-600 mt-0.5">
              Unggah atau tempel (Ctrl+V) foto struk makan. Nama menu, jumlah, dan harga otomatis disusun jadi draf yang bisa dikoreksi sebelum masuk ke daftar pesanan.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          aria-label="Tutup panel scan struk"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Receipt Preview & Upload */}
        <div className="lg:col-span-4 space-y-3">
          {!imageUrl ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="cursor-pointer rounded-2xl border-2 border-dashed border-blue-300 bg-white hover:bg-blue-50/40 transition-colors p-6 text-center space-y-2"
            >
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-blue-100 text-blue-700">
                <Camera className="h-5 w-5" />
              </div>
              <p className="text-xs font-bold text-slate-900">Pilih Foto Struk / Tempel Ctrl+V</p>
              <p className="text-[11px] text-slate-500">
                Foto struk restoran, kafe, atau screenshot nota GrabFood/GoFood.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="rounded-xl border border-slate-200 bg-white p-2 flex justify-center">
                <img
                  src={imageUrl}
                  alt="Pratinjau foto struk"
                  className="max-h-64 w-auto rounded-lg object-contain"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Ganti Foto
                </button>
                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => runOcr()}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Scan Ulang
                </button>
              </div>
            </div>
          )}

          {isScanning && (
            <div className="rounded-xl border border-blue-200 bg-white p-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold text-blue-800">
                <span className="inline-flex items-center gap-1.5">
                  <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                  {statusLabel}
                </span>
                <span className="tabular-nums">{progressPct}%</span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>
          )}

          {errorMsg && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
              {errorMsg}
            </p>
          )}
        </div>

        {/* Right: Editable Draft Table */}
        <div className="lg:col-span-8 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Draf Item Hasil Scan ({draftItems.length} menu)
              </h3>
              <p className="text-[11px] text-slate-500">
                Periksa & koreksi jika ada huruf atau angka yang salah baca sebelum dimasukkan ke Split Bill.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {rawOcrText && (
                <button
                  type="button"
                  onClick={() => setShowRawText((v) => !v)}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                >
                  {showRawText ? 'Tutup Teks Mentah' : 'Lihat Teks Mentah Struk'}
                </button>
              )}
              <button
                type="button"
                onClick={() =>
                  setDraftItems((prev) => [
                    ...prev,
                    { id: createId('ocr_item'), name: '', qty: 1, amount: 0 },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
              >
                <Plus className="h-3.5 w-3.5" />
                Baris
              </button>
            </div>
          </div>

          {showRawText && rawOcrText && (
            <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-slate-600">
                  Teks Mentah Struk (bisa diedit lalu klik Parse Ulang)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const parsed = parseReceiptText(rawOcrText);
                    setDraftItems(parsed.items);
                    setDetectedExtras({
                      taxRp: parsed.taxRp,
                      serviceRp: parsed.serviceRp,
                      discountRp: parsed.discountRp,
                      deliveryRp: parsed.deliveryRp,
                    });
                  }}
                  className="rounded-md bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800"
                >
                  Parse Ulang
                </button>
              </div>
              <textarea
                rows={4}
                value={rawOcrText}
                onChange={(e) => setRawOcrText(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 p-2 font-mono text-[11px] text-slate-800"
              />
            </div>
          )}

          {draftItems.length > 0 ? (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white border border-slate-200 px-3 py-2 text-xs">
                <span className="text-slate-600 font-medium">
                  Format angka harga yang tertulis di struk:
                </span>
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setPriceIsLineTotal(true)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                      priceIsLineTotal ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Total Baris (dibagi Qty)
                  </button>
                  <button
                    type="button"
                    onClick={() => setPriceIsLineTotal(false)}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                      !priceIsLineTotal ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Harga Satuan
                  </button>
                </div>
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                {draftItems.map((item) => (
                  <div
                    key={item.id}
                    className="grid grid-cols-12 gap-2 items-center rounded-xl border border-slate-200 bg-white p-2"
                  >
                    <input
                      type="text"
                      value={item.name}
                      onChange={(e) =>
                        setDraftItems((prev) =>
                          prev.map((x) => (x.id === item.id ? { ...x, name: e.target.value } : x))
                        )
                      }
                      placeholder="Nama menu"
                      className="col-span-6 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900"
                    />
                    <input
                      type="number"
                      min={1}
                      value={item.qty}
                      onChange={(e) =>
                        setDraftItems((prev) =>
                          prev.map((x) =>
                            x.id === item.id
                              ? { ...x, qty: Math.max(1, Number(e.target.value) || 1) }
                              : x
                          )
                        )
                      }
                      title="Jumlah"
                      className="col-span-2 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-center font-mono text-xs font-semibold tabular-nums"
                    />
                    <input
                      type="number"
                      min={0}
                      step={500}
                      value={item.amount || ''}
                      onChange={(e) =>
                        setDraftItems((prev) =>
                          prev.map((x) =>
                            x.id === item.id
                              ? { ...x, amount: Number(e.target.value) || 0 }
                              : x
                          )
                        )
                      }
                      title={priceIsLineTotal ? 'Total baris Rp' : 'Harga satuan Rp'}
                      className="col-span-3 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-right font-mono text-xs font-semibold tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setDraftItems((prev) => prev.filter((x) => x.id !== item.id))
                      }
                      className="col-span-1 flex justify-center text-slate-400 hover:text-rose-600"
                      aria-label="Hapus baris draf"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              {(detectedExtras.taxRp > 0 ||
                detectedExtras.serviceRp > 0 ||
                detectedExtras.discountRp > 0 ||
                detectedExtras.deliveryRp > 0) && (
                <label className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={applyDetectedExtras}
                    onChange={(e) => setApplyDetectedExtras(e.target.checked)}
                    className="rounded border-emerald-400 text-emerald-700"
                  />
                  <span>
                    Terapkan otomatis tambahan terdeteksi:
                    {detectedExtras.taxRp > 0 && ` Pajak ${formatRupiah(detectedExtras.taxRp)}`}
                    {detectedExtras.serviceRp > 0 &&
                      ` · Servis ${formatRupiah(detectedExtras.serviceRp)}`}
                    {detectedExtras.deliveryRp > 0 &&
                      ` · Ongkir ${formatRupiah(detectedExtras.deliveryRp)}`}
                    {detectedExtras.discountRp > 0 &&
                      ` · Diskon ${formatRupiah(detectedExtras.discountRp)}`}
                  </span>
                </label>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <p className="text-xs font-semibold text-slate-700 tabular-nums">
                  Subtotal draf menu: <span className="text-slate-900">{formatRupiah(draftSubtotal)}</span>
                </p>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleConfirmImport('append')}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambahkan ke Daftar
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmImport('replace')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 shadow-xs"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Ganti Daftar Pesanan dengan Struk Ini
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              Unggah foto struk di sebelah kiri untuk otomatis membaca daftar menu & harga ke sini.
            </div>
          )}
        </div>
      </div>
    </section>
  );
};
