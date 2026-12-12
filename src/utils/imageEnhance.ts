import { ImageOutputFormat } from '../types';

export type EnhancePresetId =
  | 'custom'
  | 'auto'
  | 'crisp'
  | 'product'
  | 'portrait'
  | 'document';

export interface EnhanceSettings {
  preset: EnhancePresetId;
  autoContrast: boolean;
  sharpness: number; // 0 to 100
  brightness: number; // -50 to 50
  contrast: number; // -50 to 50
  saturation: number; // -100 to 100
  warmth: number; // -50 to 50
  grayscale: boolean;
  upscaleFactor: 1 | 1.5 | 2;
  format: ImageOutputFormat;
  quality: number; // 0.5 - 1.0
}

export const DEFAULT_ENHANCE_SETTINGS: EnhanceSettings = {
  preset: 'auto',
  autoContrast: true,
  sharpness: 32,
  brightness: 6,
  contrast: 12,
  saturation: 12,
  warmth: 0,
  grayscale: false,
  upscaleFactor: 1,
  format: 'image/jpeg',
  quality: 0.92,
};

export const ENHANCE_PRESETS: {
  id: Exclude<EnhancePresetId, 'custom'>;
  label: string;
  desc: string;
  patch: Partial<EnhanceSettings>;
}[] = [
  {
    id: 'auto',
    label: 'Otomatis Jernih',
    desc: 'Seimbangkan pencahayaan, kontras, dan detail halus secara natural.',
    patch: {
      autoContrast: true,
      sharpness: 32,
      brightness: 6,
      contrast: 12,
      saturation: 12,
      warmth: 0,
      grayscale: false,
    },
  },
  {
    id: 'crisp',
    label: 'Tajamkan Detail',
    desc: 'Fokus menajamkan garis dan tekstur foto yang terasa agak lembut/blur.',
    patch: {
      autoContrast: false,
      sharpness: 68,
      brightness: 2,
      contrast: 16,
      saturation: 6,
      warmth: 0,
      grayscale: false,
    },
  },
  {
    id: 'product',
    label: 'Foto Produk Cerah',
    desc: 'Warna produk lebih hidup, bersih, dan terang untuk katalog jualan.',
    patch: {
      autoContrast: true,
      sharpness: 42,
      brightness: 12,
      contrast: 18,
      saturation: 22,
      warmth: 4,
      grayscale: false,
    },
  },
  {
    id: 'portrait',
    label: 'Potret Natural',
    desc: 'Tone hangat lembut dengan kontras ringan agar warna kulit tetap alami.',
    patch: {
      autoContrast: false,
      sharpness: 20,
      brightness: 7,
      contrast: 6,
      saturation: 8,
      warmth: 10,
      grayscale: false,
    },
  },
  {
    id: 'document',
    label: 'Scan / Teks Jelas',
    desc: 'Tingkatkan keterbacaan tulisan pada foto dokumen, struk, atau papan tulis.',
    patch: {
      autoContrast: true,
      sharpness: 75,
      brightness: 14,
      contrast: 36,
      saturation: -100,
      warmth: 0,
      grayscale: true,
    },
  },
];

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v;
}

/**
 * Applies real pixel-level enhancement (optional Lanczos-grade high bicubic upscale,
 * histogram auto-contrast stretch, brightness/contrast/warmth/saturation tone curve,
 * and 3x3 unsharp mask sharpening) directly in the browser.
 */
export async function enhanceImageOnCanvas(
  sourceUrl: string,
  settings: EnhanceSettings
): Promise<{ blob: Blob; url: string; width: number; height: number }> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Gagal memuat gambar'));
    el.src = sourceUrl;
  });

  // Cap processing dimensions so large phones photos stay responsive in browser memory
  const maxBaseDim = 2200;
  let targetW = Math.round(img.naturalWidth * settings.upscaleFactor);
  let targetH = Math.round(img.naturalHeight * settings.upscaleFactor);
  const largest = Math.max(targetW, targetH);
  if (largest > maxBaseDim) {
    const ratio = maxBaseDim / largest;
    targetW = Math.max(1, Math.round(targetW * ratio));
    targetH = Math.max(1, Math.round(targetH * ratio));
  }

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas tidak tersedia');

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, targetW, targetH);

  const imgData = ctx.getImageData(0, 0, targetW, targetH);
  const data = imgData.data;
  const pixelCount = targetW * targetH;

  // Step 1: Optional gentle histogram auto-contrast stretch (1%–99% percentiles)
  let lowBound = 0;
  let highBound = 255;
  if (settings.autoContrast) {
    const hist = new Uint32Array(256);
    const step = pixelCount > 500000 ? 4 : 1;
    let sampled = 0;
    for (let i = 0; i < data.length; i += 4 * step) {
      const lum = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
      hist[lum]++;
      sampled++;
    }
    const lowThresh = sampled * 0.01;
    const highThresh = sampled * 0.99;
    let acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= lowThresh) {
        lowBound = v;
        break;
      }
    }
    acc = 0;
    for (let v = 0; v < 256; v++) {
      acc += hist[v];
      if (acc >= highThresh) {
        highBound = v;
        break;
      }
    }
    // Keep stretch gentle so naturally exposed photos don't clip
    lowBound = Math.min(lowBound, 38);
    highBound = Math.max(highBound, 218);
  }

  const stretchSpan = Math.max(1, highBound - lowBound);
  const doStretch = settings.autoContrast && (lowBound > 1 || highBound < 254);

  const brightOffset = settings.brightness * 2.2;
  const contrastFactor = Math.pow((100 + settings.contrast) / 100, 1.35);
  const satFactor = (100 + settings.saturation) / 100;
  const warmthShift = settings.warmth * 0.7;

  for (let i = 0; i < data.length; i += 4) {
    let r = data[i];
    let g = data[i + 1];
    let b = data[i + 2];

    if (doStretch) {
      // Blend 65% stretched + 35% original for natural highlights/shadows
      const sr = ((r - lowBound) * 255) / stretchSpan;
      const sg = ((g - lowBound) * 255) / stretchSpan;
      const sb = ((b - lowBound) * 255) / stretchSpan;
      r = r * 0.35 + sr * 0.65;
      g = g * 0.35 + sg * 0.65;
      b = b * 0.35 + sb * 0.65;
    }

    // Brightness + Contrast
    r = (r + brightOffset - 128) * contrastFactor + 128;
    g = (g + brightOffset - 128) * contrastFactor + 128;
    b = (b + brightOffset - 128) * contrastFactor + 128;

    // Warmth
    if (warmthShift !== 0) {
      r += warmthShift;
      b -= warmthShift;
    }

    // Saturation or Grayscale
    if (settings.grayscale) {
      const gray = 0.299 * r + 0.587 * g + 0.114 * b;
      r = gray;
      g = gray;
      b = gray;
    } else if (satFactor !== 1) {
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      r = lum + (r - lum) * satFactor;
      g = lum + (g - lum) * satFactor;
      b = lum + (b - lum) * satFactor;
    }

    data[i] = clampByte(r);
    data[i + 1] = clampByte(g);
    data[i + 2] = clampByte(b);
  }

  // Step 2: Real Unsharp Mask (3x3 Laplacian detail sharpening)
  if (settings.sharpness > 0 && targetW > 2 && targetH > 2) {
    const amount = (settings.sharpness / 100) * 1.15;
    const srcCopy = new Uint8ClampedArray(data);
    const rowStride = targetW * 4;

    for (let y = 1; y < targetH - 1; y++) {
      const rowOffset = y * rowStride;
      for (let x = 1; x < targetW - 1; x++) {
        const idx = rowOffset + x * 4;
        const up = idx - rowStride;
        const down = idx + rowStride;
        const left = idx - 4;
        const right = idx + 4;

        for (let c = 0; c < 3; c++) {
          const center = srcCopy[idx + c];
          const avgNeighbor =
            (srcCopy[up + c] + srcCopy[down + c] + srcCopy[left + c] + srcCopy[right + c]) * 0.25;
          const detail = center - avgNeighbor;
          // Threshold small sensor noise (|detail| < 2.5) so flat skin/sky stays smooth
          if (Math.abs(detail) > 2.5) {
            data[idx + c] = clampByte(center + detail * amount);
          }
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => {
        if (b) resolve(b);
        else reject(new Error('Gagal mengekspor hasil enhance foto'));
      },
      settings.format,
      settings.format === 'image/png' ? undefined : settings.quality
    );
  });

  const url = URL.createObjectURL(blob);
  return { blob, url, width: targetW, height: targetH };
}
