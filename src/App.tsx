import React, { useCallback, useRef, useState } from 'react';
import {
  Briefcase,
  Calculator,
  CheckSquare,
  ChevronRight,
  Clock,
  Disc3,
  FileText,
  Image as ImageIcon,
  Menu,
  MessageSquareQuote,
  Music,
  QrCode,
  Receipt,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import { CareerHubTool } from './components/CareerHubTool';
import { ChecklistTool } from './components/ChecklistTool';
import { CreativeStudioTool } from './components/CreativeStudioTool';
import { DigitalHacksTool } from './components/DigitalHacksTool';
import { FinanceCalcTool } from './components/FinanceCalcTool';
import { MediaStudioTool } from './components/MediaStudioTool';
import { ReviewTestimonialTool } from './components/ReviewTestimonialTool';
import { SellerAdminGenTool } from './components/SellerAdminGenTool';
import { SocialContentGenTool } from './components/SocialContentGenTool';
import { SocialHacksTool } from './components/SocialHacksTool';
import { SplitBillTool } from './components/SplitBillTool';
import { TextToolsModule } from './components/TextToolsModule';
import { TimeConverterTool } from './components/TimeConverterTool';
import { WaQrTool } from './components/WaQrTool';
import { WorkspaceModule } from './types';

interface NavModuleConfig {
  id: WorkspaceModule;
  group: 'harian' | 'hacks' | 'dokumen';
  label: string;
  shortDesc: string;
  breadcrumb: string;
  icon: React.ComponentType<{ className?: string }>;
}

const MODULES: NavModuleConfig[] = [
  {
    id: 'patungan',
    group: 'harian',
    label: 'Patungan & Split Bill',
    shortDesc: 'Rincian, bagi rata, struk PNG & WA',
    breadcrumb: 'Patungan & Split Bill',
    icon: Receipt,
  },
  {
    id: 'wa-qr',
    group: 'harian',
    label: 'WA, QR & Link',
    shortDesc: 'Link wa.me, QR Wi-Fi & vCard PNG',
    breadcrumb: 'Generator WA, QR & Link Instan',
    icon: QrCode,
  },
  {
    id: 'finansial',
    group: 'harian',
    label: 'Belanja, Gaji & HPP',
    shortDesc: 'Satuan, promo, gaji, cicilan & HPP toko',
    breadcrumb: 'Kalkulator Belanja, Gaji, Cicilan & HPP',
    icon: Calculator,
  },
  {
    id: 'checklist',
    group: 'harian',
    label: 'Checklist & Pomodoro',
    shortDesc: 'Daftar tugas, timer fokus & salin WA',
    breadcrumb: 'Checklist & Timer Fokus',
    icon: CheckSquare,
  },
  {
    id: 'waktu-konverter',
    group: 'harian',
    label: 'Tanggal, Waktu & Anti-Telat',
    shortDesc: 'Umur, anti-telat, zona waktu, satuan',
    breadcrumb: 'Tanggal, Waktu, Anti-Telat & Konverter',
    icon: Clock,
  },
  {
    id: 'hacks-sosial',
    group: 'hacks',
    label: 'Hacks Sosial & Keputusan',
    shortDesc: 'Roda putar, arisan, matriks, LED',
    breadcrumb: 'Hacks Sosial, Matriks & Layar Penuh',
    icon: Disc3,
  },
  {
    id: 'hacks-digital',
    group: 'hacks',
    label: 'Hacks Digital & Produktivitas',
    shortDesc: 'Bersih link, utas, dikte, resep, napas',
    breadcrumb: 'Hacks Digital & Media Sosial',
    icon: Sparkles,
  },
  {
    id: 'sosmed-konten',
    group: 'hacks',
    label: 'Generator Sosmed & Konten',
    shortDesc: 'Font bio, avatar inisial & nama toko',
    breadcrumb: 'Generator Sosmed & Konten',
    icon: Type,
  },
  {
    id: 'jualan-admin',
    group: 'hacks',
    label: 'Generator Jualan & Admin',
    shortDesc: 'Pricelist, barcode, UTM & dummy ID',
    breadcrumb: 'Generator Jualan, Barcode & Data',
    icon: ShoppingBag,
  },
  {
    id: 'ulasan-ucapan',
    group: 'hacks',
    label: 'Ulasan, Testimoni & Ucapan',
    shortDesc: 'Ulasan 5 kategori, kartu PNG & ucapan',
    breadcrumb: 'Ulasan, Kartu Testimoni & Ucapan',
    icon: MessageSquareQuote,
  },
  {
    id: 'studio',
    group: 'dokumen',
    label: 'Olah Gambar, OCR & PDF',
    shortDesc: 'Scan dokumen, OCR teks, TTD, pas foto',
    breadcrumb: 'Olah Gambar, OCR & PDF',
    icon: ImageIcon,
  },
  {
    id: 'kreatif',
    group: 'dokumen',
    label: 'Audio & Desain Kreatif',
    shortDesc: 'Potong audio, palet warna & quote card',
    breadcrumb: 'Studio Audio & Desain Kreatif',
    icon: Music,
  },
  {
    id: 'teks',
    group: 'dokumen',
    label: 'Teks, Surat & Kuitansi',
    shortDesc: 'Draf surat, kuitansi PDF, bersih teks',
    breadcrumb: 'Alat Teks & Template Dokumen',
    icon: FileText,
  },
  {
    id: 'karier',
    group: 'dokumen',
    label: 'CV ATS & Lamaran',
    shortDesc: 'CV PDF, cover letter & tracker',
    breadcrumb: 'CV ATS & Lamaran',
    icon: Briefcase,
  },
];

const NAV_GROUPS: { id: 'harian' | 'hacks' | 'dokumen'; title: string }[] = [
  { id: 'harian', title: 'Utilitas Harian' },
  { id: 'hacks', title: 'Hacks Sosial & Digital' },
  { id: 'dokumen', title: 'Media, Dokumen & Karier' },
];

const BrandMark: React.FC = () => (
  <svg viewBox="0 0 32 32" className="h-8 w-8 shrink-0" aria-hidden="true">
    <defs>
      <linearGradient id="beresinLogoGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#3B82F6" />
        <stop offset="100%" stopColor="#1D4ED8" />
      </linearGradient>
    </defs>
    <rect width="32" height="32" rx="9" fill="url(#beresinLogoGrad)" />
    <path
      d="M10 10.5h7.6a2.8 2.8 0 0 1 0 5.6H10v-5.6Zm0 5.6h8.2a2.9 2.9 0 0 1 0 5.8H10v-5.8Z"
      className="fill-none stroke-white"
      strokeWidth="2.2"
      strokeLinejoin="round"
    />
  </svg>
);

export default function App() {
  const [activeModule, setActiveModule] = useState<WorkspaceModule>('patungan');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const primaryActionOnClickRef = useRef<(() => void) | null>(null);
  const [primaryActionLabel, setPrimaryActionLabel] = useState<string | null>(null);

  const registerPrimaryAction = useCallback(
    (action: { label: string; onClick: () => void } | null) => {
      primaryActionOnClickRef.current = action ? action.onClick : null;
      const nextLabel = action ? action.label : null;
      setPrimaryActionLabel((prev) => (prev === nextLabel ? prev : nextLabel));
    },
    []
  );

  const currentModule = MODULES.find((m) => m.id === activeModule) || MODULES[0];

  const handleSwitchModule = (id: WorkspaceModule) => {
    setActiveModule(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#EEF2F6] text-slate-900 flex">
      {/* Desktop Sidebar (268px Obsidian Slate) */}
      <aside className="no-print hidden lg:flex lg:w-[268px] lg:flex-col lg:fixed lg:inset-y-0 bg-[#0B1120] text-slate-100 border-r border-slate-800/80 shadow-xl">
        <div className="flex h-16 items-center justify-between px-6 border-b border-slate-800/80">
          <button
            type="button"
            onClick={() => handleSwitchModule('patungan')}
            className="inline-flex items-center gap-3 text-left whitespace-nowrap shrink-0"
          >
            <BrandMark />
            <span className="font-display text-lg font-bold tracking-tight text-white">
              Beresin
            </span>
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-4 py-5 space-y-5" aria-label="Menu Utama">
          {NAV_GROUPS.map((group) => (
            <div key={group.id} className="space-y-1.5">
              <p className="px-3 pb-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                {group.title}
              </p>
              {MODULES.filter((m) => m.group === group.id).map((mod) => {
                const Icon = mod.icon;
                const active = activeModule === mod.id;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => handleSwitchModule(mod.id)}
                    className={`group w-full flex items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-all ${
                      active
                        ? 'bg-gradient-to-r from-blue-600 to-blue-700 text-white shadow-md shadow-blue-950/40'
                        : 'text-slate-300 hover:bg-slate-800/80 hover:text-white'
                    }`}
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg transition-colors ${
                          active
                            ? 'bg-white/20 text-white'
                            : 'bg-slate-800/90 text-slate-300 group-hover:bg-slate-700'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold leading-tight truncate">{mod.label}</p>
                        <p
                          className={`mt-0.5 text-xs truncate ${
                            active ? 'text-blue-100' : 'text-slate-400'
                          }`}
                        >
                          {mod.shortDesc}
                        </p>
                      </div>
                    </div>
                    {active && <ChevronRight className="h-4 w-4 shrink-0 text-blue-200" />}
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <div className="p-4 border-t border-slate-800/80">
          <div className="rounded-xl border border-slate-800 bg-slate-900/80 p-3.5">
            <div className="flex items-start gap-2.5 text-xs text-slate-300">
              <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-blue-500/15 text-blue-400">
                <ShieldCheck className="h-3.5 w-3.5" />
              </div>
              <p className="leading-relaxed text-slate-400">
                Foto, QR, tanda tangan PDF & dokumen diproses lokal di browser. Catatan dan CV tersimpan di perangkat Anda.
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-[1px]"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-[#0B1120] text-slate-100 border-r border-slate-800">
            <div className="flex h-16 items-center justify-between px-5 border-b border-slate-800 shrink-0">
              <div className="inline-flex items-center gap-2.5">
                <BrandMark />
                <span className="font-display text-lg font-bold tracking-tight text-white">
                  Beresin
                </span>
              </div>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup navigasi"
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-4">
              {NAV_GROUPS.map((group) => (
                <div key={group.id} className="space-y-1">
                  <p className="px-3 pb-0.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                    {group.title}
                  </p>
                  {MODULES.filter((m) => m.group === group.id).map((mod) => {
                    const Icon = mod.icon;
                    const active = activeModule === mod.id;
                    return (
                      <button
                        key={mod.id}
                        type="button"
                        onClick={() => handleSwitchModule(mod.id)}
                        className={`w-full flex items-start gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${
                          active
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                        }`}
                      >
                        <div
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            active ? 'bg-white/20 text-white' : 'bg-slate-800 text-slate-300'
                          }`}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold leading-tight">{mod.label}</p>
                          <p
                            className={`mt-0.5 text-xs ${
                              active ? 'text-blue-100' : 'text-slate-400'
                            }`}
                          >
                            {mod.shortDesc}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              ))}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:pl-[268px] min-w-0">
        {/* Top Bar Contract: Breadcrumb on left + 1 Contextual Primary Action on right */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-6 border-b border-slate-200/80 bg-white/95 backdrop-blur-sm px-4 sm:px-8 shadow-[0_1px_8px_rgba(15,23,42,0.04)]">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Buka menu alat"
              className="lg:hidden rounded-lg p-2 -ml-2 text-slate-600 hover:bg-slate-100"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-display font-bold text-slate-900 lg:hidden whitespace-nowrap">
                Beresin
              </span>
              <span className="hidden lg:inline text-slate-400 whitespace-nowrap">Beresin</span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-semibold text-slate-900 truncate">
                {currentModule.breadcrumb}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {primaryActionLabel && (
              <button
                type="button"
                onClick={() => primaryActionOnClickRef.current?.()}
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white shadow-sm hover:bg-blue-800 whitespace-nowrap shrink-0 transition-colors"
              >
                {primaryActionLabel}
              </button>
            )}
          </div>
        </header>

        {/* Workspace Viewport */}
        <main className="flex-1 mx-auto w-full max-w-[1320px] px-4 py-6 sm:px-8 sm:py-8">
          {activeModule === 'patungan' && (
            <SplitBillTool onRegisterPrimaryAction={registerPrimaryAction} />
          )}
          {activeModule === 'wa-qr' && (
            <WaQrTool onRegisterPrimaryAction={registerPrimaryAction} />
          )}
          {activeModule === 'finansial' && (
            <FinanceCalcTool onRegisterPrimaryAction={registerPrimaryAction} />
          )}
          {activeModule === 'checklist' && (
            <ChecklistTool onRegisterPrimaryAction={registerPrimaryAction} />
          )}
          {activeModule === 'waktu-konverter' && (
            <TimeConverterTool onRegisterPrimaryAction={registerPrimaryAction} />
          )}
          {activeModule === 'hacks-sosial' && (
            <SocialHacksTool onRegisterPrimaryAction={registerPrimaryAction} />
          )}
          {activeModule === 'hacks-digital' && (
            <DigitalHacksTool onRegisterPrimaryAction={registerPrimaryAction} />
          )}
          {activeModule === 'sosmed-konten' && (
            <SocialContentGenTool onRegisterPrimaryAction={registerPrimaryAction} />
          )}
          {activeModule === 'jualan-admin' && (
            <SellerAdminGenTool onRegisterPrimaryAction={registerPrimaryAction} />
          )}
          {activeModule === 'ulasan-ucapan' && (
            <ReviewTestimonialTool onRegisterPrimaryAction={registerPrimaryAction} />
          )}
          {activeModule === 'studio' && (
            <MediaStudioTool onRegisterPrimaryAction={registerPrimaryAction} />
          )}
          {activeModule === 'kreatif' && (
            <CreativeStudioTool onRegisterPrimaryAction={registerPrimaryAction} />
          )}
          {activeModule === 'teks' && (
            <TextToolsModule onRegisterPrimaryAction={registerPrimaryAction} />
          )}
          {activeModule === 'karier' && (
            <CareerHubTool onRegisterPrimaryAction={registerPrimaryAction} />
          )}
        </main>
      </div>
    </div>
  );
}
