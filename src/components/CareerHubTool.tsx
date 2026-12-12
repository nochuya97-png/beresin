import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award,
  Briefcase,
  Check,
  CheckCircle2,
  CircleAlert,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FileUp,
  Loader2,
  Mail,
  Pencil,
  Plus,
  Printer,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingUp,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import {
  ApplicationStatus,
  CareerSubTab,
  CvData,
  CvDensity,
  CvFontStyle,
  CvLanguage,
  JobApplication,
} from '../types';
import {
  createId,
  formatBytes,
  formatDateId,
  loadStorage,
  saveStorage,
  todayIsoDate,
} from '../utils/format';
import { extractPdfText } from '../utils/pdfCompress';

const STORAGE_CV_KEY = 'beresin_cv_data_v1';
const STORAGE_JOBS_KEY = 'beresin_job_tracker_v1';

const APPLICATION_STATUSES: ApplicationStatus[] = [
  'Disimpan',
  'Dilamar',
  'Psikotes',
  'Wawancara',
  'Offering',
  'Ditolak',
];

function createSampleCv(): CvData {
  return {
    fullName: 'Nadia Kusuma Putri',
    headline: 'Product Designer · UI/UX & Design Systems',
    email: 'nadia.kusuma@email.com',
    phone: '+62 812-8890-4421',
    location: 'Jakarta Selatan, Indonesia',
    portfolioUrl: 'linkedin.com/in/nadiakusuma · nadiakusuma.id',
    summary:
      'Product Designer dengan pengalaman 4+ tahun merancang aplikasi web dan mobile untuk sektor fintech serta SaaS B2B. Fokus pada riset pengguna, sistem desain yang terukur, dan peningkatan konversi alur transaksi bersama tim engineering.',
    experiences: [
      {
        id: 'exp_1',
        role: 'Senior Product Designer',
        company: 'PT FinPay Nusantara',
        location: 'Jakarta',
        period: 'Jan 2024 – Sekarang',
        highlights:
          'Merancang ulang alur onboarding merchant sehingga waktu aktivasi akun turun 38% dalam 2 kuartal.\nMembangun pustaka komponen Figma (45+ komponen aksesibel) yang memangkas waktu handoff UI sebesar 30%.\nMemimpin 18 sesi usability testing bersama pemilik UMKM untuk menyederhanakan laporan pencairan dana.',
      },
      {
        id: 'exp_2',
        role: 'UI/UX Designer',
        company: 'Karsa Digital Studio',
        location: 'Bandung',
        period: 'Jun 2021 – Des 2023',
        highlights:
          'Menyusun wireframe, prototipe interaktif, dan spesifikasi desain untuk 9 proyek klien logistik dan edukasi.\nMeningkatkan tingkat penyelesaian formulir pendaftaran klien sebesar 24% melalui penyederhanaan langkah input.\nBerkolaborasi langsung dengan frontend developer untuk menjaga konsistensi responsif di desktop dan mobile.',
      },
    ],
    educations: [
      {
        id: 'edu_1',
        institution: 'Institut Teknologi Bandung',
        degree: 'S1 Desain Komunikasi Visual',
        period: '2017 – 2021',
        gpaOrNotes: 'IPK 3.74 / 4.00 · Cum Laude',
      },
    ],
    skills: [
      {
        id: 'sk_1',
        category: 'Desain & Riset',
        items: 'UI/UX Design, Design Systems, Wireframing, Usability Testing, Information Architecture',
      },
      {
        id: 'sk_2',
        category: 'Perangkat & Teknis',
        items: 'Figma, Maze, Framer, HTML/CSS dasar, Jira, Notion',
      },
      {
        id: 'sk_3',
        category: 'Bahasa',
        items: 'Bahasa Indonesia (Aktif), Bahasa Inggris (Profesional)',
      },
    ],
    projects: [
      {
        id: 'prj_1',
        name: 'Audit Aksesibilitas Portal Pembayaran UMKM',
        roleOrTech: 'Lead Designer · WCAG 2.1 AA',
        year: '2024',
        summary:
          'Menyusun panduan kontras warna, navigasi keyboard, dan mikro-kopi error untuk menurunkan tiket bantuan pengguna hingga 22%.',
      },
    ],
    fontStyle: 'sans',
    density: 'standard',
    language: 'id',
  };
}

function createSampleJobs(): JobApplication[] {
  return [
    {
      id: 'job_1',
      company: 'Bank Digital Raya',
      role: 'Senior Product Designer',
      location: 'Jakarta Selatan (Hybrid)',
      salaryRange: 'Rp18 – 23 jt',
      appliedDate: '2026-11-18',
      followUpDate: '2026-12-02',
      status: 'Wawancara',
      sourceUrl: 'https://linkedin.com/jobs',
      notes: 'Wawancara User & Portfolio Review dengan Design Lead hari Selasa jam 14.00.',
    },
    {
      id: 'job_2',
      company: 'LogiChain Indonesia',
      role: 'Product Designer (B2B SaaS)',
      location: 'Jakarta Pusat (WFO)',
      salaryRange: 'Rp15 – 19 jt',
      appliedDate: '2026-11-22',
      followUpDate: '2026-12-01',
      status: 'Psikotes',
      sourceUrl: 'https://glints.com',
      notes: 'Sudah kirim studi kasus desain, menunggu jadwal review HR.',
    },
    {
      id: 'job_3',
      company: 'KlinikSehat Tech',
      role: 'Lead UI/UX Designer',
      location: 'Remote (Indonesia)',
      salaryRange: 'Rp20 – 25 jt',
      appliedDate: '2026-11-10',
      followUpDate: '2026-11-30',
      status: 'Offering',
      sourceUrl: '',
      notes: 'Offering diterima via email, sedang meninjau detail tunjangan dan cuti.',
    },
    {
      id: 'job_4',
      company: 'Nusantara Cloud',
      role: 'Design Systems Specialist',
      location: 'Tangerang (Hybrid)',
      salaryRange: 'Rp16 – 20 jt',
      appliedDate: '2026-11-25',
      followUpDate: '2026-12-05',
      status: 'Dilamar',
      sourceUrl: '',
      notes: 'Melamar langsung lewat career page menggunakan CV versi bahasa Inggris.',
    },
    {
      id: 'job_5',
      company: 'Karya Retail Group',
      role: 'UX Researcher',
      location: 'Jakarta Barat',
      salaryRange: 'Rp14 – 17 jt',
      appliedDate: '2026-11-04',
      followUpDate: '',
      status: 'Ditolak',
      sourceUrl: '',
      notes: 'Belum cocok karena posisi fokus penuh pada riset kuantitatif lapangan.',
    },
  ];
}

function getStatusBadgeStyle(status: ApplicationStatus): {
  wrapper: string;
  text: string;
  icon: React.ComponentType<{ className?: string }>;
} {
  switch (status) {
    case 'Offering':
      return {
        wrapper: 'border-emerald-200/80 bg-emerald-50 text-emerald-700',
        text: 'text-emerald-800 font-semibold',
        icon: Award,
      };
    case 'Wawancara':
      return {
        wrapper: 'border-blue-200/80 bg-blue-50 text-blue-700',
        text: 'text-blue-800 font-semibold',
        icon: Sparkles,
      };
    case 'Psikotes':
      return {
        wrapper: 'border-indigo-200/80 bg-indigo-50 text-indigo-700',
        text: 'text-indigo-800 font-medium',
        icon: Clock,
      };
    case 'Dilamar':
      return {
        wrapper: 'border-sky-200/80 bg-sky-50 text-sky-700',
        text: 'text-sky-800 font-medium',
        icon: FileText,
      };
    case 'Disimpan':
      return {
        wrapper: 'border-slate-200/80 bg-slate-100 text-slate-600',
        text: 'text-slate-700 font-medium',
        icon: Briefcase,
      };
    case 'Ditolak':
      return {
        wrapper: 'border-rose-200/80 bg-rose-50 text-rose-700',
        text: 'text-rose-800 font-medium',
        icon: XCircle,
      };
  }
}

function getSafeExternalUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Gagal membaca file PDF.'));
    reader.readAsDataURL(file);
  });
}

interface PolishReport {
  sourceLabel: string;
  improvements: string[];
  suggestions: string[];
}

interface CareerHubToolProps {
  onRegisterPrimaryAction?: (action: { label: string; onClick: () => void } | null) => void;
}

export const CareerHubTool: React.FC<CareerHubToolProps> = ({ onRegisterPrimaryAction }) => {
  const [subTab, setSubTab] = useState<CareerSubTab>('cv');

  // --- CV State ---
  const [cv, setCv] = useState<CvData>(() => loadStorage<CvData>(STORAGE_CV_KEY, createSampleCv()));
  const [previousCvSnapshot, setPreviousCvSnapshot] = useState<CvData | null>(null);
  const [cvImportError, setCvImportError] = useState<string | null>(null);
  const cvJsonInputRef = useRef<HTMLInputElement | null>(null);

  // --- CV PDF Polish State ---
  const [polishPdfFile, setPolishPdfFile] = useState<File | null>(null);
  const [polishTargetRole, setPolishTargetRole] = useState('');
  const [polishMode, setPolishMode] = useState<'enhance' | 'tidy'>('enhance');
  const [polishLanguage, setPolishLanguage] = useState<CvLanguage>('id');
  const [isPolishing, setIsPolishing] = useState(false);
  const [polishError, setPolishError] = useState<string | null>(null);
  const [polishReport, setPolishReport] = useState<PolishReport | null>(null);
  const polishPdfInputRef = useRef<HTMLInputElement | null>(null);

  // --- Job Tracker State ---
  const [jobs, setJobs] = useState<JobApplication[]>(() =>
    loadStorage<JobApplication[]>(STORAGE_JOBS_KEY, createSampleJobs())
  );
  const [jobSearch, setJobSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | ApplicationStatus>('Semua');
  const [editingJob, setEditingJob] = useState<JobApplication | null>(null);
  const [isJobModalOpen, setIsJobModalOpen] = useState(false);

  // --- Cover Letter / Email Lamaran State ---
  const [clFormat, setClFormat] = useState<'email' | 'letter'>('email');
  const [clLanguage, setClLanguage] = useState<CvLanguage>('id');
  const [clTone, setClTone] = useState<'formal' | 'modern'>('formal');
  const [clCompany, setClCompany] = useState('PT FinPay Nusantara');
  const [clRole, setClRole] = useState('Senior Product Designer');
  const [clRecipient, setClRecipient] = useState('Tim Rekrutmen');
  const [clSource, setClSource] = useState('LinkedIn');
  const [clExtraNote, setClExtraNote] = useState('');
  const [clSubject, setClSubject] = useState('');
  const [clBody, setClBody] = useState('');
  const [clCopied, setClCopied] = useState(false);

  const buildCoverLetterFromCv = (
    opts?: Partial<{
      format: 'email' | 'letter';
      lang: CvLanguage;
      tone: 'formal' | 'modern';
      company: string;
      role: string;
      recipient: string;
      source: string;
      extraNote: string;
    }>
  ) => {
    const format = opts?.format ?? clFormat;
    const lang = opts?.lang ?? clLanguage;
    const tone = opts?.tone ?? clTone;
    const company = (opts?.company ?? clCompany).trim() || (lang === 'en' ? 'your company' : 'perusahaan Bapak/Ibu');
    const role = (opts?.role ?? clRole).trim() || (cv.headline.split('·')[0]?.trim() || 'posisi yang dibuka');
    const recipient = (opts?.recipient ?? clRecipient).trim() || (lang === 'en' ? 'Hiring Manager' : 'Tim Rekrutmen / HRD');
    const source = (opts?.source ?? clSource).trim();
    const extra = (opts?.extraNote ?? clExtraNote).trim();

    const name = cv.fullName.trim() || 'Nama Lengkap';
    const latestExp = cv.experiences[0];
    const latestEdu = cv.educations[0];
    const topSkills = cv.skills
      .map((s) => s.items.trim())
      .filter(Boolean)
      .slice(0, 2)
      .join(', ');
    const firstHighlight =
      latestExp?.highlights
        .split('\n')
        .map((line) => line.trim())
        .filter(Boolean)[0] || '';
    const contactLine = [cv.email, cv.phone, cv.portfolioUrl].filter((v) => v && v.trim()).join(' | ');

    if (lang === 'en') {
      const subject = `Application for ${role} — ${name}`;
      const opening =
        tone === 'formal'
          ? `Dear ${recipient},`
          : `Hi ${recipient},`;
      const sourceText = source ? ` as advertised on ${source}` : '';
      const expText = latestExp?.role
        ? `Most recently, I worked as ${latestExp.role}${latestExp.company ? ` at ${latestExp.company}` : ''}${
            latestExp.period ? ` (${latestExp.period})` : ''
          }.${firstHighlight ? ` One of my key contributions includes: ${firstHighlight.replace(/\.$/, '')}.` : ''}`
        : cv.summary;
      const eduText = latestEdu?.degree
        ? `I hold a ${latestEdu.degree}${latestEdu.institution ? ` from ${latestEdu.institution}` : ''} and bring practical skills in ${topSkills || 'relevant tools and collaboration'}.`
        : topSkills
          ? `My core strengths include ${topSkills}.`
          : '';
      const extraBlock = extra ? `\n\n${extra}` : '';
      const headerLetter =
        format === 'letter'
          ? `${name}\n${cv.location || ''}${contactLine ? `\n${contactLine}` : ''}\n\n${formatDateId(todayIsoDate())}\n\n${recipient}\n${company}\n\n`
          : '';
      const closing =
        format === 'email'
          ? `I have attached my CV for your review and would welcome the opportunity to discuss how my background aligns with ${company}.\n\nBest regards,\n${name}\n${contactLine}`
          : `Thank you for your time and consideration. I look forward to the opportunity to contribute to ${company} and discuss my qualifications further.\n\nSincerely,\n\n${name}`;

      const body = `${headerLetter}${opening}\n\nI am writing to express my interest in the ${role} position at ${company}${sourceText}. ${
        cv.summary ? `${cv.summary}\n\n` : ''
      }${expText}${eduText ? `\n\n${eduText}` : ''}${extraBlock}\n\n${closing}`.trim();

      setClSubject(subject);
      setClBody(body);
      return;
    }

    const subject = `Lamaran Pekerjaan ${role} — ${name}`;
    const greeting =
      tone === 'formal'
        ? `Yth. ${recipient}\n${company}`
        : `Halo ${recipient} ${company},`;
    const intro =
      tone === 'formal'
        ? `Dengan hormat,\n\nMelalui ${format === 'email' ? 'email' : 'surat'} ini, saya bermaksud mengajukan lamaran untuk posisi ${role} di ${company}${
            source ? ` yang saya ketahui melalui ${source}` : ''
          }.`
        : `Perkenalkan, saya ${name}. Saya sangat tertarik melamar untuk posisi ${role} di ${company}${
            source ? ` (info dari ${source})` : ''
          }.`;
    const expParagraph = latestExp?.role
      ? `Sebelumnya saya berpengalaman sebagai ${latestExp.role}${
          latestExp.company ? ` di ${latestExp.company}` : ''
        }${latestExp.period ? ` (${latestExp.period})` : ''}.${
          firstHighlight ? ` Salah satu pencapaian utama saya adalah: ${firstHighlight.replace(/\.$/, '')}.` : ''
        }`
      : cv.summary;
    const skillEduParagraph = [
      latestEdu?.degree
        ? `Latar belakang pendidikan saya adalah ${latestEdu.degree}${
            latestEdu.institution ? ` dari ${latestEdu.institution}` : ''
          }.`
        : '',
      topSkills ? `Keahlian utama yang saya kuasai mencakup ${topSkills}.` : '',
    ]
      .filter(Boolean)
      .join(' ');
    const extraParagraph = extra ? `\n\n${extra}` : '';
    const letterHeader =
      format === 'letter'
        ? `${cv.location ? `${cv.location}, ` : ''}${formatDateId(todayIsoDate())}\nHal: Lamaran Posisi ${role}\n\n`
        : '';
    const signOff =
      format === 'email'
        ? `Sebagai bahan pertimbangan, saya lampirkan CV terbaru saya${
            cv.portfolioUrl ? ` serta portofolio (${cv.portfolioUrl})` : ''
          }. Besar harapan saya dapat berdiskusi lebih lanjut pada tahap wawancara.\n\nHormat saya,\n${name}\n${contactLine}`
        : `Demikian surat lamaran ini saya sampaikan dengan lampiran CV terbaru. Atas perhatian dan kesempatan wawancara yang diberikan, saya ucapkan terima kasih.\n\nHormat saya,\n\n${name}\n${contactLine}`;

    const body = `${letterHeader}${greeting}\n\n${intro}${
      cv.summary ? `\n\n${cv.summary}` : ''
    }\n\n${expParagraph}${skillEduParagraph ? `\n\n${skillEduParagraph}` : ''}${extraParagraph}\n\n${signOff}`.trim();

    setClSubject(subject);
    setClBody(body);
  };

  useEffect(() => {
    if (!clBody) {
      buildCoverLetterFromCv();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    saveStorage(STORAGE_CV_KEY, cv);
  }, [cv]);

  useEffect(() => {
    saveStorage(STORAGE_JOBS_KEY, jobs);
  }, [jobs]);

  const handlePrintCv = () => {
    window.print();
  };

  const openNewJobModal = () => {
    setEditingJob({
      id: createId('job'),
      company: '',
      role: '',
      location: '',
      salaryRange: '',
      appliedDate: todayIsoDate(),
      followUpDate: '',
      status: 'Dilamar',
      sourceUrl: '',
      notes: '',
    });
    setIsJobModalOpen(true);
  };

  useEffect(() => {
    if (!onRegisterPrimaryAction) return;
    if (subTab === 'cv') {
      onRegisterPrimaryAction({
        label: 'Cetak / Simpan PDF',
        onClick: handlePrintCv,
      });
    } else if (subTab === 'cover-letter') {
      onRegisterPrimaryAction({
        label: clFormat === 'letter' ? 'Cetak Surat Lamaran' : 'Salin Email Lamaran',
        onClick: async () => {
          if (clFormat === 'letter') {
            window.print();
          } else {
            await navigator.clipboard.writeText(`Subject: ${clSubject}\n\n${clBody}`);
            setClCopied(true);
            window.setTimeout(() => setClCopied(false), 1800);
          }
        },
      });
    } else {
      onRegisterPrimaryAction({
        label: 'Tambah Lamaran',
        onClick: openNewJobModal,
      });
    }
    return () => onRegisterPrimaryAction(null);
  }, [subTab, clFormat, clSubject, clBody, onRegisterPrimaryAction]);

  // --- CV PDF Polish Handlers ---
  const handleSelectPolishPdf = (files: FileList | null) => {
    if (!files || !files[0]) return;
    const file = files[0];
    setPolishError(null);
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setPolishError('Pilih file berformat PDF (.pdf).');
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setPolishError('Ukuran file PDF maksimal 8 MB. Kamu bisa kompres dulu di menu Olah Gambar & PDF.');
      return;
    }
    setPolishPdfFile(file);
  };

  const runCvPolish = async (source: 'pdf' | 'current') => {
    if (source === 'pdf' && !polishPdfFile) {
      setPolishError('Pilih file PDF CV terlebih dahulu.');
      return;
    }
    setIsPolishing(true);
    setPolishError(null);

    try {
      const payload: Record<string, unknown> = {
        targetRole: polishTargetRole.trim(),
        polishMode,
        outputLanguage: polishLanguage,
      };

      if (source === 'pdf' && polishPdfFile) {
        const bytes = new Uint8Array(await polishPdfFile.arrayBuffer());
        const extractedText = await extractPdfText(bytes);
        if (extractedText.length >= 80) {
          payload.extractedText = extractedText;
        } else {
          payload.pdfBase64 = await fileToBase64(polishPdfFile);
        }
      } else {
        payload.currentCv = cv;
      }

      const response = await fetch('/api/cv/polish', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const contentType = response.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          'Layanan perapih CV otomatis membutuhkan server/function aktif dan GEMINI_API_KEY di Environment Variables. Kamu tetap bisa mengisi atau mengedit CV langsung di editor di bawah.'
        );
      }

      const data = (await response.json()) as {
        cv?: Partial<CvData>;
        improvements?: string[];
        suggestions?: string[];
        error?: string;
      };

      if (!response.ok) {
        throw new Error(data.error || 'Gagal memproses CV. Silakan coba lagi.');
      }

      if (!data.cv) {
        throw new Error('Data CV hasil perbaikan kosong.');
      }

      setPreviousCvSnapshot(cv);
      setCv((prev) => ({
        ...prev,
        ...data.cv,
        fontStyle: prev.fontStyle,
        density: prev.density,
        language: (data.cv?.language as CvLanguage) || polishLanguage,
      }));

      setPolishReport({
        sourceLabel:
          source === 'pdf' && polishPdfFile ? polishPdfFile.name : 'Data CV Editor Saat Ini',
        improvements: data.improvements || [],
        suggestions: data.suggestions || [],
      });
    } catch (err) {
      setPolishError(
        err instanceof Error ? err.message : 'Terjadi kendala saat merapikan CV PDF.'
      );
    } finally {
      setIsPolishing(false);
    }
  };

  const handleUndoPolish = () => {
    if (!previousCvSnapshot) return;
    setCv(previousCvSnapshot);
    setPreviousCvSnapshot(null);
    setPolishReport(null);
  };

  // Objective ATS checklist
  const atsChecks = useMemo(() => {
    const hasContact = Boolean(
      cv.fullName.trim() && cv.email.trim() && cv.phone.trim() && cv.location.trim()
    );
    const summaryLen = cv.summary.trim().length;
    const hasGoodSummary = summaryLen >= 60 && summaryLen <= 520;
    const allHighlights = cv.experiences.map((e) => e.highlights).join('\n');
    const hasQuantifiedMetrics = /\d+%|\d+\+|\b\d+\s?(tahun|bulan|proyek|klien|tim|orang|jt|juta|ribu|years|months|projects|clients|team)/i.test(
      allHighlights
    );
    const hasSkills = cv.skills.some((s) => s.items.trim().length > 0);
    const hasExperienceOrEdu = cv.experiences.length > 0 || cv.educations.length > 0;

    return [
      {
        label: 'Kontak utama lengkap (nama, email, HP, domisili)',
        passed: hasContact,
      },
      {
        label: 'Ringkasan profesional padat (60–520 karakter)',
        passed: hasGoodSummary,
      },
      {
        label: 'Pencapaian pengalaman memuat angka/dampak terukur',
        passed: hasQuantifiedMetrics,
      },
      {
        label: 'Daftar keahlian terstruktur untuk pemindaian kata kunci ATS',
        passed: hasSkills,
      },
      {
        label: 'Tata letak 1 kolom bersih tanpa tabel atau grafik rumit',
        passed: hasExperienceOrEdu,
      },
    ];
  }, [cv]);

  const sectionLabels = useMemo(() => {
    if (cv.language === 'en') {
      return {
        summary: 'PROFESSIONAL SUMMARY',
        experience: 'WORK EXPERIENCE',
        education: 'EDUCATION',
        skills: 'SKILLS',
        projects: 'PROJECTS & CERTIFICATIONS',
      };
    }
    return {
      summary: 'RINGKASAN PROFESIONAL',
      experience: 'PENGALAMAN KERJA',
      education: 'PENDIDIKAN',
      skills: 'KEAHLIAN',
      projects: 'PROYEK & SERTIFIKASI',
    };
  }, [cv.language]);

  const handleExportCvJson = () => {
    const blob = new Blob([JSON.stringify(cv, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = (cv.fullName.trim() || 'cv-ats').toLowerCase().replace(/\s+/g, '-');
    a.download = `${slug}-beresin.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleImportCvJson = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    setCvImportError(null);
    try {
      const text = await files[0].text();
      const parsed = JSON.parse(text) as Partial<CvData>;
      if (typeof parsed.fullName !== 'string' || !Array.isArray(parsed.experiences)) {
        throw new Error('Format file JSON tidak sesuai.');
      }
      setCv({
        ...createSampleCv(),
        ...parsed,
      });
    } catch {
      setCvImportError('File JSON tidak valid. Pastikan file berasal dari ekspor CV Beresin.');
    }
  };

  // --- Job Tracker Computed ---
  const jobMetrics = useMemo(() => {
    const total = jobs.length;
    const inProcess = jobs.filter((j) => j.status === 'Psikotes' || j.status === 'Wawancara').length;
    const offering = jobs.filter((j) => j.status === 'Offering').length;
    const responded = jobs.filter(
      (j) =>
        j.status === 'Psikotes' ||
        j.status === 'Wawancara' ||
        j.status === 'Offering' ||
        j.status === 'Ditolak'
    ).length;
    const appliedOrBeyond = jobs.filter((j) => j.status !== 'Disimpan').length;
    const responseRate =
      appliedOrBeyond > 0 ? Math.round((responded / appliedOrBeyond) * 100) : 0;

    return { total, inProcess, offering, responseRate };
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    const q = jobSearch.trim().toLowerCase();
    return jobs
      .filter((job) => (statusFilter === 'Semua' ? true : job.status === statusFilter))
      .filter((job) => {
        if (!q) return true;
        return (
          job.company.toLowerCase().includes(q) ||
          job.role.toLowerCase().includes(q) ||
          job.location.toLowerCase().includes(q) ||
          job.notes.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => (b.appliedDate || '').localeCompare(a.appliedDate || ''));
  }, [jobs, jobSearch, statusFilter]);

  const handleSaveJobModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingJob || !editingJob.company.trim() || !editingJob.role.trim()) return;
    setJobs((prev) => {
      const exists = prev.some((j) => j.id === editingJob.id);
      if (exists) {
        return prev.map((j) => (j.id === editingJob.id ? editingJob : j));
      }
      return [editingJob, ...prev];
    });
    setIsJobModalOpen(false);
    setEditingJob(null);
  };

  const handleDeleteJob = (id: string) => {
    setJobs((prev) => prev.filter((j) => j.id !== id));
  };

  const handleInlineStatusChange = (id: string, status: ApplicationStatus) => {
    setJobs((prev) => prev.map((j) => (j.id === id ? { ...j, status } : j)));
  };

  return (
    <div className="space-y-6">
      {/* Dark Architectural Hero Header & Sub-tab Switcher (Hidden on print) */}
      <section className="no-print hero-dark-banner p-6 sm:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white">
                Pembuat CV ATS-Friendly & Tracker Lamaran
              </h1>
              <span
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                  atsChecks.every((c) => c.passed)
                    ? 'border-emerald-400/30 bg-emerald-500/15 text-emerald-200'
                    : 'border-amber-400/30 bg-amber-500/15 text-amber-200'
                }`}
              >
                {atsChecks.every((c) => c.passed) ? (
                  <CheckCircle2 className="h-3 w-3 text-emerald-300" />
                ) : (
                  <CircleAlert className="h-3 w-3 text-amber-300" />
                )}
                <span>
                  Kesiapan ATS {atsChecks.filter((c) => c.passed).length}/{atsChecks.length}
                </span>
              </span>
            </div>
            <p className="mt-1.5 text-sm text-slate-300 leading-relaxed">
              Susun dari awal atau unggah CV PDF yang sudah ada untuk dirapikan, diperbagus kalimatnya, lalu cetak ulang jadi ATS bersih.
            </p>
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-white/15 bg-white/10 p-1 shrink-0 self-start lg:self-auto">
            <button
              type="button"
              onClick={() => setSubTab('cv')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap transition-all ${
                subTab === 'cv'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              <FileText className="h-3.5 w-3.5" />
              <span>CV ATS</span>
            </button>
            <button
              type="button"
              onClick={() => {
                buildCoverLetterFromCv();
                setSubTab('cover-letter');
              }}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap transition-all ${
                subTab === 'cover-letter'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Mail className="h-3.5 w-3.5" />
              <span>Cover Letter</span>
            </button>
            <button
              type="button"
              onClick={() => setSubTab('tracker')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold whitespace-nowrap transition-all ${
                subTab === 'tracker'
                  ? 'bg-white text-slate-900 shadow-sm'
                  : 'text-slate-200 hover:bg-white/10 hover:text-white'
              }`}
            >
              <Briefcase className="h-3.5 w-3.5" />
              <span>Tracker ({jobs.length})</span>
            </button>
          </div>
        </div>
      </section>

      {/* ================= SUB-TAB 1: PEMBUAT & PERAPIH CV ATS ================= */}
      {subTab === 'cv' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
          {/* Left Column: Editor Controls (No Print) */}
          <div className="no-print space-y-5 xl:col-span-5">
            {/* Rapikan & Perbagus CV PDF Panel */}
            <section className="card-elevated p-5 space-y-4">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700 shrink-0 mt-0.5">
                    <Sparkles className="h-4 w-4" />
                  </div>
                  <div>
                    <h2 className="text-sm font-semibold text-slate-900">
                      Rapikan & Perbagus CV PDF yang Sudah Ada
                    </h2>
                    <p className="mt-0.5 text-xs text-slate-500">
                      Unggah file CV PDF lamamu untuk diubah ke format ATS 1 kolom yang rapi, diperbaiki ejaannya, dan dipertajam bahasanya tanpa mengarang data.
                    </p>
                  </div>
                </div>
                {previousCvSnapshot && (
                  <button
                    type="button"
                    onClick={handleUndoPolish}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap shrink-0"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Kembalikan</span>
                  </button>
                )}
              </div>

              <input
                ref={polishPdfInputRef}
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => {
                  handleSelectPolishPdf(e.target.files);
                  e.target.value = '';
                }}
              />

              {/* Dropzone / Selected PDF */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => {
                  e.preventDefault();
                  handleSelectPolishPdf(e.dataTransfer.files);
                }}
                className="rounded-lg border border-dashed border-slate-300 bg-slate-50/70 px-4 py-4"
              >
                {!polishPdfFile ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <FileUp className="h-4 w-4 text-slate-500 shrink-0" />
                      <p className="text-xs text-slate-600">
                        Tarik file CV (.pdf, maks 8 MB) ke sini atau pilih dari perangkat.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => polishPdfInputRef.current?.click()}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-50 whitespace-nowrap shrink-0"
                    >
                      Pilih CV PDF
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-slate-900">
                        {polishPdfFile.name}
                      </p>
                      <p className="font-mono text-xs text-slate-500 tabular-nums">
                        {formatBytes(polishPdfFile.size)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => polishPdfInputRef.current?.click()}
                        className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                      >
                        Ganti
                      </button>
                      <button
                        type="button"
                        onClick={() => setPolishPdfFile(null)}
                        aria-label="Hapus file PDF terpilih"
                        className="rounded p-1 text-slate-400 hover:text-red-600"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Polish Options */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Target Posisi / Peran (Opsional)
                  </label>
                  <input
                    type="text"
                    value={polishTargetRole}
                    onChange={(e) => setPolishTargetRole(e.target.value)}
                    placeholder="Contoh: Senior Product Designer / Staff Finance"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Tingkat Perbaikan
                  </label>
                  <select
                    value={polishMode}
                    onChange={(e) => setPolishMode(e.target.value as 'enhance' | 'tidy')}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="enhance">Perbagus & Perkuat Dampak ATS</option>
                    <option value="tidy">Rapikan Struktur & Ejaan Saja</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Bahasa Hasil CV
                  </label>
                  <select
                    value={polishLanguage}
                    onChange={(e) => setPolishLanguage(e.target.value as CvLanguage)}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  >
                    <option value="id">Bahasa Indonesia</option>
                    <option value="en">English (Terjemahkan & Rapikan)</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={!polishPdfFile || isPolishing}
                  onClick={() => runCvPolish('pdf')}
                  className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap transition-colors"
                >
                  {isPolishing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>{isPolishing ? 'Membaca & Merapikan CV...' : 'Rapikan & Perbagus PDF'}</span>
                </button>
                <button
                  type="button"
                  disabled={isPolishing}
                  onClick={() => runCvPolish('current')}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40 whitespace-nowrap transition-colors"
                >
                  <span>Perbagus Isi Editor</span>
                </button>
              </div>

              {polishError && <p className="text-xs font-medium text-red-600">{polishError}</p>}

              {/* Report of Improvements & Suggestions */}
              {polishReport && (
                <div className="pt-4 border-t border-slate-100 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-slate-900">
                      Hasil Perbaikan ({polishReport.sourceLabel})
                    </p>
                    <button
                      type="button"
                      onClick={() => setPolishReport(null)}
                      className="text-xs text-slate-400 hover:text-slate-700"
                    >
                      Tutup
                    </button>
                  </div>

                  {polishReport.improvements.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-slate-600">Yang sudah dirapikan:</p>
                      <ul className="space-y-1">
                        {polishReport.improvements.map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2 text-xs text-slate-700">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {polishReport.suggestions.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <p className="text-xs font-medium text-slate-600">
                        Saran untuk kamu lengkapi sendiri:
                      </p>
                      <ul className="space-y-1">
                        {polishReport.suggestions.map((item, idx) => (
                          <li key={idx} className="flex items-start gap-2 text-xs text-slate-700">
                            <CircleAlert className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                            <span>{item}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </section>

            {/* Format & Backup Toolbar */}
            <section className="card-elevated p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                  </div>
                  <h2 className="text-sm font-semibold text-slate-900">Pengaturan Dokumen</h2>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <input
                    ref={cvJsonInputRef}
                    type="file"
                    accept="application/json"
                    className="hidden"
                    onChange={(e) => {
                      handleImportCvJson(e.target.files);
                      e.target.value = '';
                    }}
                  />
                  <button
                    type="button"
                    onClick={handleExportCvJson}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Cadangkan JSON</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => cvJsonInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    <span>Impor</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCv(createSampleCv())}
                    className="rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    Contoh
                  </button>
                </div>
              </div>

              {cvImportError && <p className="text-xs text-red-600">{cvImportError}</p>}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Bahasa</label>
                  <select
                    value={cv.language}
                    onChange={(e) => setCv((p) => ({ ...p, language: e.target.value as CvLanguage }))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="id">Indonesia</option>
                    <option value="en">English</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Tipografi</label>
                  <select
                    value={cv.fontStyle}
                    onChange={(e) =>
                      setCv((p) => ({ ...p, fontStyle: e.target.value as CvFontStyle }))
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="sans">Sans Modern</option>
                    <option value="serif">Serif Klasik</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Kerapatan</label>
                  <select
                    value={cv.density}
                    onChange={(e) => setCv((p) => ({ ...p, density: e.target.value as CvDensity }))}
                    className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
                  >
                    <option value="standard">Standar</option>
                    <option value="compact">Padat (1 Hal.)</option>
                  </select>
                </div>
              </div>

              {/* Objective ATS Checklist */}
              <div className="pt-3 border-t border-slate-100 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-700">Pemeriksaan Kesiapan ATS</p>
                  <span
                    className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                      atsChecks.every((c) => c.passed)
                        ? 'border-emerald-200/80 bg-emerald-50 text-emerald-700'
                        : 'border-amber-200/80 bg-amber-50 text-amber-700'
                    }`}
                  >
                    {atsChecks.every((c) => c.passed) ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <CircleAlert className="h-3 w-3" />
                    )}
                    <span>
                      {atsChecks.filter((c) => c.passed).length}/{atsChecks.length} Terpenuhi
                    </span>
                  </span>
                </div>
                <ul className="space-y-1.5">
                  {atsChecks.map((check) => (
                    <li key={check.label} className="flex items-start gap-2 text-xs">
                      {check.passed ? (
                        <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <CircleAlert className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                      )}
                      <span className={check.passed ? 'text-slate-600' : 'text-slate-900 font-medium'}>
                        {check.label}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {/* Personal Info */}
            <section className="card-elevated p-5 space-y-3.5">
              <div className="flex items-center gap-2">
                <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-50 font-mono text-xs font-bold text-blue-700">
                  1
                </span>
                <h2 className="text-sm font-semibold text-slate-900">Data Diri & Kontak</h2>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">Nama Lengkap</label>
                  <input
                    type="text"
                    value={cv.fullName}
                    onChange={(e) => setCv((p) => ({ ...p, fullName: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Posisi / Headline
                  </label>
                  <input
                    type="text"
                    value={cv.headline}
                    onChange={(e) => setCv((p) => ({ ...p, headline: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Email</label>
                  <input
                    type="email"
                    value={cv.email}
                    onChange={(e) => setCv((p) => ({ ...p, email: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Nomor HP / WA</label>
                  <input
                    type="text"
                    value={cv.phone}
                    onChange={(e) => setCv((p) => ({ ...p, phone: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Domisili</label>
                  <input
                    type="text"
                    value={cv.location}
                    onChange={(e) => setCv((p) => ({ ...p, location: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    LinkedIn / Portofolio
                  </label>
                  <input
                    type="text"
                    value={cv.portfolioUrl}
                    onChange={(e) => setCv((p) => ({ ...p, portfolioUrl: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Ringkasan Profesional
                  </label>
                  <textarea
                    rows={3}
                    value={cv.summary}
                    onChange={(e) => setCv((p) => ({ ...p, summary: e.target.value }))}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
            </section>

            {/* Experience */}
            <section className="card-elevated p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-50 font-mono text-xs font-bold text-blue-700">
                    2
                  </span>
                  <h2 className="text-sm font-semibold text-slate-900">Pengalaman Kerja</h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setCv((p) => ({
                      ...p,
                      experiences: [
                        ...p.experiences,
                        {
                          id: createId('exp'),
                          role: '',
                          company: '',
                          location: '',
                          period: '',
                          highlights: '',
                        },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah</span>
                </button>
              </div>

              <div className="divide-y divide-slate-100">
                {cv.experiences.map((exp, idx) => (
                  <div key={exp.id} className="py-4 first:pt-0 last:pb-0 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-medium text-slate-500">
                        Pengalaman #{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() =>
                          setCv((p) => ({
                            ...p,
                            experiences: p.experiences.filter((x) => x.id !== exp.id),
                          }))
                        }
                        className="text-slate-400 hover:text-red-600"
                        aria-label="Hapus pengalaman"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      <input
                        type="text"
                        placeholder="Jabatan / Posisi"
                        value={exp.role}
                        onChange={(e) =>
                          setCv((p) => ({
                            ...p,
                            experiences: p.experiences.map((x) =>
                              x.id === exp.id ? { ...x, role: e.target.value } : x
                            ),
                          }))
                        }
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                      />
                      <input
                        type="text"
                        placeholder="Nama Perusahaan"
                        value={exp.company}
                        onChange={(e) =>
                          setCv((p) => ({
                            ...p,
                            experiences: p.experiences.map((x) =>
                              x.id === exp.id ? { ...x, company: e.target.value } : x
                            ),
                          }))
                        }
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                      />
                      <input
                        type="text"
                        placeholder="Lokasi (mis. Jakarta)"
                        value={exp.location}
                        onChange={(e) =>
                          setCv((p) => ({
                            ...p,
                            experiences: p.experiences.map((x) =>
                              x.id === exp.id ? { ...x, location: e.target.value } : x
                            ),
                          }))
                        }
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                      />
                      <input
                        type="text"
                        placeholder="Periode (Jan 2024 – Sekarang)"
                        value={exp.period}
                        onChange={(e) =>
                          setCv((p) => ({
                            ...p,
                            experiences: p.experiences.map((x) =>
                              x.id === exp.id ? { ...x, period: e.target.value } : x
                            ),
                          }))
                        }
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                      />
                    </div>
                    <textarea
                      rows={3}
                      placeholder="Tulis 1 poin pencapaian per baris (disarankan memuat angka/persentase)..."
                      value={exp.highlights}
                      onChange={(e) =>
                        setCv((p) => ({
                          ...p,
                          experiences: p.experiences.map((x) =>
                            x.id === exp.id ? { ...x, highlights: e.target.value } : x
                          ),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs leading-relaxed"
                    />
                  </div>
                ))}
              </div>
            </section>

            {/* Education */}
            <section className="card-elevated p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-50 font-mono text-xs font-bold text-blue-700">
                    3
                  </span>
                  <h2 className="text-sm font-semibold text-slate-900">Pendidikan</h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setCv((p) => ({
                      ...p,
                      educations: [
                        ...p.educations,
                        {
                          id: createId('edu'),
                          institution: '',
                          degree: '',
                          period: '',
                          gpaOrNotes: '',
                        },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah</span>
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {cv.educations.map((edu) => (
                  <div key={edu.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          setCv((p) => ({
                            ...p,
                            educations: p.educations.filter((x) => x.id !== edu.id),
                          }))
                        }
                        className="text-slate-400 hover:text-red-600"
                        aria-label="Hapus pendidikan"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        placeholder="Universitas / Institusi"
                        value={edu.institution}
                        onChange={(e) =>
                          setCv((p) => ({
                            ...p,
                            educations: p.educations.map((x) =>
                              x.id === edu.id ? { ...x, institution: e.target.value } : x
                            ),
                          }))
                        }
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                      />
                      <input
                        type="text"
                        placeholder="Gelar & Jurusan"
                        value={edu.degree}
                        onChange={(e) =>
                          setCv((p) => ({
                            ...p,
                            educations: p.educations.map((x) =>
                              x.id === edu.id ? { ...x, degree: e.target.value } : x
                            ),
                          }))
                        }
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                      />
                      <input
                        type="text"
                        placeholder="Tahun (2017 – 2021)"
                        value={edu.period}
                        onChange={(e) =>
                          setCv((p) => ({
                            ...p,
                            educations: p.educations.map((x) =>
                              x.id === edu.id ? { ...x, period: e.target.value } : x
                            ),
                          }))
                        }
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                      />
                      <input
                        type="text"
                        placeholder="IPK / Prestasi (opsional)"
                        value={edu.gpaOrNotes}
                        onChange={(e) =>
                          setCv((p) => ({
                            ...p,
                            educations: p.educations.map((x) =>
                              x.id === edu.id ? { ...x, gpaOrNotes: e.target.value } : x
                            ),
                          }))
                        }
                        className="rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Skills */}
            <section className="card-elevated p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-50 font-mono text-xs font-bold text-blue-700">
                    4
                  </span>
                  <h2 className="text-sm font-semibold text-slate-900">Keahlian</h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setCv((p) => ({
                      ...p,
                      skills: [...p.skills, { id: createId('sk'), category: '', items: '' }],
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah Kelompok</span>
                </button>
              </div>
              <div className="space-y-2.5">
                {cv.skills.map((sk) => (
                  <div key={sk.id} className="flex items-start gap-2">
                    <input
                      type="text"
                      placeholder="Kategori"
                      value={sk.category}
                      onChange={(e) =>
                        setCv((p) => ({
                          ...p,
                          skills: p.skills.map((x) =>
                            x.id === sk.id ? { ...x, category: e.target.value } : x
                          ),
                        }))
                      }
                      className="w-1/3 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium"
                    />
                    <input
                      type="text"
                      placeholder="Daftar keahlian dipisah koma"
                      value={sk.items}
                      onChange={(e) =>
                        setCv((p) => ({
                          ...p,
                          skills: p.skills.map((x) =>
                            x.id === sk.id ? { ...x, items: e.target.value } : x
                          ),
                        }))
                      }
                      className="flex-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setCv((p) => ({ ...p, skills: p.skills.filter((x) => x.id !== sk.id) }))
                      }
                      className="p-1.5 text-slate-400 hover:text-red-600"
                      aria-label="Hapus kelompok keahlian"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </section>

            {/* Projects / Certifications */}
            <section className="card-elevated p-5 space-y-3.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-50 font-mono text-xs font-bold text-blue-700">
                    5
                  </span>
                  <h2 className="text-sm font-semibold text-slate-900">Proyek & Sertifikasi</h2>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    setCv((p) => ({
                      ...p,
                      projects: [
                        ...p.projects,
                        { id: createId('prj'), name: '', roleOrTech: '', year: '', summary: '' },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah</span>
                </button>
              </div>
              <div className="divide-y divide-slate-100">
                {cv.projects.map((prj) => (
                  <div key={prj.id} className="py-3 first:pt-0 last:pb-0 space-y-2">
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        placeholder="Nama Proyek / Sertifikasi"
                        value={prj.name}
                        onChange={(e) =>
                          setCv((p) => ({
                            ...p,
                            projects: p.projects.map((x) =>
                              x.id === prj.id ? { ...x, name: e.target.value } : x
                            ),
                          }))
                        }
                        className="flex-1 rounded-lg border border-slate-200 px-3 py-1.5 text-sm"
                      />
                      <input
                        type="text"
                        placeholder="Tahun"
                        value={prj.year}
                        onChange={(e) =>
                          setCv((p) => ({
                            ...p,
                            projects: p.projects.map((x) =>
                              x.id === prj.id ? { ...x, year: e.target.value } : x
                            ),
                          }))
                        }
                        className="w-20 rounded-lg border border-slate-200 px-2.5 py-1.5 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setCv((p) => ({
                            ...p,
                            projects: p.projects.filter((x) => x.id !== prj.id),
                          }))
                        }
                        className="p-1.5 text-slate-400 hover:text-red-600"
                        aria-label="Hapus proyek"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <input
                      type="text"
                      placeholder="Peran / Penerbit / Teknologi"
                      value={prj.roleOrTech}
                      onChange={(e) =>
                        setCv((p) => ({
                          ...p,
                          projects: p.projects.map((x) =>
                            x.id === prj.id ? { ...x, roleOrTech: e.target.value } : x
                          ),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                    />
                    <textarea
                      rows={2}
                      placeholder="Ringkasan singkat hasil atau cakupan..."
                      value={prj.summary}
                      onChange={(e) =>
                        setCv((p) => ({
                          ...p,
                          projects: p.projects.map((x) =>
                            x.id === prj.id ? { ...x, summary: e.target.value } : x
                          ),
                        }))
                      }
                      className="w-full rounded-lg border border-slate-200 px-3 py-1.5 text-xs"
                    />
                  </div>
                ))}
              </div>
            </section>
          </div>

          {/* Right Column: Live A4 ATS Paper Preview */}
          <div className="print-only-container xl:col-span-7 xl:sticky xl:top-20">
            <div className="no-print mb-3 flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-medium text-slate-600">
                Pratinjau Kertas A4 (Format 1 Kolom Ramah Mesin ATS)
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    buildCoverLetterFromCv();
                    setSubTab('cover-letter');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-xs hover:bg-slate-50 whitespace-nowrap transition-colors"
                >
                  <Mail className="h-3.5 w-3.5 text-blue-700" />
                  <span>Buat Cover Letter / Email</span>
                </button>
                <button
                  type="button"
                  onClick={handlePrintCv}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white shadow-xs hover:bg-blue-800 whitespace-nowrap transition-colors"
                >
                  <Printer className="h-3.5 w-3.5" />
                  <span>Cetak / Simpan PDF</span>
                </button>
              </div>
            </div>

            <div className="rounded-2xl border border-slate-300/70 bg-slate-200/75 p-4 sm:p-6 shadow-inner print:border-none print:bg-white print:p-0 print:shadow-none">
              <article
                className={`cv-print-sheet rounded-lg border border-slate-200 bg-white shadow-md ${
                  cv.density === 'compact'
                    ? 'p-8 text-[12px] leading-[1.45]'
                    : 'p-10 text-[13px] leading-[1.55]'
                } ${cv.fontStyle === 'serif' ? 'font-serif' : 'font-sans'} text-slate-900`}
              >
              {/* Header */}
              <header className="border-b border-slate-900 pb-3.5">
                <h2
                  className={`${
                    cv.density === 'compact' ? 'text-xl' : 'text-2xl'
                  } font-bold tracking-tight text-slate-950`}
                >
                  {cv.fullName || 'Nama Lengkap Anda'}
                </h2>
                {cv.headline && (
                  <p className="mt-0.5 font-medium text-slate-700">{cv.headline}</p>
                )}
                <p className="mt-2 text-[11.5px] text-slate-600">
                  {[cv.location, cv.phone, cv.email, cv.portfolioUrl]
                    .filter((v) => v && v.trim())
                    .join('  |  ')}
                </p>
              </header>

              {/* Summary */}
              {cv.summary.trim() && (
                <section className={cv.density === 'compact' ? 'mt-3.5' : 'mt-5'}>
                  <h3 className="border-b border-slate-300 pb-1 text-[11.5px] font-bold tracking-wider text-slate-900">
                    {sectionLabels.summary}
                  </h3>
                  <p className="mt-2 text-slate-800">{cv.summary}</p>
                </section>
              )}

              {/* Experience */}
              {cv.experiences.length > 0 && (
                <section className={cv.density === 'compact' ? 'mt-3.5' : 'mt-5'}>
                  <h3 className="border-b border-slate-300 pb-1 text-[11.5px] font-bold tracking-wider text-slate-900">
                    {sectionLabels.experience}
                  </h3>
                  <div className={cv.density === 'compact' ? 'mt-2 space-y-3' : 'mt-2.5 space-y-4'}>
                    {cv.experiences.map((exp) => {
                      const bullets = exp.highlights
                        .split('\n')
                        .map((b) => b.trim())
                        .filter(Boolean);
                      return (
                        <div key={exp.id}>
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <p className="font-bold text-slate-950">
                              {exp.role || 'Jabatan'}
                              {exp.company ? ` — ${exp.company}` : ''}
                            </p>
                            <span className="text-[11.5px] font-medium text-slate-600">
                              {[exp.location, exp.period].filter(Boolean).join(' · ')}
                            </span>
                          </div>
                          {bullets.length > 0 && (
                            <ul className="mt-1.5 list-disc space-y-1 pl-5 text-slate-800">
                              {bullets.map((line, i) => (
                                <li key={i}>{line}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Education */}
              {cv.educations.length > 0 && (
                <section className={cv.density === 'compact' ? 'mt-3.5' : 'mt-5'}>
                  <h3 className="border-b border-slate-300 pb-1 text-[11.5px] font-bold tracking-wider text-slate-900">
                    {sectionLabels.education}
                  </h3>
                  <div className="mt-2 space-y-2.5">
                    {cv.educations.map((edu) => (
                      <div key={edu.id}>
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <p className="font-bold text-slate-950">
                            {edu.institution || 'Institusi'}
                          </p>
                          <span className="text-[11.5px] font-medium text-slate-600">
                            {edu.period}
                          </span>
                        </div>
                        <p className="text-slate-800">
                          {[edu.degree, edu.gpaOrNotes].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              {/* Skills */}
              {cv.skills.some((s) => s.items.trim()) && (
                <section className={cv.density === 'compact' ? 'mt-3.5' : 'mt-5'}>
                  <h3 className="border-b border-slate-300 pb-1 text-[11.5px] font-bold tracking-wider text-slate-900">
                    {sectionLabels.skills}
                  </h3>
                  <div className="mt-2 space-y-1">
                    {cv.skills
                      .filter((s) => s.items.trim())
                      .map((sk) => (
                        <p key={sk.id} className="text-slate-800">
                          {sk.category.trim() && (
                            <span className="font-semibold text-slate-950">
                              {sk.category.trim()}:{' '}
                            </span>
                          )}
                          <span>{sk.items.trim()}</span>
                        </p>
                      ))}
                  </div>
                </section>
              )}

              {/* Projects */}
              {cv.projects.some((p) => p.name.trim()) && (
                <section className={cv.density === 'compact' ? 'mt-3.5' : 'mt-5'}>
                  <h3 className="border-b border-slate-300 pb-1 text-[11.5px] font-bold tracking-wider text-slate-900">
                    {sectionLabels.projects}
                  </h3>
                  <div className="mt-2 space-y-2.5">
                    {cv.projects
                      .filter((p) => p.name.trim())
                      .map((prj) => (
                        <div key={prj.id}>
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <p className="font-bold text-slate-950">
                              {prj.name}
                              {prj.roleOrTech ? ` — ${prj.roleOrTech}` : ''}
                            </p>
                            <span className="text-[11.5px] font-medium text-slate-600">
                              {prj.year}
                            </span>
                          </div>
                          {prj.summary.trim() && (
                            <p className="mt-0.5 text-slate-800">{prj.summary.trim()}</p>
                          )}
                        </div>
                      ))}
                  </div>
                </section>
              )}
              </article>
            </div>
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 2: COVER LETTER & EMAIL LAMARAN ================= */}
      {subTab === 'cover-letter' && (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
          {/* Left: Target Role & CV Auto-Pull Controls */}
          <aside className="no-print card-elevated p-6 space-y-5 xl:col-span-5">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-start gap-3">
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700 shrink-0 mt-0.5">
                  <Mail className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-sm font-semibold text-slate-900">
                    Generator Cover Letter & Email Lamaran
                  </h2>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Menarik otomatis nama, pengalaman terakhir, pendidikan, dan keahlian dari CV ATS kamu.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setClFormat('email');
                  buildCoverLetterFromCv({ format: 'email' });
                }}
                className={`rounded-lg border py-2 text-xs font-medium transition-colors ${
                  clFormat === 'email'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Badan Email Lamaran
              </button>
              <button
                type="button"
                onClick={() => {
                  setClFormat('letter');
                  buildCoverLetterFromCv({ format: 'letter' });
                }}
                className={`rounded-lg border py-2 text-xs font-medium transition-colors ${
                  clFormat === 'letter'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                Surat Resmi (PDF)
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Bahasa</label>
                <select
                  value={clLanguage}
                  onChange={(e) => {
                    const lang = e.target.value as CvLanguage;
                    setClLanguage(lang);
                    buildCoverLetterFromCv({ lang });
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
                >
                  <option value="id">Bahasa Indonesia</option>
                  <option value="en">English</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Gaya Penulisan</label>
                <select
                  value={clTone}
                  onChange={(e) => {
                    const tone = e.target.value as 'formal' | 'modern';
                    setClTone(tone);
                    buildCoverLetterFromCv({ tone });
                  }}
                  className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-xs text-slate-900"
                >
                  <option value="formal">Profesional Formal</option>
                  <option value="modern">Ringkas Modern</option>
                </select>
              </div>
            </div>

            <div className="space-y-3 pt-2 border-t border-slate-100">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Nama Perusahaan Tujuan
                </label>
                <input
                  type="text"
                  value={clCompany}
                  onChange={(e) => setClCompany(e.target.value)}
                  placeholder="Contoh: PT Bank Digital Nusantara"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Posisi yang Dilamar
                </label>
                <input
                  type="text"
                  value={clRole}
                  onChange={(e) => setClRole(e.target.value)}
                  placeholder="Contoh: Product Designer"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Kepada / Nama HRD
                  </label>
                  <input
                    type="text"
                    value={clRecipient}
                    onChange={(e) => setClRecipient(e.target.value)}
                    placeholder="Bapak/Ibu HRD"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Sumber Info Lowongan
                  </label>
                  <input
                    type="text"
                    value={clSource}
                    onChange={(e) => setClSource(e.target.value)}
                    placeholder="LinkedIn / JobStreet"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Alasan Tertarik / Catatan Tambahan (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={clExtraNote}
                  onChange={(e) => setClExtraNote(e.target.value)}
                  placeholder="Misal: Tertarik bergabung karena ekspansi produk pembayaran UMKM..."
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </div>

            <button
              type="button"
              onClick={() => buildCoverLetterFromCv()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap transition-colors"
            >
              <Sparkles className="h-4 w-4" />
              <span>Susun Ulang dari Data CV Terbaru</span>
            </button>
          </aside>

          {/* Right: Live Editable Draft & Print/Mail Export */}
          <div className="print-only-container xl:col-span-7 space-y-4">
            <section className="no-print card-elevated p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {clFormat === 'email' ? 'Draf Email Lamaran Siap Kirim' : 'Draf Surat Lamaran (A4)'}
                  </p>
                  <p className="text-xs text-slate-500">
                    Semua teks bisa langsung kamu sunting sebelum disalin atau dicetak.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      const full = clFormat === 'email' ? `Subject: ${clSubject}\n\n${clBody}` : clBody;
                      await navigator.clipboard.writeText(full);
                      setClCopied(true);
                      window.setTimeout(() => setClCopied(false), 1800);
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                  >
                    {clCopied ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{clCopied ? 'Tersalin' : 'Salin Teks'}</span>
                  </button>
                  {clFormat === 'email' ? (
                    <a
                      href={`mailto:?subject=${encodeURIComponent(clSubject)}&body=${encodeURIComponent(clBody)}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>Buka Aplikasi Email</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>Cetak / Simpan PDF</span>
                    </button>
                  )}
                </div>
              </div>

              {clFormat === 'email' && (
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Subjek Email
                  </label>
                  <input
                    type="text"
                    value={clSubject}
                    onChange={(e) => setClSubject(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Isi {clFormat === 'email' ? 'Email' : 'Surat Lamaran'}
                </label>
                <textarea
                  rows={16}
                  value={clBody}
                  onChange={(e) => setClBody(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3.5 py-3 text-sm leading-relaxed text-slate-800 focus:border-blue-600 focus:outline-none"
                />
              </div>
            </section>

            {/* Clean Printable Sheet for Cover Letter */}
            <article className="hidden print:block cv-print-sheet bg-white p-10 font-sans text-[13px] leading-[1.65] text-slate-900 whitespace-pre-wrap">
              {clBody}
            </article>
          </div>
        </div>
      )}

      {/* ================= SUB-TAB 3: TRACKER LAMARAN ================= */}
      {subTab === 'tracker' && (
        <div className="no-print space-y-6">
          {/* KPI Strip */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card-elevated p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">Total Lamaran</p>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700">
                  <Briefcase className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {jobMetrics.total}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">Tercatat di perangkat ini</p>
            </div>
            <div className="card-elevated p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">Sedang Diproses</p>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-50 text-blue-700">
                  <Clock className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-blue-700 tabular-nums">
                {jobMetrics.inProcess}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">Psikotes & Wawancara</p>
            </div>
            <div className="card-elevated p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">Tahap Offering</p>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                  <Award className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-emerald-700 tabular-nums">
                {jobMetrics.offering}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">Penawaran kerja diterima</p>
            </div>
            <div className="card-elevated p-5">
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium text-slate-500">Tingkat Respons</p>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-700">
                  <TrendingUp className="h-4 w-4" />
                </div>
              </div>
              <p className="mt-2 font-mono text-2xl font-bold text-slate-900 tabular-nums">
                {jobMetrics.responseRate}%
              </p>
              <div className="mt-2 flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-indigo-600 transition-all duration-300"
                    style={{ width: `${jobMetrics.responseRate}%` }}
                  />
                </div>
                <span className="text-[11px] text-slate-500 whitespace-nowrap">dari terkirim</span>
              </div>
            </div>
          </div>

          {/* Filter & Search Bar */}
          <section className="card-elevated overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4">
              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={jobSearch}
                  onChange={(e) => setJobSearch(e.target.value)}
                  placeholder="Cari perusahaan, posisi, atau catatan..."
                  className="w-full rounded-lg border border-slate-200 bg-white pl-9 pr-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1">
                  {(['Semua', ...APPLICATION_STATUSES] as ('Semua' | ApplicationStatus)[]).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setStatusFilter(st)}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-colors ${
                          statusFilter === st
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {st}
                      </button>
                    )
                  )}
                </div>

                <button
                  type="button"
                  onClick={openNewJobModal}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap shrink-0 transition-colors"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah Lamaran</span>
                </button>
              </div>
            </div>

            {/* Table */}
            {filteredJobs.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="text-sm text-slate-500">
                  {jobs.length === 0
                    ? 'Belum ada lamaran kerja tercatat. Mulai catat lamaran pertamamu agar tidak lupa jadwal wawancara.'
                    : 'Tidak ada lamaran yang cocok dengan pencarian atau filter status ini.'}
                </p>
                {jobs.length === 0 && (
                  <button
                    type="button"
                    onClick={openNewJobModal}
                    className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Catat Lamaran Pertama</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                      <th className="py-3 pl-5 pr-3">Perusahaan & Posisi</th>
                      <th className="py-3 px-3">Kisaran Gaji</th>
                      <th className="py-3 px-3">Status</th>
                      <th className="py-3 px-3 text-right">Tanggal Lamar</th>
                      <th className="py-3 px-3 text-right">Follow-Up</th>
                      <th className="py-3 pl-3 pr-5 text-right">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {filteredJobs.map((job) => {
                      const safeUrl = getSafeExternalUrl(job.sourceUrl);
                      const statusStyle = getStatusBadgeStyle(job.status);
                      const StatusIcon = statusStyle.icon;
                      return (
                        <tr key={job.id} className="hover:bg-slate-50/70 transition-colors">
                          <td className="py-3.5 pl-5 pr-3 max-w-sm">
                            <div className="flex items-center gap-2">
                              <p className="font-semibold text-slate-900">{job.company}</p>
                              {safeUrl && (
                                <a
                                  href={safeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`Buka tautan lowongan ${job.company}`}
                                  className="text-slate-400 hover:text-blue-700"
                                >
                                  <ExternalLink className="h-3.5 w-3.5" />
                                </a>
                              )}
                            </div>
                            <p className="text-xs text-slate-600">
                              {job.role}
                              {job.location ? ` · ${job.location}` : ''}
                            </p>
                            {job.notes && (
                              <p className="mt-1 truncate text-xs text-slate-500">{job.notes}</p>
                            )}
                          </td>
                          <td className="py-3.5 px-3 font-mono text-xs text-slate-700 tabular-nums whitespace-nowrap">
                            {job.salaryRange || '-'}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <div
                              className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 ${statusStyle.wrapper}`}
                            >
                              <StatusIcon className="h-3.5 w-3.5 shrink-0" />
                              <select
                                value={job.status}
                                onChange={(e) =>
                                  handleInlineStatusChange(
                                    job.id,
                                    e.target.value as ApplicationStatus
                                  )
                                }
                                aria-label={`Status lamaran ${job.company}`}
                                className={`bg-transparent pr-1 text-xs focus:outline-none ${statusStyle.text}`}
                              >
                                {APPLICATION_STATUSES.map((st) => (
                                  <option key={st} value={st} className="text-slate-900 font-normal">
                                    {st}
                                  </option>
                                ))}
                              </select>
                            </div>
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                            {formatDateId(job.appliedDate)}
                          </td>
                          <td className="py-3.5 px-3 text-right font-mono text-xs text-slate-600 tabular-nums whitespace-nowrap">
                            {job.followUpDate ? formatDateId(job.followUpDate) : '-'}
                          </td>
                          <td className="py-3.5 pl-3 pr-5 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingJob(job);
                                  setIsJobModalOpen(true);
                                }}
                                aria-label={`Ubah lamaran ${job.company}`}
                                className="rounded p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-900"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDeleteJob(job.id)}
                                aria-label={`Hapus lamaran ${job.company}`}
                                className="rounded p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      {/* Add / Edit Job Application Modal */}
      {isJobModalOpen && editingJob && (
        <div
          className="no-print fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="job-modal-title"
        >
          <div className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-lg">
            <div className="flex items-center justify-between border-b border-slate-100 px-6 py-4">
              <h2 id="job-modal-title" className="text-base font-semibold text-slate-900">
                {jobs.some((j) => j.id === editingJob.id)
                  ? 'Ubah Catatan Lamaran'
                  : 'Tambah Lamaran Baru'}
              </h2>
              <button
                type="button"
                onClick={() => setIsJobModalOpen(false)}
                aria-label="Tutup"
                className="rounded-lg p-1 text-slate-400 hover:text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSaveJobModal} className="p-6 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Nama Perusahaan *
                  </label>
                  <input
                    required
                    type="text"
                    value={editingJob.company}
                    onChange={(e) => setEditingJob({ ...editingJob, company: e.target.value })}
                    placeholder="Contoh: PT Teknologi Nusantara"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Posisi Dilamar *
                  </label>
                  <input
                    required
                    type="text"
                    value={editingJob.role}
                    onChange={(e) => setEditingJob({ ...editingJob, role: e.target.value })}
                    placeholder="Contoh: Frontend Engineer"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Lokasi / Sistem Kerja
                  </label>
                  <input
                    type="text"
                    value={editingJob.location}
                    onChange={(e) => setEditingJob({ ...editingJob, location: e.target.value })}
                    placeholder="Jakarta (Hybrid) / Remote"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Kisaran Gaji (Opsional)
                  </label>
                  <input
                    type="text"
                    value={editingJob.salaryRange}
                    onChange={(e) => setEditingJob({ ...editingJob, salaryRange: e.target.value })}
                    placeholder="Contoh: Rp12 – 15 jt"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">Status</label>
                  <select
                    value={editingJob.status}
                    onChange={(e) =>
                      setEditingJob({ ...editingJob, status: e.target.value as ApplicationStatus })
                    }
                    className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  >
                    {APPLICATION_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Tanggal Lamar
                  </label>
                  <input
                    type="date"
                    value={editingJob.appliedDate}
                    onChange={(e) => setEditingJob({ ...editingJob, appliedDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Jadwal Follow-Up / Interview
                  </label>
                  <input
                    type="date"
                    value={editingJob.followUpDate}
                    onChange={(e) => setEditingJob({ ...editingJob, followUpDate: e.target.value })}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 font-mono text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 mb-1">
                    Tautan Lowongan
                  </label>
                  <input
                    type="text"
                    value={editingJob.sourceUrl}
                    onChange={(e) => setEditingJob({ ...editingJob, sourceUrl: e.target.value })}
                    placeholder="https://..."
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Catatan (Nama HR, materi tes, hasil wawancara)
                </label>
                <textarea
                  rows={3}
                  value={editingJob.notes}
                  onChange={(e) => setEditingJob({ ...editingJob, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm focus:border-blue-600 focus:outline-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  onClick={() => setIsJobModalOpen(false)}
                  className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white hover:bg-blue-800"
                >
                  Simpan Lamaran
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
