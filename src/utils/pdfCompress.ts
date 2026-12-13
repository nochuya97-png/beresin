import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export type PdfCompressionMode = 'lossless' | 'balanced' | 'high-sharp' | 'target';

export interface PdfCompressionOptions {
  mode: PdfCompressionMode;
  targetSizeKB?: number;
  stripMetadata: boolean;
  onProgress?: (label: string, percent: number) => void;
}

export interface PdfCompressionResult {
  bytes: Uint8Array;
  originalSize: number;
  compressedSize: number;
  pageCount: number;
  methodUsed: string;
  previewDataUrl: string | null;
  keptOriginalBecauseSmaller: boolean;
}

interface RasterProfile {
  dpi: number;
  quality: number;
  maxDim: number;
  label: string;
}

const TARGET_PROFILES: RasterProfile[] = [
  { dpi: 200, quality: 0.86, maxDim: 2400, label: 'Target Kustom — Super Tajam (200 DPI · 86%)' },
  { dpi: 170, quality: 0.84, maxDim: 2100, label: 'Target Kustom — Tajam Tinggi (170 DPI · 84%)' },
  { dpi: 145, quality: 0.78, maxDim: 1850, label: 'Target Kustom — Tajam Standar (145 DPI · 78%)' },
  { dpi: 125, quality: 0.72, maxDim: 1650, label: 'Target Kustom — Ringan Jernih (125 DPI · 72%)' },
  { dpi: 105, quality: 0.64, maxDim: 1450, label: 'Target Kustom — Hemat Kompak (105 DPI · 64%)' },
  { dpi: 88, quality: 0.54, maxDim: 1250, label: 'Target Kustom — Ekstra Hemat (88 DPI · 54%)' },
  { dpi: 72, quality: 0.44, maxDim: 1050, label: 'Target Kustom — Maksimal Kecil (72 DPI · 44%)' },
];

const yieldToUi = () => new Promise<void>((resolve) => window.setTimeout(resolve, 0));

function canvasToJpegBlob(canvas: HTMLCanvasElement, quality: number): Promise<Blob> {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Gagal mengonversi halaman PDF ke JPEG.'));
      },
      'image/jpeg',
      quality
    );
  });
}

function downscaleCanvas(
  srcCanvas: HTMLCanvasElement,
  scaleFactor: number
): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = Math.max(1, Math.round(srcCanvas.width * scaleFactor));
  out.height = Math.max(1, Math.round(srcCanvas.height * scaleFactor));
  const ctx = out.getContext('2d', { alpha: false });
  if (!ctx) return srcCanvas;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(srcCanvas, 0, 0, out.width, out.height);
  return out;
}

function createThumbnailDataUrl(srcCanvas: HTMLCanvasElement, maxWidth = 640): string {
  if (srcCanvas.width <= maxWidth) {
    return srcCanvas.toDataURL('image/jpeg', 0.82);
  }
  const thumb = downscaleCanvas(srcCanvas, maxWidth / srcCanvas.width);
  const url = thumb.toDataURL('image/jpeg', 0.82);
  thumb.width = 0;
  thumb.height = 0;
  return url;
}

function computeSafeScale(baseWidthPt: number, baseHeightPt: number, dpi: number, maxDim: number): number {
  const desiredScale = dpi / 72;
  const maxBaseSide = Math.max(baseWidthPt, baseHeightPt, 1);
  const maxAllowedScale = maxDim / maxBaseSide;
  return Math.min(desiredScale, maxAllowedScale);
}

/**
 * Lossless PDF rebuild: strips unused/orphaned objects and enables compressed object streams
 * while keeping all vector text and shapes 100% crisp.
 */
async function compressLosslessStructure(
  inputBytes: Uint8Array,
  stripMetadata: boolean
): Promise<{ bytes: Uint8Array; pageCount: number }> {
  const srcDoc = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const freshDoc = await PDFDocument.create();
  const copiedPages = await freshDoc.copyPages(srcDoc, srcDoc.getPageIndices());
  copiedPages.forEach((p) => freshDoc.addPage(p));

  if (stripMetadata) {
    freshDoc.setTitle('');
    freshDoc.setAuthor('');
    freshDoc.setSubject('');
    freshDoc.setKeywords([]);
    freshDoc.setProducer('');
    freshDoc.setCreator('');
  }

  const outBytes = await freshDoc.save({
    useObjectStreams: true,
    addDefaultPage: false,
    objectsPerTick: 250,
  });

  return { bytes: new Uint8Array(outBytes), pageCount: copiedPages.length };
}

/**
 * Renders a single pdfjs page into a canvas with safe max-dimension caps so large A1/poster PDFs
 * do not freeze browser memory.
 */
async function renderPdfPageToCanvas(
  pdf: pdfjsLib.PDFDocumentProxy,
  pageNum: number,
  dpi: number,
  maxDim: number
): Promise<{ canvas: HTMLCanvasElement; baseWidthPt: number; baseHeightPt: number }> {
  const page = await pdf.getPage(pageNum);
  try {
    const baseViewport = page.getViewport({ scale: 1 });
    const safeScale = computeSafeScale(baseViewport.width, baseViewport.height, dpi, maxDim);
    const renderViewport = page.getViewport({ scale: safeScale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(renderViewport.width));
    canvas.height = Math.max(1, Math.round(renderViewport.height));

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('Canvas tidak tersedia di browser ini.');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    await page.render({
      canvasContext: ctx,
      viewport: renderViewport,
      canvas,
    }).promise;

    return {
      canvas,
      baseWidthPt: baseViewport.width,
      baseHeightPt: baseViewport.height,
    };
  } finally {
    page.cleanup();
  }
}

/**
 * Fast sample calibration for Target Size mode:
 * Renders up to 3 representative pages ONLY ONCE at high resolution, then tests downscaled variants
 * in memory (~2ms each) to choose the sharpest profile that fits the user's custom size.
 */
async function calibrateProfileFromSamples(
  pdf: pdfjsLib.PDFDocumentProxy,
  targetBytes: number,
  onProgress?: (label: string, percent: number) => void
): Promise<RasterProfile> {
  const pageCount = pdf.numPages;
  const sampleIndices =
    pageCount <= 3
      ? Array.from({ length: pageCount }, (_, i) => i + 1)
      : [1, Math.ceil(pageCount / 2), pageCount];

  const baseProfile = TARGET_PROFILES[1]; // 170 DPI baseline for fast single sample render
  const renderedSamples: { canvas: HTMLCanvasElement; dpi: number }[] = [];

  try {
    for (let i = 0; i < sampleIndices.length; i++) {
      onProgress?.(
        `Menganalisis kepadatan halaman sampel (${i + 1}/${sampleIndices.length})...`,
        8 + i * 4
      );
      const { canvas } = await renderPdfPageToCanvas(
        pdf,
        sampleIndices[i],
        baseProfile.dpi,
        baseProfile.maxDim
      );
      renderedSamples.push({ canvas, dpi: baseProfile.dpi });
      await yieldToUi();
    }

    // Reserve small PDF structural overhead (~1.2 KB per page + 8 KB)
    const estimatedOverhead = 8192 + pageCount * 1200;
    const availableForImages = Math.max(16 * 1024, targetBytes - estimatedOverhead);
    const targetAvgPageBytes = availableForImages / pageCount;

    // Test candidate profiles using fast in-memory canvas downscaling (zero extra PDF renders)
    for (let pIdx = 1; pIdx < TARGET_PROFILES.length; pIdx++) {
      const prof = TARGET_PROFILES[pIdx];
      let sampleBytesSum = 0;

      for (const sample of renderedSamples) {
        const ratio = Math.min(1, prof.dpi / sample.dpi);
        let testCanvas = sample.canvas;
        let tempDownscaled: HTMLCanvasElement | null = null;
        if (ratio < 0.98) {
          tempDownscaled = downscaleCanvas(sample.canvas, ratio);
          testCanvas = tempDownscaled;
        }

        const blob = await canvasToJpegBlob(testCanvas, prof.quality);
        sampleBytesSum += blob.size;

        if (tempDownscaled) {
          tempDownscaled.width = 0;
          tempDownscaled.height = 0;
        }
      }

      const avgBytes = sampleBytesSum / renderedSamples.length;
      if (avgBytes <= targetAvgPageBytes * 0.96) {
        return prof;
      }
    }

    return TARGET_PROFILES[TARGET_PROFILES.length - 1];
  } finally {
    for (const sample of renderedSamples) {
      sample.canvas.width = 0;
      sample.canvas.height = 0;
    }
  }
}

/**
 * Single-pass PDF rasterizer & assembler.
 * When `targetBytes` is provided, applies an adaptive per-page budget directly on the already-rendered
 * canvas so strict custom target sizes are met in ONE pass without re-rendering the whole PDF.
 */
async function compressSinglePass(
  pdf: pdfjsLib.PDFDocumentProxy,
  dpi: number,
  jpegQuality: number,
  maxDim: number,
  stripMetadata: boolean,
  targetBytes: number | null,
  onProgress?: (label: string, percent: number) => void
): Promise<{ bytes: Uint8Array; pageCount: number; previewDataUrl: string | null }> {
  const pageCount = pdf.numPages;
  const outDoc = await PDFDocument.create();
  if (stripMetadata) {
    outDoc.setTitle('');
    outDoc.setAuthor('');
    outDoc.setProducer('');
    outDoc.setCreator('');
  }

  let previewDataUrl: string | null = null;
  let usedImageBytes = 0;
  const pdfOverheadReserve = 6144 + pageCount * 1000;
  const startPercent = targetBytes ? 22 : 10;
  const progressSpan = targetBytes ? 72 : 84;

  for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
    onProgress?.(
      `Mengompres halaman ${pageNum} dari ${pageCount} (${dpi} DPI)...`,
      Math.min(95, Math.round(startPercent + ((pageNum - 1) / pageCount) * progressSpan))
    );

    const { canvas, baseWidthPt, baseHeightPt } = await renderPdfPageToCanvas(
      pdf,
      pageNum,
      dpi,
      maxDim
    );

    if (pageNum === 1) {
      previewDataUrl = createThumbnailDataUrl(canvas, 640);
    }

    let jpegBlob = await canvasToJpegBlob(canvas, jpegQuality);

    // Adaptive in-memory budget guard for custom Target Size mode (zero extra pdf.js renders)
    if (targetBytes !== null) {
      const remainingPages = pageCount - pageNum + 1;
      const totalImageBudget = Math.max(16 * 1024, targetBytes - pdfOverheadReserve);
      const remainingBudget = Math.max(6 * 1024, totalImageBudget - usedImageBytes);
      const perPageMaxBudget = (remainingBudget / remainingPages) * 1.15;

      if (jpegBlob.size > perPageMaxBudget) {
        const softerQuality = Math.max(0.32, Number((jpegQuality - 0.14).toFixed(2)));
        const softerBlob = await canvasToJpegBlob(canvas, softerQuality);
        if (softerBlob.size < jpegBlob.size) {
          jpegBlob = softerBlob;
        }

        // If still well above per-page budget, downscale this page's canvas directly in memory
        if (jpegBlob.size > perPageMaxBudget * 1.12 && canvas.width > 560) {
          const factor = Math.max(
            0.52,
            Math.min(0.86, Math.sqrt(perPageMaxBudget / jpegBlob.size))
          );
          const smallerCanvas = downscaleCanvas(canvas, factor);
          const compactQuality = Math.max(0.32, softerQuality - 0.04);
          const compactBlob = await canvasToJpegBlob(smallerCanvas, compactQuality);
          smallerCanvas.width = 0;
          smallerCanvas.height = 0;
          if (compactBlob.size < jpegBlob.size) {
            jpegBlob = compactBlob;
          }
        }
      }
    }

    const jpgBytes = new Uint8Array(await jpegBlob.arrayBuffer());
    usedImageBytes += jpgBytes.byteLength;

    const embedded = await outDoc.embedJpg(jpgBytes);
    const newPage = outDoc.addPage([baseWidthPt, baseHeightPt]);
    newPage.drawImage(embedded, {
      x: 0,
      y: 0,
      width: baseWidthPt,
      height: baseHeightPt,
    });

    canvas.width = 0;
    canvas.height = 0;

    if (pageNum % 2 === 0) {
      await yieldToUi();
    }
  }

  onProgress?.('Menyusun berkas PDF akhir...', 96);
  const outBytes = await outDoc.save({
    useObjectStreams: true,
    objectsPerTick: 250,
  });

  return {
    bytes: new Uint8Array(outBytes),
    pageCount,
    previewDataUrl,
  };
}

/**
 * Generates a crisp first-page preview thumbnail for any PDF.
 */
export async function renderPdfFirstPagePreview(inputBytes: Uint8Array): Promise<string | null> {
  try {
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(inputBytes),
      useSystemFonts: true,
    });
    const pdf = await loadingTask.promise;
    const page = await pdf.getPage(1);
    const baseViewport = page.getViewport({ scale: 1 });
    const safeScale = computeSafeScale(baseViewport.width, baseViewport.height, 108, 900);
    const viewport = page.getViewport({ scale: safeScale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      await loadingTask.destroy();
      return null;
    }

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
    canvas.width = 0;
    canvas.height = 0;
    page.cleanup();
    await loadingTask.destroy();
    return dataUrl;
  } catch {
    return null;
  }
}

export async function renderPdfPagePreview(
  inputBytes: Uint8Array,
  pageNumber = 1,
  targetScale = 1.6
): Promise<{ dataUrl: string; widthPt: number; heightPt: number; pageCount: number } | null> {
  try {
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(inputBytes),
      useSystemFonts: true,
    });
    const pdf = await loadingTask.promise;
    const safePage = Math.max(1, Math.min(pageNumber, pdf.numPages));
    const page = await pdf.getPage(safePage);
    const baseViewport = page.getViewport({ scale: 1 });
    const renderScale = Math.min(2.0, Math.max(1.0, targetScale));
    const viewport = page.getViewport({ scale: renderScale });

    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) {
      await loadingTask.destroy();
      return null;
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    canvas.width = 0;
    canvas.height = 0;
    page.cleanup();
    const result = {
      dataUrl,
      widthPt: baseViewport.width,
      heightPt: baseViewport.height,
      pageCount: pdf.numPages,
    };
    await loadingTask.destroy();
    return result;
  } catch {
    return null;
  }
}

/**
 * Extracts readable text from a PDF in the browser using pdfjs-dist.
 * Returns empty string if the PDF is a scanned image without text layer.
 */
export async function extractPdfText(inputBytes: Uint8Array): Promise<string> {
  try {
    const loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(inputBytes),
      useSystemFonts: true,
    });
    const pdf = await loadingTask.promise;
    const pageTexts: string[] = [];
    const maxPages = Math.min(pdf.numPages, 10);

    for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
      const page = await pdf.getPage(pageNum);
      const content = await page.getTextContent();
      const lines: string[] = [];
      let currentLine = '';

      for (const item of content.items) {
        if ('str' in item) {
          const text = item.str;
          currentLine += text;
          if ('hasEOL' in item && item.hasEOL) {
            if (currentLine.trim()) lines.push(currentLine.trim());
            currentLine = '';
          } else if (text && !text.endsWith(' ')) {
            currentLine += ' ';
          }
        }
      }
      if (currentLine.trim()) lines.push(currentLine.trim());
      if (lines.length > 0) {
        pageTexts.push(lines.join('\n'));
      }
      page.cleanup();
    }

    await loadingTask.destroy();
    return pageTexts.join('\n\n').trim();
  } catch {
    return '';
  }
}

/**
 * Main smart PDF compression pipeline designed for fast single-pass execution on large files
 * while preserving crisp readability ("anti-pecah") and respecting exact custom target sizes.
 */
export async function compressPdfSmart(
  inputBytes: Uint8Array,
  options: PdfCompressionOptions
): Promise<PdfCompressionResult> {
  const originalSize = inputBytes.byteLength;
  options.onProgress?.('Membuka dokumen PDF...', 4);

  // Mode 1: Lossless structural cleanup only
  if (options.mode === 'lossless') {
    options.onProgress?.('Membersihkan objek & memadatkan stream PDF...', 30);
    const lossless = await compressLosslessStructure(inputBytes, options.stripMetadata);
    const previewDataUrl = await renderPdfFirstPagePreview(lossless.bytes);
    options.onProgress?.('Selesai', 100);
    if (lossless.bytes.byteLength < originalSize) {
      return {
        bytes: lossless.bytes,
        originalSize,
        compressedSize: lossless.bytes.byteLength,
        pageCount: lossless.pageCount,
        methodUsed: 'Optimasi Struktur Lossless (Teks 100% Vektor)',
        previewDataUrl,
        keptOriginalBecauseSmaller: false,
      };
    }
    return {
      bytes: new Uint8Array(inputBytes),
      originalSize,
      compressedSize: originalSize,
      pageCount: lossless.pageCount,
      methodUsed: 'File asli sudah optimal secara struktur',
      previewDataUrl,
      keptOriginalBecauseSmaller: true,
    };
  }

  // Target-size fast early exit if original file is already under the user's custom target
  const targetBytes =
    options.mode === 'target' ? Math.max(50, options.targetSizeKB || 1000) * 1024 : null;

  if (targetBytes !== null && originalSize <= targetBytes) {
    const previewDataUrl = await renderPdfFirstPagePreview(inputBytes);
    options.onProgress?.('Selesai', 100);
    return {
      bytes: new Uint8Array(inputBytes),
      originalSize,
      compressedSize: originalSize,
      pageCount: (await PDFDocument.load(inputBytes, { ignoreEncryption: true })).getPageCount(),
      methodUsed: 'Ukuran file asli sudah berada di bawah target pilihanmu',
      previewDataUrl,
      keptOriginalBecauseSmaller: true,
    };
  }

  // For small files (<= 2.5 MB) or when target is close to original size, check fast lossless first
  const shouldCheckLosslessFirst =
    originalSize <= 2.5 * 1024 * 1024 ||
    (targetBytes !== null && originalSize <= targetBytes * 1.25);

  let losslessCandidate: { bytes: Uint8Array; pageCount: number } | null = null;
  if (shouldCheckLosslessFirst) {
    options.onProgress?.('Memeriksa optimasi struktur cepat...', 8);
    losslessCandidate = await compressLosslessStructure(inputBytes, options.stripMetadata);
    if (targetBytes !== null && losslessCandidate.bytes.byteLength <= targetBytes) {
      const previewDataUrl = await renderPdfFirstPagePreview(losslessCandidate.bytes);
      options.onProgress?.('Selesai', 100);
      return {
        bytes: losslessCandidate.bytes,
        originalSize,
        compressedSize: losslessCandidate.bytes.byteLength,
        pageCount: losslessCandidate.pageCount,
        methodUsed: 'Sudah memenuhi target ukuran dengan kualitas asli (100% Vektor)',
        previewDataUrl,
        keptOriginalBecauseSmaller: false,
      };
    }
  }

  // Open pdfjs ONCE for fast single-pass processing (avoids re-parsing giant PDFs multiple times)
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(inputBytes),
    useSystemFonts: true,
  });

  try {
    const pdf = await loadingTask.promise;

    if (options.mode === 'high-sharp' || options.mode === 'balanced') {
      const dpi = options.mode === 'high-sharp' ? 190 : 150;
      const quality = options.mode === 'high-sharp' ? 0.87 : 0.82;
      const maxDim = options.mode === 'high-sharp' ? 2350 : 1900;

      const raster = await compressSinglePass(
        pdf,
        dpi,
        quality,
        maxDim,
        options.stripMetadata,
        null,
        options.onProgress
      );

      let bestBytes = raster.bytes;
      let methodLabel =
        options.mode === 'high-sharp'
          ? 'Resolusi Super Tajam (190 DPI · Kualitas 87%)'
          : 'Seimbang Anti-Pecah (150 DPI · Kualitas 82%)';

      // Fallback lossless check only if raster didn't shrink a mostly-vector PDF
      if (!losslessCandidate && raster.bytes.byteLength >= originalSize * 0.94) {
        losslessCandidate = await compressLosslessStructure(inputBytes, options.stripMetadata);
      }
      if (losslessCandidate && losslessCandidate.bytes.byteLength < bestBytes.byteLength) {
        bestBytes = losslessCandidate.bytes;
        methodLabel = 'Optimasi Lossless (lebih kecil & tetap vektor)';
      }

      options.onProgress?.('Selesai', 100);

      if (bestBytes.byteLength >= originalSize) {
        return {
          bytes: new Uint8Array(inputBytes),
          originalSize,
          compressedSize: originalSize,
          pageCount: raster.pageCount,
          methodUsed: 'File asli sudah lebih kecil (dipertahankan tanpa kompresi ulang)',
          previewDataUrl: raster.previewDataUrl,
          keptOriginalBecauseSmaller: true,
        };
      }

      return {
        bytes: bestBytes,
        originalSize,
        compressedSize: bestBytes.byteLength,
        pageCount: raster.pageCount,
        methodUsed: methodLabel,
        previewDataUrl: raster.previewDataUrl,
        keptOriginalBecauseSmaller: false,
      };
    }

    // Target-size mode: 1-time sample calibration + 1 full pass with adaptive per-page budget
    const chosenProfile = await calibrateProfileFromSamples(
      pdf,
      targetBytes!,
      options.onProgress
    );

    const compressed = await compressSinglePass(
      pdf,
      chosenProfile.dpi,
      chosenProfile.quality,
      chosenProfile.maxDim,
      options.stripMetadata,
      targetBytes,
      options.onProgress
    );

    options.onProgress?.('Selesai', 100);

    let finalBytes = compressed.bytes;
    let finalMethod = chosenProfile.label;

    if (losslessCandidate && losslessCandidate.bytes.byteLength < finalBytes.byteLength) {
      finalBytes = losslessCandidate.bytes;
      finalMethod = 'Optimasi Lossless (lebih kecil & tetap vektor)';
    }

    if (finalBytes.byteLength >= originalSize) {
      return {
        bytes: new Uint8Array(inputBytes),
        originalSize,
        compressedSize: originalSize,
        pageCount: compressed.pageCount,
        methodUsed: 'File asli dipertahankan karena sudah lebih kecil dari hasil kompresi',
        previewDataUrl: compressed.previewDataUrl,
        keptOriginalBecauseSmaller: true,
      };
    }

    return {
      bytes: finalBytes,
      originalSize,
      compressedSize: finalBytes.byteLength,
      pageCount: compressed.pageCount,
      methodUsed: finalMethod,
      previewDataUrl: compressed.previewDataUrl,
      keptOriginalBecauseSmaller: false,
    };
  } finally {
    await loadingTask.destroy();
  }
}
