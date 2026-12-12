import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  Calculator,
  Check,
  Copy,
  CreditCard,
  Landmark,
  Percent,
  PiggyBank,
  Plus,
  Scale,
  Store,
  Tag,
  Trash2,
  Utensils,
  Wallet,
} from 'lucide-react';

interface FinanceCalcToolProps {
  onRegisterPrimaryAction: (action: { label: string; onClick: () => void } | null) => void;
}

type FinanceSubTab = 'promo' | 'gaji' | 'cicilan' | 'hpp';
type UnitType = 'g' | 'kg' | 'ml' | 'l' | 'pcs';
type PtkpStatus = 'TK/0' | 'TK/1' | 'K/0' | 'K/1' | 'K/2' | 'K/3';
type MarketplacePresetId = 'shopee' | 'tokopedia' | 'tiktok' | 'custom';

interface CompareProduct {
  name: string;
  price: number;
  sizePerPack: number;
  packCount: number;
  unit: UnitType;
}

interface OfflineIngredient {
  id: string;
  name: string;
  cost: number;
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

  // --- Sub-tab 3: Simulasi Cicilan / KPR / Paylater ---
  const [loanPrice, setLoanPrice] = useState<number>(350000000);
  const [loanDp, setLoanDp] = useState<number>(70000000);
  const [loanMonths, setLoanMonths] = useState<number>(120);
  const [loanRatePct, setLoanRatePct] = useState<number>(8.5);
  const [loanRateUnit, setLoanRateUnit] = useState<'annual' | 'monthly'>('annual');
  const [loanShowSchedule, setLoanShowSchedule] = useState<boolean>(false);
  const [loanCopied, setLoanCopied] = useState(false);

  // --- Sub-tab 4: Kalkulator HPP & Margin (Marketplace & Offline) ---
  const [hppMode, setHppMode] = useState<'marketplace' | 'offline'>('marketplace');
  const [hppPreset, setHppPreset] = useState<MarketplacePresetId>('shopee');
  const [hppProductCost, setHppProductCost] = useState<number>(45000);
  const [hppPackaging, setHppPackaging] = useState<number>(2500);
  const [hppOpsAds, setHppOpsAds] = useState<number>(3000);
  const [hppAdminPct, setHppAdminPct] = useState<number>(8);
  const [hppPromoPct, setHppPromoPct] = useState<number>(4);
  const [hppAffiliatePct, setHppAffiliatePct] = useState<number>(5);
  const [hppFixedFee, setHppFixedFee] = useState<number>(1250);
  const [hppProfitMode, setHppProfitMode] = useState<'nominal' | 'margin'>('nominal');
  const [hppTargetProfitRp, setHppTargetProfitRp] = useState<number>(20000);
  const [hppTargetMarginPct, setHppTargetMarginPct] = useState<number>(25);
  const [hppRounding, setHppRounding] = useState<'none' | '100' | '500' | '900'>('500');
  const [hppSlashDiscPct, setHppSlashDiscPct] = useState<number>(20);
  const [hppCopied, setHppCopied] = useState(false);

  // --- Sub-tab 4B: HPP Jualan Offline / Kuliner / UMKM ---
  const [offBusinessName, setOffBusinessName] = useState<string>('Nasi Uduk Komplit');
  const [offBatchPortions, setOffBatchPortions] = useState<number>(30);
  const [offIngredients, setOffIngredients] = useState<OfflineIngredient[]>([
    { id: 'ing-1', name: 'Beras 3 kg', cost: 45000 },
    { id: 'ing-2', name: 'Santan, daun salam & bumbu', cost: 22000 },
    { id: 'ing-3', name: 'Ayam goreng / lauk utama (30 ptg)', cost: 165000 },
    { id: 'ing-4', name: 'Orek tempe, bihun, kerupuk & sambal', cost: 68000 },
    { id: 'ing-5', name: 'Gas LPG & minyak goreng per masak', cost: 20000 },
  ]);
  const [offNewIngName, setOffNewIngName] = useState('');
  const [offNewIngCost, setOffNewIngCost] = useState<number>(0);
  const [offPackagingPerPortion, setOffPackagingPerPortion] = useState<number>(1200);
  const [offMonthlyRent, setOffMonthlyRent] = useState<number>(1500000);
  const [offMonthlyStaff, setOffMonthlyStaff] = useState<number>(1800000);
  const [offMonthlyUtilities, setOffMonthlyUtilities] = useState<number>(450000);
  const [offMonthlyOther, setOffMonthlyOther] = useState<number>(250000);
  const [offOpenDaysPerMonth, setOffOpenDaysPerMonth] = useState<number>(26);
  const [offDailyTargetSales, setOffDailyTargetSales] = useState<number>(30);
  const [offProfitMode, setOffProfitMode] = useState<'nominal' | 'margin'>('nominal');
  const [offTargetProfitRp, setOffTargetProfitRp] = useState<number>(5000);
  const [offTargetMarginPct, setOffTargetMarginPct] = useState<number>(30);
  const [offRounding, setOffRounding] = useState<'none' | '500' | '1000'>('500');
  const [offCopied, setOffCopied] = useState(false);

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

  // Loan / KPR / Paylater simulation
  const loanResult = useMemo(() => {
    const principal = Math.max(0, loanPrice - loanDp);
    const months = Math.max(1, Math.round(loanMonths));
    const monthlyRate =
      loanRateUnit === 'annual' ? Math.max(0, loanRatePct) / 100 / 12 : Math.max(0, loanRatePct) / 100;
    const annualRate = monthlyRate * 12;

    // 1. Flat interest
    const flatTotalInterest = principal * monthlyRate * months;
    const flatTotalPay = principal + flatTotalInterest;
    const flatMonthly = flatTotalPay / months;

    // 2. Effective (Annuity) interest
    let effMonthly = principal / months;
    if (monthlyRate > 0) {
      const pow = Math.pow(1 + monthlyRate, months);
      effMonthly = (principal * (monthlyRate * pow)) / (pow - 1);
    }
    const effTotalPay = effMonthly * months;
    const effTotalInterest = Math.max(0, effTotalPay - principal);

    // Amortization rows (first 12 months)
    const schedule: Array<{
      month: number;
      installment: number;
      principalPart: number;
      interestPart: number;
      balance: number;
    }> = [];
    let balance = principal;
    for (let m = 1; m <= Math.min(months, 12); m++) {
      const interestPart = balance * monthlyRate;
      const principalPart = Math.min(balance, effMonthly - interestPart);
      balance = Math.max(0, balance - principalPart);
      schedule.push({
        month: m,
        installment: effMonthly,
        principalPart,
        interestPart,
        balance,
      });
    }

    const thpRef = salaryResult.thp > 0 ? salaryResult.thp : 1;
    const flatRatio = salaryResult.thp > 0 ? (flatMonthly / thpRef) * 100 : 0;
    const effRatio = salaryResult.thp > 0 ? (effMonthly / thpRef) * 100 : 0;

    return {
      principal,
      months,
      annualRate,
      monthlyRate,
      flatMonthly,
      flatTotalInterest,
      flatTotalPay,
      effMonthly,
      effTotalInterest,
      effTotalPay,
      diffInterest: flatTotalInterest - effTotalInterest,
      flatRatio,
      effRatio,
      schedule,
    };
  }, [loanPrice, loanDp, loanMonths, loanRatePct, loanRateUnit, salaryResult.thp]);

  const handleCopyLoanSummary = async () => {
    const text = [
      'Simulasi Cicilan / KPR / Paylater (Beresin):',
      `• Pokok Pinjaman: ${formatRp(loanResult.principal)} (${loanResult.months} bln)`,
      `• Bunga: ${(loanResult.annualRate * 100).toFixed(2)}%/thn (${(loanResult.monthlyRate * 100).toFixed(2)}%/bln)`,
      `• Cicilan Efektif (Anuitas): ${formatRp(loanResult.effMonthly)}/bln (Total bunga ${formatRp(loanResult.effTotalInterest)})`,
      `• Cicilan Flat: ${formatRp(loanResult.flatMonthly)}/bln (Total bunga ${formatRp(loanResult.flatTotalInterest)})`,
      `• Rasio terhadap Take-Home Pay (${formatRp(salaryResult.thp)}): ${loanResult.effRatio.toFixed(1)}%`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setLoanCopied(true);
      window.setTimeout(() => setLoanCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  const hppResult = useMemo(() => {
    const baseModal =
      Math.max(0, hppProductCost) + Math.max(0, hppPackaging) + Math.max(0, hppOpsAds);
    const totalFeePct =
      (Math.max(0, hppAdminPct) + Math.max(0, hppPromoPct) + Math.max(0, hppAffiliatePct)) / 100;
    const fixedFee = Math.max(0, hppFixedFee);

    let rawSellingPrice = 0;
    let invalidRatio = false;

    if (hppProfitMode === 'nominal') {
      const denom = 1 - totalFeePct;
      if (denom <= 0.02) {
        invalidRatio = true;
      } else {
        rawSellingPrice = (baseModal + fixedFee + Math.max(0, hppTargetProfitRp)) / denom;
      }
    } else {
      const targetM = Math.max(0, hppTargetMarginPct) / 100;
      const denom = 1 - totalFeePct - targetM;
      if (denom <= 0.02) {
        invalidRatio = true;
      } else {
        rawSellingPrice = (baseModal + fixedFee) / denom;
      }
    }

    let recommendedPrice = rawSellingPrice;
    if (!invalidRatio && rawSellingPrice > 0) {
      if (hppRounding === '100') {
        recommendedPrice = Math.ceil(rawSellingPrice / 100) * 100;
      } else if (hppRounding === '500') {
        recommendedPrice = Math.ceil(rawSellingPrice / 500) * 500;
      } else if (hppRounding === '900') {
        const thousands = Math.ceil(rawSellingPrice / 1000);
        recommendedPrice = Math.max(900, thousands * 1000 - 100);
        if (recommendedPrice < rawSellingPrice) {
          recommendedPrice += 1000;
        }
      } else {
        recommendedPrice = Math.ceil(rawSellingPrice);
      }
    }

    const adminCut = recommendedPrice * (Math.max(0, hppAdminPct) / 100);
    const promoCut = recommendedPrice * (Math.max(0, hppPromoPct) / 100);
    const affiliateCut = recommendedPrice * (Math.max(0, hppAffiliatePct) / 100);
    const totalMarketplaceCut = adminCut + promoCut + affiliateCut + fixedFee;
    const netReceived = Math.max(0, recommendedPrice - totalMarketplaceCut);
    const netProfit = netReceived - baseModal;
    const netMarginPct = recommendedPrice > 0 ? (netProfit / recommendedPrice) * 100 : 0;
    const roiPct = baseModal > 0 ? (netProfit / baseModal) * 100 : 0;

    const slashPct = Math.max(0, Math.min(90, hppSlashDiscPct)) / 100;
    const slashDisplayPrice =
      slashPct > 0 && recommendedPrice > 0 ? Math.ceil(recommendedPrice / (1 - slashPct) / 100) * 100 : recommendedPrice;

    const presetsCompare = [
      { id: 'shopee', name: 'Shopee (Star / Mall Est.)', admin: 8, promo: 4, fixed: 1250 },
      { id: 'tokopedia', name: 'Tokopedia (Power Merchant)', admin: 6.5, promo: 3, fixed: 1000 },
      { id: 'tiktok', name: 'TikTok Shop', admin: 6.5, promo: 4, fixed: 1250 },
    ].map((m) => {
      const cut =
        recommendedPrice * ((m.admin + m.promo + Math.max(0, hppAffiliatePct)) / 100) + m.fixed;
      const profit = recommendedPrice - cut - baseModal;
      const margin = recommendedPrice > 0 ? (profit / recommendedPrice) * 100 : 0;
      return { ...m, cut, profit, margin };
    });

    return {
      baseModal,
      totalFeePct,
      invalidRatio,
      recommendedPrice,
      adminCut,
      promoCut,
      affiliateCut,
      fixedFee,
      totalMarketplaceCut,
      netReceived,
      netProfit,
      netMarginPct,
      roiPct,
      slashDisplayPrice,
      presetsCompare,
    };
  }, [
    hppProductCost,
    hppPackaging,
    hppOpsAds,
    hppAdminPct,
    hppPromoPct,
    hppAffiliatePct,
    hppFixedFee,
    hppProfitMode,
    hppTargetProfitRp,
    hppTargetMarginPct,
    hppRounding,
    hppSlashDiscPct,
  ]);

  const applyHppPreset = (preset: MarketplacePresetId) => {
    setHppPreset(preset);
    if (preset === 'shopee') {
      setHppAdminPct(8);
      setHppPromoPct(4);
      setHppFixedFee(1250);
    } else if (preset === 'tokopedia') {
      setHppAdminPct(6.5);
      setHppPromoPct(3);
      setHppFixedFee(1000);
    } else if (preset === 'tiktok') {
      setHppAdminPct(6.5);
      setHppPromoPct(4);
      setHppFixedFee(1250);
    }
  };

  const handleCopyHppSummary = async () => {
    const text = [
      'Rincian Harga Jual & Margin Marketplace (Beresin):',
      `• Modal Total (HPP + Packing + Ops): ${formatRp(hppResult.baseModal)}`,
      `• Total Potongan Marketplace: -${formatRp(hppResult.totalMarketplaceCut)} (${(hppResult.totalFeePct * 100).toFixed(1)}% + ${formatRp(hppResult.fixedFee)})`,
      `• Rekomendasi Harga Jual Aman: ${formatRp(hppResult.recommendedPrice)}`,
      ...(hppSlashDiscPct > 0
        ? [`• Harga Coret Display (Diskon ${hppSlashDiscPct}%): ${formatRp(hppResult.slashDisplayPrice)}`]
        : []),
      `• Dana Cair Bersih: ${formatRp(hppResult.netReceived)}`,
      `• Untung Bersih: ${formatRp(hppResult.netProfit)} (${hppResult.netMarginPct.toFixed(1)}% margin)`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setHppCopied(true);
      window.setTimeout(() => setHppCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  // Offline HPP calculations
  const offlineResult = useMemo(() => {
    const batchQty = Math.max(1, offBatchPortions);
    const totalBatchIngredients = offIngredients.reduce(
      (sum, item) => sum + Math.max(0, item.cost),
      0
    );
    const ingredientPerPortion = totalBatchIngredients / batchQty;
    const variablePerPortion = ingredientPerPortion + Math.max(0, offPackagingPerPortion);

    const totalMonthlyFixed =
      Math.max(0, offMonthlyRent) +
      Math.max(0, offMonthlyStaff) +
      Math.max(0, offMonthlyUtilities) +
      Math.max(0, offMonthlyOther);
    const openDays = Math.max(1, offOpenDaysPerMonth);
    const dailyTarget = Math.max(1, offDailyTargetSales);
    const monthlyVolume = openDays * dailyTarget;
    const overheadPerPortion = totalMonthlyFixed / monthlyVolume;

    const fullHppPerPortion = variablePerPortion + overheadPerPortion;

    let rawPrice = fullHppPerPortion;
    if (offProfitMode === 'nominal') {
      rawPrice = fullHppPerPortion + Math.max(0, offTargetProfitRp);
    } else {
      const m = Math.max(0, Math.min(85, offTargetMarginPct)) / 100;
      rawPrice = fullHppPerPortion / Math.max(0.15, 1 - m);
    }

    let recommendedPrice = Math.ceil(rawPrice);
    if (offRounding === '500') {
      recommendedPrice = Math.ceil(rawPrice / 500) * 500;
    } else if (offRounding === '1000') {
      recommendedPrice = Math.ceil(rawPrice / 1000) * 1000;
    }

    const netProfitPerPortion = recommendedPrice - fullHppPerPortion;
    const grossMarginPerPortion = recommendedPrice - variablePerPortion;
    const netMarginPct = recommendedPrice > 0 ? (netProfitPerPortion / recommendedPrice) * 100 : 0;

    const monthlyRevenue = recommendedPrice * monthlyVolume;
    const monthlyNetProfit = netProfitPerPortion * monthlyVolume;
    const dailyNetProfit = monthlyNetProfit / openDays;

    const bepMonthlyPortions =
      grossMarginPerPortion > 0 ? Math.ceil(totalMonthlyFixed / grossMarginPerPortion) : 0;
    const bepDailyPortions =
      grossMarginPerPortion > 0 ? bepMonthlyPortions / openDays : 0;

    return {
      totalBatchIngredients,
      ingredientPerPortion,
      variablePerPortion,
      totalMonthlyFixed,
      monthlyVolume,
      overheadPerPortion,
      fullHppPerPortion,
      recommendedPrice,
      netProfitPerPortion,
      grossMarginPerPortion,
      netMarginPct,
      monthlyRevenue,
      monthlyNetProfit,
      dailyNetProfit,
      bepMonthlyPortions,
      bepDailyPortions,
    };
  }, [
    offBatchPortions,
    offIngredients,
    offPackagingPerPortion,
    offMonthlyRent,
    offMonthlyStaff,
    offMonthlyUtilities,
    offMonthlyOther,
    offOpenDaysPerMonth,
    offDailyTargetSales,
    offProfitMode,
    offTargetProfitRp,
    offTargetMarginPct,
    offRounding,
  ]);

  const applyOfflinePreset = (preset: 'nasi-uduk' | 'kopi-susu' | 'kosong') => {
    if (preset === 'nasi-uduk') {
      setOffBusinessName('Nasi Uduk Komplit');
      setOffBatchPortions(30);
      setOffIngredients([
        { id: 'ing-1', name: 'Beras 3 kg', cost: 45000 },
        { id: 'ing-2', name: 'Santan, daun salam & bumbu', cost: 22000 },
        { id: 'ing-3', name: 'Ayam goreng / lauk utama (30 ptg)', cost: 165000 },
        { id: 'ing-4', name: 'Orek tempe, bihun, kerupuk & sambal', cost: 68000 },
        { id: 'ing-5', name: 'Gas LPG & minyak goreng per masak', cost: 20000 },
      ]);
      setOffPackagingPerPortion(1200);
      setOffMonthlyRent(1500000);
      setOffMonthlyStaff(1800000);
      setOffMonthlyUtilities(450000);
      setOffMonthlyOther(250000);
      setOffOpenDaysPerMonth(26);
      setOffDailyTargetSales(30);
      setOffTargetProfitRp(5000);
    } else if (preset === 'kopi-susu') {
      setOffBusinessName('Es Kopi Susu Gula Aren');
      setOffBatchPortions(25);
      setOffIngredients([
        { id: 'k-1', name: 'Biji kopi espresso 450 gr', cost: 90000 },
        { id: 'k-2', name: 'Susu UHT Full Cream 3,5 liter', cost: 66000 },
        { id: 'k-3', name: 'Gula aren cair 750 ml', cost: 28000 },
        { id: 'k-4', name: 'Es batu kristal & air mineral', cost: 16000 },
      ]);
      setOffPackagingPerPortion(1800);
      setOffMonthlyRent(2500000);
      setOffMonthlyStaff(2200000);
      setOffMonthlyUtilities(600000);
      setOffMonthlyOther(300000);
      setOffOpenDaysPerMonth(28);
      setOffDailyTargetSales(35);
      setOffTargetProfitRp(6000);
    } else {
      setOffBusinessName('Produk Baru');
      setOffBatchPortions(10);
      setOffIngredients([{ id: 'c-1', name: 'Bahan utama', cost: 50000 }]);
      setOffPackagingPerPortion(1000);
      setOffMonthlyRent(0);
      setOffMonthlyStaff(0);
      setOffMonthlyUtilities(0);
      setOffMonthlyOther(0);
      setOffOpenDaysPerMonth(26);
      setOffDailyTargetSales(20);
      setOffTargetProfitRp(5000);
    }
  };

  const handleCopyOfflineSummary = async () => {
    const text = [
      `Hitungan HPP Usaha Offline — ${offBusinessName || 'Produk'} (Beresin):`,
      `• Bahan Baku / Porsi (${offBatchPortions} porsi/batch): ${formatRp(offlineResult.ingredientPerPortion)}`,
      `• Kemasan / Porsi: ${formatRp(offPackagingPerPortion)}`,
      `• Beban Sewa, Gaji & Overhead / Porsi: ${formatRp(offlineResult.overheadPerPortion)}`,
      `• HPP Total / Porsi: ${formatRp(offlineResult.fullHppPerPortion)}`,
      `• Rekomendasi Harga Jual: ${formatRp(offlineResult.recommendedPrice)}`,
      `• Untung Bersih / Porsi: ${formatRp(offlineResult.netProfitPerPortion)} (${offlineResult.netMarginPct.toFixed(1)}%)`,
      `• Estimasi Laba Bersih / Bulan (${offlineResult.monthlyVolume} porsi): ${formatRp(offlineResult.monthlyNetProfit)}`,
      `• Titik Impas (BEP) Tutup Biaya Tetap: ${offlineResult.bepMonthlyPortions} porsi/bln (~${offlineResult.bepDailyPortions.toFixed(1)} porsi/hari)`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setOffCopied(true);
      window.setTimeout(() => setOffCopied(false), 2000);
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
    } else if (subTab === 'gaji') {
      onRegisterPrimaryAction({
        label: budgetCopied ? 'Anggaran Tersalin' : 'Salin Rincian Anggaran',
        onClick: handleCopyBudgetSummary,
      });
    } else if (subTab === 'cicilan') {
      onRegisterPrimaryAction({
        label: loanCopied ? 'Simulasi Tersalin' : 'Salin Simulasi Cicilan',
        onClick: handleCopyLoanSummary,
      });
    } else if (hppMode === 'offline') {
      onRegisterPrimaryAction({
        label: offCopied ? 'HPP Usaha Tersalin' : 'Salin Hitungan HPP Usaha',
        onClick: handleCopyOfflineSummary,
      });
    } else {
      onRegisterPrimaryAction({
        label: hppCopied ? 'Hitungan HPP Tersalin' : 'Salin Hitungan HPP',
        onClick: handleCopyHppSummary,
      });
    }
  }, [
    subTab,
    hppMode,
    promoCopied,
    budgetCopied,
    loanCopied,
    hppCopied,
    offCopied,
    promoResult,
    salaryResult,
    loanResult,
    hppResult,
    offlineResult,
    shippingRp,
    pctNeeds,
    pctDebt,
    pctSavings,
    pctLifestyle,
    onRegisterPrimaryAction,
  ]);

  useEffect(() => {
    return () => onRegisterPrimaryAction(null);
  }, [onRegisterPrimaryAction]);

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

          <div className="inline-flex flex-wrap rounded-xl bg-slate-900/90 p-1.5 border border-slate-700/80 self-start gap-1">
            <button
              type="button"
              onClick={() => setSubTab('promo')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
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
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                subTab === 'gaji'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Wallet className="h-4 w-4" />
              Gaji & Anggaran
            </button>
            <button
              type="button"
              onClick={() => setSubTab('cicilan')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                subTab === 'cicilan'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <CreditCard className="h-4 w-4" />
              Cicilan / KPR
            </button>
            <button
              type="button"
              onClick={() => setSubTab('hpp')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                subTab === 'hpp'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Store className="h-4 w-4" />
              HPP & Marketplace
            </button>
          </div>
        </div>
      </div>

      {subTab === 'promo' && (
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
      )}

      {subTab === 'gaji' && (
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

      {subTab === 'cicilan' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Inputs */}
          <div className="lg:col-span-5 card-elevated p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
              <Landmark className="h-5 w-5 text-blue-700" />
              Parameter Pinjaman / KPR / Paylater
            </h2>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Harga Barang / Properti / Pinjaman (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={500000}
                value={loanPrice || ''}
                onChange={(e) => setLoanPrice(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Uang Muka / DP (Rp)
              </label>
              <input
                type="number"
                min={0}
                step={500000}
                value={loanDp || ''}
                onChange={(e) => setLoanDp(Math.min(loanPrice, Number(e.target.value) || 0))}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tenor (Bulan)
                </label>
                <input
                  type="number"
                  min={1}
                  max={360}
                  value={loanMonths}
                  onChange={(e) => setLoanMonths(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold tabular-nums"
                />
                <div className="flex flex-wrap gap-1 mt-1.5">
                  {[3, 6, 12, 60, 120, 180].map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setLoanMonths(m)}
                      className={`rounded px-2 py-0.5 text-[11px] font-semibold ${
                        loanMonths === m
                          ? 'bg-slate-900 text-white'
                          : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                      }`}
                    >
                      {m >= 12 && m % 12 === 0 ? `${m / 12} th` : `${m} bl`}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Suku Bunga (%)
                </label>
                <input
                  type="number"
                  min={0}
                  step={0.1}
                  value={loanRatePct}
                  onChange={(e) => setLoanRatePct(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold tabular-nums"
                />
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 mt-1.5">
                  <button
                    type="button"
                    onClick={() => setLoanRateUnit('annual')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                      loanRateUnit === 'annual' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    / Tahun
                  </button>
                  <button
                    type="button"
                    onClick={() => setLoanRateUnit('monthly')}
                    className={`rounded-md px-2.5 py-1 text-[11px] font-semibold ${
                      loanRateUnit === 'monthly' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    / Bulan
                  </button>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 text-xs space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-600">Pokok Pinjaman</span>
                <span className="font-bold text-slate-900 tabular-nums">
                  {formatRp(loanResult.principal)}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-600">Take-Home Pay Referensi (Tab Gaji)</span>
                <span className="font-semibold text-blue-700 tabular-nums">
                  {formatRp(salaryResult.thp)}
                </span>
              </div>
            </div>
          </div>

          {/* Right Comparison */}
          <div className="lg:col-span-7 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {/* Effective / Annuity Card */}
              <div className="rounded-2xl bg-[#0B1120] text-white p-5 space-y-3 shadow-md">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-blue-300">
                    Bunga Efektif / Anuitas (KPR)
                  </span>
                  <span className="rounded-md bg-emerald-500/20 border border-emerald-400/30 px-2 py-0.5 text-[11px] font-semibold text-emerald-200">
                    Lebih Adil
                  </span>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Cicilan per Bulan</p>
                  <p className="font-display text-2xl font-bold tabular-nums">
                    {formatRp(loanResult.effMonthly)}
                  </p>
                </div>
                <div className="border-t border-slate-800 pt-3 space-y-1 text-xs">
                  <div className="flex justify-between text-slate-300">
                    <span>Total Bunga</span>
                    <span className="font-semibold text-white tabular-nums">
                      {formatRp(loanResult.effTotalInterest)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-300">
                    <span>Total Dibayar</span>
                    <span className="font-semibold text-white tabular-nums">
                      {formatRp(loanResult.effTotalPay)}
                    </span>
                  </div>
                </div>
              </div>

              {/* Flat Interest Card */}
              <div className="card-elevated p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Bunga Flat (Paylater / Kredit)
                  </span>
                  <span className="rounded-md bg-amber-50 border border-amber-200 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                    Bunga Tetap
                  </span>
                </div>
                <div>
                  <p className="text-xs text-slate-500">Cicilan per Bulan</p>
                  <p className="font-display text-2xl font-bold text-slate-900 tabular-nums">
                    {formatRp(loanResult.flatMonthly)}
                  </p>
                </div>
                <div className="border-t border-slate-100 pt-3 space-y-1 text-xs">
                  <div className="flex justify-between text-slate-600">
                    <span>Total Bunga</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatRp(loanResult.flatTotalInterest)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Selisih vs Efektif</span>
                    <span className="font-semibold text-rose-700 tabular-nums">
                      +{formatRp(Math.max(0, loanResult.diffInterest))}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* Debt-to-Income Check */}
            <div className="card-elevated p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-display text-sm font-bold text-slate-900">
                  Cek Kesehatan Rasio Cicilan terhadap Gaji Bersih
                </p>
                {salaryResult.thp > 0 && (
                  <span
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold tabular-nums ${
                      loanResult.effRatio <= 30
                        ? 'bg-emerald-50 border border-emerald-200 text-emerald-700'
                        : loanResult.effRatio <= 40
                          ? 'bg-amber-50 border border-amber-200 text-amber-800'
                          : 'bg-rose-50 border border-rose-200 text-rose-700'
                    }`}
                  >
                    {loanResult.effRatio <= 30
                      ? `Aman (${loanResult.effRatio.toFixed(1)}% dari THP)`
                      : loanResult.effRatio <= 40
                        ? `Waspada (${loanResult.effRatio.toFixed(1)}% dari THP)`
                        : `Berat (${loanResult.effRatio.toFixed(1)}% dari THP)`}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                Idealnya total seluruh cicilan bulanan tidak melebihi 30% dari Take-Home Pay (
                {formatRp(salaryResult.thp * 0.3)}/bulan berdasarkan gaji di tab Gaji & Anggaran).
              </p>

              <button
                type="button"
                onClick={() => setLoanShowSchedule((v) => !v)}
                className="text-xs font-semibold text-blue-700 hover:underline"
              >
                {loanShowSchedule
                  ? 'Sembunyikan Rincian Angsuran 12 Bulan Pertama'
                  : 'Lihat Rincian Porsi Pokok vs Bunga (12 Bulan Pertama)'}
              </button>

              {loanShowSchedule && (
                <div className="overflow-x-auto border border-slate-200 rounded-xl">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-500">
                        <th className="px-3 py-2 font-semibold">Bln</th>
                        <th className="px-3 py-2 font-semibold text-right">Angsuran</th>
                        <th className="px-3 py-2 font-semibold text-right">Pokok</th>
                        <th className="px-3 py-2 font-semibold text-right">Bunga</th>
                        <th className="px-3 py-2 font-semibold text-right">Sisa Pokok</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {loanResult.schedule.map((row) => (
                        <tr key={row.month}>
                          <td className="px-3 py-2 font-semibold tabular-nums">{row.month}</td>
                          <td className="px-3 py-2 text-right tabular-nums">
                            {formatRp(row.installment)}
                          </td>
                          <td className="px-3 py-2 text-right text-emerald-700 tabular-nums">
                            {formatRp(row.principalPart)}
                          </td>
                          <td className="px-3 py-2 text-right text-rose-700 tabular-nums">
                            {formatRp(row.interestPart)}
                          </td>
                          <td className="px-3 py-2 text-right font-semibold tabular-nums">
                            {formatRp(row.balance)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'hpp' && (
        <div className="space-y-5">
          {/* Sub-mode Toggle: Online Marketplace vs Offline / Usaha Kuliner */}
          <div className="card-elevated p-3 flex flex-wrap items-center justify-between gap-3">
            <div className="inline-flex flex-wrap rounded-xl bg-slate-100 p-1 gap-1">
              <button
                type="button"
                onClick={() => setHppMode('marketplace')}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all ${
                  hppMode === 'marketplace'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Store className="h-4 w-4 text-blue-700" />
                Jualan Online (Marketplace)
              </button>
              <button
                type="button"
                onClick={() => setHppMode('offline')}
                className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-semibold transition-all ${
                  hppMode === 'offline'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Utensils className="h-4 w-4 text-emerald-700" />
                Jualan Offline / Usaha & Kuliner
              </button>
            </div>
            <p className="text-xs text-slate-500 px-2">
              {hppMode === 'marketplace'
                ? 'Hitung harga jual aman setelah potongan admin & promo marketplace.'
                : 'Hitung HPP bahan baku per masak, kemasan, sewa tempat, gaji & titik impas (BEP).'}
            </p>
          </div>

          {hppMode === 'marketplace' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Inputs */}
              <div className="lg:col-span-6 card-elevated p-5 sm:p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-slate-900 flex items-center gap-2">
                    <Store className="h-5 w-5 text-blue-700" />
                    Modal Produk & Biaya Marketplace
                  </h2>
                  <span className="rounded-md bg-blue-50 border border-blue-200 px-2.5 py-1 text-[11px] font-semibold text-blue-700">
                    Anti-Boncos
                  </span>
                </div>

                <div>
                  <p className="text-xs font-semibold text-slate-700 mb-2">
                    Preset Biaya Platform (Bisa Diedit)
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(
                      [
                        { id: 'shopee', label: 'Shopee' },
                        { id: 'tokopedia', label: 'Tokopedia' },
                        { id: 'tiktok', label: 'TikTok Shop' },
                        { id: 'custom', label: 'Custom' },
                      ] as const
                    ).map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => applyHppPreset(p.id)}
                        className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-colors ${
                          hppPreset === p.id
                            ? 'border-blue-600 bg-blue-50 text-blue-800'
                            : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      HPP / Modal Barang (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={500}
                      value={hppProductCost || ''}
                      onChange={(e) => setHppProductCost(Number(e.target.value) || 0)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Packing & Label (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={500}
                      value={hppPackaging || ''}
                      onChange={(e) => setHppPackaging(Number(e.target.value) || 0)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Ops / Iklan / Order (Rp)
                    </label>
                    <input
                      type="number"
                      min={0}
                      step={500}
                      value={hppOpsAds || ''}
                      onChange={(e) => setHppOpsAds(Number(e.target.value) || 0)}
                      className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold tabular-nums focus:border-blue-600 focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <p className="text-xs font-bold text-slate-800">Potongan Marketplace & Affiliator</p>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Admin (%)</label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        step={0.1}
                        value={hppAdminPct}
                        onChange={(e) => {
                          setHppPreset('custom');
                          setHppAdminPct(Math.max(0, Number(e.target.value) || 0));
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-semibold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Promo/XTRA (%)</label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        step={0.1}
                        value={hppPromoPct}
                        onChange={(e) => {
                          setHppPreset('custom');
                          setHppPromoPct(Math.max(0, Number(e.target.value) || 0));
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-semibold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Affiliator (%)</label>
                      <input
                        type="number"
                        min={0}
                        max={50}
                        step={0.1}
                        value={hppAffiliatePct}
                        onChange={(e) => setHppAffiliatePct(Math.max(0, Number(e.target.value) || 0))}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-semibold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">Biaya Order (Rp)</label>
                      <input
                        type="number"
                        min={0}
                        step={250}
                        value={hppFixedFee}
                        onChange={(e) => {
                          setHppPreset('custom');
                          setHppFixedFee(Math.max(0, Number(e.target.value) || 0));
                        }}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-semibold tabular-nums"
                      />
                    </div>
                  </div>
                </div>

                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-700">
                      Target Keuntungan Bersih
                    </label>
                    <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                      <button
                        type="button"
                        onClick={() => setHppProfitMode('nominal')}
                        className={`rounded-md px-3 py-1 text-xs font-semibold ${
                          hppProfitMode === 'nominal'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        Nominal (Rp)
                      </button>
                      <button
                        type="button"
                        onClick={() => setHppProfitMode('margin')}
                        className={`rounded-md px-3 py-1 text-xs font-semibold ${
                          hppProfitMode === 'margin'
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600'
                        }`}
                      >
                        Margin (%)
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {hppProfitMode === 'nominal' ? (
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          Target Untung (Rp/pcs)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step={1000}
                          value={hppTargetProfitRp || ''}
                          onChange={(e) => setHppTargetProfitRp(Number(e.target.value) || 0)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold tabular-nums"
                        />
                      </div>
                    ) : (
                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          Target Margin Bersih (%)
                        </label>
                        <input
                          type="number"
                          min={0}
                          max={80}
                          step={1}
                          value={hppTargetMarginPct || ''}
                          onChange={(e) => setHppTargetMarginPct(Number(e.target.value) || 0)}
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold tabular-nums"
                        />
                      </div>
                    )}

                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">
                        Pembulatan Harga Cantik
                      </label>
                      <select
                        value={hppRounding}
                        onChange={(e) =>
                          setHppRounding(e.target.value as 'none' | '100' | '500' | '900')
                        }
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm"
                      >
                        <option value="none">Tanpa Pembulatan</option>
                        <option value="100">Kelipatan Rp100</option>
                        <option value="500">Kelipatan Rp500</option>
                        <option value="900">Akhiran .900 (RpX.900)</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-[11px] text-slate-600 mb-1">
                        Simulasi Diskon Coret (%)
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={80}
                        step={5}
                        value={hppSlashDiscPct}
                        onChange={(e) =>
                          setHppSlashDiscPct(Math.max(0, Math.min(80, Number(e.target.value) || 0)))
                        }
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Result & Comparison */}
              <div className="lg:col-span-6 space-y-5">
                {hppResult.invalidRatio ? (
                  <div className="card-elevated p-6 border-rose-200 bg-rose-50 text-rose-800 text-sm">
                    Total potongan persen marketplace ditambah target margin melebihi 98%. Kurangi persentase biaya atau target margin agar harga jual valid.
                  </div>
                ) : (
                  <>
                    <div className="rounded-2xl bg-[#0B1120] text-white p-6 space-y-4 shadow-lg">
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                          <p className="text-xs text-blue-300 font-semibold">
                            Rekomendasi Harga Jual Aman
                          </p>
                          <p className="font-display text-3xl sm:text-4xl font-bold tracking-tight tabular-nums mt-1">
                            {formatRp(hppResult.recommendedPrice)}
                          </p>
                        </div>
                        <span className="rounded-md bg-emerald-500/20 border border-emerald-400/30 px-2.5 py-1 text-xs font-semibold text-emerald-200 tabular-nums">
                          Margin Bersih {hppResult.netMarginPct.toFixed(1)}%
                        </span>
                      </div>

                      {hppSlashDiscPct > 0 && (
                        <div className="rounded-xl bg-white/10 border border-white/15 px-3.5 py-2.5 flex items-center justify-between text-xs">
                          <span className="text-slate-300">
                            Jika pasang diskon coret {hppSlashDiscPct}%, atur harga asli ke:
                          </span>
                          <span className="font-bold text-amber-300 tabular-nums">
                            {formatRp(hppResult.slashDisplayPrice)}
                          </span>
                        </div>
                      )}

                      <div className="grid grid-cols-3 gap-3 border-t border-slate-800 pt-4 text-xs">
                        <div>
                          <p className="text-slate-400">Modal Total</p>
                          <p className="font-bold text-white tabular-nums mt-0.5">
                            {formatRp(hppResult.baseModal)}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-400">Potongan Toko</p>
                          <p className="font-bold text-rose-300 tabular-nums mt-0.5">
                            -{formatRp(hppResult.totalMarketplaceCut)}
                          </p>
                        </div>
                        <div>
                          <p className="text-slate-400">Untung Bersih</p>
                          <p className="font-bold text-emerald-300 tabular-nums mt-0.5">
                            +{formatRp(hppResult.netProfit)}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Breakdown Card */}
                    <div className="card-elevated p-5 space-y-2.5 text-xs">
                      <div className="flex items-center justify-between mb-1">
                        <h3 className="font-display text-sm font-bold text-slate-900">
                          Rincian Aliran Dana per 1 Order
                        </h3>
                        <button
                          type="button"
                          onClick={handleCopyHppSummary}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          {hppCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                          {hppCopied ? 'Tersalin' : 'Salin Rincian'}
                        </button>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Harga Jual ke Pembeli</span>
                        <span className="font-semibold text-slate-900 tabular-nums">
                          {formatRp(hppResult.recommendedPrice)}
                        </span>
                      </div>
                      <div className="flex justify-between text-rose-700">
                        <span>Biaya Admin Platform ({hppAdminPct}%)</span>
                        <span className="tabular-nums">-{formatRp(hppResult.adminCut)}</span>
                      </div>
                      <div className="flex justify-between text-rose-700">
                        <span>Biaya Program Promo / Gratis Ongkir ({hppPromoPct}%)</span>
                        <span className="tabular-nums">-{formatRp(hppResult.promoCut)}</span>
                      </div>
                      {hppAffiliatePct > 0 && (
                        <div className="flex justify-between text-rose-700">
                          <span>Komisi Affiliator ({hppAffiliatePct}%)</span>
                          <span className="tabular-nums">-{formatRp(hppResult.affiliateCut)}</span>
                        </div>
                      )}
                      <div className="flex justify-between text-rose-700">
                        <span>Biaya Proses Order Tetap</span>
                        <span className="tabular-nums">-{formatRp(hppResult.fixedFee)}</span>
                      </div>
                      <div className="border-t border-slate-100 pt-2 flex justify-between font-semibold text-slate-800">
                        <span>Estimasi Dana Cair ke Saldo Seller</span>
                        <span className="tabular-nums">{formatRp(hppResult.netReceived)}</span>
                      </div>
                      <div className="flex justify-between text-slate-600">
                        <span>Dikurangi Modal (HPP + Packing + Ops)</span>
                        <span className="tabular-nums">-{formatRp(hppResult.baseModal)}</span>
                      </div>
                      <div className="border-t border-slate-200 pt-2 flex justify-between text-sm font-bold text-emerald-700">
                        <span>Laba Bersih ({hppResult.roiPct.toFixed(1)}% ROI Modal)</span>
                        <span className="tabular-nums">{formatRp(hppResult.netProfit)}</span>
                      </div>
                    </div>

                    {/* Comparison across 3 platforms */}
                    <div className="card-elevated p-5 space-y-3">
                      <h3 className="font-display text-sm font-bold text-slate-900">
                        Jika Dijual di Harga Sama ({formatRp(hppResult.recommendedPrice)})
                      </h3>
                      <div className="space-y-2">
                        {hppResult.presetsCompare.map((m) => (
                          <div
                            key={m.id}
                            className="flex items-center justify-between gap-3 rounded-xl border border-slate-200/80 bg-slate-50/70 px-3.5 py-2.5 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-slate-900">{m.name}</p>
                              <p className="text-[11px] text-slate-500 tabular-nums">
                                Admin {m.admin}% + Promo {m.promo}% + {formatRp(m.fixed)}
                              </p>
                            </div>
                            <div className="text-right tabular-nums">
                              <p
                                className={`font-bold ${
                                  m.profit >= 0 ? 'text-emerald-700' : 'text-rose-700'
                                }`}
                              >
                                {formatRp(m.profit)}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                Margin {m.margin.toFixed(1)}%
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          ) : (
            /* ================= OFFLINE / KULINER / UMKM HPP ================= */
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Left Inputs */}
              <div className="lg:col-span-6 space-y-5">
                {/* 1. Bahan Baku per Batch */}
                <div className="card-elevated p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                      <Utensils className="h-5 w-5 text-emerald-700" />
                      Bahan Baku per Kali Masak / Produksi
                    </h2>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => applyOfflinePreset('nasi-uduk')}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Nasi Uduk
                      </button>
                      <button
                        type="button"
                        onClick={() => applyOfflinePreset('kopi-susu')}
                        className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                      >
                        Es Kopi Susu
                      </button>
                      <button
                        type="button"
                        onClick={() => applyOfflinePreset('kosong')}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                      >
                        Kosongkan
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Nama Menu / Produk
                      </label>
                      <input
                        type="text"
                        value={offBusinessName}
                        onChange={(e) => setOffBusinessName(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Jadi Berapa Porsi/Pcs?
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={offBatchPortions}
                        onChange={(e) =>
                          setOffBatchPortions(Math.max(1, Number(e.target.value) || 1))
                        }
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold tabular-nums text-slate-900"
                      />
                    </div>
                  </div>

                  {/* Ingredient List */}
                  <div className="space-y-2">
                    {offIngredients.map((item) => (
                      <div key={item.id} className="flex items-center gap-2">
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) =>
                            setOffIngredients((prev) =>
                              prev.map((x) =>
                                x.id === item.id ? { ...x, name: e.target.value } : x
                              )
                            )
                          }
                          placeholder="Nama bahan (misal Beras, Gas)"
                          className="flex-1 min-w-0 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900"
                        />
                        <input
                          type="number"
                          min={0}
                          step={500}
                          value={item.cost || ''}
                          onChange={(e) =>
                            setOffIngredients((prev) =>
                              prev.map((x) =>
                                x.id === item.id
                                  ? { ...x, cost: Number(e.target.value) || 0 }
                                  : x
                              )
                            )
                          }
                          className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-right tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setOffIngredients((prev) => prev.filter((x) => x.id !== item.id))
                          }
                          className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          aria-label="Hapus bahan"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>

                  {/* Add Ingredient Row */}
                  <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 pt-1 border-t border-slate-100">
                    <input
                      type="text"
                      value={offNewIngName}
                      onChange={(e) => setOffNewIngName(e.target.value)}
                      placeholder="Tambah bahan baru..."
                      className="flex-1 min-w-[140px] rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                    />
                    <input
                      type="number"
                      min={0}
                      step={500}
                      value={offNewIngCost || ''}
                      onChange={(e) => setOffNewIngCost(Number(e.target.value) || 0)}
                      placeholder="Biaya Rp"
                      className="w-28 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-right tabular-nums"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!offNewIngName.trim()) return;
                        setOffIngredients((prev) => [
                          ...prev,
                          {
                            id: `ing-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                            name: offNewIngName.trim(),
                            cost: Math.max(0, offNewIngCost),
                          },
                        ]);
                        setOffNewIngName('');
                        setOffNewIngCost(0);
                      }}
                      className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Tambah
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Kemasan / Bungkus / Sendok per Porsi (Rp)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={100}
                        value={offPackagingPerPortion || ''}
                        onChange={(e) => setOffPackagingPerPortion(Number(e.target.value) || 0)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold tabular-nums"
                      />
                    </div>
                    <div className="rounded-xl bg-emerald-50/70 border border-emerald-200 px-3.5 py-2 flex items-center justify-between">
                      <span className="text-[11px] font-semibold text-emerald-900">
                        Bahan + Kemasan / Porsi
                      </span>
                      <span className="font-display text-sm font-bold text-emerald-700 tabular-nums">
                        {formatRp(offlineResult.variablePerPortion)}
                      </span>
                    </div>
                  </div>
                </div>

                {/* 2. Biaya Tetap Bulanan (Sewa, Gaji, Listrik) & Target */}
                <div className="card-elevated p-5 space-y-4">
                  <h3 className="font-display text-base font-bold text-slate-900">
                    Biaya Sewa, Gaji & Overhead Bulanan
                  </h3>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Sewa Lapak / Kios / Bulan (Rp)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={100000}
                        value={offMonthlyRent || ''}
                        onChange={(e) => setOffMonthlyRent(Number(e.target.value) || 0)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Gaji Karyawan / Bulan (Rp)
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={100000}
                        value={offMonthlyStaff || ''}
                        onChange={(e) => setOffMonthlyStaff(Number(e.target.value) || 0)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Listrik, Air & Kebersihan / Bln
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={50000}
                        value={offMonthlyUtilities || ''}
                        onChange={(e) => setOffMonthlyUtilities(Number(e.target.value) || 0)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Penyusutan Alat / Lainnya / Bln
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={50000}
                        value={offMonthlyOther || ''}
                        onChange={(e) => setOffMonthlyOther(Number(e.target.value) || 0)}
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Hari Buka / Bulan
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={31}
                        value={offOpenDaysPerMonth}
                        onChange={(e) =>
                          setOffOpenDaysPerMonth(Math.max(1, Math.min(31, Number(e.target.value) || 1)))
                        }
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Target Terjual / Hari (Porsi)
                      </label>
                      <input
                        type="number"
                        min={1}
                        value={offDailyTargetSales}
                        onChange={(e) =>
                          setOffDailyTargetSales(Math.max(1, Number(e.target.value) || 1))
                        }
                        className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-700">
                        Target Untung Bersih (Setelah Sewa & Gaji)
                      </span>
                      <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
                        <button
                          type="button"
                          onClick={() => setOffProfitMode('nominal')}
                          className={`rounded-md px-3 py-1 text-xs font-semibold ${
                            offProfitMode === 'nominal'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          Rp / Porsi
                        </button>
                        <button
                          type="button"
                          onClick={() => setOffProfitMode('margin')}
                          className={`rounded-md px-3 py-1 text-xs font-semibold ${
                            offProfitMode === 'margin'
                              ? 'bg-white text-slate-900 shadow-xs'
                              : 'text-slate-600'
                          }`}
                        >
                          Margin (%)
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      {offProfitMode === 'nominal' ? (
                        <div>
                          <label className="block text-[11px] text-slate-600 mb-1">
                            Target Untung (Rp / Porsi)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step={500}
                            value={offTargetProfitRp || ''}
                            onChange={(e) => setOffTargetProfitRp(Number(e.target.value) || 0)}
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold tabular-nums"
                          />
                        </div>
                      ) : (
                        <div>
                          <label className="block text-[11px] text-slate-600 mb-1">
                            Target Margin Bersih (%)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={80}
                            value={offTargetMarginPct || ''}
                            onChange={(e) => setOffTargetMarginPct(Number(e.target.value) || 0)}
                            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold tabular-nums"
                          />
                        </div>
                      )}

                      <div>
                        <label className="block text-[11px] text-slate-600 mb-1">
                          Pembulatan Harga Jual
                        </label>
                        <select
                          value={offRounding}
                          onChange={(e) =>
                            setOffRounding(e.target.value as 'none' | '500' | '1000')
                          }
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                        >
                          <option value="none">Tanpa Pembulatan</option>
                          <option value="500">Kelipatan Rp500</option>
                          <option value="1000">Kelipatan Rp1.000</option>
                        </select>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Right Outputs */}
              <div className="lg:col-span-6 space-y-5">
                <div className="rounded-2xl bg-[#0B1120] text-white p-6 space-y-4 shadow-lg">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="text-xs text-emerald-300 font-semibold">
                        Rekomendasi Harga Jual — {offBusinessName || 'Produk'}
                      </p>
                      <p className="font-display text-3xl sm:text-4xl font-bold tracking-tight tabular-nums mt-1">
                        {formatRp(offlineResult.recommendedPrice)}
                        <span className="text-sm font-normal text-slate-400"> / porsi</span>
                      </p>
                    </div>
                    <span className="rounded-md bg-emerald-500/20 border border-emerald-400/30 px-2.5 py-1 text-xs font-semibold text-emerald-200 tabular-nums">
                      Margin Bersih {offlineResult.netMarginPct.toFixed(1)}%
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-3 border-t border-slate-800 pt-4 text-xs">
                    <div>
                      <p className="text-slate-400">HPP Murni (Bahan+Kemasan)</p>
                      <p className="font-bold text-white tabular-nums mt-0.5">
                        {formatRp(offlineResult.variablePerPortion)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">Beban Sewa & Gaji/Porsi</p>
                      <p className="font-bold text-amber-300 tabular-nums mt-0.5">
                        {formatRp(offlineResult.overheadPerPortion)}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-400">HPP Penuh Total</p>
                      <p className="font-bold text-blue-300 tabular-nums mt-0.5">
                        {formatRp(offlineResult.fullHppPerPortion)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Breakdown & Monthly Profit */}
                <div className="card-elevated p-5 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between mb-1">
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      Rincian Modal & Proyeksi Keuntungan
                    </h3>
                    <button
                      type="button"
                      onClick={handleCopyOfflineSummary}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      {offCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {offCopied ? 'Tersalin' : 'Salin Rincian'}
                    </button>
                  </div>

                  <div className="flex justify-between text-slate-600">
                    <span>Total Belanja Bahan 1× Masak ({offBatchPortions} porsi)</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatRp(offlineResult.totalBatchIngredients)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Biaya Bahan per 1 Porsi</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatRp(offlineResult.ingredientPerPortion)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Biaya Kemasan per 1 Porsi</span>
                    <span className="font-semibold text-slate-900 tabular-nums">
                      {formatRp(offPackagingPerPortion)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>
                      Porsi Sewa/Gaji/Listrik ({formatRp(offlineResult.totalMonthlyFixed)} ÷{' '}
                      {offlineResult.monthlyVolume} porsi/bln)
                    </span>
                    <span className="font-semibold text-amber-700 tabular-nums">
                      {formatRp(offlineResult.overheadPerPortion)}
                    </span>
                  </div>
                  <div className="border-t border-slate-100 pt-2 flex justify-between font-bold text-emerald-700">
                    <span>Untung Bersih per Porsi</span>
                    <span className="tabular-nums">+{formatRp(offlineResult.netProfitPerPortion)}</span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] text-slate-500">
                        Estimasi Laba Bersih / Hari ({offDailyTargetSales} porsi)
                      </p>
                      <p className="font-display text-base font-bold text-slate-900 tabular-nums mt-0.5">
                        {formatRp(offlineResult.dailyNetProfit)}
                      </p>
                    </div>
                    <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                      <p className="text-[11px] text-emerald-800">
                        Estimasi Laba Bersih / Bulan ({offlineResult.monthlyVolume} porsi)
                      </p>
                      <p className="font-display text-base font-bold text-emerald-800 tabular-nums mt-0.5">
                        {formatRp(offlineResult.monthlyNetProfit)}
                      </p>
                    </div>
                  </div>
                </div>

                {/* BEP (Break-Even Point) Card */}
                <div className="card-elevated p-5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-slate-900">
                      Titik Impas / Balik Modal Biaya Tetap (BEP)
                    </h3>
                    <span className="rounded-md bg-blue-50 border border-blue-200 px-2.5 py-1 text-xs font-bold text-blue-800 tabular-nums">
                      {offlineResult.bepMonthlyPortions} porsi / bulan
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    Dengan selisih margin kotor{' '}
                    <strong className="text-slate-900">
                      {formatRp(offlineResult.grossMarginPerPortion)}/porsi
                    </strong>
                    , Anda perlu menjual minimal{' '}
                    <strong className="text-blue-700">
                      {Math.ceil(offlineResult.bepDailyPortions)} porsi per hari
                    </strong>{' '}
                    selama {offOpenDaysPerMonth} hari kerja agar seluruh biaya sewa, gaji karyawan, dan listrik ({formatRp(offlineResult.totalMonthlyFixed)}/bln) lunas tertutup—penjualan di atas angka tersebut menjadi keuntungan bersih Anda.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
