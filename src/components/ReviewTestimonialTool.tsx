import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  HeartHandshake,
  Image as ImageIcon,
  MessageSquareQuote,
  RefreshCw,
  Sparkles,
  Star,
} from 'lucide-react';

interface ReviewTestimonialToolProps {
  onRegisterPrimaryAction: (action: { label: string; onClick: () => void } | null) => void;
}

type ReviewMainTab = 'ulasan' | 'kartu-png' | 'situasi';
type ReviewCategory = 'fisik' | 'makanan' | 'kurir' | 'jasa' | 'digital';
type Salutation = 'Kak' | 'Min' | 'Mas/Mbak' | 'Tanpa';
type ToneStyle = 'santai' | 'rapi' | 'antusias';
type LengthStyle = 'singkat' | 'sedang';

type SituationGroup = 'momen' | 'say-no';
type SituationKey =
  | 'ultah'
  | 'wisuda'
  | 'nikah'
  | 'kelahiran'
  | 'belasungkawa'
  | 'tolak-nongkrong'
  | 'tolak-kerja'
  | 'tagih-bayar'
  | 'reschedule';

type CardRatio = '1:1' | '9:16';
type CardThemeId = 'light' | 'obsidian' | 'cream' | 'navy' | 'emerald';

const REVIEW_CATEGORIES: {
  id: ReviewCategory;
  label: string;
  placeholderProduct: string;
  chips: string[];
}[] = [
  {
    id: 'fisik',
    label: 'Produk Fisik',
    placeholderProduct: 'Contoh: Tas Ransel Kanvas / Rak Buku',
    chips: [
      'kualitas bagus',
      'sesuai deskripsi & foto',
      'packing aman dan rapi',
      'pengiriman cepat',
      'harga sepadan',
      'bahan terasa awet',
      'admin ramah',
    ],
  },
  {
    id: 'makanan',
    label: 'Makanan & Kafe',
    placeholderProduct: 'Contoh: Ayam Bakar Sambal Matah / Kopi Susu',
    chips: [
      'rasa enak banget',
      'porsi pas dan mengenyangkan',
      'masih hangat saat tiba',
      'kemasan rapi anti-tumpah',
      'bumbu meresap pas',
      'pelayanan cepat',
      'bakal pesan lagi',
    ],
  },
  {
    id: 'kurir',
    label: 'Driver / Kurir',
    placeholderProduct: 'Contoh: Pengantaran Paket / Ojek Online',
    chips: [
      'ramah dan sopan',
      'datang tepat waktu',
      'paket diterima utuh tanpa penyok',
      'komunikatif saat mengabari',
      'berkendara aman dan hati-hati',
      'titik antar akurat',
    ],
  },
  {
    id: 'jasa',
    label: 'Jasa Tugas & Desain',
    placeholderProduct: 'Contoh: Desain Feed IG / Layout Presentasi',
    chips: [
      'revisi cepat dan sabar',
      'tepat waktu sebelum deadline',
      'privasi dan file aman',
      'hasil rapi sesuai brief',
      'komunikasi enak',
      'detail sangat diperhatikan',
    ],
  },
  {
    id: 'digital',
    label: 'App Premium & Produk Digital',
    placeholderProduct: 'Contoh: Canva Pro 1 Tahun / Template Notion',
    chips: [
      'aktivasi kilat',
      'fast respon',
      'bergaransi penuh',
      'akun langsung jalan lancar',
      'panduan penggunaan jelas',
      'harga jauh lebih hemat',
      'amanah dan terpercaya',
    ],
  },
];

function joinIndoList(items: string[]): string {
  if (items.length === 0) return 'pelayanan memuaskan';
  if (items.length === 1) return items[0];
  if (items.length === 2) return `${items[0]} dan ${items[1]}`;
  return `${items.slice(0, -1).join(', ')}, serta ${items[items.length - 1]}`;
}

function generateReviewVariations(params: {
  category: ReviewCategory;
  chips: string[];
  productName: string;
  salutation: Salutation;
  tone: ToneStyle;
  length: LengthStyle;
  seed: number;
}): string[] {
  const { category, chips, productName, salutation, tone, length, seed } = params;
  const prod = productName.trim();
  const sapaan = salutation === 'Tanpa' ? '' : salutation;
  const sapaanLow = sapaan ? sapaan.toLowerCase() : '';
  const selected = chips.length > 0 ? chips : REVIEW_CATEGORIES.find((c) => c.id === category)!.chips.slice(0, 3);

  const rotate = (arr: string[], offset: number) => {
    const out: string[] = [];
    for (let i = 0; i < arr.length; i++) {
      out.push(arr[(i + offset) % arr.length]);
    }
    return out;
  };

  const v1Points = joinIndoList(rotate(selected, seed % selected.length).slice(0, 3));
  const v2Points = joinIndoList(rotate(selected, (seed + 1) % selected.length).slice(0, 3));
  const v3Points = joinIndoList(rotate(selected, (seed + 2) % selected.length).slice(0, 3));

  const targetNoun: Record<ReviewCategory, string> = {
    fisik: prod || 'barangnya',
    makanan: prod || 'pesanannya',
    kurir: prod || 'pengantarannya',
    jasa: prod || 'pengerjaannya',
    digital: prod || 'akses layanannya',
  };

  const noun = targetNoun[category];

  const makeSentence = (pointsText: string, variantIdx: number): string => {
    if (tone === 'santai') {
      const openers = [
        `${sapaan ? `Makasih banyak ${sapaan}! ` : 'Makasih banyak! '}`,
        `${sapaan ? `Mantap ${sapaan}, ` : 'Mantap, '}`,
        `Baru sempat kasih ulasan${sapaan ? ` ${sapaanLow}` : ''}—`,
      ];
      const closersSingkat = [
        `Puas banget sama ${noun}, ${pointsText}.`,
        `${noun.charAt(0).toUpperCase() + noun.slice(1)} oke banget, ${pointsText}.`,
        `Recommended! Soal ${noun}, ${pointsText}.`,
      ];
      const closersSedang = [
        `Puas banget sama ${noun}, karena ${pointsText}. Next pasti balik order lagi kalau butuh.`,
        `${noun.charAt(0).toUpperCase() + noun.slice(1)} memuaskan banget—${pointsText}. Terima kasih sudah dibantu dengan baik.`,
        `Sejauh ini aman dan sesuai harapan buat ${noun}, terutama ${pointsText}. Sukses terus ya!`,
      ];
      return `${openers[variantIdx]}${length === 'singkat' ? closersSingkat[variantIdx] : closersSedang[variantIdx]}`;
    }

    if (tone === 'antusias') {
      const openers = [
        `Rekomen banget${sapaan ? ` buat layanan ${sapaan}` : ''}! `,
        `Bintang 5 wajib sih ini${sapaan ? ` ${sapaan}` : ''}! `,
        `Jujur puas sekali dengan ${noun}! `,
      ];
      const bodiesSingkat = [
        `${noun.charAt(0).toUpperCase() + noun.slice(1)} benar-benar ${pointsText}.`,
        `Dari awal sampai selesai terasa ${pointsText}.`,
        `Sangat terbantu karena ${pointsText}!`,
      ];
      const bodiesSedang = [
        `${noun.charAt(0).toUpperCase() + noun.slice(1)} melebihi ekspektasi karena ${pointsText}. Tidak ragu buat langganan dan rekomendasikan ke teman!`,
        `Pelayanan juara! Mulai dari proses awal sampai beres semua ${pointsText}. Terima kasih banyak ya!`,
        `Senang sekali ketemu layanan yang ${pointsText}. Pasti bakal jadi langganan tetap ke depannya!`,
      ];
      return `${openers[variantIdx]}${length === 'singkat' ? bodiesSingkat[variantIdx] : bodiesSedang[variantIdx]}`;
    }

    // tone === 'rapi'
    const openers = [
      `Terima kasih${sapaan ? ` ${sapaan}` : ''}, `,
      `Ulasan untuk ${noun}: `,
      `Pengalaman menggunakan ${noun} sangat baik${sapaan ? `, terima kasih ${sapaan}` : ''}. `,
    ];
    const bodiesSingkat = [
      `${noun} diterima dengan baik, ${pointsText}.`,
      `sangat memuaskan karena ${pointsText}.`,
      `Secara keseluruhan ${pointsText}.`,
    ];
    const bodiesSedang = [
      `${noun} diproses dengan sangat profesional, ${pointsText}. Semoga kualitas pelayanannya terus terjaga.`,
      `prosesnya berjalan lancar tanpa kendala, khususnya ${pointsText}. Sangat layak direkomendasikan.`,
      `seluruh detail tertangani dengan baik—${pointsText}. Terima kasih atas kerja sama dan bantuannya.`,
    ];
    return `${openers[variantIdx]}${length === 'singkat' ? bodiesSingkat[variantIdx] : bodiesSedang[variantIdx]}`;
  };

  return [
    makeSentence(v1Points, seed % 3),
    makeSentence(v2Points, (seed + 1) % 3),
    makeSentence(v3Points, (seed + 2) % 3),
  ];
}

// --- Situation Message Generator ---
const SITUATION_OPTIONS: {
  group: SituationGroup;
  key: SituationKey;
  label: string;
}[] = [
  { group: 'momen', key: 'ultah', label: 'Ulang Tahun' },
  { group: 'momen', key: 'wisuda', label: 'Wisuda & Kelulusan' },
  { group: 'momen', key: 'nikah', label: 'Pernikahan' },
  { group: 'momen', key: 'kelahiran', label: 'Kelahiran Anak' },
  { group: 'momen', key: 'belasungkawa', label: 'Belasungkawa Sopan' },
  { group: 'say-no', key: 'tolak-nongkrong', label: 'Tolak Ajakan Nongkrong' },
  { group: 'say-no', key: 'tolak-kerja', label: 'Tolak Tawaran Kerja/Proyek' },
  { group: 'say-no', key: 'tagih-bayar', label: 'Tagih Pembayaran Jatuh Tempo' },
  { group: 'say-no', key: 'reschedule', label: 'Minta Undur Jadwal' },
];

function generateSituationMessages(params: {
  key: SituationKey;
  recipient: string;
  sender: string;
  relation: 'akrab' | 'rekan' | 'formal';
  seed: number;
}): string[] {
  const rec = params.recipient.trim() || (params.relation === 'formal' ? 'Bapak/Ibu' : 'Kak');
  const snd = params.sender.trim();
  const sign = snd ? `\n\nSalam,\n${snd}` : '';
  const rel = params.relation;

  const bank: Record<SituationKey, string[]> = {
    ultah: [
      `Selamat ulang tahun ya ${rec}! Semoga di usia yang baru selalu diberi kesehatan, rezeki yang lancar, dan semua rencana baiknya dimudahkan tahun ini.`,
      `Happy birthday ${rec}! Doa terbaik untukmu—semoga panjang umur, sehat selalu, bahagia, dan makin sukses dalam setiap langkahnya.`,
      `Selamat bertambah usia ${rec}. Terima kasih sudah menjadi pribadi yang baik; semoga hari ini penuh kebahagiaan dan tahun depan membawa lebih banyak kabar baik.`,
    ],
    wisuda: [
      `Selamat atas kelulusannya ya ${rec}! Semua kerja keras dan begadang selama ini akhirnya terbayar lunas. Semoga ilmunya berkah dan langkah selanjutnya makin lancar!`,
      `Happy graduation ${rec}! Bangga sekali melihat pencapaianmu hari ini. Semoga cepat dipertemukan dengan karier dan kesempatan terbaik ke depannya.`,
      `Selamat menyandang gelar baru, ${rec}. Semoga momen wisuda ini menjadi awal yang indah untuk perjalanan profesional maupun kehidupan berikutnya.`,
    ],
    nikah: [
      `Selamat menempuh hidup baru ${rec} dan pasangan! Semoga menjadi keluarga yang sakinah, mawaddah, warahmah, saling menguatkan dalam suka maupun duka.`,
      `Happy wedding ${rec}! Turut berbahagia atas hari spesialnya. Semoga rumah tangganya selalu dipenuhi kehangatan, berkah, dan kebahagiaan bersama.`,
      `Selamat berbahagia untuk ${rec} dan pasangan. Doa terbaik semoga pernikahan ini langgeng, rukun selalu, dan penuh rezeki yang baik.`,
    ],
    kelahiran: [
      `Selamat atas kelahiran buah hatinya, ${rec}! Semoga si kecil tumbuh sehat, ceria, dan menjadi kebanggaan keluarga. Semoga ibu juga cepat pulih dan sehat selalu.`,
      `Alhamdulillah, selamat menyambut anggota keluarga baru ya ${rec}! Semoga kehadirannya membawa kebahagiaan, keberkahan, dan tawa hangat di rumah.`,
      `Turut bersukacita atas kelahiran putra/putrinya, ${rec}. Semoga bayi dan ibu senantiasa diberikan kesehatan serta kekuatan.`,
    ],
    belasungkawa: [
      `Turut berduka cita yang sedalam-dalamnya atas berpulangnya almarhum/almarhumah, ${rec}. Semoga amal ibadah beliau diterima di sisi-Nya dan keluarga yang ditinggalkan diberikan ketabahan serta keikhlasan.`,
      `Innalillahi wa inna ilaihi raji'un / Turut berbelasungkawa sedalam-dalamnya untuk ${rec} dan keluarga besar. Semoga almarhum/almarhumah mendapat tempat terbaik di sisi Tuhan dan keluarga diberi kekuatan menghadapi masa ini.`,
      `${rec}, kami sekeluarga menyampaikan rasa duka cita yang tulus atas kepergian beliau. Doa kami menyertai agar keluarga senantiasa dikuatkan dan diberi ketabahan.`,
    ],
    'tolak-nongkrong': [
      rel === 'akrab'
        ? `Makasih banget udah diajak ${rec}! Hari ini kayaknya aku izin skip dulu ya karena lagi ada urusan rumah / perlu istirahat. Next kita atur jadwal lagi ya!`
        : `Terima kasih banyak ajakannya, ${rec}. Mohon maaf sekali untuk kali ini saya belum bisa ikut bergabung karena ada agenda keluarga yang tidak bisa ditinggal. Semoga acaranya lancar ya!`,
      `Maaf banget ${rec}, kali ini belum bisa ikut kumpul dulu soalnya jadwal minggu ini lagi padat banget. Nanti kalau udah longgar aku kabarin buat ketemuan!`,
      `Makasih udah inget ngajak aku ya ${rec}. Kebetulan hari itu aku udah ada janji lain, jadi izin nyusul di lain kesempatan aja ya. Have fun kalian!`,
    ],
    'tolak-kerja': [
      `Halo ${rec}, terima kasih banyak atas kepercayaan dan tawarannya. Setelah mempertimbangkan kapasitas jadwal dan fokus proyek saya saat ini, dengan berat hati saya belum bisa mengambil kesempatan ini agar hasilnya tidak setengah-setengah. Semoga kita bisa berkolaborasi di kesempatan berikutnya.${sign}`,
      `Selamat pagi/siang ${rec}. Terima kasih telah menghubungi saya terkait tawaran tersebut. Saat ini komitmen waktu saya sudah penuh di beberapa tanggung jawab lain, sehingga saya belum dapat bergabung. Terima kasih atas pengertiannya dan semoga proses pencariannya berjalan lancar.${sign}`,
      `Terima kasih atas penawaran baiknya, ${rec}. Untuk saat ini ruang lingkup / timeline-nya belum sesuai dengan rencana saya ke depan, sehingga izin saya belum bisa melanjutkan ke tahap berikutnya. Semoga sukses selalu untuk timnya.${sign}`,
    ],
    'tagih-bayar': [
      `Halo ${rec}, semoga kabarnya baik ya. Sekadar mengingatkan dengan hormat terkait tagihan / pelunasan yang jatuh tempo sesuai kesepakatan kemarin. Jika sudah sempat diproses mohon kabarnya ya agar bisa kami catat. Terima kasih banyak!${sign}`,
      `Permisi ${rec}, izin melakukan follow-up ringan mengenai pembayaran invoice yang sudah melewati tanggal jatuh tempo. Apabila ada kendala atau membutuhkan detail rekening ulang, silakan kabari kami ya. Terima kasih atas kerja samanya.${sign}`,
      `Selamat pagi/siang ${rec}. Mengingat jadwal tutup buku kami sudah dekat, mohon bantuannya untuk penyelesaian pembayaran yang tertunda ya. Jika ternyata sudah ditransfer sebelumnya, mohon abaikan pesan ini atau kirimkan bukti transfernya. Terima kasih.${sign}`,
    ],
    reschedule: [
      `Halo ${rec}, mohon maaf sekali mengabari mendadak—apakah memungkinkan jika jadwal pertemuan kita digeser ke hari/jam lain? Ada urusan mendesak yang perlu saya bereskan di jam tersebut. Terima kasih banyak atas pengertiannya.${sign}`,
      `Maaf ya ${rec}, bolehkah kita atur ulang jadwalnya sedikit? Saya khawatir nanti waktunya terlalu mepet sehingga diskusinya kurang maksimal. Kira-kira ${rec} lebih nyaman di hari apa lagi?`,
      `Selamat pagi/siang ${rec}. Izin mengajukan perubahan jadwal untuk agenda kita besok karena ada penyesuaian jadwal internal. Berikut opsi waktu pengganti yang tersedia dari sisi saya: [...]. Mohon konfirmasinya ya.${sign}`,
    ],
  };

  const list = bank[params.key];
  const offset = params.seed % list.length;
  return [...list.slice(offset), ...list.slice(0, offset)];
}

// --- Testimonial Card PNG Themes ---
const CARD_THEMES: Record<
  CardThemeId,
  {
    label: string;
    bgTop: string;
    bgBottom: string;
    cardBg: string;
    text: string;
    muted: string;
    accent: string;
    border: string;
  }
> = {
  light: {
    label: 'Minimalis Putih',
    bgTop: '#EFF6FF',
    bgBottom: '#E2E8F0',
    cardBg: '#FFFFFF',
    text: '#0F172A',
    muted: '#64748B',
    accent: '#1D4ED8',
    border: '#E2E8F0',
  },
  obsidian: {
    label: 'Obsidian Elegan',
    bgTop: '#0F172A',
    bgBottom: '#020617',
    cardBg: '#111827',
    text: '#F8FAFC',
    muted: '#94A3B8',
    accent: '#FBBF24',
    border: '#1E293B',
  },
  cream: {
    label: 'Krem Hangat',
    bgTop: '#FAF5EE',
    bgBottom: '#EFE4D4',
    cardBg: '#FFFDF9',
    text: '#3E2723',
    muted: '#8D6E63',
    accent: '#D97706',
    border: '#E6D7C3',
  },
  navy: {
    label: 'Biru Profesional',
    bgTop: '#1E3A8A',
    bgBottom: '#0F172A',
    cardBg: '#FFFFFF',
    text: '#0F172A',
    muted: '#475569',
    accent: '#2563EB',
    border: '#CBD5E1',
  },
  emerald: {
    label: 'Zamrud Segar',
    bgTop: '#ECFDF5',
    bgBottom: '#D1FAE5',
    cardBg: '#FFFFFF',
    text: '#064E3B',
    muted: '#047857',
    accent: '#059669',
    border: '#A7F3D0',
  },
};

function wrapCanvasLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const paragraphs = text.split('\n');
  const lines: string[] = [];
  for (const para of paragraphs) {
    const words = para.split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      lines.push('');
      continue;
    }
    let current = words[0];
    for (let i = 1; i < words.length; i++) {
      const test = `${current} ${words[i]}`;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);
  }
  return lines;
}

export const ReviewTestimonialTool: React.FC<ReviewTestimonialToolProps> = ({
  onRegisterPrimaryAction,
}) => {
  const [mainTab, setMainTab] = useState<ReviewMainTab>('ulasan');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // --- Tab 1: Review Generator ---
  const [category, setCategory] = useState<ReviewCategory>('jasa');
  const [selectedChips, setSelectedChips] = useState<string[]>([
    'revisi cepat dan sabar',
    'tepat waktu sebelum deadline',
    'privasi dan file aman',
  ]);
  const [productName, setProductName] = useState('');
  const [salutation, setSalutation] = useState<Salutation>('Kak');
  const [tone, setTone] = useState<ToneStyle>('santai');
  const [lengthStyle, setLengthStyle] = useState<LengthStyle>('sedang');
  const [reviewSeed, setReviewSeed] = useState(0);

  // --- Tab 2: Testimonial Card PNG ---
  const [cardQuote, setCardQuote] = useState(
    'Makasih banyak Kak! Desain dan pengerjaannya rapi sesuai brief, revisi cepat dan sabar, plus tepat waktu sebelum deadline. Pasti balik order lagi!'
  );
  const [clientName, setClientName] = useState('Sinta Wulandari');
  const [clientRole, setClientRole] = useState('Klien Desain · Jakarta');
  const [starCount, setStarCount] = useState(5);
  const [cardRatio, setCardRatio] = useState<CardRatio>('1:1');
  const [cardThemeId, setCardThemeId] = useState<CardThemeId>('light');
  const [brandFooter, setBrandFooter] = useState('@studio.beresin');
  const cardCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // --- Tab 3: Kata-Kata Situasi Harian ---
  const [sitGroup, setSitGroup] = useState<SituationGroup>('momen');
  const [sitKey, setSitKey] = useState<SituationKey>('ultah');
  const [sitRecipient, setSitRecipient] = useState('Raka');
  const [sitSender, setSitSender] = useState('');
  const [sitRelation, setSitRelation] = useState<'akrab' | 'rekan' | 'formal'>('akrab');
  const [sitSeed, setSitSeed] = useState(0);

  const activeCategoryConfig = useMemo(
    () => REVIEW_CATEGORIES.find((c) => c.id === category) || REVIEW_CATEGORIES[0],
    [category]
  );

  const reviewVariations = useMemo(
    () =>
      generateReviewVariations({
        category,
        chips: selectedChips,
        productName,
        salutation,
        tone,
        length: lengthStyle,
        seed: reviewSeed,
      }),
    [category, selectedChips, productName, salutation, tone, lengthStyle, reviewSeed]
  );

  const situationVariations = useMemo(
    () =>
      generateSituationMessages({
        key: sitKey,
        recipient: sitRecipient,
        sender: sitSender,
        relation: sitRelation,
        seed: sitSeed,
      }),
    [sitKey, sitRecipient, sitSender, sitRelation, sitSeed]
  );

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

  const drawTestimonialCard = (canvas: HTMLCanvasElement, w: number, h: number) => {
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const theme = CARD_THEMES[cardThemeId];
    const scale = w / 1080;

    // Background Gradient
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, theme.bgTop);
    grad.addColorStop(1, theme.bgBottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Floating testimonial card inside canvas
    const marginX = 78 * scale;
    const cardW = w - marginX * 2;
    const cardH = cardRatio === '9:16' ? h * 0.62 : h - 156 * scale;
    const cardY = (h - cardH) / 2;

    ctx.save();
    ctx.shadowColor = 'rgba(15, 23, 42, 0.14)';
    ctx.shadowBlur = 42 * scale;
    ctx.shadowOffsetY = 16 * scale;
    ctx.fillStyle = theme.cardBg;
    ctx.beginPath();
    ctx.roundRect(marginX, cardY, cardW, cardH, 36 * scale);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2 * scale;
    ctx.beginPath();
    ctx.roundRect(marginX, cardY, cardW, cardH, 36 * scale);
    ctx.stroke();

    const innerX = marginX + 68 * scale;
    const innerW = cardW - 136 * scale;

    // Opening Quote Glyph & Stars
    ctx.fillStyle = theme.accent;
    ctx.font = `800 ${Math.round(88 * scale)}px Georgia, serif`;
    ctx.textAlign = 'left';
    ctx.fillText('“', innerX, cardY + 110 * scale);

    // Stars on top-right
    const starStr = '★'.repeat(starCount) + '☆'.repeat(5 - starCount);
    ctx.fillStyle = '#F59E0B';
    ctx.font = `700 ${Math.round(32 * scale)}px sans-serif`;
    ctx.textAlign = 'right';
    ctx.fillText(starStr, innerX + innerW, cardY + 94 * scale);
    ctx.textAlign = 'left';

    // Quote Body (auto-scale font slightly if long)
    const cleanQuote = cardQuote.trim() || 'Pelayanan sangat memuaskan dan tepat waktu.';
    const fontSize = cleanQuote.length > 210 ? 31 * scale : cleanQuote.length > 140 ? 35 * scale : 40 * scale;
    const lineHeight = fontSize * 1.48;
    ctx.fillStyle = theme.text;
    ctx.font = `500 ${Math.round(fontSize)}px "Plus Jakarta Sans", sans-serif`;
    const wrapped = wrapCanvasLines(ctx, cleanQuote, innerW).slice(0, cardRatio === '9:16' ? 11 : 8);

    const textBlockTop = cardY + 185 * scale;
    wrapped.forEach((line, idx) => {
      ctx.fillText(line, innerX, textBlockTop + idx * lineHeight);
    });

    // Divider above client profile
    const profileY = cardY + cardH - 120 * scale;
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2 * scale;
    ctx.beginPath();
    ctx.moveTo(innerX, profileY - 40 * scale);
    ctx.lineTo(innerX + innerW, profileY - 40 * scale);
    ctx.stroke();

    // Initials Avatar Circle
    const initials = (clientName.trim() || 'K')
      .split(/\s+/)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase() || '')
      .join('');
    const avR = 34 * scale;
    const avCx = innerX + avR;
    const avCy = profileY + 18 * scale;
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(avCx, avCy, avR, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.round(24 * scale)}px "Plus Jakarta Sans", sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(initials || 'K', avCx, avCy + 1 * scale);

    // Client Name + Role
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillStyle = theme.text;
    ctx.font = `700 ${Math.round(26 * scale)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText((clientName.trim() || 'Pelanggan').slice(0, 28), innerX + avR * 2 + 22 * scale, profileY + 12 * scale);

    if (clientRole.trim()) {
      ctx.fillStyle = theme.muted;
      ctx.font = `500 ${Math.round(20 * scale)}px "DM Sans", sans-serif`;
      ctx.fillText(clientRole.trim().slice(0, 38), innerX + avR * 2 + 22 * scale, profileY + 42 * scale);
    }

    // Footer Brand Handle
    if (brandFooter.trim()) {
      ctx.fillStyle = theme.muted;
      ctx.font = `600 ${Math.round(22 * scale)}px "DM Sans", sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(brandFooter.trim(), w / 2, cardY + cardH + 64 * scale);
      ctx.textAlign = 'left';
    }
  };

  useEffect(() => {
    if (mainTab !== 'kartu-png') return;
    const canvas = cardCanvasRef.current;
    if (!canvas) return;
    const w = 540;
    const h = cardRatio === '1:1' ? 540 : 960;
    drawTestimonialCard(canvas, w, h);
  }, [
    mainTab,
    cardQuote,
    clientName,
    clientRole,
    starCount,
    cardRatio,
    cardThemeId,
    brandFooter,
  ]);

  const handleDownloadTestimonialPng = () => {
    const out = document.createElement('canvas');
    const w = 1080;
    const h = cardRatio === '1:1' ? 1080 : 1920;
    drawTestimonialCard(out, w, h);
    const url = out.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `testimoni-${cardRatio === '1:1' ? 'feed' : 'story'}.png`;
    a.click();
  };

  useEffect(() => {
    if (mainTab === 'ulasan') {
      onRegisterPrimaryAction({
        label: 'Acak 3 Variasi Ulasan',
        onClick: () => setReviewSeed((s) => s + 1),
      });
    } else if (mainTab === 'kartu-png') {
      onRegisterPrimaryAction({
        label: 'Unduh Kartu Testimoni PNG',
        onClick: handleDownloadTestimonialPng,
      });
    } else {
      onRegisterPrimaryAction({
        label: 'Acak Variasi Kalimat',
        onClick: () => setSitSeed((s) => s + 1),
      });
    }
  }, [
    mainTab,
    cardQuote,
    clientName,
    clientRole,
    starCount,
    cardRatio,
    cardThemeId,
    brandFooter,
    onRegisterPrimaryAction,
  ]);

  useEffect(() => {
    return () => onRegisterPrimaryAction(null);
  }, [onRegisterPrimaryAction]);

  const handleSwitchCategory = (catId: ReviewCategory) => {
    setCategory(catId);
    const cfg = REVIEW_CATEGORIES.find((c) => c.id === catId);
    if (cfg) setSelectedChips(cfg.chips.slice(0, 3));
  };

  const toggleChip = (chip: string) => {
    setSelectedChips((prev) =>
      prev.includes(chip) ? prev.filter((x) => x !== chip) : [...prev, chip]
    );
  };

  return (
    <div className="space-y-6">
      {/* Hero Banner */}
      <div className="hero-dark-banner px-6 py-6 sm:px-8 sm:py-7 text-white">
        <div className="relative z-10 flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-md bg-blue-500/20 border border-blue-400/30 px-2.5 py-1 text-xs font-medium text-blue-200 mb-3">
              <Sparkles className="h-3.5 w-3.5" />
              Komunikasi Cepat & Bukti Sosial
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Generator Ulasan, Kartu Testimoni & Ucapan
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Rangkai ulasan 5 kategori dengan 3 variasi instan, ubah chat feedback klien jadi kartu gambar PNG siap unggah, hingga cari kalimat sopan untuk momen harian & menolak halus.
            </p>
          </div>

          <div className="inline-flex flex-wrap rounded-xl bg-slate-900/90 p-1.5 border border-slate-700/80 self-start gap-1">
            {[
              { id: 'ulasan' as ReviewMainTab, label: 'Generator Ulasan', icon: MessageSquareQuote },
              { id: 'kartu-png' as ReviewMainTab, label: 'Kartu Testimoni PNG', icon: ImageIcon },
              { id: 'situasi' as ReviewMainTab, label: 'Kata-Kata Situasi Harian', icon: HeartHandshake },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setMainTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-semibold transition-all whitespace-nowrap shrink-0 ${
                    mainTab === tab.id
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

      {/* Tab 1: Generator Ulasan & Testimoni */}
      {mainTab === 'ulasan' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Controls */}
          <div className="lg:col-span-6 card-elevated p-5 sm:p-6 space-y-5">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                1. Pilih Kategori Ulasan (5 Kategori)
              </label>
              <div className="flex flex-wrap gap-2">
                {REVIEW_CATEGORIES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSwitchCategory(c.id)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold transition-all ${
                      category === c.id
                        ? 'border-blue-600 bg-blue-50 text-blue-900 shadow-xs'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {c.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                2. Pilih Poin Keunggulan (Menyesuaikan Kategori)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {activeCategoryConfig.chips.map((chip) => {
                  const active = selectedChips.includes(chip);
                  return (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => toggleChip(chip)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                        active
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-900 font-semibold'
                          : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                      }`}
                    >
                      {active ? '✓ ' : '+ '}
                      {chip}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Produk / Layanan (Opsional)
                </label>
                <input
                  type="text"
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                  placeholder={activeCategoryConfig.placeholderProduct}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-sm text-slate-900"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Sapaan
                  </label>
                  <select
                    value={salutation}
                    onChange={(e) => setSalutation(e.target.value as Salutation)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                  >
                    <option value="Kak">Kak</option>
                    <option value="Min">Min</option>
                    <option value="Mas/Mbak">Mas / Mbak</option>
                    <option value="Tanpa">Tanpa Sapaan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Gaya Bahasa
                  </label>
                  <select
                    value={tone}
                    onChange={(e) => setTone(e.target.value as ToneStyle)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                  >
                    <option value="santai">Santai WA</option>
                    <option value="rapi">Rapi & Sopan</option>
                    <option value="antusias">Antusias</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Panjang Kalimat
                  </label>
                  <select
                    value={lengthStyle}
                    onChange={(e) => setLengthStyle(e.target.value as LengthStyle)}
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                  >
                    <option value="singkat">Singkat</option>
                    <option value="sedang">Sedang</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Right: 3 Instant Variations */}
          <div className="lg:col-span-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900">
                3 Variasi Kalimat Siap Pakai
              </h2>
              <button
                type="button"
                onClick={() => setReviewSeed((s) => s + 1)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Acak Variasi
              </button>
            </div>

            {reviewVariations.map((txt, idx) => (
              <div key={idx} className="card-elevated p-5 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">Variasi #{idx + 1}</span>
                  <span>{txt.length} karakter</span>
                </div>
                <p className="text-sm text-slate-900 leading-relaxed">{txt}</p>
                <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => copyText(txt, `rev-${idx}`)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    {copiedId === `rev-${idx}` ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedId === `rev-${idx}` ? 'Tersalin!' : 'Salin Teks'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCardQuote(txt);
                      setMainTab('kartu-png');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                  >
                    <ImageIcon className="h-3.5 w-3.5" />
                    Jadikan Kartu PNG →
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tab 2: Testimonial Card PNG Builder */}
      {mainTab === 'kartu-png' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 card-elevated p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Tempel Chat Testimoni & Atur Desain
            </h2>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Teks Testimoni Klien / Pembeli
              </label>
              <textarea
                rows={4}
                value={cardQuote}
                onChange={(e) => setCardQuote(e.target.value)}
                placeholder="Tempel kutipan chat WA atau ulasan asli klien di sini..."
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama / Inisial Klien
                </label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Keterangan Klien (Opsional)
                </label>
                <input
                  type="text"
                  value={clientRole}
                  onChange={(e) => setClientRole(e.target.value)}
                  placeholder="Contoh: Pembeli Shopee · Bandung"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Penilaian Bintang
                </label>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => setStarCount(n)}
                      className="p-1"
                      aria-label={`${n} bintang`}
                    >
                      <Star
                        className={`h-6 w-6 ${
                          n <= starCount
                            ? 'fill-amber-400 text-amber-500'
                            : 'text-slate-300'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Rasio Kartu
                </label>
                <div className="inline-flex rounded-xl bg-slate-100 p-1">
                  {(['1:1', '9:16'] as CardRatio[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setCardRatio(r)}
                      className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold ${
                        cardRatio === r ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      {r === '1:1' ? '1:1 Feed' : '9:16 Story'}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Tema Kartu
              </label>
              <div className="flex flex-wrap gap-2">
                {(Object.keys(CARD_THEMES) as CardThemeId[]).map((tid) => (
                  <button
                    key={tid}
                    type="button"
                    onClick={() => setCardThemeId(tid)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                      cardThemeId === tid
                        ? 'border-blue-600 bg-blue-50 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700'
                    }`}
                  >
                    {CARD_THEMES[tid].label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Nama Akun / Toko di Bagian Bawah (Opsional)
              </label>
              <input
                type="text"
                value={brandFooter}
                onChange={(e) => setBrandFooter(e.target.value)}
                placeholder="@tokoanda"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
              />
            </div>
          </div>

          <div className="lg:col-span-6 card-elevated p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900">
                Pratinjau Kartu Testimoni
              </h2>
              <span className="font-mono text-xs text-slate-500">
                {cardRatio === '1:1' ? '1080 × 1080 px' : '1080 × 1920 px'}
              </span>
            </div>

            <div className="studio-dots rounded-2xl border border-slate-200 p-4 flex justify-center">
              <canvas
                ref={cardCanvasRef}
                className="max-h-[480px] w-auto rounded-xl shadow-md"
              />
            </div>

            <button
              type="button"
              onClick={handleDownloadTestimonialPng}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-xs font-semibold text-white hover:bg-blue-800 shadow-xs"
            >
              <Download className="h-4 w-4" />
              Unduh Kartu Testimoni PNG
            </button>
          </div>
        </div>
      )}

      {/* Tab 3: Kata-Kata Situasi Harian */}
      {mainTab === 'situasi' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 card-elevated p-5 sm:p-6 space-y-5">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setSitGroup('momen');
                  setSitKey('ultah');
                }}
                className={`rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                  sitGroup === 'momen'
                    ? 'border-blue-600 bg-blue-50 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                Ucapan Momen
              </button>
              <button
                type="button"
                onClick={() => {
                  setSitGroup('say-no');
                  setSitKey('tolak-nongkrong');
                }}
                className={`rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                  sitGroup === 'say-no'
                    ? 'border-blue-600 bg-blue-50 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                Kalimat Halus (Say No / Tagih)
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-2">
                Pilih Situasi
              </label>
              <div className="flex flex-wrap gap-2">
                {SITUATION_OPTIONS.filter((o) => o.group === sitGroup).map((opt) => (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => setSitKey(opt.key)}
                    className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                      sitKey === opt.key
                        ? 'border-blue-600 bg-blue-50 text-blue-900'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Nama Penerima
                  </label>
                  <input
                    type="text"
                    value={sitRecipient}
                    onChange={(e) => setSitRecipient(e.target.value)}
                    placeholder="Contoh: Raka / Ibu Sari"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Nama Pengirim (Opsional)
                  </label>
                  <input
                    type="text"
                    value={sitSender}
                    onChange={(e) => setSitSender(e.target.value)}
                    placeholder="Nama Anda"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                  Hubungan & Nada Bahasa
                </label>
                <select
                  value={sitRelation}
                  onChange={(e) => setSitRelation(e.target.value as 'akrab' | 'rekan' | 'formal')}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                >
                  <option value="akrab">Akrab & Hangat (Teman / Sahabat)</option>
                  <option value="rekan">Sopan & Ramah (Rekan Kerja / Kenalan)</option>
                  <option value="formal">Formal & Hormat (Klien / Atasan / Keluarga Besar)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900">
                3 Pilihan Kalimat Siap Kirim
              </h2>
              <button
                type="button"
                onClick={() => setSitSeed((s) => s + 1)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Acak Urutan
              </button>
            </div>

            {situationVariations.map((msg, idx) => (
              <div key={idx} className="card-elevated p-5 space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">Pilihan #{idx + 1}</span>
                  <span>{msg.length} karakter</span>
                </div>
                <p className="text-sm text-slate-900 leading-relaxed whitespace-pre-wrap">{msg}</p>
                <div className="pt-2 border-t border-slate-100">
                  <button
                    type="button"
                    onClick={() => copyText(msg, `sit-${idx}`)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    {copiedId === `sit-${idx}` ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedId === `sit-${idx}` ? 'Tersalin!' : 'Salin Kalimat'}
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
