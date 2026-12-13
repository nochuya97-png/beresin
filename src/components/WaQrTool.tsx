import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Link2,
  MessageCircle,
  QrCode,
  RefreshCw,
  ScanLine,
  UserSquare2,
  Wifi,
} from 'lucide-react';
import { QrImageReaderPanel } from './QrImageReaderPanel';
import { QrisDynamicPanel } from './QrisDynamicPanel';

interface WaQrToolProps {
  onRegisterPrimaryAction: (action: { label: string; onClick: () => void } | null) => void;
}

type SubTab = 'wa' | 'qr' | 'qris-dinamis' | 'scan-qr';
type WaPresetId = 'jualan' | 'bayar' | 'hrd' | 'kustom';
type QrMode = 'url' | 'wifi' | 'vcard' | 'text' | 'wa';
type WifiAuth = 'WPA' | 'WEP' | 'nopass';

interface QrColorTheme {
  id: string;
  label: string;
  dark: string;
  light: string;
}

const QR_THEMES: QrColorTheme[] = [
  { id: 'slate', label: 'Hitam Slate', dark: '#0F172A', light: '#FFFFFF' },
  { id: 'blue', label: 'Biru Navy', dark: '#1E3A8A', light: '#FFFFFF' },
  { id: 'emerald', label: 'Hijau Zamrud', dark: '#065F46', light: '#FFFFFF' },
  { id: 'crimson', label: 'Merah Marun', dark: '#881337', light: '#FFFFFF' },
];

const WA_PRESETS: { id: WaPresetId; label: string; desc: string; template: string }[] = [
  {
    id: 'jualan',
    label: 'Jualan / Order',
    desc: 'Format pemesanan produk',
    template:
      'Halo Kak, saya mau pesan:\n• Nama Produk: \n• Jumlah / Varian: \n• Alamat Pengiriman: \nApakah stoknya tersedia?',
  },
  {
    id: 'bayar',
    label: 'Konfirmasi Bayar',
    desc: 'Bukti & detail transfer',
    template:
      'Halo Admin, berikut konfirmasi pembayaran saya:\n• Nama Pengirim: \n• Nominal: Rp\n• Bank / E-Wallet Tujuan: \nMohon dicek ya, terima kasih.',
  },
  {
    id: 'hrd',
    label: 'Hubungi HRD',
    desc: 'Sopan & ringkas untuk pelamar',
    template:
      'Selamat pagi Bapak/Ibu HRD, perkenalkan saya [Nama Anda]. Saya bermaksud menanyakan perkembangan proses lamaran untuk posisi [Nama Posisi] yang sudah saya kirimkan. Terima kasih atas perhatiannya.',
  },
  {
    id: 'kustom',
    label: 'Pesan Kustom',
    desc: 'Tulis teks bebas sendiri',
    template: 'Halo, ',
  },
];

function normalizePhoneToWa(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) {
    return `62${digits.slice(1)}`;
  }
  if (digits.startsWith('8')) {
    return `62${digits}`;
  }
  return digits;
}

function escapeWifiField(val: string): string {
  return val.replace(/([\\;,:"])/g, '\\$1');
}

export const WaQrTool: React.FC<WaQrToolProps> = ({ onRegisterPrimaryAction }) => {
  const [subTab, setSubTab] = useState<SubTab>('wa');

  // WA State
  const [phoneInput, setPhoneInput] = useState('0812-3456-7890');
  const [waPreset, setWaPreset] = useState<WaPresetId>('jualan');
  const [waMessage, setWaMessage] = useState(WA_PRESETS[0].template);
  const [waCopied, setWaCopied] = useState(false);

  // QR State
  const [qrMode, setQrMode] = useState<QrMode>('url');
  const [qrUrl, setQrUrl] = useState('https://beresin.app');
  const [qrText, setQrText] = useState('Halo! Silakan hubungi tim kami.');
  const [wifiSsid, setWifiSsid] = useState('Tamu_Kafe_Lantai1');
  const [wifiPass, setWifiPass] = useState('kopienak2025');
  const [wifiAuth, setWifiAuth] = useState<WifiAuth>('WPA');
  const [wifiHidden, setWifiHidden] = useState(false);

  // vCard State
  const [vcardName, setVcardName] = useState('Raka Pratama');
  const [vcardPhone, setVcardPhone] = useState('081234567890');
  const [vcardEmail, setVcardEmail] = useState('raka@usaha.id');
  const [vcardOrg, setVcardOrg] = useState('Studio Beresin');
  const [vcardTitle, setVcardTitle] = useState('Product Lead');
  const [vcardWeb, setVcardWeb] = useState('https://beresin.app');

  const [qrThemeId, setQrThemeId] = useState('slate');
  const [qrEcc, setQrEcc] = useState<'M' | 'Q' | 'H'>('M');
  const [qrCardTitle, setQrCardTitle] = useState('Scan di Sini');
  const [qrCardSubtitle, setQrCardSubtitle] = useState('');
  const [includeCardFrame, setIncludeCardFrame] = useState(true);
  const [qrError, setQrError] = useState<string | null>(null);
  const [qrPayloadCopied, setQrPayloadCopied] = useState(false);

  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);

  const normalizedPhone = useMemo(() => normalizePhoneToWa(phoneInput), [phoneInput]);

  const waUrl = useMemo(() => {
    if (!normalizedPhone) return '';
    const encodedMsg = waMessage.trim() ? `?text=${encodeURIComponent(waMessage.trim())}` : '';
    return `https://wa.me/${normalizedPhone}${encodedMsg}`;
  }, [normalizedPhone, waMessage]);

  const qrPayload = useMemo(() => {
    if (qrMode === 'url') {
      const trimmed = qrUrl.trim();
      if (!trimmed) return '';
      return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    }
    if (qrMode === 'wifi') {
      if (!wifiSsid.trim()) return '';
      const ssid = escapeWifiField(wifiSsid.trim());
      const pass = wifiAuth === 'nopass' ? '' : escapeWifiField(wifiPass);
      const hiddenFlag = wifiHidden ? 'H:true;' : '';
      return `WIFI:T:${wifiAuth};S:${ssid};P:${pass};${hiddenFlag};`;
    }
    if (qrMode === 'vcard') {
      if (!vcardName.trim() && !vcardPhone.trim()) return '';
      const lines = ['BEGIN:VCARD', 'VERSION:3.0'];
      if (vcardName.trim()) {
        lines.push(`FN:${vcardName.trim()}`);
        lines.push(`N:${vcardName.trim()};;;;`);
      }
      if (vcardOrg.trim()) lines.push(`ORG:${vcardOrg.trim()}`);
      if (vcardTitle.trim()) lines.push(`TITLE:${vcardTitle.trim()}`);
      if (vcardPhone.trim()) lines.push(`TEL;TYPE=CELL:${vcardPhone.trim()}`);
      if (vcardEmail.trim()) lines.push(`EMAIL:${vcardEmail.trim()}`);
      if (vcardWeb.trim()) lines.push(`URL:${vcardWeb.trim()}`);
      lines.push('END:VCARD');
      return lines.join('\n');
    }
    if (qrMode === 'wa') {
      return waUrl;
    }
    return qrText.trim();
  }, [
    qrMode,
    qrUrl,
    wifiSsid,
    wifiPass,
    wifiAuth,
    wifiHidden,
    vcardName,
    vcardOrg,
    vcardTitle,
    vcardPhone,
    vcardEmail,
    vcardWeb,
    waUrl,
    qrText,
  ]);

  const activeTheme = useMemo(
    () => QR_THEMES.find((t) => t.id === qrThemeId) || QR_THEMES[0],
    [qrThemeId]
  );

  // Render QR preview canvas
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    if (!qrPayload) {
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
      }
      setQrError(null);
      return;
    }

    QRCode.toCanvas(
      canvas,
      qrPayload,
      {
        width: 260,
        margin: 2,
        errorCorrectionLevel: qrEcc,
        color: {
          dark: activeTheme.dark,
          light: activeTheme.light,
        },
      },
      (err) => {
        if (err) {
          setQrError('Teks terlalu panjang untuk ukuran QR saat ini.');
        } else {
          setQrError(null);
        }
      }
    );
  }, [qrPayload, qrEcc, activeTheme]);

  const handleCopyWa = async () => {
    if (!waUrl) return;
    try {
      await navigator.clipboard.writeText(waUrl);
      setWaCopied(true);
      window.setTimeout(() => setWaCopied(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleCopyPayload = async () => {
    if (!qrPayload) return;
    try {
      await navigator.clipboard.writeText(qrPayload);
      setQrPayloadCopied(true);
      window.setTimeout(() => setQrPayloadCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleDownloadQrPng = async () => {
    if (!qrPayload) return;
    try {
      const qrSize = 720;
      const qrCanvas = document.createElement('canvas');
      await QRCode.toCanvas(qrCanvas, qrPayload, {
        width: qrSize,
        margin: 2,
        errorCorrectionLevel: qrEcc,
        color: {
          dark: activeTheme.dark,
          light: activeTheme.light,
        },
      });

      let exportCanvas = qrCanvas;

      if (includeCardFrame) {
        const padding = 56;
        const hasTitle = Boolean(qrCardTitle.trim());
        const effectiveSub =
          qrCardSubtitle.trim() ||
          (qrMode === 'wifi' && wifiSsid.trim() ? `Wi-Fi: ${wifiSsid.trim()}` : '');
        const hasSub = Boolean(effectiveSub);
        const topSpace = hasTitle ? 88 : 16;
        const bottomSpace = hasSub ? 70 : 20;

        const card = document.createElement('canvas');
        card.width = qrSize + padding * 2;
        card.height = qrSize + padding * 2 + topSpace + bottomSpace;
        const ctx = card.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, card.width, card.height);

          ctx.strokeStyle = '#E2E8F0';
          ctx.lineWidth = 4;
          ctx.strokeRect(12, 12, card.width - 24, card.height - 24);

          if (hasTitle) {
            ctx.fillStyle = activeTheme.dark;
            ctx.font = 'bold 38px "Plus Jakarta Sans", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(qrCardTitle.trim(), card.width / 2, padding + 32);
          }

          ctx.drawImage(qrCanvas, padding, padding + topSpace);

          if (hasSub) {
            ctx.fillStyle = '#475569';
            ctx.font = '600 24px "DM Sans", system-ui, sans-serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(effectiveSub, card.width / 2, padding + topSpace + qrSize + 44);
          }
          exportCanvas = card;
        }
      }

      const dataUrl = exportCanvas.toDataURL('image/png');
      const link = document.createElement('a');
      link.href = dataUrl;
      link.download = `beresin-qr-${qrMode}.png`;
      link.click();
    } catch {
      setQrError('Gagal mengekspor QR Code ke PNG.');
    }
  };

  useEffect(() => {
    if (subTab === 'scan-qr' || subTab === 'qris-dinamis') return;
    if (subTab === 'wa') {
      onRegisterPrimaryAction({
        label: waCopied ? 'Link WA Tersalin' : 'Salin Link wa.me',
        onClick: handleCopyWa,
      });
    } else {
      onRegisterPrimaryAction({
        label: 'Unduh QR PNG',
        onClick: handleDownloadQrPng,
      });
    }
  }, [subTab, waCopied, waUrl, qrMode, qrPayload, onRegisterPrimaryAction]);

  useEffect(() => {
    return () => onRegisterPrimaryAction(null);
  }, [onRegisterPrimaryAction]);

  const handleSelectPreset = (presetId: WaPresetId) => {
    setWaPreset(presetId);
    const found = WA_PRESETS.find((p) => p.id === presetId);
    if (found) setWaMessage(found.template);
  };

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="hero-dark-banner px-6 py-6 sm:px-8 sm:py-7 text-white">
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-500/20 border border-blue-400/30 px-2.5 py-1 text-xs font-medium text-blue-200 mb-3">
              <QrCode className="h-3.5 w-3.5" />
              100% Lokal Tanpa Pelacak Link
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Generator Link WA, QR & QRIS Dinamis
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Buat tautan wa.me lengkap dengan template pesan, QR Code statis (URL/Wi-Fi/kontak), ubah QRIS statis jadi ber-nominal otomatis, serta baca QR dari screenshot.
            </p>
          </div>

          <div className="inline-flex flex-wrap gap-1 rounded-xl bg-slate-900/90 p-1.5 border border-slate-700/80 self-start">
            <button
              type="button"
              onClick={() => setSubTab('wa')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                subTab === 'wa'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <MessageCircle className="h-4 w-4" />
              Link WhatsApp
            </button>
            <button
              type="button"
              onClick={() => setSubTab('qr')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                subTab === 'qr'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <QrCode className="h-4 w-4" />
              Buat QR Code
            </button>
            <button
              type="button"
              onClick={() => setSubTab('qris-dinamis')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                subTab === 'qris-dinamis'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <CreditCard className="h-4 w-4" />
              QRIS Dinamis
            </button>
            <button
              type="button"
              onClick={() => setSubTab('scan-qr')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                subTab === 'scan-qr'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <ScanLine className="h-4 w-4" />
              Baca QR Gambar
            </button>
          </div>
        </div>
      </div>

      {subTab === 'scan-qr' ? (
        <QrImageReaderPanel onRegisterPrimaryAction={onRegisterPrimaryAction} />
      ) : subTab === 'qris-dinamis' ? (
        <QrisDynamicPanel onRegisterPrimaryAction={onRegisterPrimaryAction} />
      ) : subTab === 'wa' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Builder */}
          <div className="lg:col-span-7 space-y-5">
            <div className="card-elevated p-5 sm:p-6 space-y-5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Nomor WhatsApp Tujuan
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <input
                    type="tel"
                    value={phoneInput}
                    onChange={(e) => setPhoneInput(e.target.value)}
                    placeholder="Contoh: 081234567890 atau +62 812..."
                    className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none tabular-nums"
                  />
                  <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-semibold text-emerald-700 whitespace-nowrap shrink-0 tabular-nums">
                    <Check className="h-3.5 w-3.5" />
                    {normalizedPhone ? `+${normalizedPhone}` : 'Nomor kosong'}
                  </span>
                </div>
                <p className="mt-1.5 text-xs text-slate-500">
                  Awali dengan 08 atau +62; format otomatis diubah ke kode negara 62 untuk tautan wa.me.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Template Pesan Cepat
                  </label>
                  <button
                    type="button"
                    onClick={() => setWaMessage('')}
                    className="text-xs font-medium text-slate-500 hover:text-slate-800"
                  >
                    Kosongkan pesan
                  </button>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-3">
                  {WA_PRESETS.map((preset) => {
                    const active = waPreset === preset.id;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => handleSelectPreset(preset.id)}
                        className={`rounded-xl border p-2.5 text-left transition-all ${
                          active
                            ? 'border-blue-600 bg-blue-50/70 text-blue-900 shadow-xs'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <p className="text-xs font-semibold">{preset.label}</p>
                        <p className="mt-0.5 text-[11px] text-slate-500 line-clamp-1">
                          {preset.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>

                <textarea
                  rows={6}
                  value={waMessage}
                  onChange={(e) => {
                    setWaMessage(e.target.value);
                    setWaPreset('kustom');
                  }}
                  placeholder="Tulis pesan otomatis yang langsung muncul di kolom chat penerima..."
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 leading-relaxed focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Right Live Preview & Actions */}
          <div className="lg:col-span-5 space-y-5">
            <div className="card-elevated p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Hasil Tautan & Pratinjau Chat
                </h2>
                <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-2.5 py-1 text-xs font-medium text-blue-700">
                  <Link2 className="h-3.5 w-3.5" />
                  Siap Pakai
                </span>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                  URL Tautan WhatsApp
                </p>
                <p className="font-mono text-xs text-slate-800 break-all select-all">
                  {waUrl || 'Masukkan nomor tujuan terlebih dahulu...'}
                </p>
              </div>

              {/* Chat Bubble Mock Preview */}
              <div className="rounded-xl border border-slate-200 bg-[#EFEAE2] p-4 space-y-2">
                <p className="text-[11px] font-semibold text-slate-500 text-center">
                  Pratinjau isi chat di perangkat pengirim
                </p>
                <div className="ml-auto max-w-[90%] rounded-xl rounded-tr-xs bg-[#D9FDD3] px-3.5 py-2.5 text-xs text-slate-800 shadow-xs whitespace-pre-wrap leading-relaxed">
                  {waMessage.trim() || '(Chat dibuka tanpa teks awal)'}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={!waUrl}
                  onClick={handleCopyWa}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap"
                >
                  {waCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {waCopied ? 'Tersalin!' : 'Salin Link WA'}
                </button>

                {waUrl ? (
                  <a
                    href={waUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Tes Buka Chat
                  </a>
                ) : (
                  <span className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-100 px-4 py-2.5 text-xs font-semibold text-slate-400 whitespace-nowrap">
                    <ExternalLink className="h-4 w-4" />
                    Tes Buka Chat
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={!waUrl}
                onClick={() => {
                  setQrMode('wa');
                  setQrCardTitle('Chat WhatsApp');
                  setQrCardSubtitle(normalizedPhone ? `+${normalizedPhone}` : '');
                  setSubTab('qr');
                }}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-blue-200 bg-blue-50/70 px-4 py-2.5 text-xs font-semibold text-blue-800 hover:bg-blue-100/70 disabled:opacity-40 whitespace-nowrap"
              >
                <QrCode className="h-4 w-4" />
                Jadikan QR Code Statis (PNG)
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Controls */}
          <div className="lg:col-span-7 space-y-5">
            <div className="card-elevated p-5 sm:p-6 space-y-5">
              <div>
                <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
                  Jenis Isi QR Code
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {[
                    { id: 'url' as QrMode, label: 'Tautan URL', icon: Link2 },
                    { id: 'wifi' as QrMode, label: 'Wi-Fi Tamu', icon: Wifi },
                    { id: 'vcard' as QrMode, label: 'Kartu Nama', icon: UserSquare2 },
                    { id: 'text' as QrMode, label: 'Teks Bebas', icon: RefreshCw },
                    { id: 'wa' as QrMode, label: 'Link WA Tadi', icon: MessageCircle },
                  ].map((item) => {
                    const Icon = item.icon;
                    const active = qrMode === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setQrMode(item.id)}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2.5 text-xs font-semibold transition-all whitespace-nowrap ${
                          active
                            ? 'border-blue-600 bg-blue-50 text-blue-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                        }`}
                      >
                        <Icon className="h-3.5 w-3.5 shrink-0" />
                        {item.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {qrMode === 'url' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Alamat Website / Link Formulir / Menu
                  </label>
                  <input
                    type="text"
                    value={qrUrl}
                    onChange={(e) => setQrUrl(e.target.value)}
                    placeholder="https://contoh.com/katalog"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              {qrMode === 'wifi' && (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Nama Wi-Fi (SSID)
                      </label>
                      <input
                        type="text"
                        value={wifiSsid}
                        onChange={(e) => setWifiSsid(e.target.value)}
                        placeholder="Contoh: Kafe_Nusantara_5G"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Keamanan Jaringan
                      </label>
                      <select
                        value={wifiAuth}
                        onChange={(e) => setWifiAuth(e.target.value as WifiAuth)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      >
                        <option value="WPA">WPA / WPA2 / WPA3 (Umum)</option>
                        <option value="WEP">WEP (Router Lama)</option>
                        <option value="nopass">Tanpa Password (Terbuka)</option>
                      </select>
                    </div>
                  </div>

                  {wifiAuth !== 'nopass' && (
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                        Kata Sandi Wi-Fi
                      </label>
                      <input
                        type="text"
                        value={wifiPass}
                        onChange={(e) => setWifiPass(e.target.value)}
                        placeholder="Masukkan password Wi-Fi"
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                  )}

                  <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={wifiHidden}
                      onChange={(e) => setWifiHidden(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    Jaringan Wi-Fi tersembunyi (Hidden SSID)
                  </label>
                </div>
              )}

              {qrMode === 'vcard' && (
                <div className="space-y-3">
                  <p className="text-xs text-slate-600">
                    Saat QR di-scan lewat kamera HP, tombol <strong>Simpan Kontak</strong> akan muncul otomatis.
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Nama Lengkap
                      </label>
                      <input
                        type="text"
                        value={vcardName}
                        onChange={(e) => setVcardName(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Nomor HP / WhatsApp
                      </label>
                      <input
                        type="tel"
                        value={vcardPhone}
                        onChange={(e) => setVcardPhone(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Jabatan / Profesi
                      </label>
                      <input
                        type="text"
                        value={vcardTitle}
                        onChange={(e) => setVcardTitle(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Perusahaan / Usaha
                      </label>
                      <input
                        type="text"
                        value={vcardOrg}
                        onChange={(e) => setVcardOrg(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Email
                      </label>
                      <input
                        type="email"
                        value={vcardEmail}
                        onChange={(e) => setVcardEmail(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Website / Portofolio
                      </label>
                      <input
                        type="url"
                        value={vcardWeb}
                        onChange={(e) => setVcardWeb(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              )}

              {qrMode === 'text' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Isi Teks / Nomor Rekening / Info Singkat
                  </label>
                  <textarea
                    rows={4}
                    value={qrText}
                    onChange={(e) => setQrText(e.target.value)}
                    placeholder="Ketik teks apa saja..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              )}

              {qrMode === 'wa' && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2">
                  <p className="text-xs font-semibold text-slate-700">
                    Menggunakan Link WhatsApp dari Tab Sebelah
                  </p>
                  <p className="font-mono text-xs text-slate-600 break-all">
                    {waUrl || 'Nomor WhatsApp belum diisi.'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setSubTab('wa')}
                    className="text-xs font-semibold text-blue-700 hover:underline"
                  >
                    Ubah nomor atau pesan WhatsApp →
                  </button>
                </div>
              )}

              {/* Appearance & Card Frame */}
              <div className="border-t border-slate-100 pt-5 space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-2">
                      Warna Modul QR
                    </label>
                    <div className="flex flex-wrap gap-2">
                      {QR_THEMES.map((theme) => (
                        <button
                          key={theme.id}
                          type="button"
                          onClick={() => setQrThemeId(theme.id)}
                          className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium ${
                            qrThemeId === theme.id
                              ? 'border-blue-600 bg-blue-50 text-blue-900'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          <span
                            className="h-3 w-3 rounded-sm border border-slate-300"
                            style={{ backgroundColor: theme.dark }}
                          />
                          {theme.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-2">
                      Ketahanan Koreksi Error
                    </label>
                    <select
                      value={qrEcc}
                      onChange={(e) => setQrEcc(e.target.value as 'M' | 'Q' | 'H')}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800 focus:border-blue-600 focus:outline-none"
                    >
                      <option value="M">Standar (M - 15%)</option>
                      <option value="Q">Kuat (Q - 25%)</option>
                      <option value="H">Maksimal (H - 30%, cocok dicetak)</option>
                    </select>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={includeCardFrame}
                      onChange={(e) => setIncludeCardFrame(e.target.checked)}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    Sertakan bingkai kartu judul saat mengunduh PNG (siap cetak meja)
                  </label>
                  {includeCardFrame && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={qrCardTitle}
                        onChange={(e) => setQrCardTitle(e.target.value)}
                        placeholder="Judul atas, misal: Wi-Fi Tamu"
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                      <input
                        type="text"
                        value={qrCardSubtitle}
                        onChange={(e) => setQrCardSubtitle(e.target.value)}
                        placeholder={
                          qrMode === 'wifi'
                            ? `Opsional (default: Wi-Fi: ${wifiSsid || '...'})`
                            : 'Keterangan bawah (opsional)'
                        }
                        className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Right QR Preview */}
          <div className="lg:col-span-5">
            <div className="card-elevated p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-slate-900">Pratinjau QR Code</h2>
                <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                  Statis & Permanen
                </span>
              </div>

              <div className="studio-dots rounded-2xl border border-slate-200 p-6 flex flex-col items-center justify-center min-h-[340px]">
                {qrPayload ? (
                  <div className="rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-sm text-center max-w-full">
                    {includeCardFrame && qrCardTitle.trim() && (
                      <p
                        className="font-display text-base font-bold mb-3"
                        style={{ color: activeTheme.dark }}
                      >
                        {qrCardTitle.trim()}
                      </p>
                    )}
                    <canvas ref={previewCanvasRef} className="mx-auto block max-w-full h-auto" />
                    {includeCardFrame &&
                      (qrCardSubtitle.trim() || (qrMode === 'wifi' && wifiSsid.trim())) && (
                        <p className="mt-3 text-xs font-medium text-slate-600">
                          {qrCardSubtitle.trim() || `Wi-Fi: ${wifiSsid.trim()}`}
                        </p>
                      )}
                  </div>
                ) : (
                  <p className="text-sm text-slate-500 text-center">
                    Isi data di sebelah kiri untuk membuat QR Code.
                  </p>
                )}
              </div>

              {qrError && (
                <p className="rounded-lg bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-700">
                  {qrError}
                </p>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={!qrPayload || Boolean(qrError)}
                  onClick={handleDownloadQrPng}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap"
                >
                  <Download className="h-4 w-4" />
                  Unduh PNG
                </button>
                <button
                  type="button"
                  disabled={!qrPayload}
                  onClick={handleCopyPayload}
                  className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap"
                >
                  {qrPayloadCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                  {qrPayloadCopied ? 'Teks Tersalin' : 'Salin Isi QR'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
