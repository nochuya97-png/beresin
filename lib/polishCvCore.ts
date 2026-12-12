import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';

const MAX_PDF_BYTES = 8 * 1024 * 1024; // 8 MB

export interface PolishCvInput {
  pdfBase64?: unknown;
  extractedText?: unknown;
  currentCv?: unknown;
  targetRole?: unknown;
  polishMode?: unknown;
  outputLanguage?: unknown;
}

export class PolishHttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function safeStr(value: unknown, maxLen = 500): string {
  if (typeof value !== 'string') return '';
  return value.trim().slice(0, maxLen);
}

function createServerId(prefix: string, index: number): string {
  return `${prefix}_${Date.now().toString(36)}_${index}`;
}

function decodeBase64HeaderAndSize(base64: string): { byteLength: number; headerAscii: string } {
  const clean = base64.replace(/\s+/g, '');
  const padding = clean.endsWith('==') ? 2 : clean.endsWith('=') ? 1 : 0;
  const byteLength = Math.floor((clean.length * 3) / 4) - padding;
  const firstChars = clean.slice(0, 12);
  const binary = atob(firstChars);
  const headerAscii = binary.slice(0, 5);
  return { byteLength, headerAscii };
}

function parseJsonSafely(rawText: string): unknown {
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned);
  } catch {
    const firstBrace = cleaned.indexOf('{');
    const lastBrace = cleaned.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(cleaned.slice(firstBrace, lastBrace + 1));
    }
    throw new PolishHttpError(502, 'Hasil AI tidak dalam format yang diharapkan. Silakan coba lagi.');
  }
}

const CV_POLISH_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    cv: {
      type: Type.OBJECT,
      properties: {
        fullName: { type: Type.STRING },
        headline: { type: Type.STRING },
        email: { type: Type.STRING },
        phone: { type: Type.STRING },
        location: { type: Type.STRING },
        portfolioUrl: { type: Type.STRING },
        summary: { type: Type.STRING },
        experiences: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              role: { type: Type.STRING },
              company: { type: Type.STRING },
              location: { type: Type.STRING },
              period: { type: Type.STRING },
              highlights: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: ['role', 'company', 'period', 'highlights'],
          },
        },
        educations: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              institution: { type: Type.STRING },
              degree: { type: Type.STRING },
              period: { type: Type.STRING },
              gpaOrNotes: { type: Type.STRING },
            },
            required: ['institution', 'degree', 'period'],
          },
        },
        skills: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              category: { type: Type.STRING },
              items: { type: Type.STRING },
            },
            required: ['category', 'items'],
          },
        },
        projects: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              name: { type: Type.STRING },
              roleOrTech: { type: Type.STRING },
              year: { type: Type.STRING },
              summary: { type: Type.STRING },
            },
            required: ['name', 'summary'],
          },
        },
      },
      required: [
        'fullName',
        'headline',
        'email',
        'phone',
        'location',
        'summary',
        'experiences',
        'educations',
        'skills',
      ],
    },
    improvements: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '3 to 5 concrete improvements made to structure, wording, and ATS readability.',
    },
    suggestions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: '2 to 4 actionable suggestions for the user to verify or strengthen further.',
    },
  },
  required: ['cv', 'improvements', 'suggestions'],
};

export async function polishCvWithGemini(body: PolishCvInput, apiKey?: string) {
  if (!apiKey) {
    throw new PolishHttpError(
      503,
      'Kunci Gemini API belum aktif di server. Tambahkan GEMINI_API_KEY di Environment Variables hosting (Netlify/Cloudflare).'
    );
  }

  const polishMode = body.polishMode === 'tidy' ? 'tidy' : 'enhance';
  const outputLanguage = body.outputLanguage === 'en' ? 'en' : 'id';
  const targetRole = safeStr(body.targetRole, 120);

  const extractedText =
    typeof body.extractedText === 'string' ? body.extractedText.trim().slice(0, 30000) : '';
  const hasExtractedText = extractedText.length >= 80;
  const hasPdf = typeof body.pdfBase64 === 'string' && body.pdfBase64.length > 0;
  const hasCurrentCv = Boolean(body.currentCv && typeof body.currentCv === 'object');

  if (!hasExtractedText && !hasPdf && !hasCurrentCv) {
    throw new PolishHttpError(400, 'Unggah file PDF CV atau kirim data CV terlebih dahulu.');
  }

  let cleanBase64 = '';
  if (!hasExtractedText && hasPdf) {
    const rawB64 = (body.pdfBase64 as string).replace(/^data:application\/pdf;base64,/, '').trim();
    const { byteLength, headerAscii } = decodeBase64HeaderAndSize(rawB64);
    if (byteLength <= 0 || byteLength > MAX_PDF_BYTES) {
      throw new PolishHttpError(400, 'Ukuran file PDF maksimal 8 MB.');
    }
    if (headerAscii !== '%PDF-') {
      throw new PolishHttpError(400, 'File yang diunggah bukan dokumen PDF yang valid.');
    }
    cleanBase64 = rawB64;
  }

  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  const langInstruction =
    outputLanguage === 'en'
      ? 'Write all output fields of the CV in crisp, natural professional English. Keep improvements and suggestions in clear Indonesian.'
      : 'Tulis seluruh isi CV dalam Bahasa Indonesia profesional yang lugas dan natural (istilah teknis/industri yang umum tetap boleh memakai bahasa Inggris seperti Product Designer, Design Systems, SQL). Tulis daftar improvements dan suggestions dalam Bahasa Indonesia.';

  const modeInstruction =
    polishMode === 'tidy'
      ? 'Mode: RAPIKAN STRUKTUR & EJAAN. Ekstrak seluruh isi CV dengan akurat, perbaiki typo, konsistenkan format tanggal & bullet, kelompokkan keahlian secara rapi untuk ATS, dan jaga makna asli kalimat pengguna tanpa mengubah gaya secara berlebihan.'
      : 'Mode: PERBAGUS & PERKUAT DAMPAK ATS. Ekstrak seluruh fakta CV dengan akurat, ubah poin pengalaman pasif menjadi kalimat aktif berorientasi hasil (Action Verb + Konteks + Dampak), pertajam ringkasan profesional menjadi 2-3 kalimat padat, rapikan pengelompokan keahlian agar mudah dipindai mesin ATS, dan sesuaikan penekanan kata kunci dengan target peran bila disebutkan.';

  const roleInstruction = targetRole
    ? `Target posisi yang dituju kandidat: "${targetRole}". Tonjolkan pengalaman dan keahlian yang paling relevan untuk posisi tersebut tanpa mengarang pengalaman baru.`
    : 'Tidak ada target posisi khusus; rapikan sesuai bidang karier yang tampak pada CV.';

  const systemInstruction = [
    'Kamu adalah editor CV ATS profesional.',
    'Aturan ketat:',
    '1. DILARANG KERAS mengarang perusahaan, gelar, tanggal, angka statistik, atau pengalaman palsu yang tidak ada di sumber CV.',
    '2. Jika ada angka/metrik di CV asli, pertahankan dengan akurat. Jika pengalaman belum punya metrik, perbagus kalimatnya tetap jujur lalu beri saran di field "suggestions" agar kandidat menambahkan angka nyatanya sendiri.',
    '3. Susun semua konten agar ramah mesin ATS (1 kolom bersih, bullet jelas tanpa simbol aneh, kategori keahlian rapi).',
    modeInstruction,
    roleInstruction,
    langInstruction,
  ].join('\n');

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];

  if (hasExtractedText) {
    parts.push({
      text: `Berikut teks hasil ekstraksi dari file CV PDF kandidat. Rapikan ke struktur JSON ATS yang bersih tanpa mengarang fakta baru, dan berikan daftar perbaikan serta saran lanjutan:\n\n${extractedText}`,
    });
  } else if (cleanBase64) {
    parts.push({
      inlineData: {
        mimeType: 'application/pdf',
        data: cleanBase64,
      },
    });
    parts.push({
      text: 'Baca seluruh isi CV PDF terlampir (termasuk jika berupa scan gambar), rapikan ke struktur JSON ATS yang bersih, dan berikan daftar perbaikan yang dilakukan serta saran lanjutan.',
    });
  } else {
    const serialized = JSON.stringify(body.currentCv).slice(0, 24000);
    parts.push({
      text: `Berikut data CV saat ini dalam JSON. Rapikan dan perbagus isinya sesuai instruksi sistem tanpa mengarang fakta baru:\n${serialized}`,
    });
  }

  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  const isTransientUnavailable = (e: unknown): boolean => {
    const eo = e as { status?: number; message?: string } | null;
    const st = typeof eo?.status === 'number' ? eo.status : 0;
    const m = e instanceof Error ? e.message : String(e);
    return (
      st === 503 ||
      st === 500 ||
      m.includes('503') ||
      m.includes('UNAVAILABLE') ||
      m.includes('high demand') ||
      m.includes('overloaded')
    );
  };

  const attemptGenerate = async (model: string, useLowThinking: boolean) => {
    return ai.models.generateContent({
      model,
      contents: { parts },
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: CV_POLISH_SCHEMA,
        ...(useLowThinking ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
      },
    });
  };

  let response;
  const attempts: Array<{ model: string; useLowThinking: boolean; delayMs: number }> = [
    { model: 'gemini-4-hydrogen', useLowThinking: true, delayMs: 0 },
    { model: 'gemini-4-hydrogen', useLowThinking: true, delayMs: 900 },
    { model: 'gemini-3.1-flash-lite', useLowThinking: false, delayMs: 400 },
    { model: 'gemini-3.1-flash-lite', useLowThinking: false, delayMs: 1200 },
  ];

  let lastErr: unknown = null;
  for (const attempt of attempts) {
    try {
      if (attempt.delayMs > 0) {
        await sleep(attempt.delayMs);
      }
      response = await attemptGenerate(attempt.model, attempt.useLowThinking);
      break;
    } catch (err) {
      lastErr = err;
      if (!isTransientUnavailable(err)) {
        throw err;
      }
    }
  }

  if (!response) {
    throw lastErr || new Error('503 UNAVAILABLE');
  }

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new PolishHttpError(502, 'Model tidak mengembalikan hasil. Silakan coba lagi.');
  }

  const parsed = parseJsonSafely(rawText) as {
    cv?: {
      fullName?: string;
      headline?: string;
      email?: string;
      phone?: string;
      location?: string;
      portfolioUrl?: string;
      summary?: string;
      experiences?: Array<{
        role?: string;
        company?: string;
        location?: string;
        period?: string;
        highlights?: string[];
      }>;
      educations?: Array<{
        institution?: string;
        degree?: string;
        period?: string;
        gpaOrNotes?: string;
      }>;
      skills?: Array<{
        category?: string;
        items?: string;
      }>;
      projects?: Array<{
        name?: string;
        roleOrTech?: string;
        year?: string;
        summary?: string;
      }>;
    };
    improvements?: string[];
    suggestions?: string[];
  };

  const rawCv = parsed.cv || {};
  const normalizedCv = {
    fullName: safeStr(rawCv.fullName, 140),
    headline: safeStr(rawCv.headline, 180),
    email: safeStr(rawCv.email, 140),
    phone: safeStr(rawCv.phone, 60),
    location: safeStr(rawCv.location, 120),
    portfolioUrl: safeStr(rawCv.portfolioUrl, 240),
    summary: safeStr(rawCv.summary, 1000),
    experiences: (Array.isArray(rawCv.experiences) ? rawCv.experiences : [])
      .slice(0, 12)
      .map((exp, idx) => ({
        id: createServerId('exp', idx),
        role: safeStr(exp.role, 140),
        company: safeStr(exp.company, 140),
        location: safeStr(exp.location, 100),
        period: safeStr(exp.period, 80),
        highlights: (Array.isArray(exp.highlights) ? exp.highlights : [])
          .map((h) => safeStr(h, 400).replace(/^[•\-*]\s*/, ''))
          .filter(Boolean)
          .slice(0, 10)
          .join('\n'),
      })),
    educations: (Array.isArray(rawCv.educations) ? rawCv.educations : [])
      .slice(0, 6)
      .map((edu, idx) => ({
        id: createServerId('edu', idx),
        institution: safeStr(edu.institution, 160),
        degree: safeStr(edu.degree, 160),
        period: safeStr(edu.period, 80),
        gpaOrNotes: safeStr(edu.gpaOrNotes, 180),
      })),
    skills: (Array.isArray(rawCv.skills) ? rawCv.skills : [])
      .slice(0, 10)
      .map((sk, idx) => ({
        id: createServerId('sk', idx),
        category: safeStr(sk.category, 80),
        items: safeStr(sk.items, 400),
      }))
      .filter((sk) => sk.items.length > 0),
    projects: (Array.isArray(rawCv.projects) ? rawCv.projects : [])
      .slice(0, 8)
      .map((prj, idx) => ({
        id: createServerId('prj', idx),
        name: safeStr(prj.name, 160),
        roleOrTech: safeStr(prj.roleOrTech, 140),
        year: safeStr(prj.year, 40),
        summary: safeStr(prj.summary, 400),
      }))
      .filter((prj) => prj.name.length > 0),
    language: outputLanguage,
  };

  const improvements = (Array.isArray(parsed.improvements) ? parsed.improvements : [])
    .map((s) => safeStr(s, 260))
    .filter(Boolean)
    .slice(0, 6);

  const suggestions = (Array.isArray(parsed.suggestions) ? parsed.suggestions : [])
    .map((s) => safeStr(s, 260))
    .filter(Boolean)
    .slice(0, 5);

  return {
    cv: normalizedCv,
    improvements,
    suggestions,
  };
}

export function mapPolishErrorToHttp(err: unknown): { status: number; error: string } {
  if (err instanceof PolishHttpError) {
    return { status: err.status, error: err.message };
  }
  const errObj = err as { status?: number; message?: string } | null;
  const status = typeof errObj?.status === 'number' ? errObj.status : 0;
  const msg = err instanceof Error ? err.message : String(err);

  if (
    status === 503 ||
    msg.includes('503') ||
    msg.includes('UNAVAILABLE') ||
    msg.includes('high demand')
  ) {
    return {
      status: 503,
      error:
        'Server AI sedang mengalami lonjakan trafik sementara. Tunggu beberapa detik lalu klik ulang tombol Rapikan & Perbagus PDF.',
    };
  }
  if (status === 429 || msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')) {
    return {
      status: 429,
      error: 'Batas permintaan API sementara tercapai. Tunggu sebentar lalu coba lagi.',
    };
  }
  if (
    status === 403 ||
    msg.includes('403') ||
    msg.includes('PERMISSION_DENIED') ||
    msg.includes('API_KEY_INVALID')
  ) {
    return {
      status: 403,
      error: 'Akses Gemini API ditolak. Periksa pengaturan GEMINI_API_KEY di panel hosting.',
    };
  }
  if (status === 404 || msg.includes('NOT_FOUND')) {
    return {
      status: 502,
      error: 'Model AI sementara tidak ditemukan. Silakan coba lagi sebentar.',
    };
  }
  return {
    status: 500,
    error:
      'Gagal menganalisis dan merapikan CV PDF. Pastikan file PDF tidak terenkripsi dan coba lagi.',
  };
}
