import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AtSign,
  Check,
  Copy,
  Download,
  RefreshCw,
  Sparkles,
  Type,
  UserCircle2,
} from 'lucide-react';

interface SocialContentGenToolProps {
  onRegisterPrimaryAction: (action: { label: string; onClick: () => void } | null) => void;
}

type SosmedSubTab = 'font-bio' | 'avatar' | 'nama-toko';
type StoreVibe = 'minimalis' | 'lucu' | 'formal' | 'estetik';
type AvatarShape = 'circle' | 'rounded' | 'square';

// --- Unicode Font Converters ---
const SMALL_CAPS_MAP: Record<string, string> = {
  a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ғ', g: 'ɢ', h: 'ʜ', i: 'ɪ',
  j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ',
  s: 's', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ',
};

const DOUBLE_STRUCK_SPECIAL: Record<string, string> = {
  C: 'ℂ', H: 'ℍ', N: 'ℕ', P: 'ℙ', Q: 'ℚ', R: 'ℝ', Z: 'ℤ',
};

function mapAsciiOffset(
  text: string,
  upperStart: number,
  lowerStart: number,
  digitStart?: number,
  specialMap?: Record<string, string>
): string {
  return Array.from(text)
    .map((ch) => {
      if (specialMap && specialMap[ch]) return specialMap[ch];
      const code = ch.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(upperStart + (code - 65));
      if (code >= 97 && code <= 122) return String.fromCodePoint(lowerStart + (code - 97));
      if (digitStart !== undefined && code >= 48 && code <= 57) {
        return String.fromCodePoint(digitStart + (code - 48));
      }
      return ch;
    })
    .join('');
}

function toSmallCaps(text: string): string {
  return Array.from(text)
    .map((ch) => SMALL_CAPS_MAP[ch.toLowerCase()] || ch)
    .join('');
}

function toFullwidth(text: string): string {
  return Array.from(text)
    .map((ch) => {
      if (ch === ' ') return '　';
      const code = ch.charCodeAt(0);
      if (code >= 33 && code <= 126) return String.fromCodePoint(0xff01 + (code - 33));
      return ch;
    })
    .join('');
}

function toCircled(text: string): string {
  return Array.from(text)
    .map((ch) => {
      const code = ch.charCodeAt(0);
      if (code >= 65 && code <= 90) return String.fromCodePoint(0x24b6 + (code - 65));
      if (code >= 97 && code <= 122) return String.fromCodePoint(0x24d0 + (code - 97));
      if (ch === '0') return '⓪';
      if (code >= 49 && code <= 57) return String.fromCodePoint(0x2460 + (code - 49));
      return ch;
    })
    .join('');
}

const FONT_STYLES: { id: string; label: string; convert: (s: string) => string }[] = [
  {
    id: 'math-bold',
    label: 'Serif Bold (Tebal Elegan)',
    convert: (s) => mapAsciiOffset(s, 0x1d400, 0x1d41a, 0x1d7ce),
  },
  {
    id: 'sans-bold',
    label: 'Sans Bold (Tegas & Rapi)',
    convert: (s) => mapAsciiOffset(s, 0x1d5d4, 0x1d5ee, 0x1d7ec),
  },
  {
    id: 'small-caps',
    label: 'Small Caps (Kapital Mini)',
    convert: toSmallCaps,
  },
  {
    id: 'bold-script',
    label: 'Cursive / Script (Tulisan Sambung)',
    convert: (s) => mapAsciiOffset(s, 0x1d4d0, 0x1d4ea),
  },
  {
    id: 'sans-italic',
    label: 'Sans Italic (Miring Halus)',
    convert: (s) => mapAsciiOffset(s, 0x1d608, 0x1d622),
  },
  {
    id: 'sans-bold-italic',
    label: 'Sans Bold Italic',
    convert: (s) => mapAsciiOffset(s, 0x1d63c, 0x1d656),
  },
  {
    id: 'monospace',
    label: 'Monospace (Mesin Tik)',
    convert: (s) => mapAsciiOffset(s, 0x1d670, 0x1d68a, 0x1d7f6),
  },
  {
    id: 'double-struck',
    label: 'Double-Struck (Outline)',
    convert: (s) => mapAsciiOffset(s, 0x1d538, 0x1d552, 0x1d7d8, DOUBLE_STRUCK_SPECIAL),
  },
  {
    id: 'fullwidth',
    label: 'Aesthetic Wide (Spasi Lebar)',
    convert: toFullwidth,
  },
  {
    id: 'circled',
    label: 'Circled (Lingkaran)',
    convert: toCircled,
  },
];

const BIO_DIVIDERS = [
  '─── ⋆⋅☆⋅⋆ ───',
  '━━━━━━━━━━━━',
  '•─────⋅☾ ☽⋅─────•',
  '═══ ∘◦❁◦∘ ═══',
  '✦ ──────────── ✦',
  '┄┄┄┄┄┄┄┄┄┄┄┄',
  '୨⎯⎯⎯⎯⎯⎯⎯⎯⎯⎯୧',
  '──────────────',
];

const SYMBOL_GROUPS = [
  {
    title: 'Kontak & Toko',
    items: ['📍', '📞', '📩', '💬', '🔗', '🕒', '📦', '🚚', '✅', '🏷️', '💳', '🛒'],
  },
  {
    title: 'Estetik & Highlight',
    items: ['✦', '✧', '⋆', '☆', '★', '♡', '✿', '❀', '☁︎', '☾', '✨', '⚡'],
  },
  {
    title: 'Poin & Panah',
    items: ['•', '◦', '▸', '▹', '→', '↳', '❖', '◈', '➤', '☑️', '📌', '🔥'],
  },
];

// --- Avatar Palettes ---
const AVATAR_PALETTES = [
  { id: 'navy', label: 'Navy Profesional', c1: '#1E3A8A', c2: '#0F172A', text: '#FFFFFF' },
  { id: 'emerald', label: 'Zamrud Segar', c1: '#059669', c2: '#064E3B', text: '#FFFFFF' },
  { id: 'terracotta', label: 'Terakota Hangat', c1: '#EA580C', c2: '#9A3412', text: '#FFFFFF' },
  { id: 'plum', label: 'Plum Elegan', c1: '#7E22CE', c2: '#3B0764', text: '#FFFFFF' },
  { id: 'rose', label: 'Coral Rosé', c1: '#F43F5E', c2: '#9F1239', text: '#FFFFFF' },
  { id: 'sky', label: 'Biru Langit', c1: '#0EA5E9', c2: '#0369A1', text: '#FFFFFF' },
  { id: 'cream', label: 'Krem Minimalis', c1: '#FAF7F2', c2: '#E7E0D3', text: '#1E293B' },
  { id: 'obsidian', label: 'Obsidian Emas', c1: '#18181B', c2: '#09090B', text: '#FBBF24' },
];

// --- Store Name Generator Helpers ---
function slugifyClean(word: string): string {
  return word
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function titleCaseWord(word: string): string {
  const clean = word.trim();
  if (!clean) return '';
  return clean.charAt(0).toUpperCase() + clean.slice(1).toLowerCase();
}

function buildStoreIdeas(
  kw1Raw: string,
  kw2Raw: string,
  vibe: StoreVibe,
  seed: number
): { brand: string; handle: string; tag: string }[] {
  const w1 = titleCaseWord(kw1Raw) || 'Karya';
  const w2 = titleCaseWord(kw2Raw);
  const s1 = slugifyClean(w1) || 'karya';
  const s2 = slugifyClean(w2);

  const vibePools: Record<
    StoreVibe,
    { prefixes: string[]; suffixes: string[]; joiners: string[]; tag: string }
  > = {
    minimalis: {
      prefixes: ['Ruang', 'Titik', 'Loka', 'Nusa', 'Mono', 'Sederhana', 'Forma'],
      suffixes: ['Co', 'Studio', 'Lab', 'Space', 'Daily', 'ID', 'Goods'],
      joiners: ['', '.', '_'],
      tag: 'Minimalis',
    },
    lucu: {
      prefixes: ['Si', 'Kios', 'Kedai', 'Pojok', 'Bungkus', 'Jajan', 'Sobat'],
      suffixes: ['Gemoy', 'Ceria', 'Hore', 'Mini', 'Kuy', 'Lagi', 'Pol'],
      joiners: ['_', '.', ''],
      tag: 'Lucu & Santai',
    },
    formal: {
      prefixes: ['Sentra', 'Mitra', 'Prima', 'Graha', 'Pustaka', 'Sinergi', 'Bina'],
      suffixes: ['Official', 'Group', 'Mandiri', 'Nusantara', 'Store', 'Partners', 'Hub'],
      joiners: ['.', '_', ''],
      tag: 'Formal',
    },
    estetik: {
      prefixes: ['Senja', 'Kisah', 'Rona', 'Teduh', 'Lembayung', 'Kala', 'Pendar'],
      suffixes: ['Atelier', 'Rasa', 'Nirmala', 'Aura', 'Journal', 'Craft', 'House'],
      joiners: ['.', '_', ''],
      tag: 'Estetik',
    },
  };

  const pool = vibePools[vibe];
  const rotate = <T,>(arr: T[], offset: number): T[] => {
    const k = offset % arr.length;
    return [...arr.slice(k), ...arr.slice(0, k)];
  };

  const prefixes = rotate(pool.prefixes, seed);
  const suffixes = rotate(pool.suffixes, seed * 2);

  const results: { brand: string; handle: string; tag: string }[] = [];
  const seen = new Set<string>();

  const pushIdea = (brand: string, handleRaw: string, tag: string) => {
    const cleanBrand = brand.trim();
    const cleanHandle = `@${handleRaw.toLowerCase().replace(/[^a-z0-9._]/g, '')}`;
    if (seen.has(cleanBrand.toLowerCase())) return;
    seen.add(cleanBrand.toLowerCase());
    results.push({ brand: cleanBrand, handle: cleanHandle, tag });
  };

  if (w2 && s2) {
    pushIdea(`${w1} ${w2}`, `${s1}.${s2}`, 'Kombinasi Langsung');
    pushIdea(`${w1} & ${w2}`, `${s1}dan${s2}`, 'Kombinasi Langsung');
    pushIdea(`${w2} ${w1}`, `${s2}_${s1}`, 'Balik Kata');
    if (s1.length >= 3 && s2.length >= 3) {
      const blend = `${w1.slice(0, Math.ceil(w1.length / 2))}${w2.slice(Math.floor(w2.length / 2)).toLowerCase()}`;
      pushIdea(blend, slugifyClean(blend), 'Gabung Suku Kata');
    }
  }

  for (let i = 0; i < prefixes.length; i++) {
    const p = prefixes[i];
    const sp = slugifyClean(p);
    const suf = suffixes[i % suffixes.length];
    const ssuf = slugifyClean(suf);
    const j = pool.joiners[i % pool.joiners.length];

    if (w2 && s2) {
      pushIdea(`${p} ${w1} ${w2}`, `${sp}${j}${s1}${s2}`, pool.tag);
      pushIdea(`${w1} ${w2} ${suf}`, `${s1}${s2}${j}${ssuf}`, pool.tag);
    }
    pushIdea(`${p} ${w1}`, `${sp}${j}${s1}`, pool.tag);
    pushIdea(`${w1} ${suf}`, `${s1}${j}${ssuf}`, pool.tag);
    pushIdea(`${w1}${suf}`, `${s1}${ssuf}.id`, 'Ringkas');
  }

  return results.slice(0, 24);
}

export const SocialContentGenTool: React.FC<SocialContentGenToolProps> = ({
  onRegisterPrimaryAction,
}) => {
  const [subTab, setSubTab] = useState<SosmedSubTab>('font-bio');

  // --- Sub-tab 1: Font Bio & Simbol ---
  const [bioSourceText, setBioSourceText] = useState('Studio Beresin Jakarta');
  const [bioDraft, setBioDraft] = useState(
    '𝐒𝐭𝐮𝐝𝐢𝐨 𝐁𝐞𝐫𝐞𝐬𝐢𝐧\n─── ⋆⋅☆⋅⋆ ───\n📍 Jakarta Selatan · Kirim Seluruh Indonesia\n🕒 Buka setiap hari 09.00–21.00\n💬 Order & Konsultasi via link di bawah'
  );
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // --- Sub-tab 2: Avatar Inisial ---
  const [avatarInitials, setAvatarInitials] = useState('BR');
  const [avatarSubtext, setAvatarSubtext] = useState('');
  const [avatarShape, setAvatarShape] = useState<AvatarShape>('circle');
  const [avatarUseGrad, setAvatarUseGrad] = useState(true);
  const [avatarColor1, setAvatarColor1] = useState('#1E3A8A');
  const [avatarColor2, setAvatarColor2] = useState('#0F172A');
  const [avatarTextColor, setAvatarTextColor] = useState('#FFFFFF');
  const [avatarFont, setAvatarFont] = useState<'sans' | 'serif' | 'mono'>('sans');
  const [avatarRing, setAvatarRing] = useState(true);
  const [avatarSize, setAvatarSize] = useState<512 | 1024>(512);
  const avatarCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // --- Sub-tab 3: Nama Toko & Username ---
  const [kw1, setKw1] = useState('Kopi');
  const [kw2, setKw2] = useState('Senja');
  const [storeVibe, setStoreVibe] = useState<StoreVibe>('estetik');
  const [nameSeed, setNameSeed] = useState(0);

  const copyText = async (val: string, id: string) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = val;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1600);
    }
  };

  const renderAvatarCanvas = (canvas: HTMLCanvasElement, pxSize: number) => {
    canvas.width = pxSize;
    canvas.height = pxSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.clearRect(0, 0, pxSize, pxSize);
    ctx.save();

    // Clip shape
    ctx.beginPath();
    if (avatarShape === 'circle') {
      ctx.arc(pxSize / 2, pxSize / 2, pxSize / 2, 0, Math.PI * 2);
    } else if (avatarShape === 'rounded') {
      ctx.roundRect(0, 0, pxSize, pxSize, pxSize * 0.22);
    } else {
      ctx.rect(0, 0, pxSize, pxSize);
    }
    ctx.closePath();
    ctx.clip();

    // Background fill
    if (avatarUseGrad) {
      const grad = ctx.createLinearGradient(0, 0, pxSize, pxSize);
      grad.addColorStop(0, avatarColor1);
      grad.addColorStop(1, avatarColor2);
      ctx.fillStyle = grad;
    } else {
      ctx.fillStyle = avatarColor1;
    }
    ctx.fillRect(0, 0, pxSize, pxSize);

    // Optional inner subtle ring (nice for Highlight Covers / WA Groups)
    if (avatarRing) {
      ctx.strokeStyle = avatarTextColor;
      ctx.globalAlpha = 0.22;
      ctx.lineWidth = Math.max(2, pxSize * 0.014);
      const inset = pxSize * 0.06;
      ctx.beginPath();
      if (avatarShape === 'circle') {
        ctx.arc(pxSize / 2, pxSize / 2, pxSize / 2 - inset, 0, Math.PI * 2);
      } else if (avatarShape === 'rounded') {
        ctx.roundRect(inset, inset, pxSize - inset * 2, pxSize - inset * 2, pxSize * 0.17);
      } else {
        ctx.rect(inset, inset, pxSize - inset * 2, pxSize - inset * 2);
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Initials text
    const initials = (avatarInitials.trim() || 'BR').slice(0, 3);
    const hasSub = Boolean(avatarSubtext.trim());
    const fontFamily =
      avatarFont === 'serif'
        ? '"Playfair Display", Georgia, serif'
        : avatarFont === 'mono'
          ? '"JetBrains Mono", monospace'
          : '"Plus Jakarta Sans", system-ui, sans-serif';

    const mainFontSize = initials.length >= 3 ? pxSize * 0.31 : pxSize * 0.38;
    ctx.fillStyle = avatarTextColor;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `700 ${Math.round(mainFontSize)}px ${fontFamily}`;
    ctx.fillText(initials, pxSize / 2, hasSub ? pxSize * 0.44 : pxSize * 0.51);

    if (hasSub) {
      ctx.globalAlpha = 0.85;
      ctx.font = `600 ${Math.round(pxSize * 0.085)}px "Plus Jakarta Sans", system-ui, sans-serif`;
      ctx.fillText(avatarSubtext.trim().slice(0, 18), pxSize / 2, pxSize * 0.72);
      ctx.globalAlpha = 1;
    }

    ctx.restore();
  };

  useEffect(() => {
    if (subTab !== 'avatar') return;
    const canvas = avatarCanvasRef.current;
    if (!canvas) return;
    renderAvatarCanvas(canvas, 320);
  }, [
    subTab,
    avatarInitials,
    avatarSubtext,
    avatarShape,
    avatarUseGrad,
    avatarColor1,
    avatarColor2,
    avatarTextColor,
    avatarFont,
    avatarRing,
  ]);

  const handleDownloadAvatar = () => {
    const outCanvas = document.createElement('canvas');
    renderAvatarCanvas(outCanvas, avatarSize);
    const url = outCanvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `avatar-${(avatarInitials.trim() || 'beresin').toLowerCase()}.png`;
    a.click();
  };

  const storeIdeas = useMemo(
    () => buildStoreIdeas(kw1, kw2, storeVibe, nameSeed),
    [kw1, kw2, storeVibe, nameSeed]
  );

  useEffect(() => {
    if (subTab === 'font-bio') {
      onRegisterPrimaryAction({
        label: copiedId === 'draft-bio' ? 'Draft Bio Tersalin' : 'Salin Draft Bio',
        onClick: () => copyText(bioDraft, 'draft-bio'),
      });
    } else if (subTab === 'avatar') {
      onRegisterPrimaryAction({
        label: 'Unduh Avatar PNG',
        onClick: handleDownloadAvatar,
      });
    } else {
      onRegisterPrimaryAction({
        label: 'Acak Kombinasi Nama',
        onClick: () => setNameSeed((s) => s + 1),
      });
    }
  }, [
    subTab,
    copiedId,
    bioDraft,
    avatarInitials,
    avatarSubtext,
    avatarShape,
    avatarUseGrad,
    avatarColor1,
    avatarColor2,
    avatarTextColor,
    avatarFont,
    avatarRing,
    avatarSize,
    onRegisterPrimaryAction,
  ]);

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
              Branding & Profil Media Sosial
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Generator Sosmed & Konten
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Ubah teks ke font bio estetik + garis pemisah rapi, buat foto profil inisial PNG untuk grup/sorotan IG, hingga rangkai ide nama toko & username.
            </p>
          </div>

          <div className="inline-flex flex-wrap rounded-xl bg-slate-900/90 p-1.5 border border-slate-700/80 self-start gap-1">
            {[
              { id: 'font-bio' as SosmedSubTab, label: 'Font Bio & Simbol', icon: Type },
              { id: 'avatar' as SosmedSubTab, label: 'Avatar Inisial PNG', icon: UserCircle2 },
              { id: 'nama-toko' as SosmedSubTab, label: 'Nama Toko & Username', icon: AtSign },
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

      {/* Sub-tab 1: Font Bio & Simbol */}
      {subTab === 'font-bio' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Text Input + Style List */}
          <div className="lg:col-span-7 space-y-5">
            <div className="card-elevated p-5 sm:p-6 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Ketik Teks untuk Diubah ke Gaya Unicode
                </label>
                <input
                  type="text"
                  value={bioSourceText}
                  onChange={(e) => setBioSourceText(e.target.value)}
                  placeholder="Contoh: Toko Bunga Senja · Jakarta"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm font-medium text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="space-y-2.5">
                {FONT_STYLES.map((style) => {
                  const converted = style.convert(bioSourceText || 'Contoh Teks Bio');
                  return (
                    <div
                      key={style.id}
                      className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="text-[11px] font-medium text-slate-500">{style.label}</p>
                        <p className="mt-0.5 text-sm text-slate-900 break-words select-all">
                          {converted}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setBioDraft((prev) => (prev ? `${prev}\n${converted}` : converted))}
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          + Ke Draft
                        </button>
                        <button
                          type="button"
                          onClick={() => copyText(converted, `font-${style.id}`)}
                          className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
                        >
                          {copiedId === `font-${style.id}` ? (
                            <Check className="h-3 w-3 text-emerald-400" />
                          ) : (
                            <Copy className="h-3 w-3" />
                          )}
                          {copiedId === `font-${style.id}` ? 'Tersalin' : 'Salin'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Right: Dividers, Symbols & Draft Bio Box */}
          <div className="lg:col-span-5 space-y-5">
            <div className="card-elevated p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-slate-900">
                  Susun Draft Bio / Deskripsi
                </h2>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {bioDraft.length} kar
                </span>
              </div>

              <textarea
                rows={6}
                value={bioDraft}
                onChange={(e) => setBioDraft(e.target.value)}
                placeholder="Klik gaya font, garis pemisah, atau simbol untuk langsung menyusun bio..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs leading-relaxed text-slate-900 focus:border-blue-600 focus:bg-white focus:outline-none"
              />

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                <span>
                  IG Bio maks 150 kar ({bioDraft.length <= 150 ? 'Muat' : 'Melebihi'}) · TikTok 80 kar
                </span>
                <button
                  type="button"
                  onClick={() => copyText(bioDraft, 'draft-bio')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
                >
                  {copiedId === 'draft-bio' ? (
                    <Check className="h-3.5 w-3.5" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedId === 'draft-bio' ? 'Draft Tersalin!' : 'Salin Draft Bio'}
                </button>
              </div>
            </div>

            <div className="card-elevated p-5 sm:p-6 space-y-4">
              <h3 className="font-display text-sm font-bold text-slate-900">
                Garis Pemisah & Simbol Rapi (Klik untuk Salin & Sisipkan)
              </h3>
              <div className="space-y-2">
                <p className="text-[11px] font-semibold text-slate-500">Garis Pemisah Bio</p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {BIO_DIVIDERS.map((divStr, idx) => (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        copyText(divStr, `div-${idx}`);
                        setBioDraft((p) => (p ? `${p}\n${divStr}` : divStr));
                      }}
                      className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-2 text-xs font-medium text-slate-800 hover:border-blue-400 hover:bg-blue-50/40 truncate"
                    >
                      {copiedId === `div-${idx}` ? '✓ Tersalin & ditambahkan' : divStr}
                    </button>
                  ))}
                </div>
              </div>

              {SYMBOL_GROUPS.map((grp) => (
                <div key={grp.title} className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-slate-500">{grp.title}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {grp.items.map((sym) => (
                      <button
                        key={sym}
                        type="button"
                        onClick={() => {
                          copyText(sym, `sym-${sym}`);
                          setBioDraft((p) => `${p}${sym}`);
                        }}
                        className="h-9 w-9 rounded-lg border border-slate-200 bg-white text-sm hover:border-blue-500 hover:bg-blue-50 flex items-center justify-center"
                        title="Klik untuk salin & tambahkan"
                      >
                        {sym}
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 2: Avatar Inisial PNG */}
      {subTab === 'avatar' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 card-elevated p-5 sm:p-6 space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Huruf Inisial (1–3 Karakter)
                </label>
                <input
                  type="text"
                  maxLength={3}
                  value={avatarInitials}
                  onChange={(e) => setAvatarInitials(e.target.value)}
                  placeholder="Contoh: BR"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-base font-bold text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Teks Kecil Bawah (Opsional, untuk Sorotan IG / Grup)
                </label>
                <input
                  type="text"
                  maxLength={18}
                  value={avatarSubtext}
                  onChange={(e) => setAvatarSubtext(e.target.value)}
                  placeholder="Contoh: TESTIMONI / KATALOG"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Bentuk</label>
                <select
                  value={avatarShape}
                  onChange={(e) => setAvatarShape(e.target.value as AvatarShape)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                >
                  <option value="circle">Lingkaran (Profil / IG)</option>
                  <option value="rounded">Squircle (Kotak Membulat)</option>
                  <option value="square">Persegi Penuh</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Gaya Huruf
                </label>
                <select
                  value={avatarFont}
                  onChange={(e) => setAvatarFont(e.target.value as 'sans' | 'serif' | 'mono')}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                >
                  <option value="sans">Modern Sans (Tegas)</option>
                  <option value="serif">Klasik Serif (Elegan)</option>
                  <option value="mono">Monospace (Teknis)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Resolusi PNG
                </label>
                <select
                  value={avatarSize}
                  onChange={(e) => setAvatarSize(Number(e.target.value) as 512 | 1024)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                >
                  <option value={512}>512 × 512 px (Cepat)</option>
                  <option value={1024}>1024 × 1024 px (HD Tajam)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Palet Warna Kurasi
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {AVATAR_PALETTES.map((pal) => (
                  <button
                    key={pal.id}
                    type="button"
                    onClick={() => {
                      setAvatarColor1(pal.c1);
                      setAvatarColor2(pal.c2);
                      setAvatarTextColor(pal.text);
                      setAvatarUseGrad(true);
                    }}
                    className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-left text-xs font-medium text-slate-800 hover:border-blue-500"
                  >
                    <span
                      className="h-5 w-5 rounded-md shrink-0 border border-slate-200"
                      style={{ background: `linear-gradient(135deg, ${pal.c1}, ${pal.c2})` }}
                    />
                    <span className="truncate">{pal.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-center pt-2 border-t border-slate-100">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="color"
                  value={avatarColor1}
                  onChange={(e) => setAvatarColor1(e.target.value)}
                  className="h-8 w-10 rounded border border-slate-200 cursor-pointer"
                />
                Warna Utama
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="color"
                  value={avatarColor2}
                  disabled={!avatarUseGrad}
                  onChange={(e) => setAvatarColor2(e.target.value)}
                  className="h-8 w-10 rounded border border-slate-200 cursor-pointer disabled:opacity-40"
                />
                Warna Gradasi
              </label>
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
                <input
                  type="color"
                  value={avatarTextColor}
                  onChange={(e) => setAvatarTextColor(e.target.value)}
                  className="h-8 w-10 rounded border border-slate-200 cursor-pointer"
                />
                Warna Huruf
              </label>
            </div>

            <div className="flex flex-wrap gap-5 text-xs text-slate-700">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={avatarUseGrad}
                  onChange={(e) => setAvatarUseGrad(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Gunakan Gradasi Diagonal
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={avatarRing}
                  onChange={(e) => setAvatarRing(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Bingkai Cincin Tipis di Dalam
              </label>
            </div>
          </div>

          <div className="lg:col-span-5 card-elevated p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Pratinjau Avatar & Highlight Cover
            </h2>
            <div className="studio-mat rounded-2xl p-8 flex items-center justify-center">
              <canvas
                ref={avatarCanvasRef}
                className="h-56 w-56 object-contain drop-shadow-md"
              />
            </div>
            <button
              type="button"
              onClick={handleDownloadAvatar}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-xs font-semibold text-white hover:bg-blue-800 shadow-xs"
            >
              <Download className="h-4 w-4" />
              Unduh Avatar PNG ({avatarSize}×{avatarSize} px)
            </button>
          </div>
        </div>
      )}

      {/* Sub-tab 3: Nama Toko & Username */}
      {subTab === 'nama-toko' && (
        <div className="space-y-6">
          <div className="card-elevated p-5 sm:p-6 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Kata Kunci Utama
                </label>
                <input
                  type="text"
                  value={kw1}
                  onChange={(e) => setKw1(e.target.value)}
                  placeholder="Contoh: Kopi / Hijab / Kue"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Kata Kunci 2 (Opsional)
                </label>
                <input
                  type="text"
                  value={kw2}
                  onChange={(e) => setKw2(e.target.value)}
                  placeholder="Contoh: Senja / Nusantara"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Nuansa Merek
                </label>
                <select
                  value={storeVibe}
                  onChange={(e) => setStoreVibe(e.target.value as StoreVibe)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-semibold text-slate-900"
                >
                  <option value="minimalis">Minimalis & Modern</option>
                  <option value="lucu">Lucu & Santai</option>
                  <option value="formal">Formal & Profesional</option>
                  <option value="estetik">Estetik & Puitis</option>
                </select>
              </div>
              <button
                type="button"
                onClick={() => setNameSeed((s) => s + 1)}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 h-[42px]"
              >
                <RefreshCw className="h-4 w-4" />
                Acak Kombinasi
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {storeIdeas.map((idea, idx) => (
              <div
                key={`${idea.brand}-${idx}`}
                className="card-elevated p-4 flex flex-col justify-between gap-3"
              >
                <div>
                  <p className="text-[11px] font-medium text-slate-500">{idea.tag}</p>
                  <p className="mt-1 font-display text-base font-bold text-slate-900">
                    {idea.brand}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-blue-700">{idea.handle}</p>
                </div>
                <div className="flex gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => copyText(idea.brand, `brand-${idx}`)}
                    className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    {copiedId === `brand-${idx}` ? '✓ Tersalin' : 'Salin Nama'}
                  </button>
                  <button
                    type="button"
                    onClick={() => copyText(idea.handle, `handle-${idx}`)}
                    className="flex-1 rounded-lg bg-slate-900 px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-slate-800"
                  >
                    {copiedId === `handle-${idx}` ? '✓ Tersalin' : 'Salin @Handle'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
