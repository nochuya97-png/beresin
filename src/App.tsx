import React, { useCallback, useState } from 'react';
import {
  Briefcase,
  Image as ImageIcon,
  Menu,
  Receipt,
  ShieldCheck,
  X,
} from 'lucide-react';
import { CareerHubTool } from './components/CareerHubTool';
import { MediaStudioTool } from './components/MediaStudioTool';
import { SplitBillTool } from './components/SplitBillTool';
import { WorkspaceModule } from './types';

interface NavModuleConfig {
  id: WorkspaceModule;
  label: string;
  shortDesc: string;
  breadcrumb: string;
  icon: React.ComponentType<{ className?: string }>;
}

const MODULES: NavModuleConfig[] = [
  {
    id: 'patungan',
    label: 'Patungan & Split Bill',
    shortDesc: 'Hitung pajak, servis, & teks WA',
    breadcrumb: 'Patungan & Split Bill',
    icon: Receipt,
  },
  {
    id: 'studio',
    label: 'Olah Gambar & PDF',
    shortDesc: 'Kompres, enhance, grid foto, PDF',
    breadcrumb: 'Olah Gambar & PDF',
    icon: ImageIcon,
  },
  {
    id: 'karier',
    label: 'CV ATS & Lamaran',
    shortDesc: 'Buat & perbagus CV PDF, lamaran',
    breadcrumb: 'CV ATS & Lamaran',
    icon: Briefcase,
  },
];

export default function App() {
  const [activeModule, setActiveModule] = useState<WorkspaceModule>('patungan');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [primaryAction, setPrimaryAction] = useState<{
    label: string;
    onClick: () => void;
  } | null>(null);

  const registerPrimaryAction = useCallback(
    (action: { label: string; onClick: () => void } | null) => {
      setPrimaryAction(action);
    },
    []
  );

  const currentModule = MODULES.find((m) => m.id === activeModule) || MODULES[0];

  const handleSwitchModule = (id: WorkspaceModule) => {
    setActiveModule(id);
    setMobileMenuOpen(false);
  };

  return (
    <div className="min-h-screen bg-[#F8F9FA] text-slate-900 flex">
      {/* Desktop Sidebar (248px) */}
      <aside className="no-print hidden lg:flex lg:w-[248px] lg:flex-col lg:fixed lg:inset-y-0 border-r border-slate-200 bg-white">
        <div className="flex h-16 items-center px-6 border-b border-slate-100">
          <button
            type="button"
            onClick={() => handleSwitchModule('patungan')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
          >
            Beresin
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1" aria-label="Menu Utama">
          <p className="px-3 pb-2 text-xs font-medium text-slate-400">Alat Harian</p>
          {MODULES.map((mod) => {
            const Icon = mod.icon;
            const active = activeModule === mod.id;
            return (
              <button
                key={mod.id}
                type="button"
                onClick={() => handleSwitchModule(mod.id)}
                className={`w-full flex items-start gap-3 rounded-lg px-3 py-2.5 text-left transition-colors ${
                  active
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-700 hover:bg-slate-100/80 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 mt-0.5 shrink-0 ${
                    active ? 'text-white' : 'text-slate-500'
                  }`}
                />
                <div className="min-w-0">
                  <p className="text-sm font-medium leading-tight truncate">{mod.label}</p>
                  <p
                    className={`mt-0.5 text-xs truncate ${
                      active ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {mod.shortDesc}
                  </p>
                </div>
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-100 px-5 py-4">
          <div className="flex items-start gap-2.5 text-xs text-slate-500">
            <ShieldCheck className="h-4 w-4 text-slate-400 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              Catatan tersimpan di perangkat Anda. Olah gambar & kompres PDF diproses lokal di browser.
            </p>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="no-print fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-white border-r border-slate-200">
            <div className="flex h-16 items-center justify-between px-5 border-b border-slate-100">
              <span className="font-display text-lg font-bold tracking-tight text-slate-900">
                Beresin
              </span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Tutup navigasi"
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1">
              {MODULES.map((mod) => {
                const Icon = mod.icon;
                const active = activeModule === mod.id;
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => handleSwitchModule(mod.id)}
                    className={`w-full flex items-start gap-3 rounded-lg px-3 py-3 text-left transition-colors ${
                      active ? 'bg-slate-900 text-white' : 'text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    <Icon
                      className={`h-4 w-4 mt-0.5 shrink-0 ${
                        active ? 'text-white' : 'text-slate-500'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-sm font-medium leading-tight">{mod.label}</p>
                      <p
                        className={`mt-0.5 text-xs ${
                          active ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {mod.shortDesc}
                      </p>
                    </div>
                  </button>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:pl-[248px] min-w-0">
        {/* Top Bar Contract: Breadcrumb on left + 1 Contextual Primary Action on right */}
        <header className="no-print sticky top-0 z-30 flex h-16 items-center justify-between gap-6 border-b border-slate-200 bg-white/95 backdrop-blur-xs px-4 sm:px-8">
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
              <span className="font-display font-semibold text-slate-900 lg:hidden whitespace-nowrap">
                Beresin
              </span>
              <span className="hidden lg:inline text-slate-400 whitespace-nowrap">Beresin</span>
              <span className="text-slate-300" aria-hidden="true">
                /
              </span>
              <span className="font-medium text-slate-900 truncate">
                {currentModule.breadcrumb}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {primaryAction && (
              <button
                type="button"
                onClick={primaryAction.onClick}
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0 transition-colors"
              >
                {primaryAction.label}
              </button>
            )}
          </div>
        </header>

        {/* Workspace Viewport */}
        <main className="flex-1 mx-auto w-full max-w-[1280px] px-4 py-6 sm:px-8 sm:py-8">
          {activeModule === 'patungan' && (
            <SplitBillTool onRegisterPrimaryAction={registerPrimaryAction} />
          )}
          {activeModule === 'studio' && (
            <MediaStudioTool onRegisterPrimaryAction={registerPrimaryAction} />
          )}
          {activeModule === 'karier' && (
            <CareerHubTool onRegisterPrimaryAction={registerPrimaryAction} />
          )}
        </main>
      </div>
    </div>
  );
}
