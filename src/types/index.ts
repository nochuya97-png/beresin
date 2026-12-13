export type WorkspaceModule =
  | 'patungan'
  | 'wa-qr'
  | 'finansial'
  | 'checklist'
  | 'waktu-konverter'
  | 'hacks-sosial'
  | 'hacks-digital'
  | 'sosmed-konten'
  | 'jualan-admin'
  | 'ulasan-ucapan'
  | 'studio'
  | 'kreatif'
  | 'teks'
  | 'karier';

// --- Tool 1: Split Bill & Patungan Pintar ---
export interface BillParticipant {
  id: string;
  name: string;
  paid: boolean;
}

export interface BillItem {
  id: string;
  name: string;
  unitPrice: number;
  qty: number;
  assignedTo: string[]; // participant IDs
}

export type BillSplitMode = 'detailed' | 'equal';
export type DiscountMode = 'percent' | 'fixed';
export type DeliverySplitMode = 'equal' | 'proportional';
export type RoundingMode = 0 | 100 | 500 | 1000;

export interface BillState {
  id: string;
  title: string;
  date: string;
  payerName: string;
  paymentInfo: string;
  splitMode?: BillSplitMode;
  equalTotalAmount?: number;
  participants: BillParticipant[];
  items: BillItem[];
  taxPercent: number;
  servicePercent: number;
  deliveryFee: number;
  deliverySplitMode: DeliverySplitMode;
  discountMode: DiscountMode;
  discountValue: number;
  rounding: RoundingMode;
}

export interface SavedBillSummary {
  id: string;
  title: string;
  date: string;
  totalAmount: number;
  participantCount: number;
  paidCount: number;
  state: BillState;
}

// --- Tool 2: Studio Olah Gambar & PDF Lokal ---
export type StudioSubTab =
  | 'gambar'
  | 'enhance'
  | 'grid-foto'
  | 'pas-foto'
  | 'scan-dokumen'
  | 'ocr-teks'
  | 'watermark-sensor'
  | 'ttd-png'
  | 'kompres-pdf'
  | 'atur-pdf'
  | 'gabung-pdf'
  | 'pecah-pdf'
  | 'gambar-ke-pdf'
  | 'ttd-pdf';
export type ImageOutputFormat = 'image/webp' | 'image/jpeg' | 'image/png';
export type CropPreset = 'original' | '1:1' | '4:5' | '16:9' | '9:16' | '3:2';
export type CropGravity = 'center' | 'top' | 'bottom' | 'left' | 'right';
export type WatermarkPosition = 'bottom-right' | 'bottom-left' | 'center' | 'tile';

export interface ImageEditSettings {
  format: ImageOutputFormat;
  quality: number; // 0.1 - 1.0
  targetSizeKB: number; // 0 = manual quality, >0 = smart anti-pecah target size
  maxWidth: number; // 0 means original
  cropPreset: CropPreset;
  cropGravity: CropGravity;
  rotation: 0 | 90 | 180 | 270;
  flipHorizontal: boolean;
  stripExif?: boolean;
  watermarkText: string;
  watermarkPosition: WatermarkPosition;
  watermarkOpacity: number; // 0.1 - 1.0
  watermarkColor: 'white' | 'black';
  watermarkSize: number; // 12 - 64
}

export interface UploadedImageItem {
  id: string;
  name: string;
  originalSize: number;
  originalType: string;
  originalWidth: number;
  originalHeight: number;
  sourceUrl: string;
  processedUrl: string | null;
  processedBlob: Blob | null;
  processedSize: number;
  processedWidth: number;
  processedHeight: number;
}

export interface UploadedPdfItem {
  id: string;
  name: string;
  size: number;
  pageCount: number;
  bytes: Uint8Array;
}

// --- Tool 3: CV ATS-Friendly & Tracker Lamaran ---
export type CareerSubTab = 'cv' | 'cover-letter' | 'tracker';
export type CvFontStyle = 'sans' | 'serif';
export type CvDensity = 'standard' | 'compact';
export type CvLanguage = 'id' | 'en';

export interface CvExperience {
  id: string;
  role: string;
  company: string;
  location: string;
  period: string;
  highlights: string; // newline-separated bullet points
}

export interface CvEducation {
  id: string;
  institution: string;
  degree: string;
  period: string;
  gpaOrNotes: string;
}

export interface CvProject {
  id: string;
  name: string;
  roleOrTech: string;
  year: string;
  summary: string;
}

export interface CvSkillGroup {
  id: string;
  category: string;
  items: string;
}

export interface CvData {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  portfolioUrl: string;
  summary: string;
  experiences: CvExperience[];
  educations: CvEducation[];
  skills: CvSkillGroup[];
  projects: CvProject[];
  fontStyle: CvFontStyle;
  density: CvDensity;
  language: CvLanguage;
}

export type ApplicationStatus =
  | 'Disimpan'
  | 'Dilamar'
  | 'Psikotes'
  | 'Wawancara'
  | 'Offering'
  | 'Ditolak';

export interface JobApplication {
  id: string;
  company: string;
  role: string;
  location: string;
  salaryRange: string;
  appliedDate: string;
  followUpDate: string;
  status: ApplicationStatus;
  sourceUrl: string;
  notes: string;
}
