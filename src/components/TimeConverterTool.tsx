import React, { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  Calendar,
  Check,
  Clock,
  Copy,
  Globe2,
  Hourglass,
  Plus,
  Ruler,
  Trash2,
} from 'lucide-react';

interface TimeConverterToolProps {
  onRegisterPrimaryAction: (action: { label: string; onClick: () => void } | null) => void;
}

type TimeSubTab = 'tanggal' | 'zona' | 'satuan' | 'anti-telat';
type UnitCategory = 'dapur' | 'tanah' | 'pixel';

interface CountdownEvent {
  id: string;
  title: string;
  targetIso: string; // YYYY-MM-DDTHH:MM
}

const COUNTDOWN_STORAGE = 'beresin_countdowns_v1';

const TIMEZONES = [
  { id: 'Asia/Jakarta', label: 'WIB — Jakarta / Sumatra / Jawa' },
  { id: 'Asia/Makassar', label: 'WITA — Makassar / Bali / Kaltim' },
  { id: 'Asia/Jayapura', label: 'WIT — Jayapura / Maluku / Papua' },
  { id: 'Asia/Singapore', label: 'Singapura / Kuala Lumpur (SGT)' },
  { id: 'Asia/Tokyo', label: 'Tokyo / Seoul (JST)' },
  { id: 'Asia/Dubai', label: 'Dubai (GST)' },
  { id: 'Europe/London', label: 'London (GMT / BST)' },
  { id: 'America/New_York', label: 'New York (EST / EDT)' },
  { id: 'Australia/Sydney', label: 'Sydney (AEST)' },
  { id: 'UTC', label: 'UTC (Universal)' },
];

const KITCHEN_UNITS: Record<string, { label: string; toMl: number }> = {
  ml: { label: 'Mililiter (ml)', toMl: 1 },
  sdm: { label: 'Sendok Makan (sdm / 15 ml)', toMl: 15 },
  sdt: { label: 'Sendok Teh (sdt / 5 ml)', toMl: 5 },
  cup: { label: 'Cup Takar (240 ml)', toMl: 240 },
  gelas: { label: 'Gelas Belimbing (250 ml)', toMl: 250 },
  liter: { label: 'Liter (L)', toMl: 1000 },
  g_air: { label: 'Gram Air / Susu Cair (~1 g/ml)', toMl: 1 },
  g_tepung: { label: 'Gram Tepung Terigu (~0.53 g/ml)', toMl: 1 / 0.53 },
  g_gula: { label: 'Gram Gula Pasir (~0.85 g/ml)', toMl: 1 / 0.85 },
};

const LAND_UNITS: Record<string, { label: string; toSqm: number }> = {
  m2: { label: 'Meter Persegi (m²)', toSqm: 1 },
  tumbak: { label: 'Tumbak / Bata / Ubin (14 m²)', toSqm: 14 },
  are: { label: 'Are (100 m²)', toSqm: 100 },
  ha: { label: 'Hektare (10.000 m²)', toSqm: 10000 },
  bahu: { label: 'Bahu / Bau Jawa (7.096 m²)', toSqm: 7096 },
  sqft: { label: 'Square Feet (ft²)', toSqm: 0.092903 },
};

function calcExactAge(birthIso: string, refIso: string) {
  const b = new Date(`${birthIso}T00:00:00`);
  const r = new Date(`${refIso}T00:00:00`);
  if (Number.isNaN(b.getTime()) || Number.isNaN(r.getTime()) || b > r) return null;

  let years = r.getFullYear() - b.getFullYear();
  let months = r.getMonth() - b.getMonth();
  let days = r.getDate() - b.getDate();

  if (days < 0) {
    const prevMonth = new Date(r.getFullYear(), r.getMonth(), 0);
    days += prevMonth.getDate();
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }

  const totalDays = Math.floor((r.getTime() - b.getTime()) / (1000 * 60 * 60 * 24));
  const birthWeekday = b.toLocaleDateString('id-ID', { weekday: 'long' });

  let nextBday = new Date(r.getFullYear(), b.getMonth(), b.getDate());
  if (nextBday <= r) {
    nextBday = new Date(r.getFullYear() + 1, b.getMonth(), b.getDate());
  }
  const daysToNextBday = Math.ceil((nextBday.getTime() - r.getTime()) / (1000 * 60 * 60 * 24));

  return { years, months, days, totalDays, birthWeekday, daysToNextBday };
}

function getTzOffsetMs(date: Date, timeZone: string): number {
  const utcStr = date.toLocaleString('en-US', { timeZone: 'UTC' });
  const tzStr = date.toLocaleString('en-US', { timeZone });
  return new Date(tzStr).getTime() - new Date(utcStr).getTime();
}

function parseWallTimeInZone(dateStr: string, timeStr: string, timeZone: string): Date | null {
  if (!dateStr || !timeStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  if (!y || !m || !d || Number.isNaN(hh) || Number.isNaN(mm)) return null;
  const guessUtc = new Date(Date.UTC(y, m - 1, d, hh, mm, 0));
  const offset = getTzOffsetMs(guessUtc, timeZone);
  return new Date(guessUtc.getTime() - offset);
}

export const TimeConverterTool: React.FC<TimeConverterToolProps> = ({
  onRegisterPrimaryAction,
}) => {
  const [subTab, setSubTab] = useState<TimeSubTab>('tanggal');

  // --- Sub-tab 1: Umur, Hari Kerja, Countdown ---
  const todayIso = new Date().toISOString().slice(0, 10);
  const [birthDate, setBirthDate] = useState('1998-08-17');
  const [refDate, setRefDate] = useState(todayIso);

  const [workStart, setWorkStart] = useState(todayIso);
  const [workEnd, setWorkEnd] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 14);
    return d.toISOString().slice(0, 10);
  });
  const [holidayCount, setHolidayCount] = useState(0);

  const [countdowns, setCountdowns] = useState<CountdownEvent[]>(() => {
    try {
      const raw = localStorage.getItem(COUNTDOWN_STORAGE);
      if (raw) {
        const parsed = JSON.parse(raw) as CountdownEvent[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore
    }
    const target = new Date();
    target.setDate(target.getDate() + 30);
    return [
      {
        id: 'cd-1',
        title: 'Target Deadline Proyek',
        targetIso: `${target.toISOString().slice(0, 10)}T09:00`,
      },
    ];
  });
  const [newCdTitle, setNewCdTitle] = useState('');
  const [newCdDate, setNewCdDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 7);
    return `${d.toISOString().slice(0, 10)}T09:00`;
  });
  const [nowTick, setNowTick] = useState(() => Date.now());

  // --- Sub-tab 2: Zona Waktu ---
  const [tzDate, setTzDate] = useState(todayIso);
  const [tzTime, setTzTime] = useState('09:00');
  const [sourceTz, setSourceTz] = useState('Asia/Jakarta');

  // --- Sub-tab 3: Konverter Satuan ---
  const [unitCat, setUnitCat] = useState<UnitCategory>('dapur');
  const [kitchenVal, setKitchenVal] = useState(2);
  const [kitchenFrom, setKitchenFrom] = useState('sdm');

  const [landVal, setLandVal] = useState(100);
  const [landFrom, setLandFrom] = useState('m2');

  const [pxInputVal, setPxInputVal] = useState(10);
  const [pxFromUnit, setPxFromUnit] = useState<'cm' | 'mm' | 'in' | 'px'>('cm');
  const [pxDpi, setPxDpi] = useState<number>(300);

  // --- Sub-tab 4: Kalkulator Anti-Telat ---
  const [agendaName, setAgendaName] = useState('Meeting Pagi / Jadwal Kereta');
  const [arriveTime, setArriveTime] = useState('09:00');
  const [travelMinutes, setTravelMinutes] = useState(35);
  const [trafficBufferMinutes, setTrafficBufferMinutes] = useState(15);
  const [prepMinutes, setPrepMinutes] = useState(40);
  const [wakeBufferMinutes, setWakeBufferMinutes] = useState(15);
  const [antiTelatCopied, setAntiTelatCopied] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(COUNTDOWN_STORAGE, JSON.stringify(countdowns));
    } catch {
      // Ignore
    }
  }, [countdowns]);

  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  useEffect(() => {
    onRegisterPrimaryAction(null);
    return () => onRegisterPrimaryAction(null);
  }, [onRegisterPrimaryAction]);

  const ageResult = useMemo(() => calcExactAge(birthDate, refDate), [birthDate, refDate]);

  const workdaysResult = useMemo(() => {
    const start = new Date(`${workStart}T00:00:00`);
    const end = new Date(`${workEnd}T00:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || start > end) {
      return null;
    }
    let totalDays = 0;
    let weekdays = 0;
    let weekends = 0;
    const cur = new Date(start);
    let safety = 0;
    while (cur <= end && safety < 5000) {
      safety++;
      totalDays++;
      const day = cur.getDay();
      if (day === 0 || day === 6) weekends++;
      else weekdays++;
      cur.setDate(cur.getDate() + 1);
    }
    const effectiveWorkdays = Math.max(0, weekdays - Math.max(0, holidayCount));
    return { totalDays, weekdays, weekends, effectiveWorkdays };
  }, [workStart, workEnd, holidayCount]);

  const convertedMoment = useMemo(
    () => parseWallTimeInZone(tzDate, tzTime, sourceTz) || new Date(),
    [tzDate, tzTime, sourceTz]
  );

  const pxResults = useMemo(() => {
    const val = Math.max(0, pxInputVal);
    const dpi = Math.max(1, pxDpi);
    let inches = 0;
    if (pxFromUnit === 'in') inches = val;
    else if (pxFromUnit === 'cm') inches = val / 2.54;
    else if (pxFromUnit === 'mm') inches = val / 25.4;
    else inches = val / dpi;

    return {
      cm: inches * 2.54,
      mm: inches * 25.4,
      in: inches,
      px: inches * dpi,
    };
  }, [pxInputVal, pxFromUnit, pxDpi]);

  const handleAddCountdown = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCdTitle.trim() || !newCdDate) return;
    setCountdowns((prev) => [
      { id: `cd-${Date.now()}`, title: newCdTitle.trim(), targetIso: newCdDate },
      ...prev,
    ]);
    setNewCdTitle('');
  };

  const antiTelatSchedule = useMemo(() => {
    const [hh, mm] = arriveTime.split(':').map(Number);
    if (Number.isNaN(hh) || Number.isNaN(mm)) return null;
    const arriveTotalMin = hh * 60 + mm;

    const formatClock = (minsFromMidnight: number) => {
      const dayShift = minsFromMidnight < 0 ? ' (kemarin)' : '';
      const norm = ((minsFromMidnight % 1440) + 1440) % 1440;
      const h = Math.floor(norm / 60);
      const m = norm % 60;
      return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}${dayShift}`;
    };

    const departMin = arriveTotalMin - travelMinutes - trafficBufferMinutes;
    const prepStartMin = departMin - prepMinutes;
    const wakeMin = prepStartMin - wakeBufferMinutes;
    const idealArriveMin = departMin + travelMinutes;
    const totalLeadMin = arriveTotalMin - wakeMin;

    return {
      wakeClock: formatClock(wakeMin),
      prepClock: formatClock(prepStartMin),
      departClock: formatClock(departMin),
      idealArriveClock: formatClock(idealArriveMin),
      targetArriveClock: formatClock(arriveTotalMin),
      totalLeadMin,
    };
  }, [arriveTime, travelMinutes, trafficBufferMinutes, prepMinutes, wakeBufferMinutes]);

  const handleCopyAntiTelat = async () => {
    if (!antiTelatSchedule) return;
    const text = [
      `*Jadwal Anti-Telat: ${agendaName.trim() || 'Agenda'}*`,
      `• Jam Bangun / Alarm: ${antiTelatSchedule.wakeClock}`,
      `• Mulai Mandi & Siap-Siap: ${antiTelatSchedule.prepClock}`,
      `• Maksimal Keluar Rumah: ${antiTelatSchedule.departClock}`,
      `• Tiba Ideal (sebelum buffer): ${antiTelatSchedule.idealArriveClock}`,
      `• Wajib Tiba: ${antiTelatSchedule.targetArriveClock}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setAntiTelatCopied(true);
      window.setTimeout(() => setAntiTelatCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="hero-dark-banner px-6 py-6 sm:px-8 sm:py-7 text-white">
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-500/20 border border-blue-400/30 px-2.5 py-1 text-xs font-medium text-blue-200 mb-3">
              <Clock className="h-3.5 w-3.5" />
              Kalkulator Harian Presisi
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Tanggal, Zona Waktu & Konverter Satuan
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Hitung umur pasti, jumlah hari kerja, hitung mundur acara, konversi WIB/WITA/WIT & global, serta konversi takaran dapur, luas tanah, dan cm ↔ pixel.
            </p>
          </div>

          <div className="inline-flex flex-wrap rounded-xl bg-slate-900/90 p-1.5 border border-slate-700/80 self-start gap-1">
            {[
              { id: 'tanggal' as TimeSubTab, label: 'Umur & Hari Kerja', icon: Calendar },
              { id: 'anti-telat' as TimeSubTab, label: 'Kalkulator Anti-Telat', icon: AlarmClock },
              { id: 'zona' as TimeSubTab, label: 'Zona Waktu', icon: Globe2 },
              { id: 'satuan' as TimeSubTab, label: 'Konverter Satuan', icon: Ruler },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                    subTab === tab.id
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-300 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {tab.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {subTab === 'tanggal' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Umur Eksak */}
            <div className="card-elevated p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <Calendar className="h-4 w-4 text-blue-700" />
                Kalkulator Umur Lengkap
              </h2>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Tanggal Lahir
                  </label>
                  <input
                    type="date"
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Per Tanggal
                  </label>
                  <input
                    type="date"
                    value={refDate}
                    onChange={(e) => setRefDate(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                  />
                </div>
              </div>

              {ageResult ? (
                <div className="space-y-3">
                  <div className="rounded-2xl bg-[#0B1120] text-white p-4">
                    <p className="text-xs text-slate-400">Umur Saat Ini</p>
                    <p className="mt-1 font-display text-2xl font-bold tabular-nums">
                      {ageResult.years} Tahun · {ageResult.months} Bulan · {ageResult.days} Hari
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                      <p className="text-slate-500">Hari Lahir</p>
                      <p className="font-bold text-slate-900 mt-0.5">{ageResult.birthWeekday}</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                      <p className="text-slate-500">Total Hari</p>
                      <p className="font-bold text-slate-900 mt-0.5 tabular-nums">
                        {ageResult.totalDays.toLocaleString('id-ID')} hr
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                      <p className="text-slate-500">Ultah Berikutnya</p>
                      <p className="font-bold text-blue-700 mt-0.5 tabular-nums">
                        {ageResult.daysToNextBday} hr lagi
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-rose-600">
                  Tanggal lahir harus lebih awal dari tanggal acuan.
                </p>
              )}
            </div>

            {/* Hari Kerja */}
            <div className="card-elevated p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <Hourglass className="h-4 w-4 text-blue-700" />
                Kalkulator Hari Kerja (Senin–Jumat)
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Tanggal Mulai
                  </label>
                  <input
                    type="date"
                    value={workStart}
                    onChange={(e) => setWorkStart(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Tanggal Selesai
                  </label>
                  <input
                    type="date"
                    value={workEnd}
                    onChange={(e) => setWorkEnd(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                    Potong Hari Libur
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={holidayCount}
                    onChange={(e) => setHolidayCount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold tabular-nums"
                  />
                </div>
              </div>

              {workdaysResult ? (
                <div className="space-y-3">
                  <div className="rounded-2xl bg-[#0B1120] text-white p-4">
                    <p className="text-xs text-slate-400">Hari Kerja Efektif</p>
                    <p className="mt-1 font-display text-2xl font-bold tabular-nums">
                      {workdaysResult.effectiveWorkdays} Hari Kerja
                    </p>
                  </div>
                  <div className="grid grid-cols-3 gap-2.5 text-xs">
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                      <p className="text-slate-500">Total Kalender</p>
                      <p className="font-bold text-slate-900 mt-0.5 tabular-nums">
                        {workdaysResult.totalDays} hari
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                      <p className="text-slate-500">Senin–Jumat</p>
                      <p className="font-bold text-slate-900 mt-0.5 tabular-nums">
                        {workdaysResult.weekdays} hari
                      </p>
                    </div>
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3">
                      <p className="text-slate-500">Sabtu & Minggu</p>
                      <p className="font-bold text-slate-900 mt-0.5 tabular-nums">
                        {workdaysResult.weekends} hari
                      </p>
                    </div>
                  </div>
                </div>
              ) : (
                <p className="text-xs text-rose-600">
                  Tanggal selesai harus sama atau sesudah tanggal mulai.
                </p>
              )}
            </div>
          </div>

          {/* Hitung Mundur Acara */}
          <div className="card-elevated p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Hitung Mundur Acara & Tenggat Waktu (Live)
                </h2>
                <p className="text-xs text-slate-500">
                  Tersimpan otomatis di perangkat Anda.
                </p>
              </div>

              <form onSubmit={handleAddCountdown} className="flex flex-wrap gap-2">
                <input
                  type="text"
                  value={newCdTitle}
                  onChange={(e) => setNewCdTitle(e.target.value)}
                  placeholder="Nama acara / deadline..."
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                />
                <input
                  type="datetime-local"
                  value={newCdDate}
                  onChange={(e) => setNewCdDate(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Tambah
                </button>
              </form>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {countdowns.map((cd) => {
                const targetMs = new Date(cd.targetIso).getTime();
                const diff = targetMs - nowTick;
                const passed = diff <= 0;
                const abs = Math.abs(diff);
                const d = Math.floor(abs / 86_400_000);
                const h = Math.floor((abs % 86_400_000) / 3_600_000);
                const m = Math.floor((abs % 3_600_000) / 60_000);
                const s = Math.floor((abs % 60_000) / 1000);

                return (
                  <div
                    key={cd.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-display text-sm font-bold text-slate-900">{cd.title}</p>
                        <p className="text-[11px] text-slate-500">
                          {new Date(cd.targetIso).toLocaleString('id-ID', {
                            dateStyle: 'medium',
                            timeStyle: 'short',
                          })}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setCountdowns((prev) => prev.filter((x) => x.id !== cd.id))}
                        aria-label="Hapus hitung mundur"
                        className="p-1 text-slate-400 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div
                      className={`rounded-xl px-3 py-2 font-mono text-sm font-bold tabular-nums ${
                        passed
                          ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                          : 'bg-[#0B1120] text-white'
                      }`}
                    >
                      {passed ? 'Sudah tercapai / lewat ' : ''}
                      {d}h {String(h).padStart(2, '0')}j {String(m).padStart(2, '0')}m{' '}
                      {String(s).padStart(2, '0')}d
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {subTab === 'zona' && (
        <div className="space-y-6">
          <div className="card-elevated p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-bold text-slate-900">
                Konverter Zona Waktu (WIB · WITA · WIT · Global)
              </h2>
              <button
                type="button"
                onClick={() => {
                  const now = new Date();
                  setTzDate(now.toISOString().slice(0, 10));
                  setTzTime(
                    `${String(now.getHours()).padStart(2, '0')}:${String(
                      now.getMinutes()
                    ).padStart(2, '0')}`
                  );
                }}
                className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-50"
              >
                Gunakan Jam Sekarang
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Zona Waktu Asal
                </label>
                <select
                  value={sourceTz}
                  onChange={(e) => setSourceTz(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-xs font-semibold text-slate-900"
                >
                  {TIMEZONES.map((tz) => (
                    <option key={tz.id} value={tz.id}>
                      {tz.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Tanggal
                </label>
                <input
                  type="date"
                  value={tzDate}
                  onChange={(e) => setTzDate(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">Jam</label>
                <input
                  type="time"
                  value={tzTime}
                  onChange={(e) => setTzTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {TIMEZONES.map((tz) => {
              const isSource = tz.id === sourceTz;
              const timeStr = new Intl.DateTimeFormat('id-ID', {
                timeZone: tz.id,
                hour: '2-digit',
                minute: '2-digit',
                hour12: false,
              }).format(convertedMoment);
              const dateStr = new Intl.DateTimeFormat('id-ID', {
                timeZone: tz.id,
                weekday: 'short',
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              }).format(convertedMoment);

              return (
                <div
                  key={tz.id}
                  className={`rounded-2xl p-4 border transition-all ${
                    isSource
                      ? 'bg-[#0B1120] text-white border-slate-800 shadow-md'
                      : 'card-elevated'
                  }`}
                >
                  <p
                    className={`text-xs font-semibold ${
                      isSource ? 'text-blue-300' : 'text-slate-500'
                    }`}
                  >
                    {tz.label}
                  </p>
                  <p
                    className={`mt-2 font-mono text-2xl font-bold tabular-nums ${
                      isSource ? 'text-white' : 'text-slate-900'
                    }`}
                  >
                    {timeStr}
                  </p>
                  <p className={`mt-0.5 text-xs ${isSource ? 'text-slate-400' : 'text-slate-500'}`}>
                    {dateStr}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {subTab === 'satuan' && (
        <div className="space-y-5">
          <div className="inline-flex rounded-xl bg-white p-1 border border-slate-200 shadow-xs">
            {[
              { id: 'dapur' as UnitCategory, label: 'Takaran Dapur & Masak' },
              { id: 'tanah' as UnitCategory, label: 'Luas Tanah & Properti' },
              { id: 'pixel' as UnitCategory, label: 'Desain & Cetak (cm ↔ pixel)' },
            ].map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setUnitCat(c.id)}
                className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition-colors ${
                  unitCat === c.id
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>

          {unitCat === 'dapur' && (
            <div className="card-elevated p-5 sm:p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nilai Takaran
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={kitchenVal}
                    onChange={(e) => setKitchenVal(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Satuan Asal
                  </label>
                  <select
                    value={kitchenFrom}
                    onChange={(e) => setKitchenFrom(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold"
                  >
                    {Object.entries(KITCHEN_UNITS).map(([k, u]) => (
                      <option key={k} value={k}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {Object.entries(KITCHEN_UNITS).map(([k, u]) => {
                  const mlValue = kitchenVal * KITCHEN_UNITS[kitchenFrom].toMl;
                  const converted = mlValue / u.toMl;
                  return (
                    <div
                      key={k}
                      className={`rounded-xl border p-3.5 ${
                        k === kitchenFrom
                          ? 'border-blue-600 bg-blue-50/70'
                          : 'border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      <p className="text-[11px] text-slate-500">{u.label}</p>
                      <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                        {converted.toLocaleString('id-ID', { maximumFractionDigits: 2 })}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {unitCat === 'tanah' && (
            <div className="card-elevated p-5 sm:p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Nilai Luas
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={landVal}
                    onChange={(e) => setLandVal(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Satuan Asal
                  </label>
                  <select
                    value={landFrom}
                    onChange={(e) => setLandFrom(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold"
                  >
                    {Object.entries(LAND_UNITS).map(([k, u]) => (
                      <option key={k} value={k}>
                        {u.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {Object.entries(LAND_UNITS).map(([k, u]) => {
                  const sqm = landVal * LAND_UNITS[landFrom].toSqm;
                  const converted = sqm / u.toSqm;
                  return (
                    <div
                      key={k}
                      className={`rounded-xl border p-3.5 ${
                        k === landFrom
                          ? 'border-blue-600 bg-blue-50/70'
                          : 'border-slate-200 bg-slate-50/60'
                      }`}
                    >
                      <p className="text-[11px] text-slate-500">{u.label}</p>
                      <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                        {converted.toLocaleString('id-ID', { maximumFractionDigits: 4 })}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {unitCat === 'pixel' && (
            <div className="card-elevated p-5 sm:p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Ukuran
                  </label>
                  <input
                    type="number"
                    min={0}
                    step="any"
                    value={pxInputVal}
                    onChange={(e) => setPxInputVal(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Satuan Asal
                  </label>
                  <select
                    value={pxFromUnit}
                    onChange={(e) =>
                      setPxFromUnit(e.target.value as 'cm' | 'mm' | 'in' | 'px')
                    }
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold"
                  >
                    <option value="cm">Sentimeter (cm)</option>
                    <option value="mm">Milimeter (mm)</option>
                    <option value="in">Inci (inch)</option>
                    <option value="px">Pixel (px)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Resolusi DPI
                  </label>
                  <select
                    value={pxDpi}
                    onChange={(e) => setPxDpi(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold"
                  >
                    <option value={72}>72 DPI (Web / Standar)</option>
                    <option value={96}>96 DPI (Layar CSS)</option>
                    <option value={150}>150 DPI (Banner / Spanduk)</option>
                    <option value={300}>300 DPI (Cetak Foto / Kertas Tajam)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {[
                  { label: 'Sentimeter (cm)', val: pxResults.cm.toFixed(2) },
                  { label: 'Milimeter (mm)', val: pxResults.mm.toFixed(1) },
                  { label: 'Inci (inch)', val: pxResults.in.toFixed(3) },
                  { label: `Pixel (${pxDpi} DPI)`, val: Math.round(pxResults.px).toLocaleString('id-ID') },
                ].map((row) => (
                  <div key={row.label} className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                    <p className="text-[11px] text-slate-500">{row.label}</p>
                    <p className="mt-1 font-mono text-xl font-bold text-slate-900 tabular-nums">
                      {row.val}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {subTab === 'anti-telat' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 card-elevated p-5 sm:p-6 space-y-4">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <AlarmClock className="h-4 w-4 text-blue-700" />
                Hitung Mundur Jam Berangkat
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Masukkan jam wajib tiba dan durasi persiapan agar tidak telat meeting, kuliah, atau kereta.
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                {
                  label: 'Kereta / Bandara',
                  agenda: 'Jadwal Kereta / Check-in',
                  arrive: '08:30',
                  travel: 50,
                  traffic: 30,
                  prep: 40,
                  wake: 15,
                },
                {
                  label: 'Meeting Kantor',
                  agenda: 'Meeting Pagi Tim',
                  arrive: '09:00',
                  travel: 35,
                  traffic: 15,
                  prep: 40,
                  wake: 15,
                },
                {
                  label: 'Kuliah / Ujian',
                  agenda: 'Ujian Pukul 07:30',
                  arrive: '07:30',
                  travel: 20,
                  traffic: 10,
                  prep: 30,
                  wake: 15,
                },
              ].map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setAgendaName(preset.agenda);
                    setArriveTime(preset.arrive);
                    setTravelMinutes(preset.travel);
                    setTrafficBufferMinutes(preset.traffic);
                    setPrepMinutes(preset.prep);
                    setWakeBufferMinutes(preset.wake);
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Nama Agenda
                </label>
                <input
                  type="text"
                  value={agendaName}
                  onChange={(e) => setAgendaName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-900"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Jam Wajib Tiba
                </label>
                <input
                  type="time"
                  value={arriveTime}
                  onChange={(e) => setArriveTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-bold text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Estimasi Perjalanan (menit)
                </label>
                <input
                  type="number"
                  min={0}
                  max={480}
                  value={travelMinutes}
                  onChange={(e) => setTravelMinutes(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Cadangan Macet / Parkir (menit)
                </label>
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={trafficBufferMinutes}
                  onChange={(e) =>
                    setTrafficBufferMinutes(Math.max(0, Number(e.target.value) || 0))
                  }
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Mandi, Berpakaian & Sarapan (menit)
                </label>
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={prepMinutes}
                  onChange={(e) => setPrepMinutes(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Jeda Bangun & Cek Barang (menit)
                </label>
                <input
                  type="number"
                  min={0}
                  max={120}
                  value={wakeBufferMinutes}
                  onChange={(e) => setWakeBufferMinutes(Math.max(0, Number(e.target.value) || 0))}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-sm font-bold tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 card-elevated p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Jadwal Mundur: {agendaName.trim() || 'Agenda'}
                </h2>
                {antiTelatSchedule && (
                  <p className="text-xs text-slate-500 tabular-nums">
                    Total waktu persiapan & perjalanan: {antiTelatSchedule.totalLeadMin} menit
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={handleCopyAntiTelat}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                {antiTelatCopied ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {antiTelatCopied ? 'Jadwal Tersalin!' : 'Salin ke WA / Catatan'}
              </button>
            </div>

            {antiTelatSchedule && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="rounded-2xl bg-[#0B1120] text-white p-4">
                    <p className="text-xs text-blue-300 font-semibold">Set Alarm Bangun Pukul</p>
                    <p className="mt-1 font-mono text-3xl font-bold tabular-nums">
                      {antiTelatSchedule.wakeClock}
                    </p>
                    <p className="mt-1 text-[11px] text-slate-400">
                      Jeda santai {wakeBufferMinutes} menit sebelum mandi
                    </p>
                  </div>
                  <div className="rounded-2xl bg-blue-700 text-white p-4">
                    <p className="text-xs text-blue-100 font-semibold">
                      Maksimal Keluar Rumah Pukul
                    </p>
                    <p className="mt-1 font-mono text-3xl font-bold tabular-nums">
                      {antiTelatSchedule.departClock}
                    </p>
                    <p className="mt-1 text-[11px] text-blue-100">
                      Sudah termasuk cadangan macet {trafficBufferMinutes} menit
                    </p>
                  </div>
                </div>

                <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-slate-50/60 px-4">
                  {[
                    {
                      step: '01',
                      label: 'Bangun Tidur & Cek Perlengkapan',
                      note: `Durasi ${wakeBufferMinutes} menit`,
                      time: antiTelatSchedule.wakeClock,
                    },
                    {
                      step: '02',
                      label: 'Mulai Mandi, Siap-Siap & Sarapan',
                      note: `Durasi ${prepMinutes} menit`,
                      time: antiTelatSchedule.prepClock,
                    },
                    {
                      step: '03',
                      label: 'Berangkat / Keluar Rumah',
                      note: `Perjalanan ${travelMinutes} mnt + buffer ${trafficBufferMinutes} mnt`,
                      time: antiTelatSchedule.departClock,
                    },
                    {
                      step: '04',
                      label: 'Estimasi Tiba Jika Jalanan Lancar',
                      note: `Lebih awal ${trafficBufferMinutes} menit`,
                      time: antiTelatSchedule.idealArriveClock,
                    },
                    {
                      step: '05',
                      label: 'Batas Jam Wajib Tiba',
                      note: agendaName.trim() || 'Target tiba tepat waktu',
                      time: antiTelatSchedule.targetArriveClock,
                    },
                  ].map((row) => (
                    <div
                      key={row.step}
                      className="flex items-center justify-between gap-3 py-3 text-xs"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono text-[11px] font-bold text-slate-400">
                          {row.step}
                        </span>
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900 truncate">{row.label}</p>
                          <p className="text-[11px] text-slate-500 truncate">{row.note}</p>
                        </div>
                      </div>
                      <span className="font-mono text-sm font-bold text-slate-900 tabular-nums shrink-0">
                        {row.time}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
