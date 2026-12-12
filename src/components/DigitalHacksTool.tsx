import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChefHat,
  Copy,
  ExternalLink,
  Link2,
  Mic,
  MicOff,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Scissors,
  Sparkles,
  Timer,
  Trash2,
  Wind,
} from 'lucide-react';

interface DigitalHacksToolProps {
  onRegisterPrimaryAction: (action: { label: string; onClick: () => void } | null) => void;
}

type DigitalSubTab = 'links' | 'voice' | 'resep' | 'timer-napas';

const TRACKER_PARAM_NAMES = new Set([
  'igsh',
  'igshid',
  'fbclid',
  'gclid',
  'dclid',
  'gbraid',
  'wbraid',
  'mc_cid',
  'mc_eid',
  'si',
  'feature',
  'ref',
  'ref_src',
  'ref_url',
  'spm',
  'spm_id_from',
  'from_source',
  'is_from_webapp',
  'sender_device',
  'web_id',
  '_r',
  '_t',
  'share_id',
  'tt_from',
  'u_code',
  'xptdk',
  'mmp_pid',
  '__tn__',
  'mibextid',
]);

function cleanTrackingUrl(raw: string): {
  cleanUrl: string;
  removedParams: string[];
  error: string | null;
} {
  const trimmed = raw.trim();
  if (!trimmed) return { cleanUrl: '', removedParams: [], error: null };
  try {
    const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
    const u = new URL(withProto);
    const removed: string[] = [];
    const keys = Array.from(u.searchParams.keys());
    for (const k of keys) {
      const lower = k.toLowerCase();
      if (lower.startsWith('utm_') || TRACKER_PARAM_NAMES.has(lower)) {
        u.searchParams.delete(k);
        removed.push(k);
      }
    }
    return { cleanUrl: u.toString(), removedParams: removed, error: null };
  } catch {
    return { cleanUrl: '', removedParams: [], error: 'Format tautan belum valid.' };
  }
}

function splitIntoThreads(text: string, maxLen = 280): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const words = clean.split(/\s+/);
  // First pass without numbering, then verify with `(i/N)` suffix
  let chunks: string[] = [];
  let current = '';
  const reserve = 8; // e.g., " (12/12)"
  const limit = maxLen - reserve;

  for (const w of words) {
    if (!current) {
      current = w;
    } else if (current.length + 1 + w.length <= limit) {
      current += ` ${w}`;
    } else {
      chunks.push(current);
      current = w;
    }
  }
  if (current) chunks.push(current);

  if (chunks.length <= 1) return chunks;
  return chunks.map((chunk, i) => `${chunk} (${i + 1}/${chunks.length})`);
}

function formatIgCaption(text: string): string {
  return text
    .replace(/\r\n/g, '\n')
    .split('\n')
    .map((line) => (line.trim() === '' ? '\u2800' : line.trimEnd()))
    .join('\n');
}

const UNICODE_FRAC_MAP: Record<string, number> = {
  '½': 0.5,
  '¼': 0.25,
  '¾': 0.75,
  '⅓': 1 / 3,
  '⅔': 2 / 3,
  '⅛': 0.125,
};

function parseQtyToken(token: string): number | null {
  const t = token.trim();
  if (UNICODE_FRAC_MAP[t] !== undefined) return UNICODE_FRAC_MAP[t];
  const mixedUnicode = t.match(/^(\d+)\s*([½¼¾⅓⅔⅛])$/);
  if (mixedUnicode) {
    return Number(mixedUnicode[1]) + (UNICODE_FRAC_MAP[mixedUnicode[2]] || 0);
  }
  const mixedSlash = t.match(/^(\d+)\s+(\d+)\/(\d+)$/);
  if (mixedSlash && Number(mixedSlash[3]) !== 0) {
    return Number(mixedSlash[1]) + Number(mixedSlash[2]) / Number(mixedSlash[3]);
  }
  const frac = t.match(/^(\d+)\/(\d+)$/);
  if (frac && Number(frac[2]) !== 0) {
    return Number(frac[1]) / Number(frac[2]);
  }
  const normalized = t.replace(',', '.');
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

function formatReadableQty(val: number): string {
  const whole = Math.floor(val + 1e-6);
  const rem = val - whole;
  const known: [number, string][] = [
    [0, ''],
    [0.25, '¼'],
    [1 / 3, '⅓'],
    [0.5, '½'],
    [2 / 3, '⅔'],
    [0.75, '¾'],
  ];
  for (const [fVal, sym] of known) {
    if (Math.abs(rem - fVal) < 0.04) {
      if (whole === 0 && sym) return sym;
      if (sym) return `${whole} ${sym}`;
      return String(whole);
    }
  }
  return val.toLocaleString('id-ID', { maximumFractionDigits: 1 });
}

function scaleRecipeText(raw: string, baseServings: number, targetServings: number): string {
  if (baseServings <= 0) return raw;
  const factor = targetServings / baseServings;
  const qtyRegex =
    /^(\s*)(\d+\s+\d+\/\d+|\d+\s*[½¼¾⅓⅔⅛]|[½¼¾⅓⅔⅛]|\d+\/\d+|\d+(?:[.,]\d+)?)(?:\s*-\s*(\d+(?:[.,]\d+)?))?(.*)$/;
  return raw
    .split('\n')
    .map((line) => {
      const m = line.match(qtyRegex);
      if (!m) return line;
      const [, indent, firstTok, rangeEndTok, rest] = m;
      const v1 = parseQtyToken(firstTok);
      if (v1 === null) return line;
      const scaled1 = formatReadableQty(v1 * factor);
      if (rangeEndTok) {
        const v2 = parseQtyToken(rangeEndTok);
        if (v2 !== null) {
          return `${indent}${scaled1}-${formatReadableQty(v2 * factor)}${rest}`;
        }
      }
      return `${indent}${scaled1}${rest}`;
    })
    .join('\n');
}

interface ParallelTimer {
  id: string;
  label: string;
  totalSec: number;
  remainingSec: number;
  running: boolean;
}

function playBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    [0, 0.25, 0.5].forEach((off) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = 784;
      gain.gain.setValueAtTime(0.14, ctx.currentTime + off);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + off + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + off);
      osc.stop(ctx.currentTime + off + 0.22);
    });
  } catch {
    // Ignore
  }
}

export const DigitalHacksTool: React.FC<DigitalHacksToolProps> = ({
  onRegisterPrimaryAction,
}) => {
  const [subTab, setSubTab] = useState<DigitalSubTab>('links');

  // --- Sub-tab 1: Link Cleaner + Thread Splitter / IG Caption ---
  const [dirtyUrl, setDirtyUrl] = useState(
    'https://www.instagram.com/reel/CxExample123/?igsh=MzRlODBiNWFlZA==&utm_source=ig_web_copy_link'
  );
  const [linkCopied, setLinkCopied] = useState(false);

  const [socialTextMode, setSocialTextMode] = useState<'thread' | 'ig'>('thread');
  const [socialRawText, setSocialRawText] = useState(
    'Kadang kita punya ide atau ringkasan buku yang panjang banget, tapi saat mau dibagikan ke X atau Threads mentok di batas 280 karakter.\n\nDengan pemecah utas ini, tulisan panjang Anda langsung terpotong rapi per kalimat lengkap dengan nomor urut otomatis sehingga tinggal salin satu per satu.'
  );
  const [copiedThreadIdx, setCopiedThreadIdx] = useState<number | null>(null);
  const [igCopied, setIgCopied] = useState(false);

  // --- Sub-tab 2: Voice to Text ---
  const [voiceLang, setVoiceLang] = useState<'id-ID' | 'en-US'>('id-ID');
  const [voiceListening, setVoiceListening] = useState(false);
  const [voiceFinal, setVoiceFinal] = useState('');
  const [voiceInterim, setVoiceInterim] = useState('');
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [voiceCopied, setVoiceCopied] = useState(false);
  const recognitionRef = useState<{ current: unknown }>({ current: null })[0];

  const speechSupported = useMemo(() => {
    const w = window as unknown as Record<string, unknown>;
    return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
  }, []);

  // --- Sub-tab 3: Recipe Scaler ---
  const [baseServings, setBaseServings] = useState(2);
  const [targetServings, setTargetServings] = useState(5);
  const [recipeRaw, setRecipeRaw] = useState(
    '2 piring nasi putih dingin\n1/2 sdt garam halus\n3/4 sdm kecap manis\n2 siung bawang putih cincang\n1 1/2 sdm minyak goreng\n2-3 butir telur ayam'
  );
  const [recipeCopied, setRecipeCopied] = useState(false);

  // --- Sub-tab 4: Multi-Timer & Box Breathing ---
  const [timers, setTimers] = useState<ParallelTimer[]>([
    { id: 't1', label: 'Rebus Telur', totalSec: 7 * 60, remainingSec: 7 * 60, running: false },
    { id: 't2', label: 'Masker Wajah', totalSec: 15 * 60, remainingSec: 15 * 60, running: false },
    { id: 't3', label: 'Mesin Cuci', totalSec: 35 * 60, remainingSec: 35 * 60, running: false },
  ]);
  const [newTimerLabel, setNewTimerLabel] = useState('');
  const [newTimerMins, setNewTimerMins] = useState(5);

  const [breathPattern, setBreathPattern] = useState<'4-4-4-4' | '4-7-8'>('4-4-4-4');
  const [breathActive, setBreathActive] = useState(false);
  const [breathTickSec, setBreathTickSec] = useState(0);

  const cleanedLink = useMemo(() => cleanTrackingUrl(dirtyUrl), [dirtyUrl]);
  const threadChunks = useMemo(() => splitIntoThreads(socialRawText, 280), [socialRawText]);
  const igFormatted = useMemo(() => formatIgCaption(socialRawText), [socialRawText]);
  const scaledRecipe = useMemo(
    () => scaleRecipeText(recipeRaw, baseServings, targetServings),
    [recipeRaw, baseServings, targetServings]
  );

  // Parallel timers interval
  useEffect(() => {
    const hasRunning = timers.some((t) => t.running);
    if (!hasRunning) return;
    const id = window.setInterval(() => {
      setTimers((prev) =>
        prev.map((t) => {
          if (!t.running) return t;
          if (t.remainingSec <= 1) {
            playBeep();
            return { ...t, remainingSec: 0, running: false };
          }
          return { ...t, remainingSec: t.remainingSec - 1 };
        })
      );
    }, 1000);
    return () => window.clearInterval(id);
  }, [timers]);

  // Breathing timer interval
  useEffect(() => {
    if (!breathActive) return;
    const id = window.setInterval(() => {
      setBreathTickSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [breathActive]);

  const breathPhase = useMemo(() => {
    if (breathPattern === '4-4-4-4') {
      const cycle = 16;
      const pos = breathTickSec % cycle;
      const cyclesDone = Math.floor(breathTickSec / cycle);
      if (pos < 4) return { label: 'Tarik Napas', secLeft: 4 - pos, scale: 1.28, cyclesDone };
      if (pos < 8) return { label: 'Tahan Napas', secLeft: 8 - pos, scale: 1.28, cyclesDone };
      if (pos < 12) return { label: 'Buang Napas', secLeft: 12 - pos, scale: 0.84, cyclesDone };
      return { label: 'Tahan Kosong', secLeft: 16 - pos, scale: 0.84, cyclesDone };
    } else {
      const cycle = 19;
      const pos = breathTickSec % cycle;
      const cyclesDone = Math.floor(breathTickSec / cycle);
      if (pos < 4) return { label: 'Tarik Napas', secLeft: 4 - pos, scale: 1.28, cyclesDone };
      if (pos < 11) return { label: 'Tahan Napas', secLeft: 11 - pos, scale: 1.28, cyclesDone };
      return { label: 'Buang Perlahan', secLeft: 19 - pos, scale: 0.84, cyclesDone };
    }
  }, [breathPattern, breathTickSec]);

  const toggleVoiceListening = () => {
    setVoiceError(null);
    if (voiceListening) {
      try {
        (recognitionRef.current as { stop?: () => void } | null)?.stop?.();
      } catch {
        // Ignore
      }
      setVoiceListening(false);
      setVoiceInterim('');
      return;
    }

    const w = window as unknown as Record<
      string,
      new () => {
        lang: string;
        continuous: boolean;
        interimResults: boolean;
        onresult: (ev: {
          resultIndex: number;
          results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }>;
        }) => void;
        onerror: (ev: { error: string }) => void;
        onend: () => void;
        start: () => void;
        stop: () => void;
      }
    >;
    const SpeechRec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SpeechRec) {
      setVoiceError(
        'Browser Anda belum mendukung dikte suara Web Speech API. Gunakan Chrome atau Edge terbaru.'
      );
      return;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = voiceLang;
      rec.continuous = true;
      rec.interimResults = true;
      rec.onresult = (ev) => {
        let interim = '';
        let appended = '';
        for (let i = ev.resultIndex; i < ev.results.length; i++) {
          const item = ev.results[i];
          if (item.isFinal) {
            appended += item[0].transcript + ' ';
          } else {
            interim += item[0].transcript;
          }
        }
        if (appended) {
          setVoiceFinal((prev) => `${prev}${appended}`);
        }
        setVoiceInterim(interim);
      };
      rec.onerror = (ev) => {
        setVoiceError(
          ev.error === 'not-allowed'
            ? 'Izin mikrofon ditolak. Izinkan akses mikrofon di browser untuk menggunakan dikte.'
            : `Kendala mikrofon: ${ev.error}`
        );
        setVoiceListening(false);
      };
      rec.onend = () => {
        setVoiceListening(false);
        setVoiceInterim('');
      };
      recognitionRef.current = rec;
      rec.start();
      setVoiceListening(true);
    } catch {
      setVoiceError('Gagal memulai dikte suara.');
      setVoiceListening(false);
    }
  };

  useEffect(() => {
    if (subTab === 'links' && cleanedLink.cleanUrl) {
      onRegisterPrimaryAction({
        label: linkCopied ? 'Link Bersih Tersalin' : 'Salin Link Bersih',
        onClick: async () => {
          await navigator.clipboard.writeText(cleanedLink.cleanUrl).catch(() => {});
          setLinkCopied(true);
          window.setTimeout(() => setLinkCopied(false), 2000);
        },
      });
    } else if (subTab === 'resep') {
      onRegisterPrimaryAction({
        label: recipeCopied ? 'Resep Tersalin' : 'Salin Resep Terhitung',
        onClick: async () => {
          await navigator.clipboard.writeText(scaledRecipe).catch(() => {});
          setRecipeCopied(true);
          window.setTimeout(() => setRecipeCopied(false), 2000);
        },
      });
    } else {
      onRegisterPrimaryAction(null);
    }
  }, [subTab, cleanedLink.cleanUrl, linkCopied, recipeCopied, scaledRecipe, onRegisterPrimaryAction]);

  useEffect(() => {
    return () => onRegisterPrimaryAction(null);
  }, [onRegisterPrimaryAction]);

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="hero-dark-banner px-6 py-6 sm:px-8 sm:py-7 text-white">
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-500/20 border border-blue-400/30 px-2.5 py-1 text-xs font-medium text-blue-200 mb-3">
              <Sparkles className="h-3.5 w-3.5" />
              Produktivitas Digital & Harian
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Hacks Digital, Resep, Timer & Napas
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Hapus pelacak dari link sosmed, pecah utas X / caption IG rapi, dikte suara ke teks, pengali resep dapur, multi-timer paralel, hingga latihan napas tenang.
            </p>
          </div>

          <div className="inline-flex flex-wrap rounded-xl bg-slate-900/90 p-1.5 border border-slate-700/80 self-start gap-1">
            {[
              { id: 'links' as DigitalSubTab, label: 'Link & Utas/IG', icon: Link2 },
              { id: 'voice' as DigitalSubTab, label: 'Dikte Suara', icon: Mic },
              { id: 'resep' as DigitalSubTab, label: 'Pengali Resep', icon: ChefHat },
              { id: 'timer-napas' as DigitalSubTab, label: 'Multi-Timer & Napas', icon: Timer },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSubTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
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

      {subTab === 'links' && (
        <div className="space-y-6">
          {/* Pembersih Link Pelacak */}
          <div className="card-elevated p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Link2 className="h-4 w-4 text-blue-700" />
              Pembersih Link Pelacak (IG · TikTok · Shopee · Berita)
            </h2>
            <input
              type="text"
              value={dirtyUrl}
              onChange={(e) => setDirtyUrl(e.target.value)}
              placeholder="Tempel tautan panjang yang penuh ?utm_source=..., ?igshid=..., fbclid=..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />

            {cleanedLink.error ? (
              <p className="text-xs text-rose-600">{cleanedLink.error}</p>
            ) : (
              cleanedLink.cleanUrl && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-emerald-800">
                      Tautan Bersih ({cleanedLink.removedParams.length} pelacak dibuang)
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={async () => {
                          await navigator.clipboard.writeText(cleanedLink.cleanUrl).catch(() => {});
                          setLinkCopied(true);
                          window.setTimeout(() => setLinkCopied(false), 2000);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        {linkCopied ? (
                          <Check className="h-3.5 w-3.5" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {linkCopied ? 'Tersalin!' : 'Salin Link'}
                      </button>
                      <a
                        href={cleanedLink.cleanUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Buka
                      </a>
                    </div>
                  </div>
                  <p className="font-mono text-xs text-slate-800 break-all select-all">
                    {cleanedLink.cleanUrl}
                  </p>
                  {cleanedLink.removedParams.length > 0 && (
                    <p className="text-[11px] text-slate-600">
                      Parameter dihapus: {cleanedLink.removedParams.join(', ')}
                    </p>
                  )}
                </div>
              )
            )}
          </div>

          {/* Pemotong Utas & Caption IG */}
          <div className="card-elevated p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <Scissors className="h-4 w-4 text-blue-700" />
                Pemotong Utas X/Threads & Pemisah Caption IG
              </h2>
              <div className="inline-flex rounded-xl bg-slate-100 p-1">
                <button
                  type="button"
                  onClick={() => setSocialTextMode('thread')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    socialTextMode === 'thread'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Utas 280 Kar
                </button>
                <button
                  type="button"
                  onClick={() => setSocialTextMode('ig')}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
                    socialTextMode === 'ig'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600'
                  }`}
                >
                  Caption IG Rapi
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
              <textarea
                rows={9}
                value={socialRawText}
                onChange={(e) => setSocialRawText(e.target.value)}
                placeholder="Tempel tulisan panjang Anda di sini..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 leading-relaxed focus:border-blue-600 focus:bg-white focus:outline-none"
              />

              {socialTextMode === 'thread' ? (
                <div className="space-y-3">
                  {threadChunks.map((chunk, idx) => (
                    <div
                      key={idx}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-bold text-blue-700 tabular-nums">
                          Bagian {idx + 1}/{threadChunks.length} · {chunk.length}/280 kar
                        </span>
                        <button
                          type="button"
                          onClick={async () => {
                            await navigator.clipboard.writeText(chunk).catch(() => {});
                            setCopiedThreadIdx(idx);
                            window.setTimeout(() => setCopiedThreadIdx(null), 1500);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          {copiedThreadIdx === idx ? (
                            <Check className="h-3 w-3 text-emerald-600" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          {copiedThreadIdx === idx ? 'Tersalin' : 'Salin'}
                        </button>
                      </div>
                      <p className="text-xs text-slate-800 leading-relaxed">{chunk}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-800">
                      Siap Tempel ke Instagram (Baris Kosong Terjaga)
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await navigator.clipboard.writeText(igFormatted).catch(() => {});
                        setIgCopied(true);
                        window.setTimeout(() => setIgCopied(false), 2000);
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                    >
                      {igCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {igCopied ? 'Caption Tersalin!' : 'Salin Caption IG'}
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap font-sans text-xs text-slate-800 leading-relaxed">
                    {igFormatted}
                  </pre>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'voice' && (
        <div className="card-elevated p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <Mic className="h-4 w-4 text-blue-700" />
                Dikte Suara Cepat ke Teks (Voice-to-Text)
              </h2>
              <p className="text-xs text-slate-500">
                Ubah ucapan Bahasa Indonesia atau Inggris langsung menjadi teks catatan / balasan chat.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value as 'id-ID' | 'en-US')}
                disabled={voiceListening}
                className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
              >
                <option value="id-ID">Bahasa Indonesia</option>
                <option value="en-US">English (US)</option>
              </select>
              <button
                type="button"
                onClick={toggleVoiceListening}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-white ${
                  voiceListening ? 'bg-rose-600 hover:bg-rose-700' : 'bg-blue-700 hover:bg-blue-800'
                }`}
              >
                {voiceListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {voiceListening ? 'Hentikan Dikte' : 'Mulai Rekam Suara'}
              </button>
            </div>
          </div>

          {!speechSupported && (
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-800">
              Browser Anda saat ini belum menyediakan Web Speech API. Untuk hasil terbaik, gunakan Google Chrome atau Microsoft Edge.
            </div>
          )}

          {voiceError && (
            <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs text-rose-700">
              {voiceError}
            </div>
          )}

          <textarea
            rows={10}
            value={`${voiceFinal}${voiceInterim}`}
            onChange={(e) => {
              setVoiceFinal(e.target.value);
              setVoiceInterim('');
            }}
            placeholder="Tekan 'Mulai Rekam Suara' lalu bicara dengan jelas..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-sm text-slate-900 leading-relaxed focus:border-blue-600 focus:bg-white focus:outline-none"
          />

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setVoiceFinal('');
                setVoiceInterim('');
              }}
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Kosongkan Teks
            </button>
            <button
              type="button"
              disabled={!voiceFinal.trim()}
              onClick={async () => {
                await navigator.clipboard.writeText(voiceFinal.trim()).catch(() => {});
                setVoiceCopied(true);
                window.setTimeout(() => setVoiceCopied(false), 2000);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-40"
            >
              {voiceCopied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              {voiceCopied ? 'Teks Tersalin!' : 'Salin Hasil Dikte'}
            </button>
          </div>
        </div>
      )}

      {subTab === 'resep' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 card-elevated p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <ChefHat className="h-4 w-4 text-blue-700" />
              Daftar Bahan Resep Asli
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Porsi Asli Resep
                </label>
                <input
                  type="number"
                  min={1}
                  value={baseServings}
                  onChange={(e) => setBaseServings(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-bold tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                  Target Porsi Anda
                </label>
                <input
                  type="number"
                  min={1}
                  value={targetServings}
                  onChange={(e) => setTargetServings(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-xl border border-slate-200 bg-blue-50 px-3 py-2 text-sm font-bold text-blue-900 tabular-nums"
                />
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[1, 2, 4, 5, 8, 10].map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setTargetServings(p)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold ${
                    targetServings === p
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {p} porsi
                </button>
              ))}
            </div>
            <textarea
              rows={9}
              value={recipeRaw}
              onChange={(e) => setRecipeRaw(e.target.value)}
              placeholder="Contoh: 1/2 sdt garam, 3/4 cup tepung..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-sm text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
            />
          </div>

          <div className="lg:col-span-6 card-elevated p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Hasil Takaran ({targetServings} Porsi · {(targetServings / baseServings).toFixed(2)}×)
                </h2>
                <p className="text-xs text-slate-500">
                  Angka pecahan & rentang otomatis disesuaikan.
                </p>
              </div>
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(scaledRecipe).catch(() => {});
                  setRecipeCopied(true);
                  window.setTimeout(() => setRecipeCopied(false), 2000);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                {recipeCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                {recipeCopied ? 'Tersalin!' : 'Salin Resep'}
              </button>
            </div>
            <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 font-sans text-sm text-slate-900 leading-relaxed min-h-[260px]">
              {scaledRecipe}
            </pre>
          </div>
        </div>
      )}

      {subTab === 'timer-napas' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Multi-Timer Paralel */}
          <div className="lg:col-span-7 card-elevated p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <Timer className="h-4 w-4 text-blue-700" />
                Multi-Timer Paralel (Dapur & Harian)
              </h2>
              <p className="text-xs text-slate-500">
                Jalankan beberapa timer sekaligus dalam 1 layar lengkap dengan bunyi pengingat.
              </p>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                const secs = Math.max(10, Math.round(newTimerMins * 60));
                setTimers((prev) => [
                  ...prev,
                  {
                    id: `t-${Date.now()}`,
                    label: newTimerLabel.trim() || `Timer ${prev.length + 1}`,
                    totalSec: secs,
                    remainingSec: secs,
                    running: false,
                  },
                ]);
                setNewTimerLabel('');
              }}
              className="flex flex-wrap gap-2"
            >
              <input
                type="text"
                value={newTimerLabel}
                onChange={(e) => setNewTimerLabel(e.target.value)}
                placeholder="Label (misal: Panggang kue)"
                className="flex-1 min-w-[160px] rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              />
              <input
                type="number"
                min={1}
                max={240}
                value={newTimerMins}
                onChange={(e) => setNewTimerMins(Math.max(1, Number(e.target.value) || 1))}
                className="w-20 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold tabular-nums"
              />
              <span className="self-center text-xs text-slate-500">menit</span>
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Timer
              </button>
            </form>

            <div className="space-y-3">
              {timers.map((t) => {
                const mm = String(Math.floor(t.remainingSec / 60)).padStart(2, '0');
                const ss = String(t.remainingSec % 60).padStart(2, '0');
                const pct = t.totalSec > 0 ? Math.round((t.remainingSec / t.totalSec) * 100) : 0;
                return (
                  <div
                    key={t.id}
                    className={`rounded-2xl border p-4 space-y-2.5 ${
                      t.remainingSec === 0
                        ? 'border-rose-300 bg-rose-50/70'
                        : 'border-slate-200 bg-slate-50/70'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-display text-sm font-bold text-slate-900">{t.label}</p>
                        <p className="font-mono text-2xl font-bold text-slate-900 tabular-nums">
                          {mm}:{ss}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setTimers((prev) =>
                              prev.map((x) =>
                                x.id === t.id
                                  ? {
                                      ...x,
                                      remainingSec:
                                        x.remainingSec === 0 ? x.totalSec : x.remainingSec,
                                      running: !x.running,
                                    }
                                  : x
                              )
                            )
                          }
                          className={`inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-white ${
                            t.running
                              ? 'bg-amber-600 hover:bg-amber-700'
                              : 'bg-blue-700 hover:bg-blue-800'
                          }`}
                        >
                          {t.running ? (
                            <Pause className="h-3.5 w-3.5" />
                          ) : (
                            <Play className="h-3.5 w-3.5" />
                          )}
                          {t.running ? 'Jeda' : 'Mulai'}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setTimers((prev) =>
                              prev.map((x) =>
                                x.id === t.id
                                  ? { ...x, remainingSec: x.totalSec, running: false }
                                  : x
                              )
                            )
                          }
                          aria-label="Reset"
                          className="rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-100"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setTimers((prev) => prev.filter((x) => x.id !== t.id))}
                          aria-label="Hapus timer"
                          className="rounded-xl border border-slate-200 bg-white p-2 text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 overflow-hidden">
                      <div
                        className="h-full bg-blue-600 transition-all duration-300"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Box Breathing Visual */}
          <div className="lg:col-span-5 card-elevated p-5 sm:p-6 flex flex-col items-center text-center space-y-5">
            <div className="w-full flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <Wind className="h-4 w-4 text-blue-700" />
                Latihan Napas Visual
              </h2>
              <select
                value={breathPattern}
                onChange={(e) => {
                  setBreathPattern(e.target.value as '4-4-4-4' | '4-7-8');
                  setBreathTickSec(0);
                }}
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold"
              >
                <option value="4-4-4-4">Box Breathing (4-4-4-4)</option>
                <option value="4-7-8">Relaksasi Tidur (4-7-8)</option>
              </select>
            </div>

            <div className="relative flex h-60 w-60 items-center justify-center">
              <div
                className="flex h-40 w-40 flex-col items-center justify-center rounded-full bg-gradient-to-br from-blue-600 to-indigo-700 text-white shadow-xl transition-transform duration-1000 ease-in-out"
                style={{ transform: `scale(${breathActive ? breathPhase.scale : 1})` }}
              >
                <p className="text-xs font-semibold text-blue-100">
                  {breathActive ? breathPhase.label : 'Siap Mulai'}
                </p>
                <p className="font-mono text-3xl font-bold tabular-nums mt-0.5">
                  {breathActive ? `${breathPhase.secLeft}s` : '4s'}
                </p>
              </div>
            </div>

            <p className="text-xs text-slate-500 tabular-nums">
              Siklus selesai: <strong>{breathPhase.cyclesDone}</strong> · Cocok sebelum wawancara atau tidur
            </p>

            <button
              type="button"
              onClick={() => {
                if (breathActive) {
                  setBreathActive(false);
                  setBreathTickSec(0);
                } else {
                  setBreathActive(true);
                }
              }}
              className={`w-full rounded-xl px-4 py-2.5 text-xs font-semibold text-white ${
                breathActive ? 'bg-slate-800 hover:bg-slate-900' : 'bg-blue-700 hover:bg-blue-800'
              }`}
            >
              {breathActive ? 'Hentikan Latihan' : 'Mulai Panduan Napas'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
