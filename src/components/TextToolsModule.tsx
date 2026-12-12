import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Eraser,
  FileText,
  Plus,
  Printer,
  Receipt,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';

interface TextToolsModuleProps {
  onRegisterPrimaryAction: (action: { label: string; onClick: () => void } | null) => void;
}

type TextSubTab = 'template' | 'cleaner';
type TemplateKey = 'lamar' | 'followup' | 'izin' | 'resign' | 'klien' | 'kuitansi';

interface ReceiptItem {
  id: string;
  desc: string;
  qty: number;
  price: number;
}

interface TemplateVariables {
  senderName: string;
  recipientName: string;
  companyName: string;
  roleOrTopic: string;
  dateText: string;
}

const TEXT_TEMPLATES: {
  key: Exclude<TemplateKey, 'kuitansi'>;
  label: string;
  badge: string;
  build: (v: TemplateVariables) => string;
}[] = [
  {
    key: 'lamar',
    label: 'Email Melamar Kerja',
    badge: 'Karier',
    build: (v) =>
      `Subjek: Lamaran Pekerjaan – ${v.roleOrTopic} – ${v.senderName}\n\nYth. Bapak/Ibu ${v.recipientName}\n${v.companyName}\n\nDengan hormat,\n\nPerkenalkan, saya ${v.senderName}. Melalui email ini, saya bermaksud mengajukan lamaran untuk posisi ${v.roleOrTopic} di ${v.companyName}.\n\nSaya memiliki pengalaman dan keahlian yang relevan untuk mendukung target tim Bapak/Ibu, khususnya dalam eksekusi kerja yang rapi, komunikatif, dan berorientasi hasil. Sebagai bahan pertimbangan, bersama email ini saya lampirkan CV terbaru dan portofolio saya.\n\nBesar harapan saya untuk dapat berdiskusi lebih lanjut melalui sesi wawancara. Terima kasih atas waktu dan perhatian Bapak/Ibu.\n\nHormat saya,\n${v.senderName}`,
  },
  {
    key: 'followup',
    label: 'Follow-Up Wawancara',
    badge: 'Karier',
    build: (v) =>
      `Subjek: Follow-Up Proses Wawancara – ${v.roleOrTopic} – ${v.senderName}\n\nYth. Bapak/Ibu ${v.recipientName},\n\nTerima kasih atas kesempatan wawancara untuk posisi ${v.roleOrTopic} di ${v.companyName} pada ${v.dateText}. Diskusi tersebut semakin memantapkan antusiasme saya untuk berkontribusi di tim Bapak/Ibu.\n\nMelalui pesan ini, saya bermaksud menanyakan perkembangan terbaru mengenai tahapan rekrutmen berikutnya. Apabila ada berkas atau informasi tambahan yang diperlukan, dengan senang hati akan segera saya lengkapi.\n\nTerima kasih atas waktu dan konfirmasinya.\n\nSalam hangat,\n${v.senderName}`,
  },
  {
    key: 'izin',
    label: 'Surat Izin / Cuti',
    badge: 'Kantor',
    build: (v) =>
      `Hal: Permohonan Izin / Cuti Kerja\n\nYth. Bapak/Ibu ${v.recipientName}\n${v.companyName}\n\nDengan hormat,\n\nSaya yang bertanda tangan di bawah ini, ${v.senderName}, bermaksud mengajukan permohonan izin tidak masuk kerja pada tanggal ${v.dateText} dikarenakan ${v.roleOrTopic}.\n\nSeluruh tugas prioritas yang menjadi tanggung jawab saya telah saya rapikan dan serah-terimakan sementara kepada rekan tim agar operasional tetap berjalan lancar. Saya juga tetap dapat dihubungi apabila ada hal mendesak.\n\nDemikian permohonan ini saya sampaikan. Terima kasih atas pengertian Bapak/Ibu.\n\nHormat saya,\n${v.senderName}`,
  },
  {
    key: 'resign',
    label: 'Surat Resign Profesional',
    badge: 'Kantor',
    build: (v) =>
      `Hal: Surat Pengunduran Diri (Resign)\n\nYth. Bapak/Ibu ${v.recipientName}\n${v.companyName}\n\nDengan hormat,\n\nMelalui surat ini, saya ${v.senderName} bermaksud menyampaikan pengunduran diri dari posisi ${v.roleOrTopic} di ${v.companyName}, terhitung efektif sejak tanggal ${v.dateText}.\n\nSaya mengucapkan terima kasih sebesar-besarnya atas kesempatan, bimbingan, serta kerja sama yang sangat berharga selama saya bergabung di ${v.companyName}. Selama masa transisi, saya berkomitmen penuh menyelesaikan pekerjaan yang tersisa serta mendokumentasikan alur kerja untuk proses serah terima.\n\nSemoga ${v.companyName} semakin sukses ke depannya.\n\nHormat saya,\n${v.senderName}`,
  },
  {
    key: 'klien',
    label: 'Follow-Up Klien / Tagihan',
    badge: 'Bisnis',
    build: (v) =>
      `Halo Bapak/Ibu ${v.recipientName} (${v.companyName}),\n\nSemoga hari ini dalam keadaan sehat dan lancar. Saya ${v.senderName} ingin melakukan follow-up terkait ${v.roleOrTopic} tertanggal ${v.dateText}.\n\nMohon konfirmasinya apabila ada hal yang masih perlu kami bantu atau sesuaikan. Jika proses administrasi sudah berjalan, pesan ini dapat diabaikan.\n\nTerima kasih banyak atas kerja samanya.`,
  },
];

function formatRp(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

function cleanPdfCopyPaste(raw: string): string {
  const normalized = raw.replace(/\r\n/g, '\n').replace(/[ \t]+/g, ' ');
  const paragraphs = normalized.split(/\n{2,}/);
  return paragraphs
    .map((para) => {
      const lines = para
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean);
      const out: string[] = [];
      for (const line of lines) {
        const isBullet = /^([-*•]|\d+[.)])\s+/.test(line);
        if (out.length === 0 || isBullet) {
          out.push(line);
        } else {
          const prev = out[out.length - 1];
          if (/[.!?:"”)]$/.test(prev)) {
            out.push(line);
          } else if (prev.endsWith('-')) {
            out[out.length - 1] = `${prev.slice(0, -1)}${line}`;
          } else {
            out[out.length - 1] = `${prev} ${line}`;
          }
        }
      }
      return out.join('\n');
    })
    .filter(Boolean)
    .join('\n\n')
    .trim();
}

function toTitleCaseId(text: string): string {
  const minor = new Set(['dan', 'atau', 'di', 'ke', 'dari', 'yang', 'untuk', 'pada', 'dengan']);
  return text.replace(/\S+/g, (word, index) => {
    const lower = word.toLowerCase();
    if (index > 0 && minor.has(lower)) return lower;
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  });
}

function toSentenceCase(text: string): string {
  return text
    .toLowerCase()
    .replace(/(^\s*[a-z\u00C0-\u024F]|[.!?]\s+[a-z\u00C0-\u024F])/g, (match) =>
      match.toUpperCase()
    );
}

export const TextToolsModule: React.FC<TextToolsModuleProps> = ({
  onRegisterPrimaryAction,
}) => {
  const [subTab, setSubTab] = useState<TextSubTab>('template');
  const [selectedTemplate, setSelectedTemplate] = useState<TemplateKey>('lamar');

  // Text Template Variables + Output
  const [vars, setVars] = useState<TemplateVariables>({
    senderName: 'Raka Pratama',
    recipientName: 'Tim Rekrutmen',
    companyName: 'PT Nusantara Digital',
    roleOrTopic: 'Product Operations Specialist',
    dateText: new Date().toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }),
  });
  const [draftText, setDraftText] = useState<string>(() =>
    TEXT_TEMPLATES[0].build({
      senderName: 'Raka Pratama',
      recipientName: 'Tim Rekrutmen',
      companyName: 'PT Nusantara Digital',
      roleOrTopic: 'Product Operations Specialist',
      dateText: new Date().toLocaleDateString('id-ID', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    })
  );
  const [draftCopied, setDraftCopied] = useState(false);

  // Kuitansi / Invoice State
  const [docType, setDocType] = useState<'KUITANSI PEMBAYARAN' | 'INVOICE'>('KUITANSI PEMBAYARAN');
  const [docNumber, setDocNumber] = useState('KW/2025/041');
  const [docDate, setDocDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [docStatus, setDocStatus] = useState<'LUNAS' | 'DP / SEBAGIAN' | 'BELUM LUNAS'>('LUNAS');
  const [sellerName, setSellerName] = useState('Studio Kreatif Beresin');
  const [buyerName, setBuyerName] = useState('Bapak/Ibu Andi Wijaya');
  const [paymentMethod, setPaymentMethod] = useState('Transfer Bank BCA');
  const [docNote, setDocNote] = useState('Terima kasih atas kepercayaannya.');
  const [receiptItems, setReceiptItems] = useState<ReceiptItem[]>([
    { id: '1', desc: 'Jasa Desain & Penyesuaian Materi Promosi', qty: 1, price: 450000 },
    { id: '2', desc: 'Revisi & Ekspor Resolusi Siap Cetak', qty: 2, price: 75000 },
  ]);

  // Text Cleaner State
  const [cleanerText, setCleanerText] = useState(
    'Ini adalah contoh teks hasil   copy-paste dari file PDF\nyang sering terpotong barisnya di tengah\nkalimat sehingga susah dibaca.\n\n\nSilakan tempel teks Anda   di sini lalu klik\nRapikan Copy-Paste PDF.'
  );
  const [undoStack, setUndoStack] = useState<string[]>([]);
  const [cleanerCopied, setCleanerCopied] = useState(false);

  const receiptTotal = useMemo(
    () => receiptItems.reduce((sum, item) => sum + item.qty * item.price, 0),
    [receiptItems]
  );

  const applyTemplate = (key: Exclude<TemplateKey, 'kuitansi'>, nextVars = vars) => {
    const found = TEXT_TEMPLATES.find((t) => t.key === key);
    if (found) {
      setDraftText(found.build(nextVars));
    }
  };

  const handleVarChange = (field: keyof TemplateVariables, value: string) => {
    const nextVars = { ...vars, [field]: value };
    setVars(nextVars);
    if (selectedTemplate !== 'kuitansi') {
      applyTemplate(selectedTemplate, nextVars);
    }
  };

  const handleSelectTemplate = (key: TemplateKey) => {
    setSelectedTemplate(key);
    if (key !== 'kuitansi') {
      applyTemplate(key);
    }
  };

  const handleCopyDraft = async () => {
    if (!draftText.trim()) return;
    try {
      await navigator.clipboard.writeText(draftText);
      setDraftCopied(true);
      window.setTimeout(() => setDraftCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handlePrintReceipt = () => {
    window.print();
  };

  const handleDownloadReceiptPng = () => {
    const canvas = document.createElement('canvas');
    const width = 1000;
    const rowCount = Math.max(1, receiptItems.length);
    const height = 560 + rowCount * 54;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 4;
    ctx.strokeRect(24, 24, width - 48, height - 48);

    // Header band
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(24, 24, width - 48, 110);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 30px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(docType, 56, 74);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '18px "DM Sans", system-ui, sans-serif';
    ctx.fillText(`No: ${docNumber}   •   Tanggal: ${docDate}`, 56, 108);

    // Status pill
    ctx.fillStyle =
      docStatus === 'LUNAS' ? '#059669' : docStatus === 'DP / SEBAGIAN' ? '#D97706' : '#E11D48';
    ctx.fillRect(width - 240, 54, 184, 44);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 17px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(docStatus, width - 148, 82);
    ctx.textAlign = 'left';

    // Parties
    ctx.fillStyle = '#64748B';
    ctx.font = 'bold 14px "DM Sans", system-ui, sans-serif';
    ctx.fillText('DARI / PENERBIT', 56, 178);
    ctx.fillText('DITERIMA DARI / KEPADA', 520, 178);

    ctx.fillStyle = '#0F172A';
    ctx.font = 'bold 20px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.fillText(sellerName || '-', 56, 208);
    ctx.fillText(buyerName || '-', 520, 208);

    // Table Header
    const tableY = 256;
    ctx.fillStyle = '#F1F5F9';
    ctx.fillRect(56, tableY, width - 112, 42);
    ctx.fillStyle = '#475569';
    ctx.font = 'bold 15px "DM Sans", system-ui, sans-serif';
    ctx.fillText('KETERANGAN', 72, tableY + 27);
    ctx.textAlign = 'right';
    ctx.fillText('QTY', 650, tableY + 27);
    ctx.fillText('HARGA', 790, tableY + 27);
    ctx.fillText('SUBTOTAL', width - 72, tableY + 27);
    ctx.textAlign = 'left';

    // Rows
    let y = tableY + 76;
    ctx.font = '16px "DM Sans", system-ui, sans-serif';
    for (const item of receiptItems) {
      ctx.fillStyle = '#0F172A';
      ctx.fillText(item.desc.slice(0, 48) || '-', 72, y);
      ctx.textAlign = 'right';
      ctx.fillText(String(item.qty), 650, y);
      ctx.fillText(formatRp(item.price), 790, y);
      ctx.font = 'bold 16px "DM Sans", system-ui, sans-serif';
      ctx.fillText(formatRp(item.qty * item.price), width - 72, y);
      ctx.font = '16px "DM Sans", system-ui, sans-serif';
      ctx.textAlign = 'left';

      ctx.strokeStyle = '#F1F5F9';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(56, y + 18);
      ctx.lineTo(width - 56, y + 18);
      ctx.stroke();
      y += 54;
    }

    // Total Box
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(width - 420, y + 16, 364, 64);
    ctx.fillStyle = '#94A3B8';
    ctx.font = 'bold 15px "DM Sans", system-ui, sans-serif';
    ctx.fillText('TOTAL', width - 396, y + 54);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 24px "Plus Jakarta Sans", system-ui, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(formatRp(receiptTotal), width - 76, y + 56);
    ctx.textAlign = 'left';

    // Footer Note
    ctx.fillStyle = '#475569';
    ctx.font = '15px "DM Sans", system-ui, sans-serif';
    ctx.fillText(`Metode: ${paymentMethod}`, 56, y + 40);
    ctx.fillStyle = '#64748B';
    ctx.fillText(docNote, 56, y + 68);

    const link = document.createElement('a');
    link.href = canvas.toDataURL('image/png');
    link.download = `beresin-${docType.toLowerCase().replace(/\s+/g, '-')}.png`;
    link.click();
  };

  // Cleaner helpers
  const transformCleaner = (fn: (input: string) => string) => {
    setUndoStack((prev) => [...prev.slice(-14), cleanerText]);
    setCleanerText((prev) => fn(prev));
  };

  const handleUndoCleaner = () => {
    if (undoStack.length === 0) return;
    const previous = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    setCleanerText(previous);
  };

  const handleCopyCleaner = async () => {
    if (!cleanerText) return;
    try {
      await navigator.clipboard.writeText(cleanerText);
      setCleanerCopied(true);
      window.setTimeout(() => setCleanerCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  const cleanerStats = useMemo(() => {
    const trimmed = cleanerText.trim();
    const words = trimmed ? trimmed.split(/\s+/).length : 0;
    const chars = cleanerText.length;
    const charsNoSpace = cleanerText.replace(/\s/g, '').length;
    const lines = cleanerText ? cleanerText.split('\n').length : 0;
    const paragraphs = trimmed ? trimmed.split(/\n\s*\n/).filter(Boolean).length : 0;
    const readSeconds = Math.ceil((words / 200) * 60);
    const readLabel =
      readSeconds < 60 ? `${readSeconds} dtk` : `${Math.ceil(readSeconds / 60)} mnt`;
    return { words, chars, charsNoSpace, lines, paragraphs, readLabel };
  }, [cleanerText]);

  useEffect(() => {
    if (subTab === 'template' && selectedTemplate === 'kuitansi') {
      onRegisterPrimaryAction({
        label: 'Cetak / Simpan PDF',
        onClick: handlePrintReceipt,
      });
    } else if (subTab === 'template') {
      onRegisterPrimaryAction({
        label: draftCopied ? 'Teks Tersalin' : 'Salin Draf Surat',
        onClick: handleCopyDraft,
      });
    } else {
      onRegisterPrimaryAction({
        label: cleanerCopied ? 'Teks Tersalin' : 'Salin Hasil Teks',
        onClick: handleCopyCleaner,
      });
    }
  }, [subTab, selectedTemplate, draftCopied, cleanerCopied, cleanerText, onRegisterPrimaryAction]);

  useEffect(() => {
    return () => onRegisterPrimaryAction(null);
  }, [onRegisterPrimaryAction]);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="no-print hero-dark-banner px-6 py-6 sm:px-8 sm:py-7 text-white">
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-500/20 border border-blue-400/30 px-2.5 py-1 text-xs font-medium text-blue-200 mb-3">
              <FileText className="h-3.5 w-3.5" />
              Draf Siap Pakai & Perapihan Teks
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Alat Teks, Template Surat & Kuitansi
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Kumpulan template email kerja, surat izin/resign, kuitansi cetak PDF, serta pembersih teks hasil salin dari PDF.
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-slate-900/90 p-1.5 border border-slate-700/80 self-start">
            <button
              type="button"
              onClick={() => setSubTab('template')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                subTab === 'template'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Receipt className="h-4 w-4" />
              Template & Kuitansi
            </button>
            <button
              type="button"
              onClick={() => setSubTab('cleaner')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                subTab === 'cleaner'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Sparkles className="h-4 w-4" />
              Pembersih Teks
            </button>
          </div>
        </div>
      </div>

      {subTab === 'template' ? (
        <div className="space-y-6">
          {/* Template Picker */}
          <div className="no-print grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {TEXT_TEMPLATES.map((tpl) => {
              const active = selectedTemplate === tpl.key;
              return (
                <button
                  key={tpl.key}
                  type="button"
                  onClick={() => handleSelectTemplate(tpl.key)}
                  className={`rounded-xl border p-3 text-left transition-all ${
                    active
                      ? 'border-blue-600 bg-blue-50 text-blue-950 shadow-xs'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                  }`}
                >
                  <span className="inline-block rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 mb-1">
                    {tpl.badge}
                  </span>
                  <p className="text-xs font-bold leading-snug">{tpl.label}</p>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => handleSelectTemplate('kuitansi')}
              className={`rounded-xl border p-3 text-left transition-all ${
                selectedTemplate === 'kuitansi'
                  ? 'border-blue-600 bg-blue-50 text-blue-950 shadow-xs'
                  : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
              }`}
            >
              <span className="inline-block rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 mb-1">
                Cetak PDF
              </span>
              <p className="text-xs font-bold leading-snug">Kuitansi / Invoice</p>
            </button>
          </div>

          {selectedTemplate !== 'kuitansi' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Placeholder Inputs */}
              <div className="lg:col-span-4 card-elevated p-5 space-y-3.5">
                <h2 className="font-display text-sm font-bold text-slate-900">
                  Isi Data Otomatis
                </h2>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Nama Anda
                  </label>
                  <input
                    type="text"
                    value={vars.senderName}
                    onChange={(e) => handleVarChange('senderName', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Penerima / HRD / Atasan
                  </label>
                  <input
                    type="text"
                    value={vars.recipientName}
                    onChange={(e) => handleVarChange('recipientName', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Nama Perusahaan / Klien
                  </label>
                  <input
                    type="text"
                    value={vars.companyName}
                    onChange={(e) => handleVarChange('companyName', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Posisi / Alasan / Keperluan
                  </label>
                  <input
                    type="text"
                    value={vars.roleOrTopic}
                    onChange={(e) => handleVarChange('roleOrTopic', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Tanggal / Periode
                  </label>
                  <input
                    type="text"
                    value={vars.dateText}
                    onChange={(e) => handleVarChange('dateText', e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              {/* Editable Output */}
              <div className="lg:col-span-8 card-elevated p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-bold text-slate-900">
                    Draf Siap Edit & Salin
                  </h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setCleanerText(draftText);
                        setSubTab('cleaner');
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Rapikan di Pembersih Teks
                    </button>
                    <button
                      type="button"
                      onClick={handleCopyDraft}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                    >
                      {draftCopied ? (
                        <Check className="h-3.5 w-3.5" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      {draftCopied ? 'Tersalin!' : 'Salin Teks'}
                    </button>
                  </div>
                </div>

                <textarea
                  rows={14}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm text-slate-900 leading-relaxed focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>
            </div>
          ) : (
            /* Kuitansi / Invoice Builder */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Form (no-print) */}
              <div className="no-print lg:col-span-5 card-elevated p-5 space-y-4">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Data Kuitansi / Invoice
                </h2>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Judul Dokumen
                    </label>
                    <select
                      value={docType}
                      onChange={(e) =>
                        setDocType(e.target.value as 'KUITANSI PEMBAYARAN' | 'INVOICE')
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900"
                    >
                      <option value="KUITANSI PEMBAYARAN">KUITANSI</option>
                      <option value="INVOICE">INVOICE</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Status Pembayaran
                    </label>
                    <select
                      value={docStatus}
                      onChange={(e) =>
                        setDocStatus(e.target.value as 'LUNAS' | 'DP / SEBAGIAN' | 'BELUM LUNAS')
                      }
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900"
                    >
                      <option value="LUNAS">LUNAS</option>
                      <option value="DP / SEBAGIAN">DP / SEBAGIAN</option>
                      <option value="BELUM LUNAS">BELUM LUNAS</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Nomor Dokumen
                    </label>
                    <input
                      type="text"
                      value={docNumber}
                      onChange={(e) => setDocNumber(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Tanggal
                    </label>
                    <input
                      type="date"
                      value={docDate}
                      onChange={(e) => setDocDate(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Dari / Penerbit
                    </label>
                    <input
                      type="text"
                      value={sellerName}
                      onChange={(e) => setSellerName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Kepada / Diterima Dari
                    </label>
                    <input
                      type="text"
                      value={buyerName}
                      onChange={(e) => setBuyerName(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    />
                  </div>
                </div>

                {/* Items */}
                <div className="space-y-2 pt-2 border-t border-slate-100">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-700">Rincian Item</span>
                    <button
                      type="button"
                      onClick={() =>
                        setReceiptItems((prev) => [
                          ...prev,
                          { id: String(Date.now()), desc: 'Item Baru', qty: 1, price: 50000 },
                        ])
                      }
                      className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tambah Item
                    </button>
                  </div>

                  {receiptItems.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 space-y-2"
                    >
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={item.desc}
                          onChange={(e) =>
                            setReceiptItems((prev) =>
                              prev.map((x) =>
                                x.id === item.id ? { ...x, desc: e.target.value } : x
                              )
                            )
                          }
                          placeholder="Deskripsi jasa/barang"
                          className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                        />
                        {receiptItems.length > 1 && (
                          <button
                            type="button"
                            onClick={() =>
                              setReceiptItems((prev) => prev.filter((x) => x.id !== item.id))
                            }
                            className="p-1.5 text-slate-400 hover:text-rose-600"
                            aria-label="Hapus item"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          min={1}
                          value={item.qty}
                          onChange={(e) =>
                            setReceiptItems((prev) =>
                              prev.map((x) =>
                                x.id === item.id
                                  ? { ...x, qty: Math.max(1, Number(e.target.value) || 1) }
                                  : x
                              )
                            )
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs tabular-nums"
                        />
                        <input
                          type="number"
                          min={0}
                          value={item.price}
                          onChange={(e) =>
                            setReceiptItems((prev) =>
                              prev.map((x) =>
                                x.id === item.id
                                  ? { ...x, price: Math.max(0, Number(e.target.value) || 0) }
                                  : x
                              )
                            )
                          }
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs tabular-nums"
                        />
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Metode Pembayaran
                    </label>
                    <input
                      type="text"
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Catatan Kaki
                    </label>
                    <input
                      type="text"
                      value={docNote}
                      onChange={(e) => setDocNote(e.target.value)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              </div>

              {/* Printable Preview */}
              <div className="lg:col-span-7 space-y-4">
                <div className="no-print flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-600">
                    Pratinjau Kertas Siap Cetak / Simpan PDF
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleDownloadReceiptPng}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Unduh PNG
                    </button>
                    <button
                      type="button"
                      onClick={handlePrintReceipt}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      Cetak / Simpan PDF
                    </button>
                  </div>
                </div>

                <div className="print-only-container card-elevated overflow-hidden bg-white">
                  <div className="bg-[#0B1120] text-white px-6 py-5 flex flex-wrap items-center justify-between gap-4">
                    <div>
                      <p className="font-display text-xl font-bold tracking-tight">{docType}</p>
                      <p className="mt-1 text-xs text-slate-300 tabular-nums">
                        No. {docNumber} &middot; Tanggal {docDate}
                      </p>
                    </div>
                    <span
                      className={`rounded-md px-3 py-1 text-xs font-bold ${
                        docStatus === 'LUNAS'
                          ? 'bg-emerald-600 text-white'
                          : docStatus === 'DP / SEBAGIAN'
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-rose-600 text-white'
                      }`}
                    >
                      {docStatus}
                    </span>
                  </div>

                  <div className="p-6 space-y-6">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                      <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Dari / Penerbit
                        </p>
                        <p className="mt-1 font-display text-sm font-bold text-slate-900">
                          {sellerName || '-'}
                        </p>
                      </div>
                      <div className="rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                          Kepada / Pembayar
                        </p>
                        <p className="mt-1 font-display text-sm font-bold text-slate-900">
                          {buyerName || '-'}
                        </p>
                      </div>
                    </div>

                    <div className="overflow-x-auto">
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="border-b border-slate-200 text-left text-slate-500">
                            <th className="py-2 font-semibold">Keterangan</th>
                            <th className="py-2 font-semibold text-right">Qty</th>
                            <th className="py-2 font-semibold text-right">Harga</th>
                            <th className="py-2 font-semibold text-right">Subtotal</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {receiptItems.map((item) => (
                            <tr key={item.id}>
                              <td className="py-3 text-slate-800 font-medium">{item.desc || '-'}</td>
                              <td className="py-3 text-right text-slate-600 tabular-nums">
                                {item.qty}
                              </td>
                              <td className="py-3 text-right text-slate-600 tabular-nums">
                                {formatRp(item.price)}
                              </td>
                              <td className="py-3 text-right font-semibold text-slate-900 tabular-nums">
                                {formatRp(item.qty * item.price)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>

                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-t border-slate-200 pt-4">
                      <div className="text-xs text-slate-600 space-y-1">
                        <p>
                          Metode Pembayaran:{' '}
                          <span className="font-semibold text-slate-900">{paymentMethod}</span>
                        </p>
                        <p className="text-slate-500">{docNote}</p>
                      </div>
                      <div className="rounded-xl bg-slate-900 text-white px-5 py-3 text-right">
                        <p className="text-[11px] text-slate-400 uppercase tracking-wider">Total</p>
                        <p className="font-display text-xl font-bold tabular-nums">
                          {formatRp(receiptTotal)}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Sub-tab 2: Pembersih Teks Instan */
        <div className="space-y-5">
          {/* Live Stats Bar */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Kata', value: cleanerStats.words.toLocaleString('id-ID') },
              { label: 'Karakter', value: cleanerStats.chars.toLocaleString('id-ID') },
              { label: 'Tanpa Spasi', value: cleanerStats.charsNoSpace.toLocaleString('id-ID') },
              { label: 'Baris', value: cleanerStats.lines.toLocaleString('id-ID') },
              { label: 'Paragraf', value: cleanerStats.paragraphs.toLocaleString('id-ID') },
              { label: 'Est. Baca', value: cleanerStats.readLabel },
            ].map((stat) => (
              <div key={stat.label} className="card-elevated px-4 py-3">
                <p className="text-[11px] font-medium text-slate-500">{stat.label}</p>
                <p className="mt-0.5 font-display text-lg font-bold text-slate-900 tabular-nums">
                  {stat.value}
                </p>
              </div>
            ))}
          </div>

          <div className="card-elevated p-5 sm:p-6 space-y-4">
            {/* Action Buttons */}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => transformCleaner(cleanPdfCopyPaste)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Rapikan Copy-Paste PDF
              </button>
              <button
                type="button"
                onClick={() => transformCleaner((t) => t.replace(/[ \t]{2,}/g, ' ').trim())}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hapus Spasi Ganda
              </button>
              <button
                type="button"
                onClick={() =>
                  transformCleaner((t) =>
                    t
                      .split('\n')
                      .map((l) => l.trimEnd())
                      .filter((l) => l.trim() !== '')
                      .join('\n')
                  )
                }
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hapus Baris Kosong
              </button>
              <button
                type="button"
                onClick={() => transformCleaner((t) => t.replace(/\s*\n+\s*/g, ' ').trim())}
                className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Gabung 1 Paragraf
              </button>
              <button
                type="button"
                onClick={() => transformCleaner(toTitleCaseId)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Title Case
              </button>
              <button
                type="button"
                onClick={() => transformCleaner(toSentenceCase)}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Sentence case
              </button>
              <button
                type="button"
                onClick={() => transformCleaner((t) => t.toUpperCase())}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                HURUF BESAR
              </button>
              <button
                type="button"
                onClick={() => transformCleaner((t) => t.toLowerCase())}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                huruf kecil
              </button>
            </div>

            <textarea
              rows={13}
              value={cleanerText}
              onChange={(e) => setCleanerText(e.target.value)}
              placeholder="Tempel teks yang berantakan dari PDF, web, atau dokumen di sini..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3.5 text-sm text-slate-900 leading-relaxed focus:border-blue-600 focus:bg-white focus:outline-none"
            />

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={undoStack.length === 0}
                  onClick={handleUndoCleaner}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Urungkan
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setUndoStack((prev) => [...prev.slice(-14), cleanerText]);
                    setCleanerText('');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  Kosongkan
                </button>
              </div>

              <button
                type="button"
                disabled={!cleanerText}
                onClick={handleCopyCleaner}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-40"
              >
                {cleanerCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {cleanerCopied ? 'Hasil Tersalin!' : 'Salin Hasil Teks'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
