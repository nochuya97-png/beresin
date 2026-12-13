import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Barcode,
  Check,
  Copy,
  Database,
  Download,
  ExternalLink,
  Link2,
  ListOrdered,
  Plus,
  QrCode,
  RefreshCw,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import { createId, formatRupiah } from '../utils/format';

interface SellerAdminGenToolProps {
  onRegisterPrimaryAction: (action: { label: string; onClick: () => void } | null) => void;
}

type SellerSubTab = 'pricelist' | 'barcode' | 'utm' | 'dummy';
type PricelistRatio = '1:1' | '9:16';
type PricelistThemeId = 'clean' | 'warm' | 'dark' | 'emerald';

interface PricelistItem {
  id: string;
  name: string;
  price: number;
  note: string;
  badge: string;
}

const PRICELIST_THEMES: Record<
  PricelistThemeId,
  { label: string; bg: string; cardBg: string; title: string; text: string; muted: string; accent: string; border: string }
> = {
  clean: {
    label: 'Putih Bersih',
    bg: '#F8FAFC',
    cardBg: '#FFFFFF',
    title: '#0F172A',
    text: '#1E293B',
    muted: '#64748B',
    accent: '#1D4ED8',
    border: '#E2E8F0',
  },
  warm: {
    label: 'Kafe Hangat',
    bg: '#F5EFE6',
    cardBg: '#FFFDF9',
    title: '#3E2723',
    text: '#4E342E',
    muted: '#8D6E63',
    accent: '#B45309',
    border: '#E6D7C3',
  },
  dark: {
    label: 'Obsidian Elegan',
    bg: '#090D16',
    cardBg: '#111827',
    title: '#FFFFFF',
    text: '#F1F5F9',
    muted: '#94A3B8',
    accent: '#FBBF24',
    border: '#1F2937',
  },
  emerald: {
    label: 'Zamrud Segar',
    bg: '#ECFDF5',
    cardBg: '#FFFFFF',
    title: '#064E3B',
    text: '#065F46',
    muted: '#047857',
    accent: '#059669',
    border: '#A7F3D0',
  },
};

// --- Barcode Encoders (Pure TypeScript, Standard Code-128B & EAN-13) ---
const CODE128_PATTERNS = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312', '132212', '221213',
  '221312', '231212', '112232', '122132', '122231', '113222', '123122', '123221', '223211', '221132',
  '221231', '213212', '223112', '312131', '311222', '321122', '321221', '312212', '322112', '322211',
  '212123', '212321', '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121', '313121', '211331',
  '231131', '213113', '213311', '213131', '311123', '311321', '331121', '312113', '312311', '332111',
  '314111', '221411', '431111', '111224', '111422', '121124', '121421', '141122', '141221', '112214',
  '112412', '122114', '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112', '421211', '212141',
  '214121', '412121', '111143', '111341', '131141', '114113', '114311', '411113', '411311', '113141',
  '114131', '311141', '411131', '211412', '211214', '211232', '2331112',
];

function encodeCode128B(input: string): { modules: string; error: string | null } {
  const clean = input.trim();
  if (!clean) return { modules: '', error: 'Masukkan teks atau kode terlebih dahulu.' };
  const codes: number[] = [104]; // Start B
  let checksum = 104;

  for (let i = 0; i < clean.length; i++) {
    const ascii = clean.charCodeAt(i);
    if (ascii < 32 || ascii > 126) {
      return {
        modules: '',
        error: 'Code-128 hanya mendukung huruf ASCII standar, angka, dan tanda baca umum.',
      };
    }
    const val = ascii - 32;
    codes.push(val);
    checksum += val * (i + 1);
  }
  codes.push(checksum % 103);
  codes.push(106); // Stop

  let bits = '';
  for (const c of codes) {
    const pattern = CODE128_PATTERNS[c];
    for (let j = 0; j < pattern.length; j++) {
      const width = Number(pattern[j]);
      const barChar = j % 2 === 0 ? '1' : '0';
      bits += barChar.repeat(width);
    }
  }
  return { modules: bits, error: null };
}

const EAN_L = [
  '0001101', '0011001', '0010011', '0111101', '0100011',
  '0110001', '0101111', '0111011', '0110111', '0001011',
];
const EAN_G = [
  '0100111', '0110011', '0011011', '0100001', '0011101',
  '0111001', '0000101', '0010001', '0001001', '0010111',
];
const EAN_R = [
  '1110010', '1100110', '1101100', '1000010', '1011100',
  '1001110', '1010000', '1000100', '1001000', '1110100',
];
const EAN_PARITY = [
  'LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG',
  'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL',
];

function computeEan13CheckDigit(twelveDigits: string): number {
  let sum = 0;
  for (let i = 0; i < 12; i++) {
    const d = Number(twelveDigits[i]);
    sum += i % 2 === 0 ? d : d * 3;
  }
  return (10 - (sum % 10)) % 10;
}

function encodeEan13(rawInput: string): {
  modules: string;
  fullCode: string;
  error: string | null;
} {
  const digits = rawInput.replace(/\D/g, '');
  if (digits.length !== 12 && digits.length !== 13) {
    return {
      modules: '',
      fullCode: digits,
      error: 'EAN-13 membutuhkan tepat 12 digit (digit ke-13 dihitung otomatis) atau 13 digit.',
    };
  }
  const base12 = digits.slice(0, 12);
  const expectedCheck = computeEan13CheckDigit(base12);
  if (digits.length === 13 && Number(digits[12]) !== expectedCheck) {
    return {
      modules: '',
      fullCode: digits,
      error: `Digit kontrol ke-13 tidak cocok. Seharusnya berakhiran ${expectedCheck} (atau masukkan 12 digit saja).`,
    };
  }
  const fullCode = `${base12}${expectedCheck}`;
  const firstDigit = Number(fullCode[0]);
  const parity = EAN_PARITY[firstDigit];

  let bits = '101'; // Left guard
  for (let i = 1; i <= 6; i++) {
    const d = Number(fullCode[i]);
    bits += parity[i - 1] === 'L' ? EAN_L[d] : EAN_G[d];
  }
  bits += '01010'; // Center guard
  for (let i = 7; i <= 12; i++) {
    const d = Number(fullCode[i]);
    bits += EAN_R[d];
  }
  bits += '101'; // Right guard
  return { modules: bits, fullCode, error: null };
}

// --- Indonesian Dummy Data Generator ---
type DummyGenderFilter = 'mix' | 'cowok' | 'cewek';

const ID_MALE_FIRST_NAMES = [
  'Andi', 'Bagas', 'Budi', 'Dimas', 'Fajar', 'Galih', 'Gilang', 'Hendra',
  'Ilham', 'Indra', 'Joko', 'Maulana', 'Naufal', 'Nugroho', 'Oki', 'Raka',
  'Reza', 'Rizky', 'Satria', 'Surya', 'Taufik', 'Wahyu', 'Yoga', 'Yusuf',
];

const ID_FEMALE_FIRST_NAMES = [
  'Aulia', 'Citra', 'Dewi', 'Dina', 'Farah', 'Gita', 'Hana', 'Intan',
  'Kartika', 'Keisha', 'Lestari', 'Maya', 'Nabila', 'Nadia', 'Putri', 'Ratna',
  'Rina', 'Salsa', 'Sinta', 'Syifa', 'Tari', 'Tiara', 'Vina', 'Wulan',
];

const ID_MALE_LAST_NAMES = [
  'Pratama', 'Saputra', 'Wijaya', 'Santoso', 'Kurniawan', 'Hidayat', 'Nugraha', 'Mahendra',
  'Wibowo', 'Setiawan', 'Ramadhan', 'Hakim', 'Firmansyah', 'Kusuma', 'Permana', 'Fauzan',
];

const ID_FEMALE_LAST_NAMES = [
  'Rahmawati', 'Permata', 'Utami', 'Handayani', 'Lestari', 'Puspita', 'Maharani', 'Sari',
  'Ananda', 'Kusuma', 'Wulandari', 'Azzahra', 'Pratiwi', 'Ningsih', 'Safitri', 'Anggraini',
];

interface IndonesianCityInfo {
  id: string;
  city: string;
  prov: string;
  zip: string;
  nikPrefix: string;
  plateCode: string;
  streets: string[];
}

const ID_CITIES: IndonesianCityInfo[] = [
  {
    id: 'jaksel',
    city: 'Jakarta Selatan',
    prov: 'DKI Jakarta',
    zip: '12730',
    nikPrefix: '3174',
    plateCode: 'B',
    streets: ['Jl. Kemang Raya', 'Jl. TB Simatupang', 'Jl. Fatmawati', 'Jl. Senopati', 'Jl. Radio Dalam'],
  },
  {
    id: 'jakpus',
    city: 'Jakarta Pusat',
    prov: 'DKI Jakarta',
    zip: '10110',
    nikPrefix: '3171',
    plateCode: 'B',
    streets: ['Jl. MH Thamrin', 'Jl. Cikini Raya', 'Jl. KH Agus Salim', 'Jl. Cempaka Putih', 'Jl. Kramat Raya'],
  },
  {
    id: 'bandung',
    city: 'Bandung',
    prov: 'Jawa Barat',
    zip: '40132',
    nikPrefix: '3273',
    plateCode: 'D',
    streets: ['Jl. Ir. H. Juanda (Dago)', 'Jl. Braga', 'Jl. LLRE Martadinata', 'Jl. Setiabudi', 'Jl. Buah Batu'],
  },
  {
    id: 'bogor',
    city: 'Bogor',
    prov: 'Jawa Barat',
    zip: '16128',
    nikPrefix: '3271',
    plateCode: 'F',
    streets: ['Jl. Pajajaran', 'Jl. Suryakencana', 'Jl. Ahmad Yani', 'Jl. Sholeh Iskandar'],
  },
  {
    id: 'bekasi',
    city: 'Bekasi',
    prov: 'Jawa Barat',
    zip: '17141',
    nikPrefix: '3275',
    plateCode: 'B',
    streets: ['Jl. Ahmad Yani', 'Jl. Kalimalang', 'Jl. Cut Meutia', 'Jl. Boulevard Barat'],
  },
  {
    id: 'tangerang',
    city: 'Tangerang',
    prov: 'Banten',
    zip: '15111',
    nikPrefix: '3671',
    plateCode: 'B',
    streets: ['Jl. Jenderal Sudirman', 'Jl. Kisamaun', 'Jl. BSD Raya Utama', 'Jl. Alam Sutera Boulevard'],
  },
  {
    id: 'surabaya',
    city: 'Surabaya',
    prov: 'Jawa Timur',
    zip: '60271',
    nikPrefix: '3578',
    plateCode: 'L',
    streets: ['Jl. Tunjungan', 'Jl. Raya Darmo', 'Jl. Basuki Rahmat', 'Jl. Pemuda', 'Jl. HR Muhammad'],
  },
  {
    id: 'malang',
    city: 'Malang',
    prov: 'Jawa Timur',
    zip: '65111',
    nikPrefix: '3573',
    plateCode: 'N',
    streets: ['Jl. Besar Ijen', 'Jl. Soekarno Hatta', 'Jl. Kawi', 'Jl. Veteran'],
  },
  {
    id: 'yogyakarta',
    city: 'Yogyakarta',
    prov: 'DI Yogyakarta',
    zip: '55281',
    nikPrefix: '3471',
    plateCode: 'AB',
    streets: ['Jl. Malioboro', 'Jl. Kaliurang', 'Jl. Affandi (Gejayan)', 'Jl. Laksda Adisucipto', 'Jl. Prawirotaman'],
  },
  {
    id: 'semarang',
    city: 'Semarang',
    prov: 'Jawa Tengah',
    zip: '50241',
    nikPrefix: '3374',
    plateCode: 'H',
    streets: ['Jl. Pandanaran', 'Jl. Pemuda', 'Jl. Pahlawan', 'Jl. Setiabudi'],
  },
  {
    id: 'solo',
    city: 'Surakarta (Solo)',
    prov: 'Jawa Tengah',
    zip: '57131',
    nikPrefix: '3372',
    plateCode: 'AD',
    streets: ['Jl. Slamet Riyadi', 'Jl. Adi Sucipto', 'Jl. Urip Sumoharjo', 'Jl. Dr. Moewardi'],
  },
  {
    id: 'medan',
    city: 'Medan',
    prov: 'Sumatera Utara',
    zip: '20112',
    nikPrefix: '1271',
    plateCode: 'BK',
    streets: ['Jl. Sisingamangaraja', 'Jl. Gatot Subroto', 'Jl. Iskandar Muda', 'Jl. Setiabudi'],
  },
  {
    id: 'palembang',
    city: 'Palembang',
    prov: 'Sumatera Selatan',
    zip: '30135',
    nikPrefix: '1671',
    plateCode: 'BG',
    streets: ['Jl. Jenderal Sudirman', 'Jl. Kapten A. Rivai', 'Jl. Demang Lebar Daun'],
  },
  {
    id: 'makassar',
    city: 'Makassar',
    prov: 'Sulawesi Selatan',
    zip: '90111',
    nikPrefix: '7371',
    plateCode: 'DD',
    streets: ['Jl. Ahmad Yani', 'Jl. AP Pettarani', 'Jl. Penghibur', 'Jl. Perintis Kemerdekaan'],
  },
  {
    id: 'denpasar',
    city: 'Denpasar',
    prov: 'Bali',
    zip: '80113',
    nikPrefix: '5171',
    plateCode: 'DK',
    streets: ['Jl. Teuku Umar', 'Jl. Gatot Subroto', 'Jl. Hayam Wuruk', 'Jl. Sunset Road'],
  },
  {
    id: 'balikpapan',
    city: 'Balikpapan',
    prov: 'Kalimantan Timur',
    zip: '76114',
    nikPrefix: '6471',
    plateCode: 'KT',
    streets: ['Jl. Jenderal Sudirman', 'Jl. MT Haryono', 'Jl. Soekarno Hatta'],
  },
];

const ID_COMPANIES = [
  'PT Nusantara Karya', 'CV Berkah Mandiri', 'Studio Senja Digital', 'PT Sinar Harapan',
  'Kopi Loka Indonesia', 'CV Mitra Jaya', 'PT Cakra Teknologi', 'Kios Bahan Pangan',
];
const ID_PHONE_PREFIXES = ['0812', '0813', '0821', '0852', '0857', '0878', '0896'];

interface DummyPersonRow {
  nama: string;
  gender: 'Laki-laki' | 'Perempuan';
  hp: string;
  email: string;
  domisili: string;
  alamat: string;
  usaha: string;
  nikSimulasi: string;
}

interface DummyBizTestBundle {
  invoice: string;
  resiJne: string;
  resiJnt: string;
  resiSicepat: string;
  vaBca: string;
  vaMandiri: string;
  npwpSimulasi: string;
  platNomor: string;
  orderRingkas: string;
}

function generateDummyPeople(
  count: number,
  genderFilter: DummyGenderFilter = 'mix',
  cityFilter = 'semua'
): DummyPersonRow[] {
  const rows: DummyPersonRow[] = [];
  const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];
  const pad2 = (n: number) => String(n).padStart(2, '0');

  const cityPool =
    cityFilter === 'semua'
      ? ID_CITIES
      : ID_CITIES.filter((c) => c.id === cityFilter);
  const safeCityPool = cityPool.length > 0 ? cityPool : ID_CITIES;

  for (let i = 0; i < count; i++) {
    const isFemale =
      genderFilter === 'cewek'
        ? true
        : genderFilter === 'cowok'
          ? false
          : i % 2 === 1
            ? Math.random() > 0.25
            : Math.random() > 0.75;

    const first = isFemale ? pick(ID_FEMALE_FIRST_NAMES) : pick(ID_MALE_FIRST_NAMES);
    const last = isFemale ? pick(ID_FEMALE_LAST_NAMES) : pick(ID_MALE_LAST_NAMES);
    const nama = `${first} ${last}`;
    const gender: 'Laki-laki' | 'Perempuan' = isFemale ? 'Perempuan' : 'Laki-laki';

    const prefix = pick(ID_PHONE_PREFIXES);
    const mid = Math.floor(1000 + Math.random() * 9000);
    const tail = Math.floor(1000 + Math.random() * 9000);
    const hp = `${prefix}-${mid}-${tail}`;
    const numSuffix = Math.floor(10 + Math.random() * 89);
    const email = `${first.toLowerCase()}.${last.toLowerCase()}${numSuffix}@contoh.id`;

    const loc = pick(safeCityPool);
    const street = pick(loc.streets);
    const houseNo = Math.floor(1 + Math.random() * 140);
    const domisili = `${loc.city}, ${loc.prov}`;
    const alamat = `${street} No. ${houseNo}, ${loc.city}, ${loc.prov} ${loc.zip}`;
    const usaha = pick(ID_COMPANIES);

    const birthDay = Math.floor(1 + Math.random() * 28);
    // Konvensi NIK Indonesia: tanggal lahir perempuan ditambah 40
    const dd = pad2(isFemale ? birthDay + 40 : birthDay);
    const mm = pad2(Math.floor(1 + Math.random() * 12));
    const yy = pad2(Math.floor(82 + Math.random() * 22) % 100);
    const seq = String(Math.floor(1 + Math.random() * 9999)).padStart(4, '0');
    const nikSimulasi = `${loc.nikPrefix}01${dd}${mm}${yy}${seq}`;

    rows.push({ nama, gender, hp, email, domisili, alamat, usaha, nikSimulasi });
  }
  return rows;
}

function generateDummyBizBundle(cityFilter = 'semua'): DummyBizTestBundle {
  const randDigits = (len: number) =>
    Array.from({ length: len }, () => Math.floor(Math.random() * 10)).join('');
  const randLetters = (len: number) => {
    const chars = 'ABCDEFGHJKLMNPRSTUVWXYZ';
    return Array.from({ length: len }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
  };
  const loc =
    cityFilter === 'semua'
      ? ID_CITIES[Math.floor(Math.random() * ID_CITIES.length)]
      : ID_CITIES.find((c) => c.id === cityFilter) || ID_CITIES[0];

  const now = new Date();
  const yyyymmdd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate()
  ).padStart(2, '0')}`;

  const sampleProducts = [
    { name: 'Paket Kopi Susu Literan + Croissant', price: 98000 },
    { name: 'Kemeja Linen Oversize (L)', price: 169000 },
    { name: 'Skincare Barrier Serum 30ml', price: 125000 },
    { name: 'Tas Ransel Laptop 15 Inch', price: 245000 },
  ];
  const prod = sampleProducts[Math.floor(Math.random() * sampleProducts.length)];
  const methods = ['QRIS Instan', 'BCA Virtual Account', 'Transfer Bank Mandiri', 'COD Kurir'];
  const method = methods[Math.floor(Math.random() * methods.length)];

  return {
    invoice: `INV/${yyyymmdd}/MPL/${randDigits(6)}`,
    resiJne: `JNE01${randDigits(10)}`,
    resiJnt: `JP${randDigits(10)}`,
    resiSicepat: `004${randDigits(9)}`,
    vaBca: `39010812${randDigits(8)}`,
    vaMandiri: `88908${randDigits(11)}`,
    npwpSimulasi: `${loc.nikPrefix.slice(0, 2)}.${randDigits(3)}.${randDigits(3)}.${randDigits(1)}-${randDigits(3)}.000`,
    platNomor: `${loc.plateCode} ${Math.floor(1000 + Math.random() * 8999)} ${randLetters(3)} (${loc.city})`,
    orderRingkas: `${prod.name} · ${formatRupiah(prod.price)} · ${method} · Tujuan ${loc.city}`,
  };
}

export const SellerAdminGenTool: React.FC<SellerAdminGenToolProps> = ({
  onRegisterPrimaryAction,
}) => {
  const [subTab, setSubTab] = useState<SellerSubTab>('pricelist');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // --- Sub-tab 1: Pricelist & Katalog ---
  const [storeName, setStoreName] = useState('Kedai Kopi & Roti Senja');
  const [storeTagline, setStoreTagline] = useState('Open Order Setiap Hari · Kirim Instan & Sameday');
  const [storeContact, setStoreContact] = useState('Order via WA: 0812-3456-7890 · IG @kopisenja.id');
  const [pricelistRatio, setPricelistRatio] = useState<PricelistRatio>('1:1');
  const [pricelistTheme, setPricelistTheme] = useState<PricelistThemeId>('warm');
  const [items, setItems] = useState<PricelistItem[]>([
    { id: 'pl-1', name: 'Es Kopi Susu Gula Aren', price: 22000, note: '250ml / 1 Liter Rp 78rb', badge: 'Best Seller' },
    { id: 'pl-2', name: 'Matcha Latte Ceremonial', price: 28000, note: 'Pakai susu oat +Rp 6rb', badge: '' },
    { id: 'pl-3', name: 'Roti Sourdough Cokelat', price: 25000, note: 'Fresh baked setiap pagi', badge: 'Baru' },
    { id: 'pl-4', name: 'Paket Sarapan (Kopi + Roti)', price: 42000, note: 'Hemat Rp 5.000', badge: 'Promo' },
  ]);
  const pricelistCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // --- Sub-tab 2: Barcode ---
  const [barcodeType, setBarcodeType] = useState<'code128' | 'ean13'>('code128');
  const [barcodeValue, setBarcodeValue] = useState('BRG-2026-042');
  const [barcodeTitle, setBarcodeTitle] = useState('Kopi Arabika Gayo 250g');
  const [barcodePrice, setBarcodePrice] = useState('Rp 65.000');
  const barcodeCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // --- Sub-tab 3: Link UTM + QR ---
  const [utmBaseUrl, setUtmBaseUrl] = useState('https://tokoku.id/katalog-promo');
  const [utmSource, setUtmSource] = useState('instagram');
  const [utmMedium, setUtmMedium] = useState('story');
  const [utmCampaign, setUtmCampaign] = useState('promo_gajian');
  const [utmContent, setUtmContent] = useState('tombol_swipe');
  const [utmTerm, setUtmTerm] = useState('');
  const [utmAutoSlug, setUtmAutoSlug] = useState(true);
  const utmQrCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // --- Sub-tab 4: Dummy Data Indonesia ---
  const [dummyCount, setDummyCount] = useState(5);
  const [dummyGender, setDummyGender] = useState<DummyGenderFilter>('mix');
  const [dummyCity, setDummyCity] = useState<string>('semua');
  const [dummyRows, setDummyRows] = useState<DummyPersonRow[]>(() =>
    generateDummyPeople(5, 'mix', 'semua')
  );
  const [dummyFormat, setDummyFormat] = useState<'text' | 'json' | 'csv'>('text');
  const [dummyBizBundle, setDummyBizBundle] = useState<DummyBizTestBundle>(() =>
    generateDummyBizBundle('semua')
  );

  const copyToClipboard = async (val: string, key: string) => {
    if (!val) return;
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = val;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  // --- Pricelist Outputs ---
  const pricelistWaText = useMemo(() => {
    const lines: string[] = [];
    lines.push(`*${storeName.trim() || 'Daftar Harga'}*`);
    if (storeTagline.trim()) lines.push(`_${storeTagline.trim()}_`);
    lines.push('──────────────────');
    items.forEach((it, idx) => {
      if (!it.name.trim()) return;
      const badgeStr = it.badge.trim() ? ` [${it.badge.trim()}]` : '';
      lines.push(`${idx + 1}. *${it.name.trim()}*${badgeStr} — *${formatRupiah(it.price)}*`);
      if (it.note.trim()) lines.push(`   _${it.note.trim()}_`);
    });
    if (storeContact.trim()) {
      lines.push('──────────────────');
      lines.push(storeContact.trim());
    }
    return lines.join('\n');
  }, [storeName, storeTagline, storeContact, items]);

  const drawPricelistCard = (canvas: HTMLCanvasElement, w: number, h: number) => {
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const theme = PRICELIST_THEMES[pricelistTheme];
    const scale = w / 1080;

    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, w, h);

    // Outer Card Container
    const pad = 56 * scale;
    const cardW = w - pad * 2;
    const cardH = h - pad * 2;
    ctx.fillStyle = theme.cardBg;
    ctx.beginPath();
    ctx.roundRect(pad, pad, cardW, cardH, 28 * scale);
    ctx.fill();
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2 * scale;
    ctx.stroke();

    // Accent Top Bar inside card
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.roundRect(pad, pad, cardW, 14 * scale, [28 * scale, 28 * scale, 0, 0]);
    ctx.fill();

    const innerX = pad + 56 * scale;
    const innerW = cardW - 112 * scale;
    let y = pad + 88 * scale;

    ctx.fillStyle = theme.accent;
    ctx.font = `700 ${Math.round(22 * scale)}px "DM Sans", sans-serif`;
    ctx.textAlign = 'left';
    ctx.fillText('DAFTAR HARGA RESMI', innerX, y);

    y += 48 * scale;
    ctx.fillStyle = theme.title;
    ctx.font = `800 ${Math.round(44 * scale)}px "Plus Jakarta Sans", sans-serif`;
    ctx.fillText((storeName.trim() || 'Nama Usaha').slice(0, 32), innerX, y);

    if (storeTagline.trim()) {
      y += 34 * scale;
      ctx.fillStyle = theme.muted;
      ctx.font = `500 ${Math.round(22 * scale)}px "DM Sans", sans-serif`;
      ctx.fillText(storeTagline.trim().slice(0, 56), innerX, y);
    }

    y += 32 * scale;
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 2 * scale;
    ctx.beginPath();
    ctx.moveTo(innerX, y);
    ctx.lineTo(innerX + innerW, y);
    ctx.stroke();

    y += 42 * scale;
    const validItems = items.filter((it) => it.name.trim());
    const maxItems = pricelistRatio === '9:16' ? 11 : 7;
    const shown = validItems.slice(0, maxItems);
    const availableHeight = pad + cardH - 130 * scale - y;
    const rowSpacing = Math.min(118 * scale, Math.max(76 * scale, availableHeight / Math.max(1, shown.length)));

    shown.forEach((it) => {
      ctx.fillStyle = theme.text;
      ctx.font = `700 ${Math.round(27 * scale)}px "Plus Jakarta Sans", sans-serif`;
      const nameTxt = it.name.trim().slice(0, 32);
      ctx.fillText(nameTxt, innerX, y);

      if (it.badge.trim()) {
        const nameW = ctx.measureText(nameTxt).width;
        const bx = innerX + nameW + 14 * scale;
        ctx.fillStyle = theme.accent;
        ctx.font = `700 ${Math.round(16 * scale)}px "DM Sans", sans-serif`;
        ctx.fillText(`• ${it.badge.trim().toUpperCase()}`, bx, y - 2 * scale);
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = theme.accent;
      ctx.font = `700 ${Math.round(27 * scale)}px "JetBrains Mono", monospace`;
      ctx.fillText(formatRupiah(it.price), innerX + innerW, y);
      ctx.textAlign = 'left';

      if (it.note.trim()) {
        ctx.fillStyle = theme.muted;
        ctx.font = `400 ${Math.round(20 * scale)}px "DM Sans", sans-serif`;
        ctx.fillText(it.note.trim().slice(0, 54), innerX, y + 30 * scale);
      }

      y += rowSpacing;
    });

    // Footer Contact
    const footerY = pad + cardH - 64 * scale;
    ctx.strokeStyle = theme.border;
    ctx.lineWidth = 1.5 * scale;
    ctx.beginPath();
    ctx.moveTo(innerX, footerY - 38 * scale);
    ctx.lineTo(innerX + innerW, footerY - 38 * scale);
    ctx.stroke();

    ctx.fillStyle = theme.muted;
    ctx.font = `600 ${Math.round(21 * scale)}px "DM Sans", sans-serif`;
    ctx.fillText((storeContact.trim() || 'Hubungi admin untuk pemesanan').slice(0, 54), innerX, footerY);
  };

  useEffect(() => {
    if (subTab !== 'pricelist') return;
    const canvas = pricelistCanvasRef.current;
    if (!canvas) return;
    const w = 540;
    const h = pricelistRatio === '1:1' ? 540 : 960;
    drawPricelistCard(canvas, w, h);
  }, [subTab, storeName, storeTagline, storeContact, items, pricelistRatio, pricelistTheme]);

  const handleDownloadPricelistPng = () => {
    const canvas = document.createElement('canvas');
    const w = 1080;
    const h = pricelistRatio === '1:1' ? 1080 : 1920;
    drawPricelistCard(canvas, w, h);
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `pricelist-${pricelistRatio === '1:1' ? 'feed' : 'story'}.png`;
    a.click();
  };

  // --- Barcode Encoding & Rendering ---
  const encodedBarcode = useMemo(() => {
    if (barcodeType === 'code128') {
      const res = encodeCode128B(barcodeValue);
      return { ...res, displayCode: barcodeValue.trim() };
    }
    const res = encodeEan13(barcodeValue);
    return { modules: res.modules, error: res.error, displayCode: res.fullCode };
  }, [barcodeType, barcodeValue]);

  useEffect(() => {
    if (subTab !== 'barcode') return;
    const canvas = barcodeCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = 680;
    const h = 320;
    canvas.width = w;
    canvas.height = h;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, w - 8, h - 8);

    if (!encodedBarcode.modules) return;

    const hasHeader = Boolean(barcodeTitle.trim() || barcodePrice.trim());
    ctx.fillStyle = '#0F172A';
    if (barcodeTitle.trim()) {
      ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(barcodeTitle.trim().slice(0, 34), 32, 44);
    }
    if (barcodePrice.trim()) {
      ctx.font = '700 22px "JetBrains Mono", monospace';
      ctx.textAlign = 'right';
      ctx.fillText(barcodePrice.trim().slice(0, 18), w - 32, 44);
      ctx.textAlign = 'left';
    }

    const modCount = encodedBarcode.modules.length;
    const quietZone = 32;
    const barAreaW = w - quietZone * 2;
    const barW = barAreaW / modCount;
    const barTop = hasHeader ? 72 : 42;
    const barH = hasHeader ? 176 : 206;

    ctx.fillStyle = '#000000';
    for (let i = 0; i < modCount; i++) {
      if (encodedBarcode.modules[i] === '1') {
        const x = quietZone + i * barW;
        ctx.fillRect(x, barTop, Math.ceil(barW), barH);
      }
    }

    ctx.fillStyle = '#0F172A';
    ctx.font = '600 22px "JetBrains Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText(encodedBarcode.displayCode, w / 2, barTop + barH + 34);
  }, [subTab, encodedBarcode, barcodeTitle, barcodePrice]);

  const handleDownloadBarcodePng = () => {
    const canvas = barcodeCanvasRef.current;
    if (!canvas || !encodedBarcode.modules) return;
    const url = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `barcode-${barcodeType}-${encodedBarcode.displayCode || 'label'}.png`;
    a.click();
  };

  const handleDownloadBarcodeSvg = () => {
    if (!encodedBarcode.modules) return;
    const mods = encodedBarcode.modules;
    const modW = 3;
    const qz = 24;
    const svgW = mods.length * modW + qz * 2;
    const svgH = 180;
    const rects: string[] = [];
    for (let i = 0; i < mods.length; i++) {
      if (mods[i] === '1') {
        rects.push(`<rect x="${qz + i * modW}" y="40" width="${modW}" height="104" fill="#000"/>`);
      }
    }
    const esc = (s: string) =>
      s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">
  <rect width="100%" height="100%" fill="#FFFFFF"/>
  <text x="${qz}" y="26" font-family="sans-serif" font-size="14" font-weight="bold" fill="#0F172A">${esc(barcodeTitle.trim())}</text>
  <text x="${svgW - qz}" y="26" text-anchor="end" font-family="monospace" font-size="14" font-weight="bold" fill="#0F172A">${esc(barcodePrice.trim())}</text>
  ${rects.join('\n  ')}
  <text x="${svgW / 2}" y="166" text-anchor="middle" font-family="monospace" font-size="15" font-weight="bold" fill="#0F172A">${esc(encodedBarcode.displayCode)}</text>
</svg>`;
    const blob = new Blob([svg], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `barcode-${barcodeType}.svg`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  // --- UTM Link Builder ---
  const cleanSlug = (val: string) =>
    utmAutoSlug ? val.trim().toLowerCase().replace(/\s+/g, '_') : val.trim();

  const builtUtm = useMemo(() => {
    const raw = utmBaseUrl.trim();
    if (!raw) return { url: '', error: null };
    try {
      const normalized = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
      const u = new URL(normalized);
      if (utmSource.trim()) u.searchParams.set('utm_source', cleanSlug(utmSource));
      if (utmMedium.trim()) u.searchParams.set('utm_medium', cleanSlug(utmMedium));
      if (utmCampaign.trim()) u.searchParams.set('utm_campaign', cleanSlug(utmCampaign));
      if (utmContent.trim()) u.searchParams.set('utm_content', cleanSlug(utmContent));
      if (utmTerm.trim()) u.searchParams.set('utm_term', cleanSlug(utmTerm));
      return { url: u.toString(), error: null };
    } catch {
      return { url: '', error: 'Format URL tujuan belum valid.' };
    }
  }, [utmBaseUrl, utmSource, utmMedium, utmCampaign, utmContent, utmTerm, utmAutoSlug]);

  useEffect(() => {
    if (subTab !== 'utm' || !builtUtm.url) return;
    const canvas = utmQrCanvasRef.current;
    if (!canvas) return;
    QRCode.toCanvas(canvas, builtUtm.url, { width: 200, margin: 2 }).catch(() => {});
  }, [subTab, builtUtm.url]);

  const handleDownloadUtmQr = async () => {
    if (!builtUtm.url) return;
    try {
      const dataUrl = await QRCode.toDataURL(builtUtm.url, { width: 640, margin: 2 });
      const a = document.createElement('a');
      a.href = dataUrl;
      a.download = `qr-utm-${cleanSlug(utmCampaign) || 'link'}.png`;
      a.click();
    } catch {
      // Ignore
    }
  };

  // --- Dummy Data Formatted Output ---
  const dummyFormattedText = useMemo(() => {
    if (dummyFormat === 'json') {
      return JSON.stringify(dummyRows, null, 2);
    }
    if (dummyFormat === 'csv') {
      const header = 'Nama,Gender,No_HP,Email,Domisili,Alamat,Perusahaan,NIK_Simulasi';
      const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
      const body = dummyRows.map((r) =>
        [r.nama, r.gender, r.hp, r.email, r.domisili, r.alamat, r.usaha, r.nikSimulasi]
          .map(esc)
          .join(',')
      );
      return [header, ...body].join('\n');
    }
    return dummyRows
      .map(
        (r, i) =>
          `${i + 1}. ${r.nama} (${r.gender})\n   HP: ${r.hp} | Email: ${r.email}\n   Domisili: ${r.domisili}\n   Alamat: ${r.alamat}\n   Usaha: ${r.usaha} | NIK Simulasi: ${r.nikSimulasi}`
      )
      .join('\n\n');
  }, [dummyRows, dummyFormat]);

  useEffect(() => {
    if (subTab === 'pricelist') {
      onRegisterPrimaryAction({
        label: 'Unduh Pricelist PNG',
        onClick: handleDownloadPricelistPng,
      });
    } else if (subTab === 'barcode') {
      onRegisterPrimaryAction({
        label: 'Unduh Barcode PNG',
        onClick: handleDownloadBarcodePng,
      });
    } else if (subTab === 'utm') {
      onRegisterPrimaryAction({
        label: copiedKey === 'utm-url' ? 'Link UTM Tersalin' : 'Salin Link UTM',
        onClick: () => copyToClipboard(builtUtm.url, 'utm-url'),
      });
    } else {
      onRegisterPrimaryAction({
        label: 'Acak Data Contoh Baru',
        onClick: () => {
          setDummyRows(generateDummyPeople(dummyCount, dummyGender, dummyCity));
          setDummyBizBundle(generateDummyBizBundle(dummyCity));
        },
      });
    }
  }, [
    subTab,
    copiedKey,
    builtUtm.url,
    pricelistRatio,
    pricelistTheme,
    storeName,
    storeTagline,
    storeContact,
    items,
    barcodeType,
    encodedBarcode.displayCode,
    dummyCount,
    dummyGender,
    dummyCity,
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
              <ShoppingBag className="h-3.5 w-3.5" />
              Alat Admin Toko, Marketing & Mockup
            </span>
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
              Generator Jualan, Barcode & Data Contoh
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-slate-300">
              Susun pricelist WhatsApp & kartu gambar PNG, cetak barcode Code-128/EAN-13, rakit tautan UTM + QR kampanye, hingga buat data contoh Indonesia untuk tes formulir.
            </p>
          </div>

          <div className="inline-flex flex-wrap rounded-xl bg-slate-900/90 p-1.5 border border-slate-700/80 self-start gap-1">
            {[
              { id: 'pricelist' as SellerSubTab, label: 'Pricelist & Katalog', icon: ListOrdered },
              { id: 'barcode' as SellerSubTab, label: 'Barcode Label', icon: Barcode },
              { id: 'utm' as SellerSubTab, label: 'Link UTM + QR', icon: Link2 },
              { id: 'dummy' as SellerSubTab, label: 'Dummy Data ID', icon: Database },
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

      {/* Sub-tab 1: Pricelist & Katalog */}
      {subTab === 'pricelist' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-6 space-y-5">
            <div className="card-elevated p-5 sm:p-6 space-y-4">
              <h2 className="font-display text-base font-bold text-slate-900">
                Informasi Toko & Daftar Harga
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={storeName}
                  onChange={(e) => setStoreName(e.target.value)}
                  placeholder="Nama Toko / Usaha"
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm font-semibold"
                />
                <input
                  type="text"
                  value={storeTagline}
                  onChange={(e) => setStoreTagline(e.target.value)}
                  placeholder="Tagline / Jam Buka"
                  className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                />
              </div>
              <input
                type="text"
                value={storeContact}
                onChange={(e) => setStoreContact(e.target.value)}
                placeholder="Info Order WA / IG / Lokasi"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
              />

              <div className="space-y-2.5 pt-2 border-t border-slate-100">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700">
                    Daftar Produk ({items.length})
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setItems((prev) => [
                        ...prev,
                        { id: createId('pl'), name: '', price: 0, note: '', badge: '' },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Tambah Produk
                  </button>
                </div>

                <div className="space-y-2.5 max-h-[380px] overflow-y-auto pr-1">
                  {items.map((it) => (
                    <div
                      key={it.id}
                      className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                    >
                      <div className="grid grid-cols-12 gap-2 items-center">
                        <input
                          type="text"
                          value={it.name}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x) => (x.id === it.id ? { ...x, name: e.target.value } : x))
                            )
                          }
                          placeholder="Nama produk / menu"
                          className="col-span-6 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-semibold"
                        />
                        <input
                          type="number"
                          min={0}
                          step={500}
                          value={it.price || ''}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x) =>
                                x.id === it.id ? { ...x, price: Number(e.target.value) || 0 } : x
                              )
                            )
                          }
                          placeholder="Harga Rp"
                          className="col-span-5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-right font-mono text-xs font-bold tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => setItems((prev) => prev.filter((x) => x.id !== it.id))}
                          aria-label="Hapus produk"
                          className="col-span-1 flex justify-center text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="grid grid-cols-12 gap-2">
                        <input
                          type="text"
                          value={it.note}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x) => (x.id === it.id ? { ...x, note: e.target.value } : x))
                            )
                          }
                          placeholder="Catatan / varian ukuran"
                          className="col-span-8 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px]"
                        />
                        <input
                          type="text"
                          value={it.badge}
                          onChange={(e) =>
                            setItems((prev) =>
                              prev.map((x) =>
                                x.id === it.id ? { ...x, badge: e.target.value } : x
                              )
                            )
                          }
                          placeholder="Label (Promo)"
                          className="col-span-4 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px]"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Text Catalog for WA */}
            <div className="card-elevated p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-sm font-bold text-slate-900">
                  Teks Katalog Siap Kirim WhatsApp
                </h3>
                <button
                  type="button"
                  onClick={() => copyToClipboard(pricelistWaText, 'pl-wa')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800"
                >
                  {copiedKey === 'pl-wa' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedKey === 'pl-wa' ? 'Tersalin!' : 'Salin Teks WA'}
                </button>
              </div>
              <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-800 leading-relaxed max-h-52 overflow-y-auto">
                {pricelistWaText}
              </pre>
            </div>
          </div>

          {/* Right: Visual Pricelist Card PNG */}
          <div className="lg:col-span-6 card-elevated p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="font-display text-base font-bold text-slate-900">
                Kartu Gambar Pricelist (PNG)
              </h2>
              <div className="inline-flex rounded-lg bg-slate-100 p-1">
                {(['1:1', '9:16'] as PricelistRatio[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setPricelistRatio(r)}
                    className={`rounded-md px-3 py-1 text-xs font-semibold ${
                      pricelistRatio === r
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {r === '1:1' ? '1:1 Feed' : '9:16 Story'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              {(Object.keys(PRICELIST_THEMES) as PricelistThemeId[]).map((tid) => (
                <button
                  key={tid}
                  type="button"
                  onClick={() => setPricelistTheme(tid)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold ${
                    pricelistTheme === tid
                      ? 'border-blue-600 bg-blue-50 text-blue-900'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {PRICELIST_THEMES[tid].label}
                </button>
              ))}
            </div>

            <div className="studio-dots rounded-2xl border border-slate-200 p-4 flex justify-center">
              <canvas
                ref={pricelistCanvasRef}
                className="max-h-[480px] w-auto rounded-xl shadow-md"
              />
            </div>

            <button
              type="button"
              onClick={handleDownloadPricelistPng}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-xs font-semibold text-white hover:bg-blue-800 shadow-xs"
            >
              <Download className="h-4 w-4" />
              Unduh Gambar Pricelist PNG ({pricelistRatio === '1:1' ? '1080×1080' : '1080×1920'})
            </button>
          </div>
        </div>
      )}

      {/* Sub-tab 2: Generator Barcode */}
      {subTab === 'barcode' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 card-elevated p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Pengaturan Label Barcode
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setBarcodeType('code128');
                  if (/^\d{12,13}$/.test(barcodeValue)) setBarcodeValue('BRG-2026-042');
                }}
                className={`rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                  barcodeType === 'code128'
                    ? 'border-blue-600 bg-blue-50 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                Code-128 (SKU / Stok / Member)
              </button>
              <button
                type="button"
                onClick={() => {
                  setBarcodeType('ean13');
                  if (!/^\d{12,13}$/.test(barcodeValue)) setBarcodeValue('899276113901');
                }}
                className={`rounded-xl border px-3 py-2.5 text-xs font-semibold ${
                  barcodeType === 'ean13'
                    ? 'border-blue-600 bg-blue-50 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                EAN-13 (Produk Retail)
              </button>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                {barcodeType === 'code128'
                  ? 'Kode Barcode / SKU (Huruf & Angka)'
                  : 'Angka EAN-13 (12 atau 13 digit)'}
              </label>
              <input
                type="text"
                value={barcodeValue}
                onChange={(e) => setBarcodeValue(e.target.value)}
                placeholder={barcodeType === 'code128' ? 'BRG-2026-042' : '899276113901'}
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 font-mono text-sm font-bold text-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Nama Barang / Kartu (Opsional)
                </label>
                <input
                  type="text"
                  value={barcodeTitle}
                  onChange={(e) => setBarcodeTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Harga / Keterangan (Opsional)
                </label>
                <input
                  type="text"
                  value={barcodePrice}
                  onChange={(e) => setBarcodePrice(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs font-bold"
                />
              </div>
            </div>

            {encodedBarcode.error && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800">
                {encodedBarcode.error}
              </p>
            )}
          </div>

          <div className="lg:col-span-7 card-elevated p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-slate-900">
                Pratinjau Stiker Barcode Siap Cetak
              </h2>
              <span className="font-mono text-xs text-slate-500">
                {barcodeType === 'code128' ? 'CODE-128B' : `EAN-13 (${encodedBarcode.displayCode})`}
              </span>
            </div>

            <div className="studio-dots rounded-2xl border border-slate-200 p-6 flex justify-center">
              <canvas
                ref={barcodeCanvasRef}
                className="max-w-full h-auto rounded-lg shadow-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                disabled={!encodedBarcode.modules}
                onClick={handleDownloadBarcodePng}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-40"
              >
                <Download className="h-4 w-4" />
                Unduh Label PNG
              </button>
              <button
                type="button"
                disabled={!encodedBarcode.modules}
                onClick={handleDownloadBarcodeSvg}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
              >
                <Download className="h-4 w-4" />
                Unduh Vektor SVG (Cetak Tajam)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Sub-tab 3: Link UTM + QR */}
      {subTab === 'utm' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 card-elevated p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Parameter Kampanye UTM
            </h2>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                URL Halaman Tujuan
              </label>
              <input
                type="text"
                value={utmBaseUrl}
                onChange={(e) => setUtmBaseUrl(e.target.value)}
                placeholder="https://tokoku.id/produk?varian=baru"
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-900"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  utm_source (Sumber Trafik)
                </label>
                <input
                  type="text"
                  value={utmSource}
                  onChange={(e) => setUtmSource(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {['instagram', 'tiktok', 'whatsapp', 'facebook', 'shopee'].map((src) => (
                    <button
                      key={src}
                      type="button"
                      onClick={() => setUtmSource(src)}
                      className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-100"
                    >
                      {src}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  utm_medium (Saluran / Penempatan)
                </label>
                <input
                  type="text"
                  value={utmMedium}
                  onChange={(e) => setUtmMedium(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                />
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {['story', 'bio', 'social', 'broadcast', 'cpc'].map((med) => (
                    <button
                      key={med}
                      type="button"
                      onClick={() => setUtmMedium(med)}
                      className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-100"
                    >
                      {med}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  utm_campaign (Nama Kampanye)
                </label>
                <input
                  type="text"
                  value={utmCampaign}
                  onChange={(e) => setUtmCampaign(e.target.value)}
                  placeholder="promo_gajian_desember"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  utm_content (Opsional, misal variasi tombol)
                </label>
                <input
                  type="text"
                  value={utmContent}
                  onChange={(e) => setUtmContent(e.target.value)}
                  placeholder="banner_atas / link_bio"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  utm_term (Opsional, kata kunci)
                </label>
                <input
                  type="text"
                  value={utmTerm}
                  onChange={(e) => setUtmTerm(e.target.value)}
                  placeholder="diskon_kopi"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold"
                />
              </div>
              <label className="inline-flex items-center gap-2 text-xs text-slate-700 pt-4 cursor-pointer">
                <input
                  type="checkbox"
                  checked={utmAutoSlug}
                  onChange={(e) => setUtmAutoSlug(e.target.checked)}
                  className="rounded border-slate-300 text-blue-600"
                />
                Otomatis rapikan spasi jadi garis bawah (_) & huruf kecil
              </label>
            </div>
          </div>

          <div className="lg:col-span-5 card-elevated p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-slate-900">
              Hasil Link UTM & QR Code
            </h2>
            {builtUtm.error ? (
              <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
                {builtUtm.error}
              </p>
            ) : (
              <>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
                  <p className="font-mono text-xs text-slate-900 break-all select-all">
                    {builtUtm.url}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    disabled={!builtUtm.url}
                    onClick={() => copyToClipboard(builtUtm.url, 'utm-url')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2.5 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    {copiedKey === 'utm-url' ? (
                      <Check className="h-4 w-4" />
                    ) : (
                      <Copy className="h-4 w-4" />
                    )}
                    {copiedKey === 'utm-url' ? 'Tersalin!' : 'Salin Link'}
                  </button>
                  <a
                    href={builtUtm.url || '#'}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <ExternalLink className="h-4 w-4" />
                    Uji Buka Link
                  </a>
                </div>

                <div className="pt-3 border-t border-slate-100 flex flex-col items-center space-y-3">
                  <canvas
                    ref={utmQrCanvasRef}
                    className="rounded-xl border border-slate-200 bg-white p-2"
                  />
                  <button
                    type="button"
                    onClick={handleDownloadUtmQr}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
                  >
                    <QrCode className="h-4 w-4" />
                    Unduh QR Code Kampanye (PNG)
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* Sub-tab 4: Dummy Data Indonesia */}
      {subTab === 'dummy' && (
        <div className="space-y-6">
          {/* Structured Indonesian Dummy Data with Gender & Domisili Customizer */}
          <div className="card-elevated p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Data Profil & Identitas Indonesia (Fiktif)
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Kustomisasi gender nama (cewek, cowok, atau mix) dan domisili kota — kode pos serta prefix NIK simulasi otomatis menyesuaikan.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setDummyRows(generateDummyPeople(dummyCount, dummyGender, dummyCity));
                    setDummyBizBundle(generateDummyBizBundle(dummyCity));
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-blue-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Acak Baru
                </button>
                <button
                  type="button"
                  onClick={() => copyToClipboard(dummyFormattedText, 'dummy-data')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 whitespace-nowrap"
                >
                  {copiedKey === 'dummy-data' ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                  {copiedKey === 'dummy-data' ? 'Tersalin!' : `Salin ${dummyFormat.toUpperCase()}`}
                </button>
              </div>
            </div>

            {/* Filter & Customization Bar */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5">
              <div className="md:col-span-4 space-y-1.5">
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Gender Nama
                </label>
                <div className="grid grid-cols-3 rounded-lg bg-slate-200/70 p-0.5 gap-0.5">
                  {(
                    [
                      { id: 'mix', label: 'Mix' },
                      { id: 'cowok', label: 'Cowok' },
                      { id: 'cewek', label: 'Cewek' },
                    ] as { id: DummyGenderFilter; label: string }[]
                  ).map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => {
                        setDummyGender(g.id);
                        setDummyRows(generateDummyPeople(dummyCount, g.id, dummyCity));
                      }}
                      className={`rounded-md py-1.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                        dummyGender === g.id
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="md:col-span-4 space-y-1.5">
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Domisili / Kota
                </label>
                <select
                  value={dummyCity}
                  onChange={(e) => {
                    const nextCity = e.target.value;
                    setDummyCity(nextCity);
                    setDummyRows(generateDummyPeople(dummyCount, dummyGender, nextCity));
                    setDummyBizBundle(generateDummyBizBundle(nextCity));
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  <option value="semua">Semua Kota (Acak Indonesia)</option>
                  {ID_CITIES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.city} — {c.prov}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2 space-y-1.5">
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Jumlah Data
                </label>
                <select
                  value={dummyCount}
                  onChange={(e) => {
                    const n = Number(e.target.value);
                    setDummyCount(n);
                    setDummyRows(generateDummyPeople(n, dummyGender, dummyCity));
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 focus:border-blue-600 focus:outline-none"
                >
                  <option value={1}>1 Data</option>
                  <option value={5}>5 Data</option>
                  <option value={10}>10 Data</option>
                  <option value={20}>20 Data</option>
                </select>
              </div>

              <div className="md:col-span-2 space-y-1.5">
                <label className="block text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  Format Output
                </label>
                <div className="grid grid-cols-3 rounded-lg bg-slate-200/70 p-0.5 gap-0.5">
                  {(['text', 'json', 'csv'] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      onClick={() => setDummyFormat(fmt)}
                      className={`rounded-md py-1.5 text-[11px] font-semibold uppercase transition-colors whitespace-nowrap ${
                        dummyFormat === fmt ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      {fmt}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <pre className="whitespace-pre-wrap rounded-xl border border-slate-200 bg-slate-50 p-4 font-mono text-xs text-slate-800 max-h-80 overflow-y-auto select-all tabular-nums">
              {dummyFormattedText}
            </pre>
          </div>

          {/* Indonesian Transaction, Resi, VA & Format Data Generator (replaces Paragraf Contoh) */}
          <div className="card-elevated p-5 sm:p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-base font-bold text-slate-900">
                  Format Nomor, Resi, VA & Transaksi Simulasi
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Berguna untuk tes formulir checkout, mockup invoice, nomor resi ekspedisi, NPWP, dan plat nomor sesuai domisili pilihan.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDummyBizBundle(generateDummyBizBundle(dummyCity))}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Acak Format Baru
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {(
                [
                  { id: 'inv', label: 'Nomor Invoice Simulasi', value: dummyBizBundle.invoice },
                  { id: 'jne', label: 'No. Resi JNE (Contoh)', value: dummyBizBundle.resiJne },
                  { id: 'jnt', label: 'No. Resi J&T (Contoh)', value: dummyBizBundle.resiJnt },
                  { id: 'sicepat', label: 'No. Resi SiCepat (Contoh)', value: dummyBizBundle.resiSicepat },
                  { id: 'vabca', label: 'Virtual Account BCA (Contoh)', value: dummyBizBundle.vaBca },
                  { id: 'vamandiri', label: 'Virtual Account Mandiri (Contoh)', value: dummyBizBundle.vaMandiri },
                  { id: 'npwp', label: 'NPWP Simulasi (Fiktif)', value: dummyBizBundle.npwpSimulasi },
                  { id: 'plat', label: 'Plat Nomor Wilayah', value: dummyBizBundle.platNomor },
                  { id: 'order', label: 'Contoh Baris Order', value: dummyBizBundle.orderRingkas },
                ] as const
              ).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-slate-500">{item.label}</p>
                    <p className="mt-0.5 truncate font-mono text-xs font-semibold text-slate-900 tabular-nums">
                      {item.value}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => copyToClipboard(item.value, `biz-${item.id}`)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 shrink-0 whitespace-nowrap"
                  >
                    {copiedKey === `biz-${item.id}` ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-600" />
                        <span>Tersalin</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" />
                        <span>Salin</span>
                      </>
                    )}
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
