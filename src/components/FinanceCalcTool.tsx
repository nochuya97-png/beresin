import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calculator,
  Check,
  Copy,
  Percent,
  PiggyBank,
  Scale,
  Tag,
  Wallet,
} from 'lucide-react';

interface FinanceCalcToolProps {
  onRegisterPrimaryAction: (action: { label: string; onClick: () => void } | null) => void;
}

type FinanceSubTab = 'promo' | 'gaji';
type UnitType = 'g' | 'kg' | 'ml' | 'l' | 'pcs';
type PtkpStatus = 'TK/0' | 'TK/1' | 'K/0' | 'K/1' | 'K/2' | 'K/3';

interface CompareProduct {
  name: string;
  price: number;
  sizePerPack: number;
  packCount: number;
  unit: UnitType;
}

const PTKP_ANNUAL: Record<PtkpStatus, number> = {
  'TK/0': 54_000_000,
  'TK/1': 58_500_000,
  'K/0': 58_500_000,
  'K/1': 63_000_000,
  'K/2': 67_500_000,
  'K/3': 72_000_000,
};

function formatRp(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(Math.round(amount));
}

function normalizeUnit(
  value: number,
  unit: UnitType
): { baseQty: number; category: 'weight' | 'volume' | 'count'; displayUnit: string; perLabel: string } {
  if (unit === 'kg') {
    return { baseQty: value * 1000, category: 'weight', displayUnit: 'g', perLabel: 'per 100 g' };
  }
  if (unit === 'g') {
    return { baseQty: value, category: 'weight', displayUnit: 'g', perLabel: 'per 100 g' };
  }
  if (unit === 'l') {
    return { baseQty: value * 1000, category: 'volume', displayUnit: 'ml', perLabel: 'per 100 ml' };
  }
  if (unit === 'ml') {
    return { baseQty: value, category: 'volume', displayUnit: 'ml', perLabel: 'per 100 ml' };
  }
  return { baseQty: value, category: 'count', displayUnit: 'pcs', perLabel: 'per 1 pcs' };
}

function calcProgressiveTax(pkp: number): number {
  if (pkp <= 0) return 0;
  let remaining = pkp;
  let tax = 0;

  const brackets: [number, number][] = [
    [60_000_000, 0.05],
    [190_000_000, 0.15],
    [250_000_000, 0.25],
    [4_500_000_000, 0.3],
    [Infinity, 0.35],
  ];

  for (const [limit, rate] of brackets) {
    if (remaining <= 0) break;
    const chunk = Math.min(remaining, limit);
    tax += chunk * rate;
    remaining -= chunk;
  }
  return tax;
}

export const FinanceCalcTool: React.FC<FinanceCalcToolProps> = ({
  onRegisterPrimaryAction,
}) => {
  const [subTab, setSubTab] = useState<FinanceSubTab>('promo');

  // --- Sub-tab 1A: Pembanding 2 Produk ---
  const [prodA, setProdA] = useState<CompareProduct>({
    name: 'Kemasan Reguler',
    price: 24500,
    sizePerPack: 500,
    packCount: 1,
    unit: 'ml',
  });
  const [prodB, setProdB] = useState<CompareProduct>({
    name: 'Kemasan Refill',
    price: 38900,
    sizePerPack: 900,
    packCount: 1,
    unit: 'ml',
  });

  // --- Sub-tab 1B: Promo Bertingkat & Cashback ---
  const [promoPrice, setPromoPrice] = useState<number>(150000);
  const [promoQty, setPromoQty] = useState<number>(1);
  const [disc1Pct, setDisc1Pct] = useState<number>(50);
  const [disc1Cap, setDisc1Cap] = useState<number>(20000);
  const [disc2Pct, setDisc2Pct] = useState<number>(10);
  const [disc2Cap, setDisc2Cap] = useState<number>(15000);
  const [voucherRp, setVoucherRp] = useState<number>(5000);
  const [shippingRp, setShippingRp] = useState<number>(0);
  const [cashbackPct, setCashbackPct] = useState<number>(10);
  const [cashbackCap, setCashbackCap] = useState<number>(15000);
  const [promoCopied, setPromoCopied] = useState(false);

  // --- Sub-tab 2: Simulasi Gaji & Anggaran ---
  const [baseSalary, setBaseSalary] = useState<number>(8500000);
  const [allowance, setAllowance] = useState<number>(1000000);
  const [ptkpStatus, setPtkpStatus] = useState<PtkpStatus>('TK/0');
  const [useBpjsKes, setUseBpjsKes] = useState<boolean>(true);
  const [useBpjsTk, setUseBpjsTk] = useState<boolean>(true);
  const [usePph21, setUsePph21] = useState<boolean>(true);

  const [pctNeeds, setPctNeeds] = useState<number>(50);
  const [pctDebt, setPctDebt] = useState<number>(10);
  const [pctSavings, setPctSavings] = useState<number>(20);
  const [pctLifestyle, setPctLifestyle] = useState<number>(20);
  const [budgetCopied, setBudgetCopied] = useState(false);

  // Comparison calculation
  const compareResult = useMemo(() => {
    const normA = normalizeUnit(prodA.sizePerPack * Math.max(1, prodA.packCount), prodA.unit);
    const normB = normalizeUnit(prodB.sizePerPack * Math.max(1, prodB.packCount), prodB.unit);

    const sameCategory = normA.category === normB.category;
    const multiplierA = normA.category === 'count' ? 1 : 100;
    const multiplierB = normB.category === 'count' ? 1 : 100;

    const rateA = normA.baseQty > 0 ? (prodA.price / normA.baseQty) * multiplierA : 0;
    const rateB = normB.baseQty > 0 ? (prodB.price / normB.baseQty) * multiplierB : 0;

    let winner: 'A' | 'B' | 'tie' | 'mismatch' = 'tie';
    let savingsPct = 0;

    if (!sameCategory) {
      winner = 'mismatch';
    } else if (rateA > 0 && rateB > 0) {
      if (Math.abs(rateA - rateB) < 0.01) {
        winner = 'tie';
      } else if (rateA < rateB) {
        winner = 'A';
        savingsPct = ((rateB - rateA) / rateB) * 100;
      } else {
        winner = 'B';
        savingsPct = ((rateA - rateB) / rateA) * 100;
      }
    }

    return { normA, normB, sameCategory, rateA, rateB, winner, savingsPct };
  }, [prodA, prodB]);

  // Stacked Promo calculation
  const promoResult = useMemo(() => {
    const gross = Math.max(0, promoPrice) * Math.max(1, promoQty);
    const rawD1 = gross * (Math.max(0, Math.min(100, disc1Pct)) / 100);
    const d1 = disc1Cap > 0 ? Math.min(rawD1, disc1Cap) : rawD1;

    const afterD1 = Math.max(0, gross - d1);
    const rawD2 = afterD1 * (Math.max(0, Math.min(100, disc2Pct)) / 100);
    const d2 = disc2Cap > 0 ? Math.min(rawD2, disc2Cap) : rawD2;

    const afterD2 = Math.max(0, afterD1 - d2);
    const voucherApplied = Math.min(afterD2, Math.max(0, voucherRp));
    const afterVoucher = Math.max(0, afterD2 - voucherApplied);

    const payAtCheckout = afterVoucher + Math.max(0, shippingRp);
    const rawCb = afterVoucher * (Math.max(0, Math.min(100, cashbackPct)) / 100);
    const cashbackEarned = cashbackCap > 0 ? Math.min(rawCb, cashbackCap) : rawCb;
    const effectiveNet = Math.max(0, payAtCheckout - cashbackEarned);

    const totalDiscount = d1 + d2 + voucherApplied;
    const effectiveSavePct =
      gross + Math.max(0, shippingRp) > 0
        ? ((gross + Math.max(0, shippingRp) - effectiveNet) / (gross + Math.max(0, shippingRp))) *
          100
        : 0;

    return {
      gross,
      d1,
      d2,
      voucherApplied,
      payAtCheckout,
      cashbackEarned,
      effectiveNet,
      totalDiscount,
      effectiveSavePct,
    };
  }, [
    promoPrice,
    promoQty,
    disc1Pct,
    disc1Cap,
    disc2Pct,
    disc2Cap,
    voucherRp,
    shippingRp,
    cashbackPct,
    cashbackCap,
  ]);

  // Salary & Budget calculation
  const salaryResult = useMemo(() => {
    const grossMonthly = Math.max(0, baseSalary) + Math.max(0, allowance);
    const bpjsKes = useBpjsKes ? Math.min(grossMonthly, 12_000_000) * 0.01 : 0;
    const bpjsJht = useBpjsTk ? grossMonthly * 0.02 : 0;
    const bpjsJp = useBpjsTk ? Math.min(grossMonthly, 10_042_300) * 0.01 : 0;
    const bpjsTkTotal = bpjsJht + bpjsJp;

    let pph21Monthly = 0;
    if (usePph21 && grossMonthly > 0) {
      const biayaJabatanMonthly = Math.min(grossMonthly * 0.05, 500_000);
      const netAnnual = Math.max(
        0,
        (grossMonthly - biayaJabatanMonthly - bpjsTkTotal) * 12
      );
      const ptkp = PTKP_ANNUAL[ptkpStatus];
      const pkp = Math.max(0, Math.floor((netAnnual - ptkp) / 1000) * 1000);
      pph21Monthly = calcProgressiveTax(pkp) / 12;
    }

    const totalDeductions = bpjsKes + bpjsTkTotal + pph21Monthly;
    const thp = Math.max(0, grossMonthly - totalDeductions);
    const thpRatio = grossMonthly > 0 ? (thp / grossMonthly) * 100 : 0;

    return {
      grossMonthly,
      bpjsKes,
      bpjsTkTotal,
      pph21Monthly,
      totalDeductions,
      thp,
      thpRatio,
    };
  }, [baseSalary, allowance, ptkpStatus, useBpjsKes, useBpjsTk, usePph21]);

  const totalBudgetPct = pctNeeds + pctDebt + pctSavings + pctLifestyle;

  const handleCopyPromoSummary = async () => {
    const text = [
      'Ringkasan Hitung Promo (Beresin):',
      `• Harga Awal: ${formatRp(promoResult.gross)}`,
      `• Total Diskon & Voucher: -${formatRp(promoResult.totalDiscount)}`,
      `• Ongkir/Layanan: +${formatRp(shippingRp)}`,
      `• Bayar di Kasir: ${formatRp(promoResult.payAtCheckout)}`,
      `• Estimasi Cashback: ${formatRp(promoResult.cashbackEarned)}`,
      `• Harga Bersih Efektif: ${formatRp(promoResult.effectiveNet)} (Hemat ${promoResult.effectiveSavePct.toFixed(1)}%)`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setPromoCopied(true);
      window.setTimeout(() => setPromoCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  const handleCopyBudgetSummary = async () => {
    const thp = salaryResult.thp;
    const text = [
      'Simulasi Gaji & Anggaran Bulanan (Beresin):',
      `• Gaji Kotor: ${formatRp(salaryResult.grossMonthly)}`,
      `• Total Potongan (BPJS & Pajak): -${formatRp(salaryResult.totalDeductions)}`,
      `• Estimasi Take-Home Pay: ${formatRp(thp)}`,
      '',
      'Pembagian Pos Anggaran:',
      `• Kebutuhan Pokok (${pctNeeds}%): ${formatRp((thp * pctNeeds) / 100)}`,
      `• Cicilan / Kewajiban (${pctDebt}%): ${formatRp((thp * pctDebt) / 100)}`,
      `• Tabungan & Darurat (${pctSavings}%): ${formatRp((thp * pctSavings) / 100)}`,
      `• Gaya Hidup & Hiburan (${pctLifestyle}%): ${formatRp((thp * pctLifestyle) / 100)}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setBudgetCopied(true);
      window.setTimeout(() => setBudgetCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    if (subTab === 'promo') {
      onRegisterPrimaryAction({
        label: promoCopied ? 'Hitungan Tersalin' : 'Salin Hitungan Promo',
        onClick: handleCopyPromoSummary,
      });
    } else {
      onRegisterPrimaryAction({
        label: budgetCopied ? 'Anggaran Tersalin' : 'Salin Rincian Anggaran',
        onClick: handleCopyBudgetSummary,
      });
    }
    return () => onRegisterPrimaryAction(null);
  });

  const applyBudgetPreset = (needs: number, debt: number, savings: number, lifestyle: number) => {
    setPctNeeds(needs);
    setPctDebt(debt);
    setPctSavings(savings);
    setPctLifestyle(lifestyle);
  };

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="hero-dark-banner px-6 py-6 sm:px-8 sm:py-7 text-white">
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-500/20 border border-blue-400/30 px-2.5 py-1 text-xs font-medium text-blue-200 mb-3">
              <Calculator className="h-3.5 w-3.5" />
              Belanja Cerdas & Keuangan Harian
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Kalkulator Belanja & Finansial Harian
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Bandingkan harga satuan antar kemasan, hitung promo diskon bertingkat + cashback dengan batas maksimal, serta simulasi gaji bersih dan pos anggaran.
            </p>
          </div>

          <div className="inline-flex rounded-xl bg-slate-900/90 p-1.5 border border-slate-700/80 self-start">
            <button
              type="button"
              onClick={() => setSubTab('promo')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                subTab === 'promo'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Tag className="h-4 w-4" />
              Promo & Harga Satuan
            </button>
            <button
              type="button"
              onClick={() => setSubTab('gaji')}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                subTab === 'gaji'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Wallet className="h-4 w-4" />
              Gaji & Anggaran
            </button>
          </div>
        </div>
      </div>

      {subTab === 'promo' ? (
        <div className="space-y-6">
          {/* Section 1: Bandingkan 2 Produk */}
          <div className="card-elevated p-5 sm:p-6 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Scale className="h-5 w-5 text-blue-700" />
                  Pembanding Harga Satuan (2 Produk)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Cek mana yang lebih murah per 100 gram, per 100 ml, atau per pcs meskipun beda ukuran kemasan.
                </p>
              </div>

              {compareResult.winner === 'A' || compareResult.winner === 'B' ? (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 border border-emerald-200 px-3 py-1.5 text-xs font-semibold text-emerald-700 self-start sm:self-auto">
                  <Award className="h-4 w-4" />
                  Produk {compareResult.winner} Lebih Hemat {compareResult.savingsPct.toFixed(1)}%
                </span>
              ) : compareResult.winner === 'mismatch' ? (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 border border-amber-200 px-3 py-1.5 text-xs font-semibold text-amber-800 self-start sm:self-auto">
                  Satuan berbeda kategori (berat vs volume)
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 self-start sm:self-auto">
                  Harga satuan seimbang
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {(
                [
                  {
                    key: 'A' as const,
                    data: prodA,
                    setter: setProdA,
                    rate: compareResult.rateA,
                    norm: compareResult.normA,
                    isWinner: compareResult.winner === 'A',
                  },
                  {
                    key: 'B' as const,
                    data: prodB,
                    setter: setProdB,
                    rate: compareResult.rateB,
                    norm: compareResult.normB,
                    isWinner: compareResult.winner === 'B',
                  },
                ] as const
              ).map(({ key, data, setter, rate, norm, isWinner }) => (
                <div
                  key={key}
                  className={`rounded-2xl border p-4 sm:p-5 space-y-4 transition-all ${
                    isWinner
                      ? 'border-emerald-300 bg-emerald-50/40'
                      : 'border-slate-200 bg-slate-50/60'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-lg text-xs font-bold ${
                          isWinner ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-white'
                        }`}
                      >
                        {key}
                      </span>
                      <input
                        type="text"
                        value={data.name}
                        onChange={(e) => setter({ ...data, name: e.target.value })}
                        placeholder={`Nama Produk ${key}`}
                        className="bg-transparent font-display text-sm font-bold text-slate-900 focus:outline-none border-b border-transparent focus:border-blue-500"
                      />
                    </div>
                    {isWinner && (
                      <span className="rounded-md bg-emerald-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                        Paling Hemat
                      </span>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Harga Total (Rp)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={data.price || ''}
                        onChange={(e) => setter({ ...data, price: Number(e.target.value) || 0 })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Isi per Kemasan
                      </label>
                      <input
                        type="number"
                        min={0}
                        step="any"
                        value={data.sizePerPack || ''}
                        onChange={(e) =>
                          setter({ ...data, sizePerPack: Number(e.target.value) || 0 })
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Satuan
                      </label>
                      <select
                        value={data.unit}
                        onChange={(e) => setter({ ...data, unit: e.target.value as UnitType })}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                      >
                        <option value="g">Gram (g)</option>
                        <option value="kg">Kilogram (kg)</option>
                        <option value="ml">Mililiter (ml)</option>
                        <option value="l">Liter (L)</option>
                        <option value="pcs">Pcs / Buah</option>
                      </select>
                    </div>

                    <div className="col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                        Jumlah Kemasan / Paket (misal paket isi 2)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={data.packCount}
                        onChange={(e) =>
                          setter({ ...data, packCount: Math.max(1, Number(e.target.value) || 1) })
                        }
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="rounded-xl bg-white border border-slate-200/80 px-4 py-3 flex items-center justify-between">
                    <div>
                      <p className="text-[11px] text-slate-500">
                        Total isi: {norm.baseQty.toLocaleString('id-ID')} {norm.displayUnit}
                      </p>
                      <p className="text-xs font-semibold text-slate-700">
                        Harga {norm.perLabel}
                      </p>
                    </div>
                    <p
                      className={`font-display text-lg font-bold tabular-nums ${
                        isWinner ? 'text-emerald-700' : 'text-slate-900'
                      }`}
                    >
                      {formatRp(rate)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Section 2: Kalkulator Diskon Bertingkat + Cashback */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-7 card-elevated p-5 sm:p-6 space-y-5">
              <div>
                <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                  <Percent className="h-5 w-5 text-blue-700" />
                  Hitung Diskon Bertingkat & Cashback
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Contoh promo marketplace: Diskon 50% maks. Rp20.000 + Diskon toko 10% + Cashback.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Harga Barang (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={promoPrice || ''}
                    onChange={(e) => setPromoPrice(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Jumlah</label>
                  <input
                    type="number"
                    min={1}
                    value={promoQty}
                    onChange={(e) => setPromoQty(Math.max(1, Number(e.target.value) || 1))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                  <p className="text-xs font-bold text-slate-800">Diskon 1 (Utama)</p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Persen (%)</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={disc1Pct || ''}
                        onChange={(e) => setDisc1Pct(Number(e.target.value) || 0)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Maks. Rp (0=bebas)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={disc1Cap || ''}
                        onChange={(e) => setDisc1Cap(Number(e.target.value) || 0)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5">
                  <p className="text-xs font-bold text-slate-800">Diskon 2 (Tambahan)</p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">Persen (%)</label>
                      <input
                        type="number"
                        min={0}
                        max={100}
                        value={disc2Pct || ''}
                        onChange={(e) => setDisc2Pct(Number(e.target.value) || 0)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-500 mb-1">
                        Maks. Rp (0=bebas)
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={disc2Cap || ''}
                        onChange={(e) => setDisc2Cap(Number(e.target.value) || 0)}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Voucher Potong Langsung (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={voucherRp || ''}
                    onChange={(e) => setVoucherRp(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ongkir / Biaya Layanan (Rp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={shippingRp || ''}
                    onChange={(e) => setShippingRp(Number(e.target.value) || 0)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div className="rounded-xl border border-blue-200/80 bg-blue-50/40 p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-blue-900">Estimasi Cashback (Koin / Saldo)</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">Cashback (%)</label>
                    <input
                      type="number"
                      min={0}
                      max={100}
                      value={cashbackPct || ''}
                      onChange={(e) => setCashbackPct(Number(e.target.value) || 0)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] text-slate-600 mb-1">
                      Maks. Cashback (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={cashbackCap || ''}
                      onChange={(e) => setCashbackCap(Number(e.target.value) || 0)}
                      className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm tabular-nums"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Right Promo Summary */}
            <div className="lg:col-span-5 card-elevated p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-bold text-slate-900">
                  Hasil Harga Akhir
                </h3>
                <span className="rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-semibold text-emerald-700 tabular-nums">
                  Hemat {promoResult.effectiveSavePct.toFixed(1)}%
                </span>
              </div>

              <div className="rounded-2xl bg-[#0B1120] text-white p-5 space-y-1">
                <p className="text-xs text-slate-400">Nominal Dibayar di Kasir</p>
                <p className="font-display text-3xl font-bold tracking-tight tabular-nums">
                  {formatRp(promoResult.payAtCheckout)}
                </p>
                {promoResult.cashbackEarned > 0 && (
                  <p className="pt-1 text-xs text-emerald-300 tabular-nums">
                    Harga bersih efektif setelah cashback:{' '}
                    <span className="font-bold text-white">
                      {formatRp(promoResult.effectiveNet)}
                    </span>
                  </p>
                )}
              </div>

              <div className="space-y-2.5 text-xs">
                <div className="flex justify-between text-slate-600">
                  <span>Harga Awal ({promoQty}x)</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatRp(promoResult.gross)}
                  </span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Potongan Diskon 1 ({disc1Pct}%)</span>
                  <span className="font-semibold tabular-nums">-{formatRp(promoResult.d1)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Potongan Diskon 2 ({disc2Pct}%)</span>
                  <span className="font-semibold tabular-nums">-{formatRp(promoResult.d2)}</span>
                </div>
                <div className="flex justify-between text-emerald-700">
                  <span>Voucher Potong Langsung</span>
                  <span className="font-semibold tabular-nums">
                    -{formatRp(promoResult.voucherApplied)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Ongkir / Biaya Layanan</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    +{formatRp(shippingRp)}
                  </span>
                </div>
                <div className="border-t border-slate-100 pt-2.5 flex justify-between text-blue-700 font-semibold">
                  <span>Estimasi Cashback Diterima</span>
                  <span className="tabular-nums">{formatRp(promoResult.cashbackEarned)}</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleCopyPromoSummary}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                {promoCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {promoCopied ? 'Tersalin!' : 'Salin Rincian Promo'}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Salary Inputs & KPI Cards */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div className="lg:col-span-5 card-elevated p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                <Wallet className="h-5 w-5 text-blue-700" />
                Komponen Gaji Bulanan
              </h2>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Gaji Pokok (Rp / bulan)
                </label>
                <input
                  type="number"
                  min={0}
                  step={100000}
                  value={baseSalary || ''}
                  onChange={(e) => setBaseSalary(Number(e.target.value) || 0)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tunjangan Tetap (Makan / Transport)
                </label>
                <input
                  type="number"
                  min={0}
                  step={50000}
                  value={allowance || ''}
                  onChange={(e) => setAllowance(Number(e.target.value) || 0)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Status PTKP (Pajak)
                </label>
                <select
                  value={ptkpStatus}
                  onChange={(e) => setPtkpStatus(e.target.value as PtkpStatus)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                >
                  <option value="TK/0">TK/0 — Lajang, tanpa tanggungan</option>
                  <option value="TK/1">TK/1 — Lajang, 1 tanggungan</option>
                  <option value="K/0">K/0 — Menikah, tanpa anak</option>
                  <option value="K/1">K/1 — Menikah, 1 tanggungan</option>
                  <option value="K/2">K/2 — Menikah, 2 tanggungan</option>
                  <option value="K/3">K/3 — Menikah, 3 tanggungan</option>
                </select>
              </div>

              <div className="space-y-2 pt-1 border-t border-slate-100">
                <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useBpjsKes}
                    onChange={(e) => setUseBpjsKes(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  BPJS Kesehatan Karyawan (1%, batas upah Rp12 jt)
                </label>
                <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={useBpjsTk}
                    onChange={(e) => setUseBpjsTk(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  BPJS Ketenagakerjaan (JHT 2% + JP 1%)
                </label>
                <label className="flex items-center gap-2.5 text-xs text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={usePph21}
                    onChange={(e) => setUsePph21(e.target.checked)}
                    className="rounded border-slate-300 text-blue-600"
                  />
                  Estimasi PPh 21 Sederhana (PTKP & Pasal 17)
                </label>
              </div>
            </div>

            {/* Right: Take-Home Pay + Budget Allocation */}
            <div className="lg:col-span-7 space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="card-elevated p-4">
                  <p className="text-xs text-slate-500">Gaji Kotor</p>
                  <p className="mt-1 font-display text-lg font-bold text-slate-900 tabular-nums">
                    {formatRp(salaryResult.grossMonthly)}
                  </p>
                </div>
                <div className="card-elevated p-4">
                  <p className="text-xs text-slate-500">Total Potongan</p>
                  <p className="mt-1 font-display text-lg font-bold text-rose-700 tabular-nums">
                    -{formatRp(salaryResult.totalDeductions)}
                  </p>
                </div>
                <div className="rounded-2xl bg-[#0B1120] text-white p-4 shadow-md">
                  <p className="text-xs text-blue-200">Estimasi Take-Home Pay</p>
                  <p className="mt-1 font-display text-xl font-bold text-white tabular-nums">
                    {formatRp(salaryResult.thp)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-400 tabular-nums">
                    {salaryResult.thpRatio.toFixed(1)}% dari gaji kotor
                  </p>
                </div>
              </div>

              {/* Deduction Details */}
              <div className="card-elevated p-5 space-y-2.5 text-xs">
                <p className="font-display text-sm font-bold text-slate-900 mb-1">
                  Rincian Potongan Bulanan
                </p>
                <div className="flex justify-between text-slate-600">
                  <span>BPJS Kesehatan (1%)</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatRp(salaryResult.bpjsKes)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>BPJS Ketenagakerjaan (JHT 2% + JP 1%)</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatRp(salaryResult.bpjsTkTotal)}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600">
                  <span>Estimasi PPh 21 / bulan ({ptkpStatus})</span>
                  <span className="font-semibold text-slate-900 tabular-nums">
                    {formatRp(salaryResult.pph21Monthly)}
                  </span>
                </div>
              </div>

              {/* Monthly Budget Allocator */}
              <div className="card-elevated p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                  <div>
                    <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                      <PiggyBank className="h-5 w-5 text-blue-700" />
                      Pembagian Pos Anggaran Bulanan
                    </h3>
                    <p className="text-xs text-slate-500">
                      Alokasi otomatis berdasarkan Take-Home Pay bersih.
                    </p>
                  </div>
                  <span
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold tabular-nums self-start sm:self-auto ${
                      totalBudgetPct === 100
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                        : 'bg-amber-50 border border-amber-200 text-amber-800'
                    }`}
                  >
                    Total Alokasi: {totalBudgetPct}%
                  </span>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => applyBudgetPreset(50, 10, 20, 20)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    50 / 10 / 20 / 20 (Seimbang)
                  </button>
                  <button
                    type="button"
                    onClick={() => applyBudgetPreset(60, 10, 20, 10)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    60 / 10 / 20 / 10 (Keluarga)
                  </button>
                  <button
                    type="button"
                    onClick={() => applyBudgetPreset(40, 10, 35, 15)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    40 / 10 / 35 / 15 (Agresif Menabung)
                  </button>
                </div>

                <div className="space-y-3.5">
                  {[
                    {
                      label: 'Kebutuhan Pokok (Makan, Kos/Rumah, Listrik)',
                      pct: pctNeeds,
                      setPct: setPctNeeds,
                      color: 'bg-blue-600',
                    },
                    {
                      label: 'Cicilan / Kewajiban Bulanan',
                      pct: pctDebt,
                      setPct: setPctDebt,
                      color: 'bg-amber-500',
                    },
                    {
                      label: 'Tabungan, Dana Darurat & Investasi',
                      pct: pctSavings,
                      setPct: setPctSavings,
                      color: 'bg-emerald-600',
                    },
                    {
                      label: 'Gaya Hidup, Nongkrong & Hiburan',
                      pct: pctLifestyle,
                      setPct: setPctLifestyle,
                      color: 'bg-indigo-500',
                    },
                  ].map((post) => {
                    const rpValue = (salaryResult.thp * post.pct) / 100;
                    return (
                      <div key={post.label} className="rounded-xl border border-slate-100 bg-slate-50/70 p-3.5">
                        <div className="flex items-center justify-between gap-3 mb-2">
                          <span className="text-xs font-semibold text-slate-800">{post.label}</span>
                          <span className="font-display text-sm font-bold text-slate-900 tabular-nums shrink-0">
                            {formatRp(rpValue)}
                          </span>
                        </div>
                        <div className="flex items-center gap-3">
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={post.pct}
                            onChange={(e) => post.setPct(Number(e.target.value))}
                            className="flex-1 accent-blue-700"
                          />
                          <div className="flex items-center gap-1 w-20">
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={post.pct}
                              onChange={(e) =>
                                post.setPct(Math.max(0, Math.min(100, Number(e.target.value) || 0)))
                              }
                              className="w-14 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-semibold text-right tabular-nums"
                            />
                            <span className="text-xs text-slate-500">%</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
