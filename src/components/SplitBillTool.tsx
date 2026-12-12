import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  History,
  Percent,
  Plus,
  Receipt,
  RotateCcw,
  Save,
  Trash2,
  UserPlus,
  Users,
  Utensils,
  Wallet,
} from 'lucide-react';
import { ReceiptImportPayload, ReceiptOcrImporter } from './ReceiptOcrImporter';
import {
  BillItem,
  BillSplitMode,
  BillState,
  DeliverySplitMode,
  DiscountMode,
  RoundingMode,
  SavedBillSummary,
} from '../types';
import {
  createId,
  formatDateId,
  formatPlainNumber,
  formatRupiah,
  loadStorage,
  saveStorage,
  todayIsoDate,
} from '../utils/format';

const STORAGE_CURRENT_KEY = 'beresin_splitbill_current_v1';
const STORAGE_HISTORY_KEY = 'beresin_splitbill_history_v1';

function createSampleBill(): BillState {
  return {
    id: createId('bill'),
    title: 'Makan Malam Tim Desain',
    date: todayIsoDate(),
    payerName: 'Dina',
    paymentInfo: 'BCA 8290144210 a.n. Dina Rahmawati · GoPay 0812-3456-7890',
    splitMode: 'detailed',
    equalTotalAmount: 320000,
    participants: [
      { id: 'p_dina', name: 'Dina', paid: true },
      { id: 'p_bima', name: 'Bima', paid: false },
      { id: 'p_raka', name: 'Raka', paid: false },
      { id: 'p_sinta', name: 'Sinta', paid: true },
    ],
    items: [
      {
        id: 'i_1',
        name: 'Ayam Bakar Madu + Nasi',
        unitPrice: 48000,
        qty: 2,
        assignedTo: ['p_dina', 'p_raka'],
      },
      {
        id: 'i_2',
        name: 'Sapi Lada Hitam Rice Bowl',
        unitPrice: 56000,
        qty: 1,
        assignedTo: ['p_bima'],
      },
      {
        id: 'i_3',
        name: 'Mie Goreng Kampung Spesial',
        unitPrice: 42000,
        qty: 1,
        assignedTo: ['p_sinta'],
      },
      {
        id: 'i_4',
        name: 'Tahu Cabe Garam (Sharing)',
        unitPrice: 36000,
        qty: 1,
        assignedTo: ['p_dina', 'p_bima', 'p_raka', 'p_sinta'],
      },
      {
        id: 'i_5',
        name: 'Es Teh Manis Pitcher',
        unitPrice: 32000,
        qty: 1,
        assignedTo: ['p_dina', 'p_bima', 'p_raka', 'p_sinta'],
      },
    ],
    taxPercent: 10,
    servicePercent: 5,
    deliveryFee: 0,
    deliverySplitMode: 'equal',
    discountMode: 'fixed',
    discountValue: 25000,
    rounding: 500,
  };
}

function createEmptyBill(): BillState {
  const p1 = createId('p');
  const p2 = createId('p');
  return {
    id: createId('bill'),
    title: 'Patungan Baru',
    date: todayIsoDate(),
    payerName: '',
    paymentInfo: '',
    splitMode: 'detailed',
    equalTotalAmount: 0,
    participants: [
      { id: p1, name: 'Orang 1', paid: false },
      { id: p2, name: 'Orang 2', paid: false },
    ],
    items: [
      {
        id: createId('item'),
        name: '',
        unitPrice: 0,
        qty: 1,
        assignedTo: [p1, p2],
      },
    ],
    taxPercent: 10,
    servicePercent: 0,
    deliveryFee: 0,
    deliverySplitMode: 'equal',
    discountMode: 'fixed',
    discountValue: 0,
    rounding: 0,
  };
}

interface PersonCalculation {
  participantId: string;
  name: string;
  paid: boolean;
  itemsSubtotal: number;
  taxShare: number;
  serviceShare: number;
  deliveryShare: number;
  discountShare: number;
  exactTotal: number;
  finalTotal: number;
  itemLines: { name: string; share: number }[];
}

interface SplitBillToolProps {
  onRegisterPrimaryAction?: (action: { label: string; onClick: () => void } | null) => void;
}

export const SplitBillTool: React.FC<SplitBillToolProps> = ({ onRegisterPrimaryAction }) => {
  const [bill, setBill] = useState<BillState>(() =>
    loadStorage<BillState>(STORAGE_CURRENT_KEY, createSampleBill())
  );
  const [history, setHistory] = useState<SavedBillSummary[]>(() =>
    loadStorage<SavedBillSummary[]>(STORAGE_HISTORY_KEY, [])
  );
  const [newPersonName, setNewPersonName] = useState('');
  const [copied, setCopied] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showReceiptOcr, setShowReceiptOcr] = useState(false);

  useEffect(() => {
    saveStorage(STORAGE_CURRENT_KEY, bill);
  }, [bill]);

  useEffect(() => {
    saveStorage(STORAGE_HISTORY_KEY, history);
  }, [history]);

  const splitMode: BillSplitMode = bill.splitMode || 'detailed';

  const calculation = useMemo(() => {
    const participantMap = new Map<string, PersonCalculation>();
    bill.participants.forEach((p) => {
      participantMap.set(p.id, {
        participantId: p.id,
        name: p.name || 'Tanpa Nama',
        paid: p.paid,
        itemsSubtotal: 0,
        taxShare: 0,
        serviceShare: 0,
        deliveryShare: 0,
        discountShare: 0,
        exactTotal: 0,
        finalTotal: 0,
        itemLines: [],
      });
    });

    let unassignedSubtotal = 0;
    let totalItemsSubtotal = 0;

    if (splitMode === 'equal') {
      totalItemsSubtotal = Math.max(0, bill.equalTotalAmount || 0);
      const count = Math.max(1, bill.participants.length);
      const equalShare = totalItemsSubtotal / count;
      bill.participants.forEach((p) => {
        const entry = participantMap.get(p.id);
        if (!entry) return;
        entry.itemsSubtotal = equalShare;
      });
    } else {
      bill.items.forEach((item) => {
        const lineTotal = Math.max(0, item.unitPrice) * Math.max(0, item.qty);
        totalItemsSubtotal += lineTotal;
        const validAssignees = item.assignedTo.filter((id) => participantMap.has(id));
        if (validAssignees.length === 0) {
          unassignedSubtotal += lineTotal;
          return;
        }
        const perPersonShare = lineTotal / validAssignees.length;
        validAssignees.forEach((pid) => {
          const entry = participantMap.get(pid);
          if (!entry) return;
          entry.itemsSubtotal += perPersonShare;
          if (item.name.trim() && lineTotal > 0) {
            entry.itemLines.push({
              name:
                validAssignees.length > 1
                  ? `${item.name.trim()} (1/${validAssignees.length})`
                  : item.name.trim(),
              share: perPersonShare,
            });
          }
        });
      });
    }

    const assignedSubtotal = Math.max(0, totalItemsSubtotal - unassignedSubtotal);
    const totalService = (totalItemsSubtotal * Math.max(0, bill.servicePercent)) / 100;
    const totalTax =
      ((totalItemsSubtotal + totalService) * Math.max(0, bill.taxPercent)) / 100;
    const totalDelivery = Math.max(0, bill.deliveryFee);

    const rawDiscount =
      bill.discountMode === 'percent'
        ? (totalItemsSubtotal * Math.min(100, Math.max(0, bill.discountValue))) / 100
        : Math.max(0, bill.discountValue);
    const totalDiscount = Math.min(
      totalItemsSubtotal + totalService + totalTax + totalDelivery,
      rawDiscount
    );

    const activeParticipants = Array.from(participantMap.values());
    const participantCount = Math.max(1, activeParticipants.length);

    const roundValue = (val: number, step: RoundingMode): number => {
      if (step === 0) return Math.round(val);
      return Math.ceil(val / step) * step;
    };

    const people = activeParticipants.map((person) => {
      const ratio =
        splitMode === 'equal'
          ? 1 / participantCount
          : assignedSubtotal > 0
            ? person.itemsSubtotal / assignedSubtotal
            : 1 / participantCount;

      const serviceShare = totalService * ratio;
      const taxShare = totalTax * ratio;
      const deliveryShare =
        splitMode === 'equal' || bill.deliverySplitMode === 'equal'
          ? totalDelivery / participantCount
          : totalDelivery * ratio;
      const discountShare = totalDiscount * ratio;

      const exactTotal = Math.max(
        0,
        person.itemsSubtotal + serviceShare + taxShare + deliveryShare - discountShare
      );
      const finalTotal = exactTotal > 0 ? roundValue(exactTotal, bill.rounding) : 0;

      return {
        ...person,
        serviceShare,
        taxShare,
        deliveryShare,
        discountShare,
        exactTotal,
        finalTotal,
      };
    });

    const grandTotalExact = Math.max(
      0,
      totalItemsSubtotal + totalService + totalTax + totalDelivery - totalDiscount
    );
    const grandTotalRounded = people.reduce((acc, p) => acc + p.finalTotal, 0);
    const paidTotal = people
      .filter((p) => p.paid)
      .reduce((acc, p) => acc + p.finalTotal, 0);

    return {
      people,
      totalItemsSubtotal,
      unassignedSubtotal,
      totalService,
      totalTax,
      totalDelivery,
      totalDiscount,
      grandTotalExact,
      grandTotalRounded,
      paidTotal,
      remainingTotal: Math.max(0, grandTotalRounded - paidTotal),
    };
  }, [bill, splitMode]);

  const whatsappSummary = useMemo(() => {
    const lines: string[] = [];
    lines.push(`*${bill.title.trim() || 'Rincian Patungan'}*`);
    lines.push(
      `Tanggal: ${formatDateId(bill.date)}${splitMode === 'equal' ? ' · Mode Bagi Rata' : ''}`
    );
    lines.push('');

    calculation.people.forEach((person) => {
      const statusText = person.paid ? ' (Lunas)' : '';
      lines.push(`• *${person.name}*: ${formatRupiah(person.finalTotal)}${statusText}`);
      if (person.itemLines.length > 0) {
        const detail = person.itemLines
          .map((item) => `${item.name} ${formatPlainNumber(item.share)}`)
          .join(', ');
        lines.push(`  _${detail}_`);
      }
    });

    lines.push('');
    lines.push(
      `${splitMode === 'equal' ? 'Total Awal' : 'Subtotal Menu'}: ${formatRupiah(
        calculation.totalItemsSubtotal
      )}`
    );
    if (calculation.totalService > 0) {
      lines.push(`Service (${bill.servicePercent}%): ${formatRupiah(calculation.totalService)}`);
    }
    if (calculation.totalTax > 0) {
      lines.push(`Pajak / PB1 (${bill.taxPercent}%): ${formatRupiah(calculation.totalTax)}`);
    }
    if (calculation.totalDelivery > 0) {
      lines.push(`Ongkir: ${formatRupiah(calculation.totalDelivery)}`);
    }
    if (calculation.totalDiscount > 0) {
      lines.push(`Diskon: -${formatRupiah(calculation.totalDiscount)}`);
    }
    lines.push(`*Total Tagihan: ${formatRupiah(calculation.grandTotalRounded)}*`);

    if (bill.payerName.trim() || bill.paymentInfo.trim()) {
      lines.push('');
      if (bill.payerName.trim()) {
        lines.push(`Transfer ke: ${bill.payerName.trim()}`);
      }
      if (bill.paymentInfo.trim()) {
        lines.push(bill.paymentInfo.trim());
      }
    }

    return lines.join('\n');
  }, [bill, calculation]);

  const handleCopyWhatsApp = async () => {
    try {
      await navigator.clipboard.writeText(whatsappSummary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback copy
      const textarea = document.createElement('textarea');
      textarea.value = whatsappSummary;
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand('copy');
      document.body.removeChild(textarea);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleDownloadPngReceipt = () => {
    const width = 920;
    const padX = 56;
    const headerH = 166;
    const rowHeight = 68;
    const rowsHeight = Math.max(1, calculation.people.length) * rowHeight;
    const totalsRows =
      2 +
      (calculation.totalService > 0 ? 1 : 0) +
      (calculation.totalTax > 0 ? 1 : 0) +
      (calculation.totalDelivery > 0 ? 1 : 0) +
      (calculation.totalDiscount > 0 ? 1 : 0);
    const totalsHeight = totalsRows * 34 + 60;
    const footerHeight = bill.payerName.trim() || bill.paymentInfo.trim() ? 128 : 66;
    const totalH = headerH + 60 + rowsHeight + totalsHeight + footerHeight + 36;

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = totalH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Background
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, width, totalH);

    // Receipt Card
    const cardX = 28;
    const cardY = 24;
    const cardW = width - cardX * 2;
    const cardH = totalH - cardY * 2;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, cardH, 20);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Dark Header Banner inside receipt
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(cardX, cardY, cardW, headerH - 24, [20, 20, 0, 0]);
    ctx.fill();

    ctx.fillStyle = '#93c5fd';
    ctx.font = '600 18px "DM Sans", sans-serif';
    ctx.fillText(
      `RINGKASAN PATUNGAN · ${splitMode === 'equal' ? 'BAGI RATA' : 'RINCIAN MENU'}`,
      padX,
      cardY + 42
    );

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 30px "Plus Jakarta Sans", sans-serif';
    ctx.fillText((bill.title.trim() || 'Patungan Bersama').slice(0, 38), padX, cardY + 84);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '500 18px "DM Sans", sans-serif';
    const paidCount = calculation.people.filter((p) => p.paid).length;
    ctx.fillText(
      `${formatDateId(bill.date)}  ·  ${paidCount}/${calculation.people.length} Peserta Lunas`,
      padX,
      cardY + 116
    );

    // Table header
    let y = cardY + headerH + 14;
    ctx.fillStyle = '#64748b';
    ctx.font = '600 17px "DM Sans", sans-serif';
    ctx.fillText('PESERTA', padX, y);
    ctx.textAlign = 'right';
    ctx.fillText('TAGIHAN', width - padX, y);
    ctx.textAlign = 'left';

    y += 16;
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(padX, y);
    ctx.lineTo(width - padX, y);
    ctx.stroke();

    y += 12;
    calculation.people.forEach((person, idx) => {
      if (idx > 0) {
        ctx.strokeStyle = '#f1f5f9';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padX, y);
        ctx.lineTo(width - padX, y);
        ctx.stroke();
      }

      const rowCenterY = y + 36;
      ctx.fillStyle = '#0f172a';
      ctx.font = '700 21px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(person.name.slice(0, 26), padX, rowCenterY - 4);

      const badgeText = person.paid ? 'LUNAS' : 'MENUNGGU';
      ctx.font = '600 14px "DM Sans", sans-serif';
      ctx.fillStyle = person.paid ? '#047857' : '#b45309';
      const subLine =
        person.itemLines.length > 0
          ? `${badgeText} · ${person.itemLines
              .slice(0, 2)
              .map((it) => it.name)
              .join(', ')}${person.itemLines.length > 2 ? ', ...' : ''}`
          : badgeText;
      ctx.fillText(subLine.slice(0, 56), padX, rowCenterY + 20);

      ctx.textAlign = 'right';
      ctx.fillStyle = person.paid ? '#059669' : '#0f172a';
      ctx.font = '700 22px "JetBrains Mono", monospace';
      ctx.fillText(formatRupiah(person.finalTotal), width - padX, rowCenterY + 6);
      ctx.textAlign = 'left';

      y += rowHeight;
    });

    // Summary block
    y += 12;
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.roundRect(padX - 16, y, width - (padX - 16) * 2, totalsHeight - 18, 14);
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1;
    ctx.stroke();

    let sy = y + 34;
    const drawSummaryRow = (label: string, value: string, bold = false, accent?: string) => {
      ctx.fillStyle = accent || (bold ? '#0f172a' : '#475569');
      ctx.font = bold ? '700 22px "Plus Jakarta Sans", sans-serif' : '500 18px "DM Sans", sans-serif';
      ctx.fillText(label, padX, sy);
      ctx.textAlign = 'right';
      ctx.font = bold ? '700 24px "JetBrains Mono", monospace' : '600 18px "JetBrains Mono", monospace';
      ctx.fillText(value, width - padX, sy);
      ctx.textAlign = 'left';
      sy += 34;
    };

    drawSummaryRow(
      splitMode === 'equal' ? 'Total Awal' : 'Subtotal Menu',
      formatRupiah(calculation.totalItemsSubtotal)
    );
    if (calculation.totalService > 0) {
      drawSummaryRow(`Service (${bill.servicePercent}%)`, formatRupiah(calculation.totalService));
    }
    if (calculation.totalTax > 0) {
      drawSummaryRow(`Pajak / PB1 (${bill.taxPercent}%)`, formatRupiah(calculation.totalTax));
    }
    if (calculation.totalDelivery > 0) {
      drawSummaryRow('Ongkir / Biaya Kirim', formatRupiah(calculation.totalDelivery));
    }
    if (calculation.totalDiscount > 0) {
      drawSummaryRow('Diskon', `-${formatRupiah(calculation.totalDiscount)}`, false, '#047857');
    }

    sy += 4;
    drawSummaryRow('Total Akhir Tagihan', formatRupiah(calculation.grandTotalRounded), true);

    y += totalsHeight + 16;
    if (bill.payerName.trim() || bill.paymentInfo.trim()) {
      ctx.fillStyle = '#1e293b';
      ctx.font = '600 18px "DM Sans", sans-serif';
      ctx.fillText(
        `Transfer ke: ${bill.payerName.trim() || '-'}`,
        padX,
        y + 12
      );
      if (bill.paymentInfo.trim()) {
        ctx.fillStyle = '#475569';
        ctx.font = '500 17px "JetBrains Mono", monospace';
        ctx.fillText(bill.paymentInfo.trim().slice(0, 62), padX, y + 40);
      }
      y += 66;
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 15px "DM Sans", sans-serif';
    ctx.fillText('Dibuat dengan Beresin', padX, y + 12);

    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const slug = (bill.title.trim() || 'patungan')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .slice(0, 32);
      a.download = `struk-${slug}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    }, 'image/png');
  };

  useEffect(() => {
    if (!onRegisterPrimaryAction) return;
    onRegisterPrimaryAction({
      label: copied ? 'Tersalin ke Clipboard' : 'Salin untuk WhatsApp',
      onClick: handleCopyWhatsApp,
    });
    return () => onRegisterPrimaryAction(null);
  }, [copied, whatsappSummary, onRegisterPrimaryAction]);

  const addParticipant = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newPersonName.trim();
    if (!trimmed) return;
    setBill((prev) => ({
      ...prev,
      participants: [...prev.participants, { id: createId('p'), name: trimmed, paid: false }],
    }));
    setNewPersonName('');
  };

  const removeParticipant = (id: string) => {
    if (bill.participants.length <= 1) return;
    setBill((prev) => ({
      ...prev,
      participants: prev.participants.filter((p) => p.id !== id),
      items: prev.items.map((item) => ({
        ...item,
        assignedTo: item.assignedTo.filter((pid) => pid !== id),
      })),
    }));
  };

  const togglePaid = (id: string) => {
    setBill((prev) => ({
      ...prev,
      participants: prev.participants.map((p) => (p.id === id ? { ...p, paid: !p.paid } : p)),
    }));
  };

  const addItem = () => {
    const allIds = bill.participants.map((p) => p.id);
    setBill((prev) => ({
      ...prev,
      items: [
        ...prev.items,
        {
          id: createId('item'),
          name: '',
          unitPrice: 0,
          qty: 1,
          assignedTo: allIds,
        },
      ],
    }));
  };

  const updateItem = (id: string, patch: Partial<BillItem>) => {
    setBill((prev) => ({
      ...prev,
      items: prev.items.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  };

  const toggleItemAssignee = (itemId: string, participantId: string) => {
    setBill((prev) => ({
      ...prev,
      items: prev.items.map((item) => {
        if (item.id !== itemId) return item;
        const exists = item.assignedTo.includes(participantId);
        return {
          ...item,
          assignedTo: exists
            ? item.assignedTo.filter((id) => id !== participantId)
            : [...item.assignedTo, participantId],
        };
      }),
    }));
  };

  const assignAllToItem = (itemId: string) => {
    const allIds = bill.participants.map((p) => p.id);
    setBill((prev) => ({
      ...prev,
      items: prev.items.map((item) => {
        if (item.id !== itemId) return item;
        const isAllSelected = allIds.every((id) => item.assignedTo.includes(id));
        return { ...item, assignedTo: isAllSelected ? [] : allIds };
      }),
    }));
  };

  const removeItem = (id: string) => {
    setBill((prev) => ({
      ...prev,
      items: prev.items.filter((item) => item.id !== id),
    }));
  };

  const saveToHistory = () => {
    const summary: SavedBillSummary = {
      id: bill.id,
      title: bill.title.trim() || 'Patungan Tanpa Judul',
      date: bill.date,
      totalAmount: calculation.grandTotalRounded,
      participantCount: bill.participants.length,
      paidCount: bill.participants.filter((p) => p.paid).length,
      state: bill,
    };
    setHistory((prev) => {
      const filtered = prev.filter((item) => item.id !== summary.id);
      return [summary, ...filtered].slice(0, 20);
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  const loadFromHistory = (saved: SavedBillSummary) => {
    setBill(saved.state);
    setShowHistory(false);
  };

  const deleteFromHistory = (id: string) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const handleImportReceipt = (payload: ReceiptImportPayload, mode: 'append' | 'replace') => {
    setBill((prev) => {
      const allIds = prev.participants.map((p) => p.id);
      const importedItems: BillItem[] = payload.items.map((it) => ({
        id: createId('item'),
        name: it.name,
        unitPrice: it.unitPrice,
        qty: it.qty,
        assignedTo: allIds,
      }));
      const existingMeaningful = prev.items.filter(
        (it) => it.name.trim() !== '' || it.unitPrice > 0
      );
      return {
        ...prev,
        splitMode: 'detailed',
        items: mode === 'replace' ? importedItems : [...existingMeaningful, ...importedItems],
        ...(payload.detectedTaxPct !== undefined ? { taxPercent: payload.detectedTaxPct } : {}),
        ...(payload.detectedServicePct !== undefined
          ? { servicePercent: payload.detectedServicePct }
          : {}),
        ...(payload.detectedDeliveryRp !== undefined
          ? { deliveryFee: payload.detectedDeliveryRp }
          : {}),
        ...(payload.detectedDiscountRp !== undefined
          ? { discountMode: 'fixed' as DiscountMode, discountValue: payload.detectedDiscountRp }
          : {}),
      };
    });
    setShowReceiptOcr(false);
  };

  const paidRatioPercent =
    calculation.grandTotalRounded > 0
      ? Math.min(100, Math.round((calculation.paidTotal / calculation.grandTotalRounded) * 100))
      : 0;

  return (
    <div className="space-y-6">
      {/* Dark Architectural Hero Header */}
      <section className="hero-dark-banner p-6 sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
              Split Bill & Patungan Pintar
            </h1>
            <p className="mt-1.5 text-sm text-slate-300 leading-relaxed">
              Hitung pembagian menu sharing, pajak, service, ongkir, dan diskon secara proporsional lalu salin rinciannya ke WhatsApp.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowReceiptOcr((v) => !v)}
              className={`inline-flex items-center gap-2 rounded-lg border px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                showReceiptOcr
                  ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100'
                  : 'border-white/20 bg-white/15 text-white hover:bg-white/20'
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Foto Struk → Split Bill</span>
            </button>
            <button
              type="button"
              onClick={() => setShowHistory((v) => !v)}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/15 whitespace-nowrap shrink-0 transition-colors"
            >
              <History className="h-3.5 w-3.5" />
              <span>Riwayat ({history.length})</span>
            </button>
            <button
              type="button"
              onClick={saveToHistory}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/15 whitespace-nowrap shrink-0 transition-colors"
            >
              {savedNotice ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              <span>{savedNotice ? 'Tersimpan' : 'Simpan Riwayat'}</span>
            </button>
            <button
              type="button"
              onClick={() => setBill(createSampleBill())}
              className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-white/10 px-3.5 py-2 text-xs font-medium text-white hover:bg-white/15 whitespace-nowrap shrink-0 transition-colors"
            >
              <span>Muat Contoh</span>
            </button>
            <button
              type="button"
              onClick={() => setBill(createEmptyBill())}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-500 whitespace-nowrap shrink-0 transition-colors shadow-sm"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Tagihan Baru</span>
            </button>
          </div>
        </div>
      </section>

      {showReceiptOcr && (
        <ReceiptOcrImporter
          onImport={handleImportReceipt}
          onClose={() => setShowReceiptOcr(false)}
        />
      )}

      {/* Saved History Drawer Panel */}
      {showHistory && (
        <section className="card-elevated p-6">
          <div className="flex items-center justify-between pb-3.5 border-b border-slate-100">
            <h2 className="text-sm font-semibold text-slate-900">Riwayat Patungan Tersimpan</h2>
            <button
              type="button"
              onClick={() => setShowHistory(false)}
              className="text-xs font-medium text-slate-500 hover:text-slate-900"
            >
              Tutup
            </button>
          </div>
          {history.length === 0 ? (
            <p className="py-6 text-center text-sm text-slate-500">
              Belum ada tagihan tersimpan. Tekan "Simpan Riwayat" untuk menyimpan catatan patungan ini.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {history.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center justify-between gap-4 py-3.5"
                >
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {formatDateId(item.date)} · {item.participantCount} orang · {item.paidCount}/
                      {item.participantCount} lunas
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums">
                      {formatRupiah(item.totalAmount)}
                    </span>
                    <button
                      type="button"
                      onClick={() => loadFromHistory(item)}
                      className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                    >
                      Buka
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteFromHistory(item.id)}
                      aria-label={`Hapus ${item.title}`}
                      className="p-1.5 text-slate-400 hover:text-red-600 transition-colors"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Top KPI Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card-elevated p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Total Tagihan</p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
              <Receipt className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatRupiah(calculation.grandTotalRounded)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {bill.items.length} menu · {bill.participants.length} orang
          </p>
        </div>

        <div className="card-elevated p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Sudah Terkumpul</p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
              <CheckCircle2 className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
            {formatRupiah(calculation.paidTotal)}
          </p>
          <div className="mt-2 flex items-center gap-2">
            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${paidRatioPercent}%` }}
              />
            </div>
            <span className="font-mono text-[11px] font-semibold text-emerald-700 tabular-nums">
              {paidRatioPercent}%
            </span>
          </div>
        </div>

        <div className="card-elevated p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Sisa Belum Bayar</p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-700">
              <Wallet className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatRupiah(calculation.remainingTotal)}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            {bill.participants.filter((p) => !p.paid).length} orang menunggu transfer
          </p>
        </div>

        <div className="card-elevated p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-slate-500">Pajak, Servis & Diskon</p>
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
              <Percent className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
            {formatRupiah(
              calculation.totalTax +
                calculation.totalService +
                calculation.totalDelivery -
                calculation.totalDiscount
            )}
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            PB1 {bill.taxPercent}% · Servis {bill.servicePercent}%
          </p>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Left: Input & Configuration */}
        <div className="space-y-6 xl:col-span-7">
          {/* Bill Metadata & Participants */}
          <section className="card-elevated p-6 space-y-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Nama Acara / Tagihan
                </label>
                <input
                  type="text"
                  value={bill.title}
                  onChange={(e) => setBill((p) => ({ ...p, title: e.target.value }))}
                  placeholder="Contoh: Makan Siang Kantor"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">Tanggal</label>
                <input
                  type="date"
                  value={bill.date}
                  onChange={(e) => setBill((p) => ({ ...p, date: e.target.value }))}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Yang Talangin / Bayar
                </label>
                <input
                  type="text"
                  value={bill.payerName}
                  onChange={(e) => setBill((p) => ({ ...p, payerName: e.target.value }))}
                  placeholder="Nama penerima transfer"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Info Rekening / E-Wallet (tampil di teks WA)
                </label>
                <input
                  type="text"
                  value={bill.paymentInfo}
                  onChange={(e) => setBill((p) => ({ ...p, paymentInfo: e.target.value }))}
                  placeholder="Contoh: BCA 1234567890 a.n. Dina / GoPay 0812xxx"
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            {/* Participants */}
            <div className="pt-4 border-t border-slate-100">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2">
                  <Users className="h-4 w-4 text-slate-500" />
                  <h2 className="text-sm font-semibold text-slate-900">Daftar Peserta</h2>
                </div>
                <span className="text-xs text-slate-500">
                  Klik nama di bawah untuk mengganti atau hapus peserta
                </span>
              </div>

              <div className="flex flex-wrap gap-2 mb-3">
                {bill.participants.map((p) => (
                  <div
                    key={p.id}
                    className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-50 pl-2.5 pr-1 py-1"
                  >
                    <input
                      type="text"
                      value={p.name}
                      onChange={(e) =>
                        setBill((prev) => ({
                          ...prev,
                          participants: prev.participants.map((x) =>
                            x.id === p.id ? { ...x, name: e.target.value } : x
                          ),
                        }))
                      }
                      aria-label="Nama peserta"
                      className="w-24 bg-transparent text-xs font-medium text-slate-800 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => removeParticipant(p.id)}
                      disabled={bill.participants.length <= 1}
                      aria-label={`Hapus peserta ${p.name}`}
                      className="ml-1 rounded p-1 text-slate-400 hover:text-red-600 disabled:opacity-30"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>

              <form onSubmit={addParticipant} className="flex gap-2">
                <input
                  type="text"
                  value={newPersonName}
                  onChange={(e) => setNewPersonName(e.target.value)}
                  placeholder="Tambah nama teman..."
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 whitespace-nowrap shrink-0 transition-colors"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  <span>Tambah Orang</span>
                </button>
              </form>
            </div>
          </section>

          {/* Split Mode Switcher: Rincian Menu vs Bagi Rata Sederhana */}
          <section className="card-elevated p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Metode Pembagian Tagihan</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih Rincian Menu untuk pesan beda-beda, atau Bagi Rata untuk langsung membagi 1 total tagihan.
                </p>
              </div>
              <div className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setBill((p) => ({ ...p, splitMode: 'detailed' }))}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    splitMode === 'detailed'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Rincian Menu
                </button>
                <button
                  type="button"
                  onClick={() => setBill((p) => ({ ...p, splitMode: 'equal' }))}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                    splitMode === 'equal'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Bagi Rata Sederhana
                </button>
              </div>
            </div>
          </section>

          {/* Menu Items OR Equal Split Input */}
          {splitMode === 'equal' ? (
            <section className="card-elevated p-6 space-y-4">
              <div className="flex items-start gap-3 pb-4 border-b border-slate-100">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-50 text-blue-700 mt-0.5">
                  <Wallet className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Total Tagihan (Bagi Rata ke {bill.participants.length} Orang)
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Masukkan total tagihan tanpa perlu input menu satu per satu. Atur pajak/diskon di panel bawah ke 0 jika angka ini sudah nett.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 items-end">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1.5">
                    Total Belanja / Tagihan (Rp)
                  </label>
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-2.5 text-xs font-medium text-slate-400">
                      Rp
                    </span>
                    <input
                      type="number"
                      min={0}
                      step={1000}
                      value={bill.equalTotalAmount || ''}
                      onChange={(e) =>
                        setBill((p) => ({
                          ...p,
                          equalTotalAmount: Math.max(0, Number(e.target.value) || 0),
                        }))
                      }
                      placeholder="Contoh: 320000"
                      className="w-full rounded-lg border border-slate-200 pl-9 pr-3 py-2.5 text-right font-mono text-base font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 px-4 py-2.5">
                  <p className="text-xs text-slate-500">Estimasi Bagian Dasar Per Orang</p>
                  <p className="mt-0.5 font-mono text-lg font-bold text-blue-700 tabular-nums">
                    {formatRupiah(
                      bill.participants.length > 0
                        ? (bill.equalTotalAmount || 0) / bill.participants.length
                        : 0
                    )}
                  </p>
                </div>
              </div>
            </section>
          ) : (
            <section className="card-elevated p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                <div className="flex items-start gap-3">
                  <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-700 mt-0.5">
                    <Utensils className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">Daftar Pesanan</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Pilih siapa saja yang ikut patungan di tiap menu (menu sharing dibagi otomatis).
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowReceiptOcr(true);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100 whitespace-nowrap shrink-0 transition-colors"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    <span>Scan Foto Struk</span>
                  </button>
                  <button
                    type="button"
                    onClick={addItem}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0 transition-colors shadow-xs"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Tambah Menu</span>
                  </button>
                </div>
            </div>

            {bill.items.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm text-slate-500 mb-3">Belum ada pesanan yang dimasukkan.</p>
                <button
                  type="button"
                  onClick={addItem}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah Pesanan Pertama</span>
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {bill.items.map((item) => {
                  const lineTotal = Math.max(0, item.unitPrice) * Math.max(0, item.qty);
                  const allSelected =
                    bill.participants.length > 0 &&
                    bill.participants.every((p) => item.assignedTo.includes(p.id));
                  const hasNoAssignee = item.assignedTo.length === 0 && lineTotal > 0;

                  return (
                    <div key={item.id} className="py-4 space-y-3">
                      <div className="grid grid-cols-12 gap-2.5 items-center">
                        <div className="col-span-12 sm:col-span-5">
                          <input
                            type="text"
                            value={item.name}
                            onChange={(e) => updateItem(item.id, { name: e.target.value })}
                            placeholder="Nama makanan / minuman"
                            className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                        <div className="col-span-5 sm:col-span-3">
                          <div className="relative">
                            <span className="pointer-events-none absolute left-2.5 top-2 text-xs text-slate-400">
                              Rp
                            </span>
                            <input
                              type="number"
                              min={0}
                              step={500}
                              value={item.unitPrice || ''}
                              onChange={(e) =>
                                updateItem(item.id, {
                                  unitPrice: Math.max(0, Number(e.target.value) || 0),
                                })
                              }
                              placeholder="0"
                              className="w-full rounded-lg border border-slate-200 pl-8 pr-2.5 py-2 text-right font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                            />
                          </div>
                        </div>
                        <div className="col-span-3 sm:col-span-2">
                          <input
                            type="number"
                            min={1}
                            value={item.qty}
                            onChange={(e) =>
                              updateItem(item.id, {
                                qty: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            aria-label="Jumlah"
                            className="w-full rounded-lg border border-slate-200 px-2.5 py-2 text-right font-mono text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                          />
                        </div>
                        <div className="col-span-4 sm:col-span-2 flex items-center justify-end gap-2">
                          <span className="font-mono text-xs font-semibold text-slate-800 tabular-nums">
                            {formatPlainNumber(lineTotal)}
                          </span>
                          <button
                            type="button"
                            onClick={() => removeItem(item.id)}
                            aria-label="Hapus item"
                            className="p-1.5 text-slate-400 hover:text-red-600 transition-colors"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Assignees Selector (Interactive Buttons) */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-xs text-slate-500 mr-1">Dibagi ke:</span>
                        <button
                          type="button"
                          onClick={() => assignAllToItem(item.id)}
                          className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                            allSelected
                              ? 'bg-slate-900 text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          Semua
                        </button>
                        {bill.participants.map((p) => {
                          const selected = item.assignedTo.includes(p.id);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => toggleItemAssignee(item.id, p.id)}
                              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                                selected
                                  ? 'bg-blue-700 text-white'
                                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                              }`}
                            >
                              {p.name || 'Tanpa Nama'}
                            </button>
                          );
                        })}
                        {hasNoAssignee && (
                          <span className="text-xs font-medium text-amber-700 ml-1">
                            Pilih minimal 1 orang
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {calculation.unassignedSubtotal > 0 && (
              <p className="mt-3 text-xs font-medium text-amber-700">
                Catatan: Ada menu senilai {formatRupiah(calculation.unassignedSubtotal)} yang belum
                dipilih pesertanya.
              </p>
            )}
          </section>
          )}

          {/* Tax, Service, Delivery, Discount, Rounding */}
          <section className="card-elevated p-6">
            <h2 className="text-sm font-semibold text-slate-900 pb-4 border-b border-slate-100">
              Pajak, Biaya Tambahan & Diskon
            </h2>
            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Pajak / PB1 (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={bill.taxPercent}
                  onChange={(e) =>
                    setBill((p) => ({ ...p, taxPercent: Math.max(0, Number(e.target.value) || 0) }))
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-right font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Service Charge (%)
                </label>
                <input
                  type="number"
                  min={0}
                  max={50}
                  step={0.5}
                  value={bill.servicePercent}
                  onChange={(e) =>
                    setBill((p) => ({
                      ...p,
                      servicePercent: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-right font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Pembulatan Per Orang
                </label>
                <select
                  value={bill.rounding}
                  onChange={(e) =>
                    setBill((p) => ({ ...p, rounding: Number(e.target.value) as RoundingMode }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value={0}>Tanpa pembulatan</option>
                  <option value={100}>Ke atas Rp100</option>
                  <option value={500}>Ke atas Rp500</option>
                  <option value={1000}>Ke atas Rp1.000</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Ongkir / Biaya Kirim (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step={1000}
                  value={bill.deliveryFee || ''}
                  onChange={(e) =>
                    setBill((p) => ({
                      ...p,
                      deliveryFee: Math.max(0, Number(e.target.value) || 0),
                    }))
                  }
                  placeholder="0"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-right font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Cara Bagi Ongkir
                </label>
                <select
                  value={bill.deliverySplitMode}
                  onChange={(e) =>
                    setBill((p) => ({
                      ...p,
                      deliverySplitMode: e.target.value as DeliverySplitMode,
                    }))
                  }
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                >
                  <option value="equal">Bagi rata semua orang</option>
                  <option value="proportional">Proporsional pesanan</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1.5">
                  Diskon / Voucher
                </label>
                <div className="flex gap-1.5">
                  <select
                    value={bill.discountMode}
                    onChange={(e) =>
                      setBill((p) => ({ ...p, discountMode: e.target.value as DiscountMode }))
                    }
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="fixed">Rp</option>
                    <option value="percent">%</option>
                  </select>
                  <input
                    type="number"
                    min={0}
                    step={bill.discountMode === 'percent' ? 1 : 1000}
                    value={bill.discountValue || ''}
                    onChange={(e) =>
                      setBill((p) => ({
                        ...p,
                        discountValue: Math.max(0, Number(e.target.value) || 0),
                      }))
                    }
                    placeholder="0"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-right font-mono text-sm tabular-nums focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Right: Calculation Table + WhatsApp Ready Copy */}
        <div className="space-y-6 xl:col-span-5 xl:sticky xl:top-20">
          {/* Per-person Breakdown Table */}
          <section className="card-elevated overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Tagihan Per Orang</h2>
              <span className="text-xs text-slate-500">Centang bila sudah transfer</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 bg-slate-50/60 text-xs font-medium text-slate-500">
                    <th className="py-2.5 pl-6 pr-2">Peserta</th>
                    <th className="py-2.5 px-2 text-right">Menu</th>
                    <th className="py-2.5 px-2 text-right">Adj.</th>
                    <th className="py-2.5 pl-2 pr-6 text-right">Total Bayar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {calculation.people.map((person) => {
                    const adj =
                      person.taxShare +
                      person.serviceShare +
                      person.deliveryShare -
                      person.discountShare;
                    return (
                      <tr key={person.participantId} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3.5 pl-6 pr-2">
                          <label className="inline-flex items-center gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={person.paid}
                              onChange={() => togglePaid(person.participantId)}
                              className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                            />
                            <div className="space-y-1">
                              <p
                                className={`font-semibold leading-tight ${
                                  person.paid ? 'text-slate-400 line-through' : 'text-slate-900'
                                }`}
                              >
                                {person.name}
                              </p>
                              <span
                                className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-medium ${
                                  person.paid
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-amber-50 text-amber-800'
                                }`}
                              >
                                {person.paid ? (
                                  <CheckCircle2 className="h-3 w-3" />
                                ) : (
                                  <Clock className="h-3 w-3" />
                                )}
                                <span>{person.paid ? 'Lunas' : 'Menunggu'}</span>
                              </span>
                            </div>
                          </label>
                        </td>
                        <td className="py-3.5 px-2 text-right font-mono text-xs text-slate-600 tabular-nums">
                          {formatPlainNumber(person.itemsSubtotal)}
                        </td>
                        <td className="py-3.5 px-2 text-right font-mono text-xs text-slate-600 tabular-nums">
                          {adj >= 0 ? `+${formatPlainNumber(adj)}` : formatPlainNumber(adj)}
                        </td>
                        <td className="py-3.5 pl-2 pr-6 text-right font-mono text-sm font-bold text-slate-900 tabular-nums">
                          {formatRupiah(person.finalTotal)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="border-t border-slate-100 bg-slate-50/60 px-6 py-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal Menu</span>
                <span className="font-mono tabular-nums">
                  {formatRupiah(calculation.totalItemsSubtotal)}
                </span>
              </div>
              {calculation.totalService > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Service ({bill.servicePercent}%)</span>
                  <span className="font-mono tabular-nums">
                    {formatRupiah(calculation.totalService)}
                  </span>
                </div>
              )}
              {calculation.totalTax > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Pajak / PB1 ({bill.taxPercent}%)</span>
                  <span className="font-mono tabular-nums">
                    {formatRupiah(calculation.totalTax)}
                  </span>
                </div>
              )}
              {calculation.totalDelivery > 0 && (
                <div className="flex justify-between text-slate-600">
                  <span>Ongkir</span>
                  <span className="font-mono tabular-nums">
                    {formatRupiah(calculation.totalDelivery)}
                  </span>
                </div>
              )}
              {calculation.totalDiscount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Diskon</span>
                  <span className="font-mono tabular-nums">
                    -{formatRupiah(calculation.totalDiscount)}
                  </span>
                </div>
              )}
              <div className="flex justify-between pt-2 border-t border-slate-200 text-sm font-semibold text-slate-900">
                <span>Total Akhir</span>
                <span className="font-mono tabular-nums">
                  {formatRupiah(calculation.grandTotalRounded)}
                </span>
              </div>
            </div>
          </section>

          {/* WhatsApp Preview & PNG Receipt Export */}
          <section className="card-elevated p-6 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Ringkasan Siap Kirim</h2>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={handleDownloadPngReceipt}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap transition-colors"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh Gambar (PNG)</span>
                </button>
                <button
                  type="button"
                  onClick={handleCopyWhatsApp}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap transition-colors"
                >
                  {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{copied ? 'Berhasil Disalin' : 'Salin Teks'}</span>
                </button>
              </div>
            </div>
            <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-800 bg-slate-900 p-4 font-mono text-xs leading-relaxed text-slate-100">
              {whatsappSummary}
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
};
