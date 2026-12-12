import React, { useEffect, useMemo, useRef, useState } from 'react';
import jsQR, { QRCode as DecodedQr } from 'jsqr';
import {
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  FileText,
  Globe,
  Image as ImageIcon,
  MessageCircle,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Upload,
  UserSquare2,
  Wifi,
} from 'lucide-react';
import { formatRupiah } from '../utils/format';

interface QrImageReaderPanelProps {
  onRegisterPrimaryAction?: (action: { label: string; onClick: () => void } | null) => void;
}

type ParsedQrResult =
  | {
      kind: 'url';
      url: string;
      hostname: string;
      isWhatsapp: boolean;
    }
  | {
      kind: 'wifi';
      ssid: string;
      password: string;
      auth: string;
      hidden: boolean;
    }
  | {
      kind: 'vcard';
      name: string;
      phone: string;
      email: string;
      org: string;
      title: string;
      url: string;
    }
  | {
      kind: 'qris';
      merchantName: string;
      merchantCity: string;
      amount: number | null;
      qrisType: string;
      country: string;
    }
  | {
      kind: 'text';
      text: string;
    };

function unescapeWifiValue(raw: string): string {
  return raw.replace(/\\([\\;,:"])/g, '$1');
}

function parseWifiString(raw: string): ParsedQrResult {
  const body = raw.slice(5);
  // Split on unescaped semicolons
  const tokens: string[] = [];
  let current = '';
  for (let i = 0; i < body.length; i++) {
    const ch = body[i];
    if (ch === '\\' && i + 1 < body.length) {
      current += ch + body[i + 1];
      i++;
      continue;
    }
    if (ch === ';') {
      if (current) tokens.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  if (current) tokens.push(current);

  let ssid = '';
  let password = '';
  let auth = 'WPA';
  let hidden = false;

  for (const token of tokens) {
    const idx = token.indexOf(':');
    if (idx === -1) continue;
    const key = token.slice(0, idx).toUpperCase();
    const val = unescapeWifiValue(token.slice(idx + 1));
    if (key === 'S') ssid = val;
    else if (key === 'P') password = val;
    else if (key === 'T') auth = val || 'nopass';
    else if (key === 'H') hidden = val.toLowerCase() === 'true';
  }

  return { kind: 'wifi', ssid, password, auth, hidden };
}

function parseVcardString(raw: string): ParsedQrResult {
  const lines = raw.split(/\r?\n/);
  let name = '';
  let phone = '';
  let email = '';
  let org = '';
  let title = '';
  let url = '';

  for (const line of lines) {
    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const keyPart = line.slice(0, colonIdx).toUpperCase();
    const val = line.slice(colonIdx + 1).trim();
    if (!val) continue;
    const baseKey = keyPart.split(';')[0];
    if (baseKey === 'FN' && !name) name = val;
    else if (baseKey === 'N' && !name) {
      name = val.split(';').filter(Boolean).reverse().join(' ');
    } else if (baseKey === 'TEL' && !phone) phone = val;
    else if (baseKey === 'EMAIL' && !email) email = val;
    else if (baseKey === 'ORG' && !org) org = val.replace(/;/g, ' ');
    else if (baseKey === 'TITLE' && !title) title = val;
    else if (baseKey === 'URL' && !url) url = val;
  }

  return { kind: 'vcard', name, phone, email, org, title, url };
}

function parseEmvcoTlv(raw: string): Record<string, string> {
  const map: Record<string, string> = {};
  let i = 0;
  while (i + 4 <= raw.length) {
    const tag = raw.slice(i, i + 2);
    const lenStr = raw.slice(i + 2, i + 4);
    const len = parseInt(lenStr, 10);
    if (!/^\d{2}$/.test(tag) || Number.isNaN(len) || len < 0 || i + 4 + len > raw.length) {
      break;
    }
    map[tag] = raw.slice(i + 4, i + 4 + len);
    i += 4 + len;
  }
  return map;
}

function interpretQrContent(raw: string): ParsedQrResult {
  const trimmed = raw.trim();

  if (/^WIFI:/i.test(trimmed)) {
    return parseWifiString(trimmed);
  }

  if (/^BEGIN:VCARD/i.test(trimmed)) {
    return parseVcardString(trimmed);
  }

  if (/^000201/.test(trimmed) && trimmed.includes('5802')) {
    const tlv = parseEmvcoTlv(trimmed);
    const amountNum = tlv['54'] ? Number(tlv['54']) : NaN;
    return {
      kind: 'qris',
      merchantName: tlv['59'] || 'Merchant QRIS',
      merchantCity: tlv['60'] || '-',
      amount: !Number.isNaN(amountNum) && amountNum > 0 ? amountNum : null,
      qrisType:
        tlv['01'] === '12'
          ? 'QRIS Dinamis (Nominal Otomatis)'
          : 'QRIS Statis (Input Nominal Manual)',
      country: tlv['58'] || 'ID',
    };
  }

  // URL check (only http/https for safe links)
  if (/^https?:\/\/\S+$/i.test(trimmed)) {
    try {
      const parsed = new URL(trimmed);
      const host = parsed.hostname.toLowerCase();
      return {
        kind: 'url',
        url: parsed.href,
        hostname: parsed.hostname,
        isWhatsapp: host === 'wa.me' || host.endsWith('whatsapp.com'),
      };
    } catch {
      // Fall through to text
    }
  }

  return { kind: 'text', text: raw };
}

export const QrImageReaderPanel: React.FC<QrImageReaderPanelProps> = ({
  onRegisterPrimaryAction,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [isDragging, setIsDragging] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [decodedRaw, setDecodedRaw] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  const parsedResult = useMemo(
    () => (decodedRaw ? interpretQrContent(decodedRaw) : null),
    [decodedRaw]
  );

  const copyText = async (value: string, fieldId: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedField(fieldId);
      window.setTimeout(() => setCopiedField(null), 1800);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = value;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedField(fieldId);
      window.setTimeout(() => setCopiedField(null), 1800);
    }
  };

  const decodeQrFromDataUrl = async (dataUrl: string) => {
    setIsScanning(true);
    setScanError(null);
    setDecodedRaw(null);

    try {
      const img = new Image();
      img.src = dataUrl;
      await new Promise<void>((res, rej) => {
        img.onload = () => res();
        img.onerror = () => rej(new Error('Gagal membuka gambar'));
      });

      const tryDecodeOnCanvas = (
        scaleTarget: number,
        padding: number,
        highContrast: boolean
      ): { qr: DecodedQr | null; width: number; height: number; padding: number } => {
        const maxDim = Math.max(img.naturalWidth, img.naturalHeight, 1);
        const scale = Math.min(2.5, scaleTarget / maxDim);
        const drawW = Math.max(1, Math.round(img.naturalWidth * scale));
        const drawH = Math.max(1, Math.round(img.naturalHeight * scale));
        const w = drawW + padding * 2;
        const h = drawH + padding * 2;

        const off = document.createElement('canvas');
        off.width = w;
        off.height = h;
        const ctx = off.getContext('2d', { willReadFrequently: true });
        if (!ctx) return { qr: null, width: w, height: h, padding };

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, padding, padding, drawW, drawH);

        const imgData = ctx.getImageData(0, 0, w, h);
        if (highContrast) {
          const d = imgData.data;
          for (let i = 0; i < d.length; i += 4) {
            const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
            const val = lum > 135 ? 255 : 0;
            d[i] = val;
            d[i + 1] = val;
            d[i + 2] = val;
          }
        }

        const qr = jsQR(imgData.data, w, h, { inversionAttempts: 'attemptBoth' });
        return { qr, width: w, height: h, padding };
      };

      // Pass 1: Natural / capped resolution with gentle quiet zone
      let attempt = tryDecodeOnCanvas(Math.min(1400, Math.max(img.naturalWidth, img.naturalHeight)), 24, false);

      // Pass 2: Larger quiet-zone padded upscale (helps tight cropped WhatsApp QR screenshots)
      if (!attempt.qr) {
        attempt = tryDecodeOnCanvas(1400, 48, false);
      }

      // Pass 3: High-contrast binarized pass (helps dim photos or colored QR overlays)
      if (!attempt.qr) {
        attempt = tryDecodeOnCanvas(1400, 48, true);
      }

      // Draw visual preview + bounding box overlay
      const preview = previewCanvasRef.current;
      if (preview) {
        const pCtx = preview.getContext('2d');
        const previewMax = 480;
        const pScale = Math.min(1, previewMax / Math.max(img.naturalWidth, img.naturalHeight));
        const pw = Math.max(1, Math.round(img.naturalWidth * pScale));
        const ph = Math.max(1, Math.round(img.naturalHeight * pScale));
        preview.width = pw;
        preview.height = ph;
        if (pCtx) {
          pCtx.drawImage(img, 0, 0, pw, ph);
          if (attempt.qr?.location) {
            const loc = attempt.qr.location;
            const origScale = pw / (attempt.width - attempt.padding * 2);
            const mapPt = (pt: { x: number; y: number }) => ({
              x: (pt.x - attempt.padding) * origScale,
              y: (pt.y - attempt.padding) * origScale,
            });
            const tl = mapPt(loc.topLeftCorner);
            const tr = mapPt(loc.topRightCorner);
            const br = mapPt(loc.bottomRightCorner);
            const bl = mapPt(loc.bottomLeftCorner);

            pCtx.strokeStyle = '#10B981';
            pCtx.lineWidth = 4;
            pCtx.beginPath();
            pCtx.moveTo(tl.x, tl.y);
            pCtx.lineTo(tr.x, tr.y);
            pCtx.lineTo(br.x, br.y);
            pCtx.lineTo(bl.x, bl.y);
            pCtx.closePath();
            pCtx.stroke();
          }
        }
      }

      if (attempt.qr && attempt.qr.data) {
        setDecodedRaw(attempt.qr.data);
      } else {
        setScanError(
          'QR Code tidak terdeteksi di gambar ini. Pastikan kotak QR terlihat jelas, tidak buram, dan tidak terpotong.'
        );
      }
    } catch {
      setScanError('Gagal membaca file gambar. Coba pilih screenshot berformat PNG/JPG.');
    } finally {
      setIsScanning(false);
    }
  };

  const handleFile = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    setFileName(file.name || 'Screenshot QR');
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setImageUrl(reader.result);
        decodeQrFromDataUrl(reader.result);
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
            handleFile(f);
            break;
          }
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  useEffect(() => {
    if (!onRegisterPrimaryAction) return;
    if (decodedRaw) {
      onRegisterPrimaryAction({
        label: copiedField === 'raw' ? 'Isi QR Tersalin' : 'Salin Isi QR',
        onClick: () => copyText(decodedRaw, 'raw'),
      });
    } else {
      onRegisterPrimaryAction({
        label: 'Pilih Gambar QR',
        onClick: () => fileInputRef.current?.click(),
      });
    }
  }, [decodedRaw, copiedField, onRegisterPrimaryAction]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => handleFile(e.target.files?.[0])}
      />

      {/* Left: Screenshot Upload & Bounding Box Preview */}
      <div className="lg:col-span-5 space-y-4">
        <div className="card-elevated p-5 sm:p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-base font-bold text-slate-900">
              Pilih Screenshot / Gambar QR
            </h2>
            <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
              <ShieldCheck className="h-3.5 w-3.5" />
              Diproses di Perangkat
            </span>
          </div>

          <div
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              handleFile(e.dataTransfer.files?.[0]);
            }}
            className={`cursor-pointer rounded-2xl border-2 border-dashed p-6 text-center transition-colors ${
              isDragging
                ? 'border-blue-600 bg-blue-50/70'
                : 'border-slate-300 bg-slate-50/60 hover:border-blue-400 hover:bg-blue-50/30'
            }`}
          >
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100 text-blue-700 mb-3">
              <ImageIcon className="h-6 w-6" />
            </div>
            <p className="text-sm font-bold text-slate-900">
              Pilih Gambar QR atau Tempel (Ctrl+V)
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Cocok untuk QR kiriman chat WhatsApp/Telegram di HP yang sama tanpa perlu kamera kedua.
            </p>
          </div>

          {imageUrl && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span className="font-medium truncate max-w-[220px]">{fileName}</span>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 font-semibold text-blue-700 hover:underline"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Ganti Gambar
                </button>
              </div>
              <div className="studio-dots rounded-xl border border-slate-200 p-3 flex justify-center">
                <canvas
                  ref={previewCanvasRef}
                  className="max-h-72 w-auto rounded-lg object-contain"
                />
              </div>
            </div>
          )}

          {isScanning && (
            <div className="flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-2.5 text-xs font-semibold text-blue-800">
              <RefreshCw className="h-4 w-4 animate-spin" />
              Memindai pola QR di dalam gambar...
            </div>
          )}

          {scanError && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800">
              {scanError}
            </div>
          )}
        </div>
      </div>

      {/* Right: Parsed QR Result Inspector */}
      <div className="lg:col-span-7 space-y-5">
        <div className="card-elevated p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Isi QR Code Terbaca
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Periksa terlebih dahulu isi link atau data sebelum menyalin maupun membukanya.
              </p>
            </div>
            {parsedResult && (
              <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-50 border border-blue-200 px-2.5 py-1 text-xs font-semibold text-blue-800">
                <QrCode className="h-3.5 w-3.5" />
                {parsedResult.kind === 'url'
                  ? parsedResult.isWhatsapp
                    ? 'Tautan WhatsApp'
                    : 'Tautan URL'
                  : parsedResult.kind === 'wifi'
                    ? 'Koneksi Wi-Fi'
                    : parsedResult.kind === 'vcard'
                      ? 'Kartu Kontak (vCard)'
                      : parsedResult.kind === 'qris'
                        ? 'QR Pembayaran (QRIS)'
                        : 'Teks / Data'}
              </span>
            )}
          </div>

          {!decodedRaw ? (
            <div className="py-12 text-center space-y-2">
              <QrCode className="h-9 w-9 text-slate-300 mx-auto" />
              <p className="text-sm font-semibold text-slate-700">
                Belum ada gambar QR yang dipindai
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Unggah screenshot QR dari galeri HP/komputer untuk langsung membaca link, password Wi-Fi, vCard kontak, atau detail merchant QRIS.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {/* Structured Inspector by Type */}
              {parsedResult?.kind === 'url' && (
                <div className="rounded-2xl border border-blue-200 bg-blue-50/50 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-semibold text-blue-900">
                    {parsedResult.isWhatsapp ? (
                      <MessageCircle className="h-4 w-4 text-emerald-700" />
                    ) : (
                      <Globe className="h-4 w-4 text-blue-700" />
                    )}
                    <span>Domain tujuan: {parsedResult.hostname}</span>
                  </div>
                  <p className="rounded-xl border border-blue-200/80 bg-white px-3.5 py-2.5 font-mono text-xs text-slate-900 break-all select-all">
                    {parsedResult.url}
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    <a
                      href={parsedResult.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      Buka Link di Tab Baru
                    </a>
                    <button
                      type="button"
                      onClick={() => copyText(parsedResult.url, 'url')}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {copiedField === 'url' ? (
                        <Check className="h-3.5 w-3.5 text-emerald-600" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {copiedField === 'url' ? 'Link Tersalin' : 'Salin Link'}
                    </button>
                  </div>
                </div>
              )}

              {parsedResult?.kind === 'wifi' && (
                <div className="rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-emerald-900">
                    <Wifi className="h-4 w-4 text-emerald-700" />
                    Detail Jaringan Wi-Fi
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="rounded-xl border border-emerald-200/80 bg-white p-3">
                      <p className="text-[11px] font-semibold text-slate-500">Nama Wi-Fi (SSID)</p>
                      <p className="mt-0.5 text-sm font-bold text-slate-900 break-all">
                        {parsedResult.ssid || '-'}
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-200/80 bg-white p-3">
                      <p className="text-[11px] font-semibold text-slate-500">Keamanan</p>
                      <p className="mt-0.5 text-sm font-bold text-slate-900">
                        {parsedResult.auth}
                        {parsedResult.hidden ? ' (Tersembunyi)' : ''}
                      </p>
                    </div>
                  </div>
                  {parsedResult.auth !== 'nopass' && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200/80 bg-white px-3.5 py-2.5">
                      <div>
                        <p className="text-[11px] font-semibold text-slate-500">Kata Sandi Wi-Fi</p>
                        <p className="font-mono text-sm font-bold text-slate-900 select-all">
                          {parsedResult.password || '(Kosong)'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => copyText(parsedResult.password, 'wifi-pass')}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        {copiedField === 'wifi-pass' ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedField === 'wifi-pass' ? 'Tersalin' : 'Salin Password'}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {parsedResult?.kind === 'vcard' && (
                <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-indigo-900">
                    <UserSquare2 className="h-4 w-4 text-indigo-700" />
                    Kartu Kontak Terdeteksi
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                    {parsedResult.name && (
                      <div className="rounded-xl bg-white border border-indigo-100 p-3">
                        <span className="text-slate-500 block">Nama</span>
                        <strong className="text-slate-900">{parsedResult.name}</strong>
                      </div>
                    )}
                    {parsedResult.phone && (
                      <div className="rounded-xl bg-white border border-indigo-100 p-3 flex items-center justify-between gap-2">
                        <div>
                          <span className="text-slate-500 block">Telepon / WA</span>
                          <strong className="font-mono text-slate-900">{parsedResult.phone}</strong>
                        </div>
                        <button
                          type="button"
                          onClick={() => copyText(parsedResult.phone, 'vcard-phone')}
                          className="rounded-lg border border-slate-200 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {copiedField === 'vcard-phone' ? 'Disalin' : 'Salin'}
                        </button>
                      </div>
                    )}
                    {parsedResult.org && (
                      <div className="rounded-xl bg-white border border-indigo-100 p-3">
                        <span className="text-slate-500 block">Perusahaan / Jabatan</span>
                        <strong className="text-slate-900">
                          {parsedResult.org}
                          {parsedResult.title ? ` · ${parsedResult.title}` : ''}
                        </strong>
                      </div>
                    )}
                    {parsedResult.email && (
                      <div className="rounded-xl bg-white border border-indigo-100 p-3">
                        <span className="text-slate-500 block">Email</span>
                        <strong className="text-slate-900 break-all">{parsedResult.email}</strong>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {parsedResult?.kind === 'qris' && (
                <div className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-900">
                    <CreditCard className="h-4 w-4 text-amber-700" />
                    Inspektor QRIS ({parsedResult.qrisType})
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-xl bg-white border border-amber-200/70 p-3">
                      <span className="text-slate-500 block">Nama Merchant</span>
                      <strong className="text-slate-900">{parsedResult.merchantName}</strong>
                    </div>
                    <div className="rounded-xl bg-white border border-amber-200/70 p-3">
                      <span className="text-slate-500 block">Kota</span>
                      <strong className="text-slate-900">{parsedResult.merchantCity}</strong>
                    </div>
                    <div className="rounded-xl bg-white border border-amber-200/70 p-3">
                      <span className="text-slate-500 block">Nominal Tercantum</span>
                      <strong className="font-mono text-slate-900">
                        {parsedResult.amount !== null
                          ? formatRupiah(parsedResult.amount)
                          : 'Bebas (Isi saat bayar)'}
                      </strong>
                    </div>
                  </div>
                </div>
              )}

              {/* Raw Decoded String */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <FileText className="h-3.5 w-3.5 text-slate-500" />
                    Isi Mentah QR Code
                  </span>
                  <button
                    type="button"
                    onClick={() => copyText(decodedRaw, 'raw')}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    {copiedField === 'raw' ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedField === 'raw' ? 'Tersalin!' : 'Salin Semua Isi'}
                  </button>
                </div>
                <pre className="whitespace-pre-wrap break-all rounded-lg border border-slate-200 bg-white p-3 font-mono text-xs text-slate-800 select-all max-h-48 overflow-y-auto">
                  {decodedRaw}
                </pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
