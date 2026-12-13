import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Disc3,
  Maximize2,
  Monitor,
  Play,
  Plus,
  Scale,
  Shuffle,
  Sparkles,
  Sun,
  Trash2,
  Trophy,
  Users,
  X,
} from 'lucide-react';

interface SocialHacksToolProps {
  onRegisterPrimaryAction: (action: { label: string; onClick: () => void } | null) => void;
}

type SocialSubTab = 'wheel' | 'randomizer' | 'screen' | 'matrix';

const WHEEL_COLORS = [
  '#1D4ED8',
  '#0F766E',
  '#B45309',
  '#4338CA',
  '#BE123C',
  '#0369A1',
  '#047857',
  '#6D28D9',
];

const WHEEL_PRESETS = [
  {
    label: 'Makan Di Mana?',
    items: 'Nasi Padang\nMie Ayam Bakso\nAyam Geprek\nSate Ayam\nSoto Betawi\nNasi Goreng',
  },
  {
    label: 'Bayar Parkir?',
    items: 'Andi\nBudi\nCitra\nDika\nRaka\nSinta',
  },
  {
    label: 'Nonton Apa?',
    items: 'Film Aksi\nKomedi Santai\nHoror\nDrama Korea\nAnimasi',
  },
];

function fisherYatesShuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function kelvinToSoftboxColor(kelvin: number, brightnessPct: number): string {
  // 2700K warm amber-white -> 5000K neutral -> 6500K crisp daylight
  const t = Math.max(0, Math.min(1, (kelvin - 2700) / (6500 - 2700)));
  const r = Math.round(255 - t * 14);
  const g = Math.round(212 + t * 38);
  const b = Math.round(160 + t * 95);
  const alpha = Math.max(0.25, Math.min(1, brightnessPct / 100));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export const SocialHacksTool: React.FC<SocialHacksToolProps> = ({
  onRegisterPrimaryAction,
}) => {
  const [subTab, setSubTab] = useState<SocialSubTab>('wheel');

  // --- Sub-tab 1: Spin Wheel ---
  const [wheelRaw, setWheelRaw] = useState(WHEEL_PRESETS[0].items);
  const [wheelRotation, setWheelRotation] = useState(0);
  const [isSpinning, setIsSpinning] = useState(false);
  const [wheelWinner, setWheelWinner] = useState<string | null>(null);

  // --- Sub-tab 2: Group & Arisan Randomizer ---
  const [namesRaw, setNamesRaw] = useState(
    'Andi\nBudi\nCitra\nDika\nEka\nFajar\nGita\nHana\nIndra\nJoko'
  );
  const [randMode, setRandMode] = useState<'groups' | 'arisan'>('groups');
  const [groupCount, setGroupCount] = useState(3);
  const [winnerCount, setWinnerCount] = useState(1);
  const [randResultGroups, setRandResultGroups] = useState<string[][]>([]);
  const [randWinners, setRandWinners] = useState<string[]>([]);
  const [randTimestamp, setRandTimestamp] = useState<string>('');
  const [randCopied, setRandCopied] = useState(false);

  // --- Sub-tab 3: LED Banner & Softbox ---
  const [bannerText, setBannerText] = useState('JEMPUT MAS RAKA · PINTU TIMUR');
  const [bannerBg, setBannerBg] = useState('#090D16');
  const [bannerColor, setBannerColor] = useState('#FACC15');
  const [bannerSize, setBannerSize] = useState(110);
  const [bannerSpeed, setBannerSpeed] = useState(10); // seconds per loop; 0 = static
  const [bannerBlink, setBannerBlink] = useState(false);

  const [softboxKelvin, setSoftboxKelvin] = useState(4600);
  const [softboxBrightness, setSoftboxBrightness] = useState(100);

  const [fullscreenMode, setFullscreenMode] = useState<'none' | 'banner' | 'softbox'>('none');
  const overlayDivRef = useRef<HTMLDivElement | null>(null);

  // --- Sub-tab 4: Matriks Keputusan ---
  const [matrixTitle, setMatrixTitle] = useState('Pilih Tawaran Kerja');
  const [criteria, setCriteria] = useState<{ id: string; name: string; weight: number }[]>([
    { id: 'c1', name: 'Gaji & Tunjangan', weight: 40 },
    { id: 'c2', name: 'Jarak / Sistem Kerja', weight: 25 },
    { id: 'c3', name: 'Peluang Karier & Belajar', weight: 20 },
    { id: 'c4', name: 'Budaya & Work-Life Balance', weight: 15 },
  ]);
  const [options, setOptions] = useState<
    { id: string; name: string; scores: Record<string, number> }[]
  >([
    { id: 'o1', name: 'Perusahaan A', scores: { c1: 8, c2: 6, c3: 9, c4: 7 } },
    { id: 'o2', name: 'Perusahaan B', scores: { c1: 7, c2: 9, c3: 7, c4: 9 } },
    { id: 'o3', name: 'Startup C (Remote)', scores: { c1: 9, c2: 10, c3: 8, c4: 6 } },
  ]);
  const [matrixCopied, setMatrixCopied] = useState(false);

  const wheelItems = useMemo(
    () =>
      wheelRaw
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    [wheelRaw]
  );

  const participantList = useMemo(
    () =>
      namesRaw
        .split('\n')
        .map((s) => s.trim())
        .filter(Boolean),
    [namesRaw]
  );

  const handleSpinWheel = () => {
    if (isSpinning || wheelItems.length < 2) return;
    setIsSpinning(true);
    setWheelWinner(null);

    const n = wheelItems.length;
    const sliceDeg = 360 / n;
    const chosenIdx = Math.floor(Math.random() * n);
    // Top pointer sits at 0deg (12 o'clock). Slice i spans [i*sliceDeg, (i+1)*sliceDeg] clockwise from 12 o'clock when rotation=0.
    // To bring center of chosenIdx under 12 o'clock, rotate clockwise by (360 - (chosenIdx + 0.5)*sliceDeg).
    const centerAngle = (chosenIdx + 0.5) * sliceDeg;
    const jitter = (Math.random() - 0.5) * sliceDeg * 0.55;
    const targetMod = (360 - ((centerAngle + jitter) % 360) + 360) % 360;
    const currentMod = ((wheelRotation % 360) + 360) % 360;
    const delta = (targetMod - currentMod + 360) % 360;
    const extraSpins = 360 * (5 + Math.floor(Math.random() * 3));
    const nextRotation = wheelRotation + extraSpins + delta;

    setWheelRotation(nextRotation);
    window.setTimeout(() => {
      setIsSpinning(false);
      setWheelWinner(wheelItems[chosenIdx]);
    }, 3900);
  };

  const handleRunRandomizer = () => {
    if (participantList.length === 0) return;
    const shuffled = fisherYatesShuffle(participantList);
    const nowStr = new Date().toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setRandTimestamp(nowStr);

    if (randMode === 'groups') {
      const k = Math.max(2, Math.min(groupCount, shuffled.length));
      const groups: string[][] = Array.from({ length: k }, () => []);
      shuffled.forEach((name, idx) => {
        groups[idx % k].push(name);
      });
      setRandResultGroups(groups);
      setRandWinners([]);
    } else {
      const count = Math.max(1, Math.min(winnerCount, shuffled.length));
      setRandWinners(shuffled.slice(0, count));
      setRandResultGroups([]);
    }
  };

  const handleCopyRandomizerWa = async () => {
    let lines: string[] = [];
    if (randMode === 'groups' && randResultGroups.length > 0) {
      lines = [
        `*Hasil Pembagian Kelompok Acak* (${randTimestamp})`,
        '',
        ...randResultGroups.map(
          (g, idx) => `*Kelompok ${idx + 1}:* ${g.join(', ')}`
        ),
      ];
    } else if (randWinners.length > 0) {
      lines = [
        `*Hasil Kocok Arisan / Pemenang* (${randTimestamp})`,
        `Total peserta: ${participantList.length} orang`,
        '',
        ...randWinners.map((w, idx) => `${idx + 1}. 🏆 ${w}`),
      ];
    }
    if (lines.length === 0) return;
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setRandCopied(true);
      window.setTimeout(() => setRandCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  const openFullscreenOverlay = (mode: 'banner' | 'softbox') => {
    setFullscreenMode(mode);
    window.setTimeout(() => {
      const el = overlayDivRef.current;
      if (el && el.requestFullscreen) {
        el.requestFullscreen().catch(() => {
          // Fixed overlay already covers viewport even if iframe blocks fullscreen API
        });
      }
    }, 30);
  };

  const closeFullscreenOverlay = () => {
    setFullscreenMode('none');
    if (document.fullscreenElement && document.exitFullscreen) {
      document.exitFullscreen().catch(() => {});
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && fullscreenMode !== 'none') {
        closeFullscreenOverlay();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreenMode]);

  const matrixAnalysis = useMemo(() => {
    const totalWeight = criteria.reduce((s, c) => s + Math.max(0, c.weight), 0);
    const ranked = options
      .map((opt) => {
        const weightedSum = criteria.reduce((s, c) => {
          const w = totalWeight > 0 ? Math.max(0, c.weight) / totalWeight : 0;
          const sc = Math.max(1, Math.min(10, opt.scores[c.id] ?? 5));
          return s + w * sc * 10; // out of 100
        }, 0);
        return {
          ...opt,
          totalScore: Math.round(weightedSum * 10) / 10,
        };
      })
      .sort((a, b) => b.totalScore - a.totalScore);
    return { totalWeight, ranked };
  }, [criteria, options]);

  const handleCopyMatrix = async () => {
    if (matrixAnalysis.ranked.length === 0) return;
    const lines = [
      `*Matriks Keputusan: ${matrixTitle || 'Perbandingan Pilihan'}*`,
      `Kriteria: ${criteria.map((c) => `${c.name} (${c.weight}%)`).join(', ')}`,
      '',
      ...matrixAnalysis.ranked.map(
        (opt, i) => `${i + 1}. ${opt.name} — Skor ${opt.totalScore}/100`
      ),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setMatrixCopied(true);
      window.setTimeout(() => setMatrixCopied(false), 1800);
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    if (subTab === 'wheel') {
      onRegisterPrimaryAction({
        label: isSpinning ? 'Memutar...' : 'Putar Roda Pilihan',
        onClick: handleSpinWheel,
      });
    } else if (subTab === 'randomizer') {
      onRegisterPrimaryAction({
        label: randMode === 'groups' ? 'Acak Kelompok Sekarang' : 'Kocok Pemenang',
        onClick: handleRunRandomizer,
      });
    } else if (subTab === 'matrix') {
      onRegisterPrimaryAction({
        label: matrixCopied ? 'Hasil Tersalin' : 'Salin Hasil Keputusan',
        onClick: handleCopyMatrix,
      });
    } else {
      onRegisterPrimaryAction({
        label: 'Buka LED Layar Penuh',
        onClick: () => openFullscreenOverlay('banner'),
      });
    }
  }, [
    subTab,
    isSpinning,
    randMode,
    wheelItems,
    wheelRotation,
    participantList,
    groupCount,
    winnerCount,
    matrixCopied,
    matrixAnalysis,
    onRegisterPrimaryAction,
  ]);

  useEffect(() => {
    return () => onRegisterPrimaryAction(null);
  }, [onRegisterPrimaryAction]);

  // Compute SVG slices for Spin Wheel
  const wheelSlices = useMemo(() => {
    const n = wheelItems.length;
    if (n === 0) return [];
    const sliceAngle = (2 * Math.PI) / n;
    const r = 170;
    const cx = 180;
    const cy = 180;

    return wheelItems.map((label, i) => {
      const startAngle = i * sliceAngle - Math.PI / 2;
      const endAngle = (i + 1) * sliceAngle - Math.PI / 2;
      const x1 = cx + r * Math.cos(startAngle);
      const y1 = cy + r * Math.sin(startAngle);
      const x2 = cx + r * Math.cos(endAngle);
      const y2 = cy + r * Math.sin(endAngle);
      const largeArc = sliceAngle > Math.PI ? 1 : 0;
      const d = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
      const midDeg = (i + 0.5) * (360 / n) - 90;
      return {
        d,
        color: WHEEL_COLORS[i % WHEEL_COLORS.length],
        label: label.length > 16 ? `${label.slice(0, 15)}…` : label,
        midDeg,
      };
    });
  }, [wheelItems]);

  return (
    <div className="space-y-6">
      {/* Keyframes for marquee & blink */}
      <style>{`
        @keyframes beresinMarquee {
          0% { transform: translateX(100vw); }
          100% { transform: translateX(-100%); }
        }
        @keyframes beresinMarqueePreview {
          0% { transform: translateX(100%); }
          100% { transform: translateX(-100%); }
        }
        @keyframes beresinBlink {
          0%, 49% { opacity: 1; }
          50%, 100% { opacity: 0.2; }
        }
      `}</style>

      {/* Hero Banner */}
      <div className="hero-dark-banner px-6 py-6 sm:px-8 sm:py-7 text-white">
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-500/20 border border-blue-400/30 px-2.5 py-1 text-xs font-medium text-blue-200 mb-3">
              <Sparkles className="h-3.5 w-3.5" />
              Hacks Tongkrongan & Kebutuhan Harian
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Hacks Sosial, Undian & Layar Penuh
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Roda putar pemutus bingung, pengacak tim & kocok arisan adil, papan teks LED berjalan untuk jemput/panggung, serta lampu softbox darurat.
            </p>
          </div>

          <div className="inline-flex flex-wrap rounded-xl bg-slate-900/90 p-1.5 border border-slate-700/80 self-start gap-1">
            {[
              { id: 'wheel' as SocialSubTab, label: 'Roda Putar', icon: Disc3 },
              { id: 'randomizer' as SocialSubTab, label: 'Acak Tim & Arisan', icon: Users },
              { id: 'matrix' as SocialSubTab, label: 'Matriks Keputusan', icon: Scale },
              { id: 'screen' as SocialSubTab, label: 'LED Banner & Softbox', icon: Monitor },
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

      {subTab === 'wheel' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Wheel Canvas */}
          <div className="lg:col-span-7 card-elevated p-6 flex flex-col items-center space-y-5">
            <div className="relative flex flex-col items-center">
              {/* Top Pointer */}
              <div
                className="z-20 -mb-3 h-0 w-0 border-x-[14px] border-x-transparent border-t-[24px] border-t-slate-900 drop-shadow"
                aria-hidden="true"
              />
              <div className="relative h-[320px] w-[320px] sm:h-[360px] sm:w-[360px] rounded-full shadow-lg border-4 border-white overflow-hidden bg-slate-100">
                {wheelItems.length >= 2 ? (
                  <svg
                    viewBox="0 0 360 360"
                    className="h-full w-full"
                    style={{
                      transform: `rotate(${wheelRotation}deg)`,
                      transition: isSpinning
                        ? 'transform 3.8s cubic-bezier(0.12, 0.85, 0.18, 1)'
                        : 'none',
                    }}
                  >
                    {wheelSlices.map((s, idx) => (
                      <g key={idx}>
                        <path d={s.d} fill={s.color} stroke="#FFFFFF" strokeWidth="2" />
                        <text
                          x="180"
                          y="180"
                          fill="#FFFFFF"
                          fontSize="12"
                          fontWeight="700"
                          textAnchor="end"
                          dominantBaseline="middle"
                          transform={`rotate(${s.midDeg} 180 180) translate(152, 0)`}
                        >
                          {s.label}
                        </text>
                      </g>
                    ))}
                    <circle cx="180" cy="180" r="24" fill="#FFFFFF" stroke="#0F172A" strokeWidth="4" />
                  </svg>
                ) : (
                  <div className="h-full w-full flex items-center justify-center p-6 text-center text-xs text-slate-500">
                    Masukkan minimal 2 pilihan di sebelah kanan untuk memutar roda.
                  </div>
                )}
              </div>
            </div>

            {wheelWinner && (
              <div className="w-full rounded-2xl bg-[#0B1120] text-white p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-[11px] text-blue-300 font-semibold uppercase tracking-wider">
                    Pilihan Terpilih
                  </p>
                  <p className="font-display text-xl font-bold">{wheelWinner}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = wheelItems.filter((item) => item !== wheelWinner);
                    setWheelRaw(next.join('\n'));
                    setWheelWinner(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/10 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Keluarkan dari Putaran
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={isSpinning || wheelItems.length < 2}
              onClick={handleSpinWheel}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-8 py-3 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-40 shadow-sm"
            >
              <Play className="h-4 w-4" />
              {isSpinning ? 'Sedang Berputar...' : 'Putar Roda Sekarang!'}
            </button>
          </div>

          {/* Options Editor */}
          <div className="lg:col-span-5 card-elevated p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Daftar Pilihan ({wheelItems.length})
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {WHEEL_PRESETS.map((p) => (
                <button
                  key={p.label}
                  type="button"
                  onClick={() => {
                    setWheelRaw(p.items);
                    setWheelWinner(null);
                  }}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {p.label}
                </button>
              ))}
            </div>
            <textarea
              rows={10}
              value={wheelRaw}
              onChange={(e) => setWheelRaw(e.target.value)}
              placeholder="Tulis 1 pilihan per baris..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>
        </div>
      )}

      {subTab === 'randomizer' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 card-elevated p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Daftar Nama Peserta ({participantList.length} orang)
            </h2>
            <textarea
              rows={9}
              value={namesRaw}
              onChange={(e) => setNamesRaw(e.target.value)}
              placeholder="Masukkan 1 nama per baris..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRandMode('groups')}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  randMode === 'groups'
                    ? 'border-blue-600 bg-blue-50 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                Bagi Jadi Kelompok
              </button>
              <button
                type="button"
                onClick={() => setRandMode('arisan')}
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  randMode === 'arisan'
                    ? 'border-blue-600 bg-blue-50 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                Kocok Arisan / Pemenang
              </button>
            </div>

            {randMode === 'groups' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jumlah Kelompok
                </label>
                <input
                  type="number"
                  min={2}
                  max={20}
                  value={groupCount}
                  onChange={(e) => setGroupCount(Math.max(2, Number(e.target.value) || 2))}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold tabular-nums"
                />
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Jumlah Pemenang Diambil
                </label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, participantList.length)}
                  value={winnerCount}
                  onChange={(e) => setWinnerCount(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold tabular-nums"
                />
              </div>
            )}

            <button
              type="button"
              disabled={participantList.length === 0}
              onClick={handleRunRandomizer}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-40"
            >
              <Shuffle className="h-4 w-4" />
              {randMode === 'groups' ? 'Acak Kelompok Adil' : 'Kocok Pemenang Sekarang'}
            </button>
          </div>

          <div className="lg:col-span-7 card-elevated p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Hasil Pengacakan Transparan
                </h2>
                {randTimestamp && (
                  <p className="text-xs text-slate-500 tabular-nums">
                    Diacak pada pukul {randTimestamp}
                  </p>
                )}
              </div>
              {(randResultGroups.length > 0 || randWinners.length > 0) && (
                <button
                  type="button"
                  onClick={handleCopyRandomizerWa}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  {randCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                  {randCopied ? 'Tersalin!' : 'Salin ke WhatsApp'}
                </button>
              )}
            </div>

            {randResultGroups.length === 0 && randWinners.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-10 text-center text-xs text-slate-500">
                Tekan tombol <strong>Acak Kelompok</strong> atau <strong>Kocok Pemenang</strong> untuk menampilkan hasil yang adil.
              </div>
            ) : randMode === 'groups' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {randResultGroups.map((members, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-2"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-display text-sm font-bold text-blue-800">
                        Kelompok {idx + 1}
                      </span>
                      <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                        {members.length} orang
                      </span>
                    </div>
                    <ul className="space-y-1 text-xs text-slate-800">
                      {members.map((m, i) => (
                        <li key={i} className="font-medium">
                          {i + 1}. {m}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            ) : (
              <div className="space-y-3">
                {randWinners.map((w, idx) => (
                  <div
                    key={idx}
                    className="rounded-2xl bg-[#0B1120] text-white px-5 py-4 flex items-center justify-between"
                  >
                    <div>
                      <p className="text-[11px] text-blue-300 font-semibold">
                        Pemenang #{idx + 1}
                      </p>
                      <p className="font-display text-xl font-bold">{w}</p>
                    </div>
                    <span className="rounded-md bg-emerald-500/20 border border-emerald-400/30 px-2.5 py-1 text-xs font-semibold text-emerald-200">
                      Terpilih Sah
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'screen' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          {/* LED Banner Builder */}
          <div className="card-elevated p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <Monitor className="h-4 w-4 text-blue-700" />
                Papan Teks Layar Penuh (LED Banner)
              </h2>
              <button
                type="button"
                onClick={() => openFullscreenOverlay('banner')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Layar Penuh
              </button>
            </div>

            <input
              type="text"
              value={bannerText}
              onChange={(e) => setBannerText(e.target.value)}
              placeholder="Contoh: JEMPUT TAMU BANDARA / MEJA 08"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-bold text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />

            {/* Mini Live LED Preview */}
            <div
              className="relative h-28 rounded-xl overflow-hidden flex items-center border border-slate-200"
              style={{ backgroundColor: bannerBg }}
            >
              <div
                className="whitespace-nowrap font-display font-extrabold tracking-wide px-6"
                style={{
                  color: bannerColor,
                  fontSize: '28px',
                  animation: [
                    bannerSpeed > 0
                      ? `beresinMarqueePreview ${Math.max(3, bannerSpeed / 2)}s linear infinite`
                      : '',
                    bannerBlink ? 'beresinBlink 1s step-start infinite' : '',
                  ]
                    .filter(Boolean)
                    .join(', '),
                  margin: bannerSpeed === 0 ? '0 auto' : undefined,
                }}
              >
                {bannerText || 'Teks Banner'}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Warna Teks</label>
                <div className="flex gap-1.5">
                  {['#FACC15', '#FFFFFF', '#4ADE80', '#38BDF8', '#FB7185'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setBannerColor(c)}
                      className={`h-7 w-7 rounded-lg border-2 ${
                        bannerColor === c ? 'border-blue-600 scale-110' : 'border-slate-300'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
              <div>
                <label className="block font-semibold text-slate-600 mb-1">Latar Belakang</label>
                <div className="flex gap-1.5">
                  {['#090D16', '#1E3A8A', '#7F1D1D', '#064E3B', '#FFFFFF'].map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setBannerBg(c)}
                      className={`h-7 w-7 rounded-lg border-2 ${
                        bannerBg === c ? 'border-blue-600 scale-110' : 'border-slate-300'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="font-semibold text-slate-600">Ukuran Layar Penuh</span>
                  <span className="tabular-nums">{bannerSize}px</span>
                </div>
                <input
                  type="range"
                  min={56}
                  max={200}
                  value={bannerSize}
                  onChange={(e) => setBannerSize(Number(e.target.value))}
                  className="w-full accent-blue-700"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span className="font-semibold text-slate-600">Gerak Teks</span>
                  <span className="tabular-nums">
                    {bannerSpeed === 0 ? 'Diam' : `${bannerSpeed} dtk/putaran`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={20}
                  step={2}
                  value={bannerSpeed}
                  onChange={(e) => setBannerSpeed(Number(e.target.value))}
                  className="w-full accent-blue-700"
                />
              </div>
            </div>

            <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={bannerBlink}
                onChange={(e) => setBannerBlink(e.target.checked)}
                className="rounded border-slate-300 text-blue-600"
              />
              Kedipkan teks agar lebih mudah terlihat di keramaian
            </label>
          </div>

          {/* Softbox Video Call / Fill Light */}
          <div className="card-elevated p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <Sun className="h-4 w-4 text-amber-600" />
                Softbox Video Call (Fill Light Darurat)
              </h2>
              <button
                type="button"
                onClick={() => openFullscreenOverlay('softbox')}
                className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Nyalakan Layar Penuh
              </button>
            </div>

            <div
              className="h-28 rounded-xl border border-slate-200 flex items-center justify-center text-xs font-semibold text-slate-700 shadow-inner"
              style={{
                backgroundColor: kelvinToSoftboxColor(softboxKelvin, softboxBrightness),
              }}
            >
              Pratinjau Cahaya ({softboxKelvin}K · {softboxBrightness}%)
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  setSoftboxKelvin(3200);
                  setSoftboxBrightness(95);
                }}
                className="rounded-lg border border-slate-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-900"
              >
                Hangat Natural (3200K)
              </button>
              <button
                type="button"
                onClick={() => {
                  setSoftboxKelvin(4800);
                  setSoftboxBrightness(100);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-semibold text-slate-800"
              >
                Netral Studio (4800K)
              </button>
              <button
                type="button"
                onClick={() => {
                  setSoftboxKelvin(6500);
                  setSoftboxBrightness(100);
                }}
                className="rounded-lg border border-slate-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-900"
              >
                Putih Terang (6500K)
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="flex justify-between mb-1">
                  <span className="font-semibold text-slate-700">
                    Suhu Warna (Hangat ↔ Putih)
                  </span>
                  <span className="font-mono tabular-nums">{softboxKelvin} K</span>
                </div>
                <input
                  type="range"
                  min={2700}
                  max={6500}
                  step={100}
                  value={softboxKelvin}
                  onChange={(e) => setSoftboxKelvin(Number(e.target.value))}
                  className="w-full accent-amber-500"
                />
              </div>
              <div>
                <div className="flex justify-between mb-1">
                  <span className="font-semibold text-slate-700">Intensitas Cahaya</span>
                  <span className="font-mono tabular-nums">{softboxBrightness}%</span>
                </div>
                <input
                  type="range"
                  min={30}
                  max={100}
                  step={5}
                  value={softboxBrightness}
                  onChange={(e) => setSoftboxBrightness(Number(e.target.value))}
                  className="w-full accent-blue-700"
                />
              </div>
            </div>

            <p className="text-[11px] text-slate-500 leading-relaxed">
              Tips: Naikkan kecerahan layar HP/laptop maksimal lalu nyalakan mode layar penuh di depan wajah saat meeting malam hari.
            </p>
          </div>
        </div>
      )}

      {subTab === 'matrix' && (
        <div className="space-y-6">
          {/* Preset & Summary Top Bar */}
          <div className="card-elevated p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                  <Scale className="h-4 w-4 text-blue-700" />
                  Matriks Keputusan Berbobot (Bandingkan Pilihan)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tentukan bobot prioritas lalu beri skor tiap opsi (1–10) untuk mencari pilihan terbaik secara objektif.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {[
                  {
                    title: 'Pilih Tawaran Kerja',
                    crit: [
                      { id: 'c1', name: 'Gaji & Tunjangan', weight: 40 },
                      { id: 'c2', name: 'Jarak / WFH', weight: 25 },
                      { id: 'c3', name: 'Peluang Karier', weight: 20 },
                      { id: 'c4', name: 'Work-Life Balance', weight: 15 },
                    ],
                    opts: [
                      { id: 'o1', name: 'Perusahaan A', scores: { c1: 8, c2: 6, c3: 9, c4: 7 } },
                      { id: 'o2', name: 'Perusahaan B', scores: { c1: 7, c2: 9, c3: 7, c4: 9 } },
                      { id: 'o3', name: 'Startup C', scores: { c1: 9, c2: 10, c3: 8, c4: 6 } },
                    ],
                  },
                  {
                    title: 'Pilih Kos-Kosan',
                    crit: [
                      { id: 'c1', name: 'Harga Sewa', weight: 35 },
                      { id: 'c2', name: 'Jarak ke Kampus/Kantor', weight: 30 },
                      { id: 'c3', name: 'Fasilitas & Kebersihan', weight: 25 },
                      { id: 'c4', name: 'Keamanan & Parkir', weight: 10 },
                    ],
                    opts: [
                      { id: 'o1', name: 'Kos Melati', scores: { c1: 9, c2: 7, c3: 6, c4: 7 } },
                      { id: 'o2', name: 'Kos Senja', scores: { c1: 6, c2: 9, c3: 9, c4: 8 } },
                    ],
                  },
                  {
                    title: 'Beli Laptop / HP',
                    crit: [
                      { id: 'c1', name: 'Performa & Layar', weight: 35 },
                      { id: 'c2', name: 'Harga & Value', weight: 30 },
                      { id: 'c3', name: 'Daya Baterai', weight: 20 },
                      { id: 'c4', name: 'Garansi Resmi', weight: 15 },
                    ],
                    opts: [
                      { id: 'o1', name: 'Seri Pro', scores: { c1: 9, c2: 6, c3: 8, c4: 8 } },
                      { id: 'o2', name: 'Seri Standar', scores: { c1: 7, c2: 9, c3: 9, c4: 8 } },
                    ],
                  },
                ].map((preset) => (
                  <button
                    key={preset.title}
                    type="button"
                    onClick={() => {
                      setMatrixTitle(preset.title);
                      setCriteria(preset.crit);
                      setOptions(preset.opts);
                    }}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    {preset.title}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-end">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Judul Keputusan
                </label>
                <input
                  type="text"
                  value={matrixTitle}
                  onChange={(e) => setMatrixTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm font-semibold text-slate-900"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
                <span>
                  Total Bobot Kriteria:{' '}
                  <strong
                    className={`font-mono tabular-nums ${
                      matrixAnalysis.totalWeight === 100 ? 'text-emerald-700' : 'text-amber-700'
                    }`}
                  >
                    {matrixAnalysis.totalWeight}%
                  </strong>
                  {matrixAnalysis.totalWeight !== 100 && ' (otomatis dinormalisasi saat hitung)'}
                </span>
                {matrixAnalysis.totalWeight !== 100 && matrixAnalysis.totalWeight > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const total = matrixAnalysis.totalWeight;
                      setCriteria((prev) =>
                        prev.map((c) => ({
                          ...c,
                          weight: Math.round((c.weight / total) * 100),
                        }))
                      );
                    }}
                    className="rounded-lg bg-white border border-slate-200 px-2.5 py-1 text-[11px] font-semibold text-blue-700 hover:bg-blue-50"
                  >
                    Set ke 100%
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Ranked Results + Matrix Table */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Ranked Winner Cards */}
            <div className="lg:col-span-4 space-y-3">
              <div className="card-elevated p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-1.5">
                    <Trophy className="h-4 w-4 text-amber-600" />
                    Peringkat Pilihan Terbaik
                  </h3>
                  <button
                    type="button"
                    onClick={handleCopyMatrix}
                    className="text-xs font-semibold text-blue-700 hover:underline"
                  >
                    {matrixCopied ? 'Tersalin' : 'Salin'}
                  </button>
                </div>

                <div className="space-y-2.5">
                  {matrixAnalysis.ranked.map((opt, idx) => (
                    <div
                      key={opt.id}
                      className={`rounded-xl p-3.5 border ${
                        idx === 0
                          ? 'bg-[#0B1120] text-white border-slate-800'
                          : 'bg-slate-50/70 text-slate-900 border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <p
                            className={`text-[11px] font-semibold ${
                              idx === 0 ? 'text-blue-300' : 'text-slate-500'
                            }`}
                          >
                            Peringkat #{idx + 1}
                          </p>
                          <p className="font-display text-sm font-bold truncate">{opt.name}</p>
                        </div>
                        <span className="font-mono text-xl font-bold tabular-nums shrink-0">
                          {opt.totalScore}
                        </span>
                      </div>
                      <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200/30 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            idx === 0 ? 'bg-emerald-400' : 'bg-blue-600'
                          }`}
                          style={{ width: `${Math.min(100, opt.totalScore)}%` }}
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Interactive Matrix Editor */}
            <div className="lg:col-span-8 card-elevated p-5 sm:p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Tabel Bobot & Skor (Skala 1–10)
                </h3>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setCriteria((prev) => [
                        ...prev,
                        { id: `c_${Date.now()}`, name: `Kriteria ${prev.length + 1}`, weight: 10 },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Kriteria
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setOptions((prev) => [
                        ...prev,
                        {
                          id: `o_${Date.now()}`,
                          name: `Opsi ${String.fromCharCode(65 + prev.length)}`,
                          scores: {},
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Pilihan
                  </button>
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 text-slate-500">
                      <th className="py-2 pr-3 text-left font-semibold min-w-[170px]">
                        Kriteria & Bobot (%)
                      </th>
                      {options.map((opt) => (
                        <th key={opt.id} className="py-2 px-2 text-center min-w-[120px]">
                          <div className="flex items-center justify-center gap-1">
                            <input
                              type="text"
                              value={opt.name}
                              onChange={(e) =>
                                setOptions((prev) =>
                                  prev.map((o) =>
                                    o.id === opt.id ? { ...o, name: e.target.value } : o
                                  )
                                )
                              }
                              className="w-24 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-center font-bold text-slate-900"
                            />
                            {options.length > 2 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setOptions((prev) => prev.filter((o) => o.id !== opt.id))
                                }
                                aria-label={`Hapus ${opt.name}`}
                                className="p-1 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {criteria.map((c) => (
                      <tr key={c.id}>
                        <td className="py-2.5 pr-3">
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={c.name}
                              onChange={(e) =>
                                setCriteria((prev) =>
                                  prev.map((x) =>
                                    x.id === c.id ? { ...x, name: e.target.value } : x
                                  )
                                )
                              }
                              className="flex-1 min-w-[100px] rounded-lg border border-slate-200 bg-slate-50 px-2 py-1.5 text-xs font-medium text-slate-900"
                            />
                            <input
                              type="number"
                              min={0}
                              max={100}
                              value={c.weight}
                              onChange={(e) =>
                                setCriteria((prev) =>
                                  prev.map((x) =>
                                    x.id === c.id
                                      ? { ...x, weight: Math.max(0, Number(e.target.value) || 0) }
                                      : x
                                  )
                                )
                              }
                              title="Bobot prioritas"
                              className="w-14 rounded-lg border border-slate-200 bg-slate-50 px-1.5 py-1.5 text-right font-mono font-bold tabular-nums"
                            />
                            {criteria.length > 1 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setCriteria((prev) => prev.filter((x) => x.id !== c.id))
                                }
                                aria-label={`Hapus kriteria ${c.name}`}
                                className="p-1 text-slate-400 hover:text-rose-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                        {options.map((opt) => {
                          const val = opt.scores[c.id] ?? 5;
                          return (
                            <td key={opt.id} className="py-2.5 px-2 text-center">
                              <div className="flex flex-col items-center gap-1">
                                <input
                                  type="range"
                                  min={1}
                                  max={10}
                                  value={val}
                                  onChange={(e) => {
                                    const nextScore = Number(e.target.value);
                                    setOptions((prev) =>
                                      prev.map((o) =>
                                        o.id === opt.id
                                          ? { ...o, scores: { ...o.scores, [c.id]: nextScore } }
                                          : o
                                      )
                                    );
                                  }}
                                  className="w-24 accent-blue-700"
                                />
                                <span className="font-mono font-bold text-slate-900 tabular-nums">
                                  {val} / 10
                                </span>
                              </div>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Overlay for LED Banner or Softbox */}
      {fullscreenMode !== 'none' && (
        <div
          ref={overlayDivRef}
          onClick={closeFullscreenOverlay}
          className="fixed inset-0 z-50 flex items-center justify-center overflow-hidden cursor-pointer select-none"
          style={{
            backgroundColor:
              fullscreenMode === 'banner'
                ? bannerBg
                : kelvinToSoftboxColor(softboxKelvin, softboxBrightness),
          }}
        >
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              closeFullscreenOverlay();
            }}
            className="fixed top-5 right-5 z-10 inline-flex items-center gap-1.5 rounded-xl bg-black/55 px-3.5 py-2 text-xs font-semibold text-white backdrop-blur-xs hover:bg-black/75"
          >
            <X className="h-4 w-4" />
            Tutup (Esc)
          </button>

          {fullscreenMode === 'banner' ? (
            <div
              className="whitespace-nowrap font-display font-extrabold tracking-wide px-10 text-center"
              style={{
                color: bannerColor,
                fontSize: `${bannerSize}px`,
                animation: [
                  bannerSpeed > 0 ? `beresinMarquee ${bannerSpeed}s linear infinite` : '',
                  bannerBlink ? 'beresinBlink 1s step-start infinite' : '',
                ]
                  .filter(Boolean)
                  .join(', '),
              }}
            >
              {bannerText || 'Teks Banner'}
            </div>
          ) : (
            <div className="rounded-xl bg-black/25 px-4 py-2 text-xs font-medium text-white/90">
              Ketuk di mana saja atau tekan Esc untuk keluar
            </div>
          )}
        </div>
      )}
    </div>
  );
};
