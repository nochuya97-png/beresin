import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  History,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import {
  BillItem,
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

  useEffect(() => {
    saveStorage(STORAGE_CURRENT_KEY, bill);
  }, [bill]);

  useEffect(() => {
    saveStorage(STORAGE_HISTORY_KEY, history);
  }, [history]);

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
        assignedSubtotal > 0
          ? person.itemsSubtotal / assignedSubtotal
          : 1 / participantCount;

      const serviceShare = totalService * ratio;
      const taxShare = totalTax * ratio;
      const deliveryShare =
        bill.deliverySplitMode === 'equal'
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
  }, [bill]);

  const whatsappSummary = useMemo(() => {
    const lines: string[] = [];
    lines.push(`*${bill.title.trim() || 'Rincian Patungan'}*`);
    lines.push(`Tanggal: ${formatDateId(bill.date)}`);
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
    lines.push(`Subtotal Menu: ${formatRupiah(calculation.totalItemsSubtotal)}`);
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

  return (
    <div className="space-y-6">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-slate-900">
            Split Bill & Patungan Pintar
          </h1>
          <p className="mt-0.5 text-sm text-slate-500">
            Hitung pembagian menu sharing, pajak, service, ongkir, dan diskon secara proporsional.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 transition-colors"
          >
            <History className="h-3.5 w-3.5" />
            <span>Riwayat ({history.length})</span>
          </button>
          <button
            type="button"
            onClick={saveToHistory}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 transition-colors"
          >
            {savedNotice ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Save className="h-3.5 w-3.5" />}
            <span>{savedNotice ? 'Tersimpan' : 'Simpan Riwayat'}</span>
          </button>
          <button
            type="button"
            onClick={() => setBill(createSampleBill())}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 transition-colors"
          >
            <span>Muat Contoh</span>
          </button>
          <button
            type="button"
            onClick={() => setBill(createEmptyBill())}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0 transition-colors"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Tagihan Baru</span>
          </button>
        </div>
      </div>

      {/* Saved History Drawer Panel */}
      {showHistory && (
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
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
                  className="flex flex-wrap items-center justify-between gap-4 py-3"
                >
                  <div>
                    <p className="text-sm font-medium text-slate-900">{item.title}</p>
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
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs text-slate-500">Total Tagihan</p>
          <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {formatRupiah(calculation.grandTotalRounded)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {bill.items.length} menu · {bill.participants.length} orang
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs text-slate-500">Sudah Terkumpul</p>
          <p className="mt-1 font-mono text-xl font-semibold text-emerald-700 tabular-nums">
            {formatRupiah(calculation.paidTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {bill.participants.filter((p) => p.paid).length} dari {bill.participants.length} lunas
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs text-slate-500">Sisa Belum Bayar</p>
          <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {formatRupiah(calculation.remainingTotal)}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {bill.participants.filter((p) => !p.paid).length} orang menunggu transfer
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-4">
          <p className="text-xs text-slate-500">Pajak, Servis & Diskon</p>
          <p className="mt-1 font-mono text-xl font-semibold text-slate-900 tabular-nums">
            {formatRupiah(
              calculation.totalTax +
                calculation.totalService +
                calculation.totalDelivery -
                calculation.totalDiscount
            )}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            PB1 {bill.taxPercent}% · Servis {bill.servicePercent}%
          </p>
        </div>
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
        {/* Left: Input & Configuration */}
        <div className="space-y-6 xl:col-span-7">
          {/* Bill Metadata & Participants */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-5">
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

          {/* Menu Items */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-100">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Daftar Pesanan</h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Pilih siapa saja yang ikut patungan di tiap menu (menu sharing dibagi otomatis).
                </p>
              </div>
              <button
                type="button"
                onClick={addItem}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0 transition-colors"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Menu</span>
              </button>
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

          {/* Tax, Service, Delivery, Discount, Rounding */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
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
          <section className="rounded-xl border border-slate-200 bg-white overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900">Tagihan Per Orang</h2>
              <span className="text-xs text-slate-500">Centang bila sudah transfer</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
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
                      <tr key={person.participantId} className="hover:bg-slate-50/70">
                        <td className="py-3 pl-6 pr-2">
                          <label className="inline-flex items-center gap-2.5 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={person.paid}
                              onChange={() => togglePaid(person.participantId)}
                              className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                            />
                            <div>
                              <p
                                className={`font-medium ${
                                  person.paid ? 'text-slate-400 line-through' : 'text-slate-900'
                                }`}
                              >
                                {person.name}
                              </p>
                              <p className="text-xs text-slate-500">
                                {person.paid ? 'Sudah bayar' : 'Belum bayar'}
                              </p>
                            </div>
                          </label>
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-xs text-slate-600 tabular-nums">
                          {formatPlainNumber(person.itemsSubtotal)}
                        </td>
                        <td className="py-3 px-2 text-right font-mono text-xs text-slate-600 tabular-nums">
                          {adj >= 0 ? `+${formatPlainNumber(adj)}` : formatPlainNumber(adj)}
                        </td>
                        <td className="py-3 pl-2 pr-6 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums">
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

          {/* WhatsApp Preview */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900">Ringkasan Siap Kirim WhatsApp</h2>
              <button
                type="button"
                onClick={handleCopyWhatsApp}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0 transition-colors"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Berhasil Disalin' : 'Salin Teks'}</span>
              </button>
            </div>
            <pre className="max-h-72 overflow-y-auto whitespace-pre-wrap rounded-lg border border-slate-200 bg-slate-50 p-4 font-mono text-xs leading-relaxed text-slate-800">
              {whatsappSummary}
            </pre>
          </section>
        </div>
      </div>
    </div>
  );
};
