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
    objectsPerTick: 100,
  });

  return { bytes: new Uint8Array(outBytes), pageCount: copiedPages.length };
}

/**
 * Renders every page at crisp high DPI using pdfjs-dist and embeds smoothly encoded JPEG
 * images at the exact original PDF point dimensions so printing and layout stay identical.
 */
async function compressByCrispRaster(
  inputBytes: Uint8Array,
  dpi: number,
  jpegQuality: number,
  stripMetadata: boolean,
  onProgress?: (label: string, percent: number) => void
): Promise<{ bytes: Uint8Array; pageCount: number; previewDataUrl: string | null }> {
  const loadingTask = pdfjsLib.getDocument({
    data: new Uint8Array(inputBytes),
    useSystemFonts: true,
  });
  const pdf = await loadingTask.promise;
  const pageCount = pdf.numPages;

  const outDoc = await PDFDocument.create();
  if (stripMetadata) {
    outDoc.setTitle('');
    outDoc.setAuthor('');
    outDoc.setProducer('');
    outDoc.setCreator('');
  }

  let previewDataUrl: string | null = null;
  const scale = dpi / 72;

  for (let pageNum = 1; pageNum <= pageCount; pageNum++) {
    onProgress?.(
      `Mengompres halaman ${pageNum} dari ${pageCount} (${dpi} DPI)...`,
      Math.round(((pageNum - 1) / pageCount) * 85) + 10
    );

    const page = await pdf.getPage(pageNum);
    const baseViewport = page.getViewport({ scale: 1 });
    const renderViewport = page.getViewport({ scale });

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

    const jpegBlob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', jpegQuality)
    );
    if (!jpegBlob) throw new Error('Gagal mengonversi halaman PDF.');

    if (pageNum === 1) {
      previewDataUrl = canvas.toDataURL('image/jpeg', jpegQuality);
    }

    const jpgBytes = new Uint8Array(await jpegBlob.arrayBuffer());
    const embedded = await outDoc.embedJpg(jpgBytes);

    const newPage = outDoc.addPage([baseViewport.width, baseViewport.height]);
    newPage.drawImage(embedded, {
      x: 0,
      y: 0,
      width: baseViewport.width,
      height: baseViewport.height,
    });

    // Free memory promptly for large PDFs
    canvas.width = 0;
    canvas.height = 0;
  }

  onProgress?.('Menyusun ulang berkas PDF...', 96);
  const outBytes = await outDoc.save({ useObjectStreams: true });
  await loadingTask.destroy();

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
    const viewport = page.getViewport({ scale: 1.5 });

    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return null;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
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
    }

    await loadingTask.destroy();
    return pageTexts.join('\n\n').trim();
  } catch {
    return '';
  }
}

/**
 * Main smart PDF compression pipeline designed to preserve clarity ("anti-pecah").
 */
export async function compressPdfSmart(
  inputBytes: Uint8Array,
  options: PdfCompressionOptions
): Promise<PdfCompressionResult> {
  const originalSize = inputBytes.byteLength;
  options.onProgress?.('Menganalisis struktur dokumen PDF...', 5);

  // Step 1: Always run lossless structure pass first (fast & 100% sharp)
  const lossless = await compressLosslessStructure(inputBytes, options.stripMetadata);

  if (options.mode === 'lossless') {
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

  if (options.mode === 'high-sharp') {
    const highSharp = await compressByCrispRaster(
      inputBytes,
      200,
      0.88,
      options.stripMetadata,
      options.onProgress
    );
    options.onProgress?.('Selesai', 100);
    const bestCandidate =
      highSharp.bytes.byteLength < lossless.bytes.byteLength ? highSharp.bytes : lossless.bytes;
    if (bestCandidate.byteLength >= originalSize) {
      return {
        bytes: new Uint8Array(inputBytes),
        originalSize,
        compressedSize: originalSize,
        pageCount: highSharp.pageCount,
        methodUsed: 'File asli sudah lebih kecil (dipertahankan agar tidak membesar)',
        previewDataUrl: highSharp.previewDataUrl,
        keptOriginalBecauseSmaller: true,
      };
    }
    return {
      bytes: bestCandidate,
      originalSize,
      compressedSize: bestCandidate.byteLength,
      pageCount: highSharp.pageCount,
      methodUsed:
        bestCandidate === highSharp.bytes
          ? 'Resolusi Super Tajam (200 DPI · Kualitas 88%)'
          : 'Optimasi Lossless (lebih kecil & tetap vektor)',
      previewDataUrl: highSharp.previewDataUrl,
      keptOriginalBecauseSmaller: false,
    };
  }

  if (options.mode === 'balanced') {
    const balanced = await compressByCrispRaster(
      inputBytes,
      160,
      0.84,
      options.stripMetadata,
      options.onProgress
    );
    options.onProgress?.('Selesai', 100);
    const bestCandidate =
      balanced.bytes.byteLength < lossless.bytes.byteLength ? balanced.bytes : lossless.bytes;
    if (bestCandidate.byteLength >= originalSize) {
      return {
        bytes: new Uint8Array(inputBytes),
        originalSize,
        compressedSize: originalSize,
        pageCount: balanced.pageCount,
        methodUsed: 'File asli sudah lebih kecil (dipertahankan tanpa kompresi ulang)',
        previewDataUrl: balanced.previewDataUrl,
        keptOriginalBecauseSmaller: true,
      };
    }
    return {
      bytes: bestCandidate,
      originalSize,
      compressedSize: bestCandidate.byteLength,
      pageCount: balanced.pageCount,
      methodUsed:
        bestCandidate === balanced.bytes
          ? 'Seimbang Anti-Pecah (160 DPI · Kualitas 84%)'
          : 'Optimasi Lossless (lebih kecil & tetap vektor)',
      previewDataUrl: balanced.previewDataUrl,
      keptOriginalBecauseSmaller: false,
    };
  }

  // Target-size mode (e.g., <= 500 KB, <= 1 MB, <= 2 MB)
  const targetBytes = Math.max(100, options.targetSizeKB || 1000) * 1024;
  if (lossless.bytes.byteLength <= targetBytes) {
    const previewDataUrl = await renderPdfFirstPagePreview(lossless.bytes);
    options.onProgress?.('Selesai', 100);
    const chosen =
      lossless.bytes.byteLength < originalSize ? lossless.bytes : new Uint8Array(inputBytes);
    return {
      bytes: chosen,
      originalSize,
      compressedSize: chosen.byteLength,
      pageCount: lossless.pageCount,
      methodUsed: 'Sudah memenuhi target ukuran dengan kualitas asli (100% Vektor)',
      previewDataUrl,
      keptOriginalBecauseSmaller: chosen.byteLength === originalSize,
    };
  }

  // Stepped anti-pecah profiles from sharpest to lighter (never drops below readable 115 DPI / 0.72 quality)
  const profiles: { dpi: number; quality: number; label: string }[] = [
    { dpi: 180, quality: 0.85, label: 'Target Ukuran — Tajam Tinggi (180 DPI · 85%)' },
    { dpi: 150, quality: 0.80, label: 'Target Ukuran — Tajam Standar (150 DPI · 80%)' },
    { dpi: 130, quality: 0.76, label: 'Target Ukuran — Ringan Jernih (130 DPI · 76%)' },
    { dpi: 115, quality: 0.72, label: 'Target Ukuran — Hemat Maksimal Aman (115 DPI · 72%)' },
  ];

  let bestResult: {
    bytes: Uint8Array;
    pageCount: number;
    previewDataUrl: string | null;
    label: string;
  } | null = null;

  for (let i = 0; i < profiles.length; i++) {
    const prof = profiles[i];
    const attempt = await compressByCrispRaster(
      inputBytes,
      prof.dpi,
      prof.quality,
      options.stripMetadata,
      (msg, pct) =>
        options.onProgress?.(
          `Percobaan ${i + 1}/${profiles.length}: ${msg}`,
          Math.min(98, Math.round((i / profiles.length) * 100 + pct / profiles.length))
        )
    );

    if (!bestResult || attempt.bytes.byteLength < bestResult.bytes.byteLength) {
      bestResult = { ...attempt, label: prof.label };
    }

    if (attempt.bytes.byteLength <= targetBytes) {
      break;
    }
  }

  options.onProgress?.('Selesai', 100);

  if (!bestResult || bestResult.bytes.byteLength >= originalSize) {
    const previewDataUrl = await renderPdfFirstPagePreview(inputBytes);
    return {
      bytes: new Uint8Array(inputBytes),
      originalSize,
      compressedSize: originalSize,
      pageCount: lossless.pageCount,
      methodUsed: 'File asli dipertahankan agar kualitas tidak turun',
      previewDataUrl,
      keptOriginalBecauseSmaller: true,
    };
  }

  return {
    bytes: bestResult.bytes,
    originalSize,
    compressedSize: bestResult.bytes.byteLength,
    pageCount: bestResult.pageCount,
    methodUsed: bestResult.label,
    previewDataUrl: bestResult.previewDataUrl,
    keptOriginalBecauseSmaller: false,
  };
}
