import React, { useEffect, useMemo, useState } from 'react';
import {
  Briefcase,
  Check,
  CheckSquare,
  Copy,
  Luggage,
  Pause,
  Play,
  Plus,
  RotateCcw,
  ShoppingCart,
  Timer,
  Trash2,
} from 'lucide-react';

interface ChecklistToolProps {
  onRegisterPrimaryAction: (action: { label: string; onClick: () => void } | null) => void;
}

interface ChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

interface ChecklistBoard {
  id: string;
  title: string;
  category: string;
  items: ChecklistItem[];
  notes: string;
}

type FilterMode = 'all' | 'todo' | 'done';

const STORAGE_KEY = 'beresin_checklists_v1';

const STARTER_TEMPLATES: {
  id: string;
  title: string;
  category: string;
  icon: React.ComponentType<{ className?: string }>;
  items: string[];
  notes: string;
}[] = [
  {
    id: 'lamaran',
    title: 'Berkas Lamaran & Administrasi',
    category: 'Karier',
    icon: Briefcase,
    items: [
      'CV ATS terbaru (PDF maks 2 MB)',
      'Cover Letter / Surat Lamaran PDF',
      'Scan KTP & NPWP (jika diminta)',
      'Scan Ijazah & Transkrip Nilai dilegalisir',
      'Pas Foto latar merah/biru (3x4 & 4x6)',
      'Link / PDF Portofolio hasil karya',
      'SKCK & Surat Keterangan Sehat terbaru',
    ],
    notes: 'Gabungkan seluruh lampiran menjadi 1 PDF rapi jika HRD meminta single file.',
  },
  {
    id: 'packing',
    title: 'Packing Perjalanan',
    category: 'Travel',
    icon: Luggage,
    items: [
      'KTP / Paspor & e-tiket perjalanan',
      'Dompet, kartu e-money & uang tunai',
      'Charger HP, kabel data & powerbank',
      'Pakaian harian + pakaian dalam + jaket',
      'Peralatan mandi & skincare ukuran travel',
      'Obat pribadi, plester & minyak angin',
      'Kantong plastik untuk pakaian kotor',
    ],
    notes: 'Cek prakiraan cuaca kota tujuan sebelum menutup koper.',
  },
  {
    id: 'belanja',
    title: 'Belanja Bulanan Rumah',
    category: 'Rumah',
    icon: ShoppingCart,
    items: [
      'Beras, minyak goreng, gula & garam',
      'Bumbu dapur (bawang, kecap, saus)',
      'Telur, ayam / protein & mie instan',
      'Sabun mandi, sampo & pasta gigi',
      'Deterjen, pewangi & sabun cuci piring',
      'Tisu wajah, tisu dapur & kantong sampah',
      'Kopi, teh & camilan secukupnya',
    ],
    notes: 'Bandingkan harga per 100g/100ml di menu Belanja & Gaji sebelum checkout.',
  },
];

function createBoardFromTemplate(tplId: string): ChecklistBoard {
  const tpl = STARTER_TEMPLATES.find((t) => t.id === tplId) || STARTER_TEMPLATES[0];
  return {
    id: `${tpl.id}-${Date.now()}`,
    title: tpl.title,
    category: tpl.category,
    items: tpl.items.map((text, idx) => ({
      id: `${Date.now()}-${idx}`,
      text,
      done: false,
    })),
    notes: tpl.notes,
  };
}

function loadInitialBoards(): ChecklistBoard[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ChecklistBoard[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }
  } catch {
    // Fallback to starters
  }
  return STARTER_TEMPLATES.map((t) => createBoardFromTemplate(t.id));
}

export const ChecklistTool: React.FC<ChecklistToolProps> = ({ onRegisterPrimaryAction }) => {
  const [boards, setBoards] = useState<ChecklistBoard[]>(loadInitialBoards);
  const [activeBoardId, setActiveBoardId] = useState<string>(() => loadInitialBoards()[0].id);
  const [newItemText, setNewItemText] = useState('');
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [waCopied, setWaCopied] = useState(false);

  // Pomodoro Focus Timer State
  const [pomoMode, setPomoMode] = useState<'focus' | 'short' | 'long'>('focus');
  const [pomoSeconds, setPomoSeconds] = useState<number>(25 * 60);
  const [pomoRunning, setPomoRunning] = useState<boolean>(false);
  const [pomoSessions, setPomoSessions] = useState<number>(0);

  const playChime = () => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      [0, 0.22].forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.value = idx === 0 ? 660 : 880;
        gain.gain.setValueAtTime(0.12, ctx.currentTime + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + offset + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + offset);
        osc.stop(ctx.currentTime + offset + 0.35);
      });
    } catch {
      // Ignore Web Audio blocks
    }
  };

  useEffect(() => {
    if (!pomoRunning) return;
    const id = window.setInterval(() => {
      setPomoSeconds((prev) => {
        if (prev <= 1) {
          setPomoRunning(false);
          playChime();
          if (pomoMode === 'focus') {
            setPomoSessions((s) => s + 1);
            setPomoMode('short');
            return 5 * 60;
          }
          setPomoMode('focus');
          return 25 * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [pomoRunning, pomoMode]);

  const switchPomoMode = (mode: 'focus' | 'short' | 'long') => {
    setPomoRunning(false);
    setPomoMode(mode);
    setPomoSeconds(mode === 'focus' ? 25 * 60 : mode === 'short' ? 5 * 60 : 15 * 60);
  };

  const pomoDisplay = `${String(Math.floor(pomoSeconds / 60)).padStart(2, '0')}:${String(
    pomoSeconds % 60
  ).padStart(2, '0')}`;

  // Save changes to localStorage
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(boards));
    } catch {
      // Ignore storage quota issues
    }
  }, [boards]);

  const activeBoard = useMemo(
    () => boards.find((b) => b.id === activeBoardId) || boards[0],
    [boards, activeBoardId]
  );

  const updateActiveBoard = (updater: (board: ChecklistBoard) => ChecklistBoard) => {
    if (!activeBoard) return;
    setBoards((prev) => prev.map((b) => (b.id === activeBoard.id ? updater(b) : b)));
  };

  const handleAddItem = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newItemText.trim();
    if (!trimmed) return;
    updateActiveBoard((b) => ({
      ...b,
      items: [...b.items, { id: String(Date.now()), text: trimmed, done: false }],
    }));
    setNewItemText('');
  };

  const handleAddTemplateBoard = (tplId: string) => {
    const next = createBoardFromTemplate(tplId);
    setBoards((prev) => [next, ...prev]);
    setActiveBoardId(next.id);
    setFilterMode('all');
  };

  const handleCreateBlankBoard = () => {
    const next: ChecklistBoard = {
      id: `custom-${Date.now()}`,
      title: 'Daftar Catatan Baru',
      category: 'Kustom',
      items: [{ id: String(Date.now()), text: 'Tulis item pertama di sini', done: false }],
      notes: '',
    };
    setBoards((prev) => [next, ...prev]);
    setActiveBoardId(next.id);
    setFilterMode('all');
  };

  const handleDeleteBoard = (id: string) => {
    if (boards.length <= 1) return;
    const filtered = boards.filter((b) => b.id !== id);
    setBoards(filtered);
    if (activeBoardId === id && filtered[0]) {
      setActiveBoardId(filtered[0].id);
    }
  };

  const doneCount = activeBoard ? activeBoard.items.filter((i) => i.done).length : 0;
  const totalCount = activeBoard ? activeBoard.items.length : 0;
  const progressPct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const visibleItems = useMemo(() => {
    if (!activeBoard) return [];
    if (filterMode === 'todo') return activeBoard.items.filter((i) => !i.done);
    if (filterMode === 'done') return activeBoard.items.filter((i) => i.done);
    return activeBoard.items;
  }, [activeBoard, filterMode]);

  const handleCopyToWa = async () => {
    if (!activeBoard) return;
    const lines = [
      `*${activeBoard.title}* (${doneCount}/${totalCount} selesai)`,
      '',
      ...activeBoard.items.map((item) => `${item.done ? '✅' : '⬜'} ${item.text}`),
    ];
    if (activeBoard.notes.trim()) {
      lines.push('', `Catatan: ${activeBoard.notes.trim()}`);
    }
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setWaCopied(true);
      window.setTimeout(() => setWaCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  useEffect(() => {
    onRegisterPrimaryAction({
      label: waCopied ? 'Checklist Tersalin' : 'Salin ke WhatsApp',
      onClick: handleCopyToWa,
    });
  }, [waCopied, activeBoard, onRegisterPrimaryAction]);

  useEffect(() => {
    return () => onRegisterPrimaryAction(null);
  }, [onRegisterPrimaryAction]);

  if (!activeBoard) return null;

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="hero-dark-banner px-6 py-6 sm:px-8 sm:py-7 text-white">
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-500/20 border border-blue-400/30 px-2.5 py-1 text-xs font-medium text-blue-200 mb-3">
              <CheckSquare className="h-3.5 w-3.5" />
              Tersimpan Otomatis di Perangkat
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Checklist & Catatan Instan
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Papan checklist ringan dengan template berkas lamaran, packing perjalanan, dan belanja bulanan yang siap dicentang dan disalin ke WhatsApp.
            </p>
          </div>

          <button
            type="button"
            onClick={handleCreateBlankBoard}
            className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-500 self-start lg:self-auto whitespace-nowrap shrink-0"
          >
            <Plus className="h-4 w-4" />
            Buat Papan Kosong
          </button>
        </div>
      </div>

      {/* Starter Templates Quick Bar */}
      <div className="card-elevated p-4 sm:p-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-slate-900">Tambah Cepat dari Template Siap Pakai</p>
            <p className="text-[11px] text-slate-500">
              Klik untuk membuat papan checklist baru yang langsung terisi.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {STARTER_TEMPLATES.map((tpl) => {
              const Icon = tpl.icon;
              return (
                <button
                  key={tpl.id}
                  type="button"
                  onClick={() => handleAddTemplateBoard(tpl.id)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:border-blue-300 hover:bg-blue-50/70 hover:text-blue-900 transition-colors"
                >
                  <Icon className="h-3.5 w-3.5 text-blue-700" />
                  + {tpl.title}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Board List */}
        <div className="lg:col-span-4 space-y-2.5">
          <p className="text-xs font-semibold uppercase tracking-wider text-slate-500 px-1">
            Daftar Papan Anda ({boards.length})
          </p>
          {boards.map((board) => {
            const active = board.id === activeBoard.id;
            const bDone = board.items.filter((i) => i.done).length;
            const bTotal = board.items.length;
            return (
              <div
                key={board.id}
                className={`group rounded-2xl border p-3.5 transition-all flex items-start justify-between gap-2 ${
                  active
                    ? 'border-blue-600 bg-white shadow-sm'
                    : 'border-slate-200 bg-white/80 hover:border-slate-300'
                }`}
              >
                <button
                  type="button"
                  onClick={() => setActiveBoardId(board.id)}
                  className="flex-1 text-left min-w-0"
                >
                  <div className="flex items-center gap-2 mb-1">
                    <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                      {board.category}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                      {bDone}/{bTotal}
                    </span>
                  </div>
                  <p
                    className={`font-display text-sm font-bold truncate ${
                      active ? 'text-blue-800' : 'text-slate-900'
                    }`}
                  >
                    {board.title || 'Tanpa Judul'}
                  </p>
                </button>
                {boards.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleDeleteBoard(board.id)}
                    aria-label="Hapus papan"
                    className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>

        {/* Right: Pomodoro Focus Timer + Active Checklist Workspace */}
        <div className="lg:col-span-8 space-y-5">
          {/* Compact Pomodoro Timer Bar */}
          <div className="card-elevated px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#0B1120] text-white shrink-0">
                <Timer className="h-5 w-5 text-blue-400" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="font-display text-sm font-bold text-slate-900">
                    Timer Fokus (Pomodoro)
                  </p>
                  <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                    · {pomoSessions} sesi selesai
                  </span>
                </div>
                <div className="flex items-center gap-1 mt-1">
                  {(
                    [
                      { id: 'focus', label: 'Fokus 25m' },
                      { id: 'short', label: 'Istirahat 5m' },
                      { id: 'long', label: 'Jeda 15m' },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => switchPomoMode(m.id)}
                      className={`rounded-md px-2 py-0.5 text-[11px] font-semibold ${
                        pomoMode === m.id
                          ? 'bg-blue-50 text-blue-800 border border-blue-200'
                          : 'text-slate-500 hover:bg-slate-100'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              <span className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {pomoDisplay}
              </span>
              <button
                type="button"
                onClick={() => setPomoRunning((r) => !r)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold text-white ${
                  pomoRunning ? 'bg-amber-600 hover:bg-amber-700' : 'bg-blue-700 hover:bg-blue-800'
                }`}
              >
                {pomoRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                {pomoRunning ? 'Jeda' : 'Mulai'}
              </button>
              <button
                type="button"
                onClick={() => switchPomoMode(pomoMode)}
                aria-label="Reset timer"
                className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div className="card-elevated p-5 sm:p-6 space-y-5">
            {/* Title + Progress */}
            <div className="space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <input
                  type="text"
                  value={activeBoard.title}
                  onChange={(e) =>
                    updateActiveBoard((b) => ({ ...b, title: e.target.value }))
                  }
                  className="flex-1 font-display text-xl font-bold text-slate-900 bg-transparent border-b border-transparent focus:border-blue-600 focus:outline-none"
                />
                <span className="inline-flex items-center gap-1.5 rounded-md bg-emerald-50 border border-emerald-200 px-2.5 py-1 text-xs font-semibold text-emerald-700 tabular-nums self-start sm:self-auto">
                  <Check className="h-3.5 w-3.5" />
                  {doneCount} / {totalCount} Selesai ({progressPct}%)
                </span>
              </div>

              <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                <div
                  className="h-full bg-blue-600 transition-all duration-300"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {/* Add Item Form + Filter */}
            <div className="flex flex-col sm:flex-row gap-3">
              <form onSubmit={handleAddItem} className="flex-1 flex gap-2">
                <input
                  type="text"
                  value={newItemText}
                  onChange={(e) => setNewItemText(e.target.value)}
                  placeholder="Ketik item baru lalu tekan Enter..."
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  Tambah
                </button>
              </form>

              <div className="inline-flex rounded-xl bg-slate-100 p-1 self-start">
                {(
                  [
                    { id: 'all', label: 'Semua' },
                    { id: 'todo', label: 'Belum' },
                    { id: 'done', label: 'Selesai' },
                  ] as const
                ).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilterMode(f.id)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                      filterMode === f.id
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Items List */}
            <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-xl overflow-hidden bg-white">
              {visibleItems.length === 0 ? (
                <p className="p-6 text-center text-xs text-slate-500">
                  Tidak ada item pada filter ini.
                </p>
              ) : (
                visibleItems.map((item) => (
                  <div
                    key={item.id}
                    className={`flex items-center gap-3 px-3.5 py-2.5 transition-colors ${
                      item.done ? 'bg-slate-50/70' : 'hover:bg-slate-50/50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={item.done}
                      onChange={() =>
                        updateActiveBoard((b) => ({
                          ...b,
                          items: b.items.map((x) =>
                            x.id === item.id ? { ...x, done: !x.done } : x
                          ),
                        }))
                      }
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 cursor-pointer"
                    />
                    <input
                      type="text"
                      value={item.text}
                      onChange={(e) =>
                        updateActiveBoard((b) => ({
                          ...b,
                          items: b.items.map((x) =>
                            x.id === item.id ? { ...x, text: e.target.value } : x
                          ),
                        }))
                      }
                      className={`flex-1 bg-transparent text-sm focus:outline-none ${
                        item.done ? 'line-through text-slate-400' : 'text-slate-800'
                      }`}
                    />
                    <button
                      type="button"
                      onClick={() =>
                        updateActiveBoard((b) => ({
                          ...b,
                          items: b.items.filter((x) => x.id !== item.id),
                        }))
                      }
                      aria-label="Hapus item"
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>

            {/* Free Notes */}
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Catatan Bebas
              </label>
              <textarea
                rows={3}
                value={activeBoard.notes}
                onChange={(e) =>
                  updateActiveBoard((b) => ({ ...b, notes: e.target.value }))
                }
                placeholder="Tambahkan catatan penting, nomor rekening, pengingat jam berangkat, dsb..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-800 focus:border-blue-600 focus:bg-white focus:outline-none"
              />
            </div>

            {/* Footer Controls */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1 border-t border-slate-100">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() =>
                    updateActiveBoard((b) => ({
                      ...b,
                      items: b.items.map((i) => ({ ...i, done: false })),
                    }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Centang
                </button>
                <button
                  type="button"
                  onClick={() =>
                    updateActiveBoard((b) => ({
                      ...b,
                      items: b.items.filter((i) => !i.done),
                    }))
                  }
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Hapus yg Selesai
                </button>
              </div>

              <button
                type="button"
                onClick={handleCopyToWa}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                {waCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                {waCopied ? 'Tersalin ke Clipboard!' : 'Salin ke WhatsApp'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
