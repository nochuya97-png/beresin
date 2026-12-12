import React, { useEffect, useState } from 'react';
import { Palette, Quote, Scissors, Sparkles } from 'lucide-react';
import { AudioTrimmerPanel } from './AudioTrimmerPanel';
import { ColorPalettePanel } from './ColorPalettePanel';
import { QuoteCardPanel } from './QuoteCardPanel';

interface CreativeStudioToolProps {
  onRegisterPrimaryAction: (action: { label: string; onClick: () => void } | null) => void;
}

type CreativeSubTab = 'audio' | 'palette' | 'quote';

export const CreativeStudioTool: React.FC<CreativeStudioToolProps> = ({
  onRegisterPrimaryAction,
}) => {
  const [subTab, setSubTab] = useState<CreativeSubTab>('audio');

  useEffect(() => {
    return () => onRegisterPrimaryAction(null);
  }, [onRegisterPrimaryAction]);

  return (
    <div className="space-y-6">
      <div className="hero-dark-banner px-6 py-6 sm:px-8 sm:py-7 text-white">
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-500/20 border border-blue-400/30 px-2.5 py-1 text-xs font-medium text-blue-200 mb-3">
              <Sparkles className="h-3.5 w-3.5" />
              Audio & Desain Konten Lokal
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Studio Audio & Desain Kreatif
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Potong lagu/rekaman suara jadi nada dering, ekstrak palet warna HEX dari foto referensi, dan buat Quote Card siap unggah ke Story WA maupun Instagram.
            </p>
          </div>

          <div className="inline-flex flex-wrap rounded-xl bg-slate-900/90 p-1.5 border border-slate-700/80 self-start gap-1">
            <button
              type="button"
              onClick={() => setSubTab('audio')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                subTab === 'audio'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Scissors className="h-4 w-4" />
              Pemotong Audio
            </button>
            <button
              type="button"
              onClick={() => setSubTab('palette')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                subTab === 'palette'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Palette className="h-4 w-4" />
              Ekstrak Palet Warna
            </button>
            <button
              type="button"
              onClick={() => setSubTab('quote')}
              className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                subTab === 'quote'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              <Quote className="h-4 w-4" />
              Quote Card
            </button>
          </div>
        </div>
      </div>

      <div className={subTab === 'audio' ? 'block' : 'hidden'}>
        <AudioTrimmerPanel
          isActive={subTab === 'audio'}
          onDownloadReady={onRegisterPrimaryAction}
        />
      </div>

      <div className={subTab === 'palette' ? 'block' : 'hidden'}>
        <ColorPalettePanel
          isActive={subTab === 'palette'}
          onDownloadReady={onRegisterPrimaryAction}
        />
      </div>

      <div className={subTab === 'quote' ? 'block' : 'hidden'}>
        <QuoteCardPanel
          isActive={subTab === 'quote'}
          onDownloadReady={onRegisterPrimaryAction}
        />
      </div>
    </div>
  );
};
