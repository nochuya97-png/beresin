import React, { useEffect, useMemo, useRef, useState } from 'react';
import { degrees, PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ArrowLeft,
  ArrowLeftRight,
  ArrowRight,
  CopyPlus,
  Download,
  FileStack,
  RotateCcw,
  RotateCw,
  Sparkles,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { createId, formatBytes } from '../utils/format';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfOrganizePanelProps {
  isActive: boolean;
  onDownloadReady?: (action: { label: string; onClick: () => void } | null) => void;
}

interface OrganizePageItem {
  id: string;
  originalIndex: number;
  originalPageNum: number;
  rotationDelta: number; // clockwise multiples of 90 (0, 90, 180, 270)
  thumbnailUrl: string;
}

function stripExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '');
}

function normalizeDeg(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

export const PdfOrganizePanel: React.FC<PdfOrganizePanelProps> = ({
  isActive,
  onDownloadReady,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [sourceBytes, setSourceBytes] = useState<Uint8Array | null>(null);
  const [fileName, setFileName] = useState<string>('');
  const [fileSize, setFileSize] = useState<number>(0);
  const [totalSourcePages, setTotalSourcePages] = useState<number>(0);

  const [activePages, setActivePages] = useState<OrganizePageItem[]>([]);
  const [deletedPages, setDeletedPages] = useState<OrganizePageItem[]>([]);
  const [initialSnapshot, setInitialSnapshot] = useState<OrganizePageItem[]>([]);

  const [loadingProgress, setLoadingProgress] = useState<{ label: string; percent: number } | null>(
    null
  );
  const [isExporting, setIsExporting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const loadPdfBytes = async (bytes: Uint8Array, name: string, size: number) => {
    setNotice(null);
    setLoadingProgress({ label: 'Membaca halaman PDF...', percent: 5 });

    try {
      const loadingTask = pdfjsLib.getDocument({
        data: new Uint8Array(bytes),
        useSystemFonts: true,
      });
      const pdf = await loadingTask.promise;
      const count = pdf.numPages;
      const rendered: OrganizePageItem[] = [];

      for (let i = 1; i <= count; i++) {
        setLoadingProgress({
          label: `Menyiapkan pratinjau halaman ${i} dari ${count}...`,
          percent: Math.round((i / count) * 95),
        });
        const page = await pdf.getPage(i);
        try {
          const baseVp = page.getViewport({ scale: 1 });
          const maxSide = Math.max(baseVp.width, baseVp.height, 1);
          const scale = Math.min(1.2, 260 / maxSide);
          const vp = page.getViewport({ scale });

          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(vp.width));
          canvas.height = Math.max(1, Math.round(vp.height));
          const ctx = canvas.getContext('2d', { alpha: false });
          if (ctx) {
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;
          }
          const thumbnailUrl = canvas.toDataURL('image/jpeg', 0.8);
          canvas.width = 0;
          canvas.height = 0;

          rendered.push({
            id: createId('org_pg'),
            originalIndex: i - 1,
            originalPageNum: i,
            rotationDelta: 0,
            thumbnailUrl,
          });
        } finally {
          page.cleanup();
        }

        if (i % 2 === 0) {
          await new Promise<void>((r) => window.setTimeout(r, 0));
        }
      }

      await loadingTask.destroy();
      setSourceBytes(bytes);
      setFileName(name);
      setFileSize(size);
      setTotalSourcePages(count);
      setActivePages(rendered);
      setDeletedPages([]);
      setInitialSnapshot(rendered.map((p) => ({ ...p })));
    } catch {
      setNotice('File PDF tidak dapat dibuka atau dilindungi kata sandi.');
    } finally {
      setLoadingProgress(null);
    }
  };

  const handleFileChange = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    const file = files[0];
    const bytes = new Uint8Array(await file.arrayBuffer());
    await loadPdfBytes(bytes, file.name, file.size);
  };

  const handleLoadSamplePdf = async () => {
    setLoadingProgress({ label: 'Membuat PDF contoh 4 halaman...', percent: 10 });
    try {
      const doc = await PDFDocument.create();
      const bold = await doc.embedFont(StandardFonts.HelveticaBold);
      const regular = await doc.embedFont(StandardFonts.Helvetica);

      const palette = [
        rgb(0.11, 0.31, 0.85),
        rgb(0.02, 0.59, 0.41),
        rgb(0.71, 0.33, 0.04),
        rgb(0.39, 0.22, 0.72),
      ];
      const titles = [
        'Halaman 1 — Sampul Dokumen',
        'Halaman 2 — Ringkasan Data',
        'Halaman 3 — Lampiran Scan',
        'Halaman 4 — Lembar Pengesahan',
      ];

      for (let i = 0; i < 4; i++) {
        const page = doc.addPage([420, 595]);
        page.drawRectangle({ x: 0, y: 515, width: 420, height: 80, color: palette[i] });
        page.drawText(`BERKAS CONTOH · HAL ${i + 1}`, {
          x: 32,
          y: 552,
          size: 16,
          font: bold,
          color: rgb(1, 1, 1),
        });
        page.drawText(titles[i], {
          x: 32,
          y: 440,
          size: 18,
          font: bold,
          color: rgb(0.06, 0.09, 0.16),
        });
        page.drawText('Coba seret kartu, putar 90 derajat, duplikat, atau hapus halaman.', {
          x: 32,
          y: 410,
          size: 10,
          font: regular,
          color: rgb(0.39, 0.45, 0.55),
        });
        page.drawRectangle({
          x: 32,
          y: 120,
          width: 356,
          height: 240,
          borderColor: rgb(0.88, 0.91, 0.94),
          borderWidth: 1.5,
          color: rgb(0.97, 0.98, 0.99),
        });
        page.drawText(`${i + 1}`, {
          x: 192,
          y: 222,
          size: 56,
          font: bold,
          color: palette[i],
        });
      }

      const bytes = new Uint8Array(await doc.save());
      await loadPdfBytes(bytes, 'contoh-dokumen-4-halaman.pdf', bytes.byteLength);
    } catch {
      setNotice('Gagal menyiapkan PDF contoh.');
      setLoadingProgress(null);
    }
  };

  const movePage = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= activePages.length) return;
    setActivePages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const rotatePage = (id: string, delta: 90 | -90) => {
    setActivePages((prev) =>
      prev.map((p) => (p.id === id ? { ...p, rotationDelta: normalizeDeg(p.rotationDelta + delta) } : p))
    );
  };

  const duplicatePage = (index: number) => {
    setActivePages((prev) => {
      const target = prev[index];
      if (!target) return prev;
      const clone: OrganizePageItem = {
        ...target,
        id: createId('org_dup'),
      };
      const next = [...prev];
      next.splice(index + 1, 0, clone);
      return next;
    });
  };

  const deletePage = (id: string) => {
    if (activePages.length <= 1) {
      setNotice('Minimal sisakan 1 halaman di dalam PDF.');
      return;
    }
    setNotice(null);
    const target = activePages.find((p) => p.id === id);
    if (!target) return;
    setActivePages((prev) => prev.filter((p) => p.id !== id));
    setDeletedPages((prev) => [...prev, target]);
  };

  const restoreDeletedAll = () => {
    if (deletedPages.length === 0) return;
    setActivePages((prev) => [...prev, ...deletedPages]);
    setDeletedPages([]);
    setNotice(null);
  };

  const handleDropReorder = (targetId: string) => {
    if (!draggedId || draggedId === targetId) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    setActivePages((prev) => {
      const fromIdx = prev.findIndex((p) => p.id === draggedId);
      const toIdx = prev.findIndex((p) => p.id === targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
    setDraggedId(null);
    setDragOverId(null);
  };

  const hasChanges = useMemo(() => {
    if (activePages.length !== initialSnapshot.length) return true;
    return activePages.some(
      (p, i) =>
        p.originalIndex !== initialSnapshot[i]?.originalIndex || p.rotationDelta !== 0
    );
  }, [activePages, initialSnapshot]);

  const handleExportPdf = async () => {
    if (!sourceBytes || activePages.length === 0) return;
    setIsExporting(true);
    setNotice(null);
    try {
      const srcDoc = await PDFDocument.load(sourceBytes, { ignoreEncryption: true });
      const outDoc = await PDFDocument.create();
      const copied = await outDoc.copyPages(
        srcDoc,
        activePages.map((p) => p.originalIndex)
      );

      copied.forEach((page, idx) => {
        const delta = activePages[idx]?.rotationDelta || 0;
        if (delta !== 0) {
          const baseAngle = page.getRotation().angle;
          page.setRotation(degrees(normalizeDeg(baseAngle + delta)));
        }
        outDoc.addPage(page);
      });

      const outBytes = await outDoc.save({ useObjectStreams: true });
      const blob = new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${stripExtension(fileName || 'dokumen')}-diatur.pdf`;
      a.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(`Berhasil menyimpan ${activePages.length} halaman PDF.`);
    } catch {
      setNotice('Gagal menyusun PDF baru.');
    } finally {
      setIsExporting(false);
    }
  };

  useEffect(() => {
    if (!isActive || !onDownloadReady) return;
    if (sourceBytes && activePages.length > 0 && !isExporting) {
      onDownloadReady({
        label: 'Simpan & Unduh PDF',
        onClick: handleExportPdf,
      });
    } else {
      onDownloadReady(null);
    }
    return () => onDownloadReady(null);
  }, [isActive, sourceBytes, activePages, isExporting, fileName, onDownloadReady]);

  return (
    <div className="space-y-5">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          handleFileChange(e.target.files);
          e.target.value = '';
        }}
      />

      {!sourceBytes ? (
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            handleFileChange(e.dataTransfer.files);
          }}
          className="studio-dots rounded-2xl border-2 border-dashed border-slate-300/90 px-6 py-16 text-center shadow-sm"
        >
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200/80 bg-white text-blue-700 shadow-sm">
            <FileStack className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-slate-900">
            Susun Ulang, Putar & Hapus Halaman PDF
          </h2>
          <p className="mt-1 text-sm text-slate-500 max-w-lg mx-auto">
            Perbaiki halaman scan yang terbalik/miring, hapus halaman kosong, balik urutan halaman, atau tukar posisi halaman dengan mudah langsung di browser.
          </p>

          {loadingProgress ? (
            <div className="mt-6 max-w-xs mx-auto space-y-2">
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>{loadingProgress.label}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {loadingProgress.percent}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full bg-blue-700 transition-all duration-150"
                  style={{ width: `${loadingProgress.percent}%` }}
                />
              </div>
            </div>
          ) : (
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap shadow-xs"
              >
                <Upload className="h-4 w-4" />
                <span>Pilih File PDF</span>
              </button>
              <button
                type="button"
                onClick={handleLoadSamplePdf}
                className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>Coba Pakai PDF Contoh</span>
              </button>
            </div>
          )}

          {notice && <p className="mt-4 text-xs font-medium text-rose-600">{notice}</p>}
        </div>
      ) : (
        <section className="card-elevated overflow-hidden">
          {/* Header Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-slate-900">{fileName}</p>
              <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                {activePages.length} halaman aktif (asli {totalSourcePages} hal.) ·{' '}
                {formatBytes(fileSize)}
                {hasChanges ? ' · Ada perubahan' : ''}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                Ganti PDF
              </button>
              <button
                type="button"
                disabled={isExporting || activePages.length === 0}
                onClick={handleExportPdf}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" />
                <span>{isExporting ? 'Menyimpan...' : 'Simpan & Unduh PDF'}</span>
              </button>
            </div>
          </div>

          {/* Bulk Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/80 px-5 py-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setActivePages((prev) =>
                    prev.map((p) => ({ ...p, rotationDelta: normalizeDeg(p.rotationDelta + 90) }))
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <RotateCw className="h-3.5 w-3.5" />
                Putar Semua +90°
              </button>
              <button
                type="button"
                onClick={() => setActivePages((prev) => [...prev].reverse())}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <ArrowLeftRight className="h-3.5 w-3.5" />
                Balik Urutan
              </button>
              <button
                type="button"
                onClick={() => {
                  setActivePages(initialSnapshot.map((p) => ({ ...p })));
                  setDeletedPages([]);
                  setNotice(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Reset Semua
              </button>
            </div>

            {deletedPages.length > 0 && (
              <button
                type="button"
                onClick={restoreDeletedAll}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-100 whitespace-nowrap"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Pulihkan {deletedPages.length} Halaman Terhapus
              </button>
            )}
          </div>

          {loadingProgress && (
            <div className="border-b border-slate-100 bg-blue-50/50 px-5 py-3 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-slate-700">
                <span>{loadingProgress.label}</span>
                <span className="font-mono font-semibold tabular-nums">
                  {loadingProgress.percent}%
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full bg-blue-700 transition-all duration-150"
                  style={{ width: `${loadingProgress.percent}%` }}
                />
              </div>
            </div>
          )}

          {/* Page Thumbnails Grid */}
          <div className="p-5 sm:p-6 bg-slate-100/60">
            <p className="mb-4 text-xs text-slate-500">
              Tips: Seret & lepas kartu halaman untuk mengubah urutan, atau gunakan tombol panah kiri/kanan pada masing-masing kartu.
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4">
              {activePages.map((pg, idx) => {
                const isDragged = draggedId === pg.id;
                const isDragOver = dragOverId === pg.id && draggedId !== pg.id;
                return (
                  <div
                    key={pg.id}
                    draggable
                    onDragStart={() => setDraggedId(pg.id)}
                    onDragEnd={() => {
                      setDraggedId(null);
                      setDragOverId(null);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      if (dragOverId !== pg.id) setDragOverId(pg.id);
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      handleDropReorder(pg.id);
                    }}
                    className={`group rounded-xl border bg-white p-2.5 shadow-2xs transition-all cursor-grab active:cursor-grabbing ${
                      isDragOver
                        ? 'border-blue-600 ring-2 ring-blue-300'
                        : isDragged
                          ? 'border-blue-400 opacity-50'
                          : 'border-slate-200 hover:border-slate-300'
                    }`}
                  >
                    {/* Header Badge */}
                    <div className="flex items-center justify-between gap-1 pb-2">
                      <span className="font-mono text-xs font-bold text-slate-900 tabular-nums">
                        Hal. {idx + 1}
                      </span>
                      <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                        Asli #{pg.originalPageNum}
                        {pg.rotationDelta !== 0 ? ` · ${pg.rotationDelta}°` : ''}
                      </span>
                    </div>

                    {/* Square Preview Stage so 90°/270° rotated pages never clip */}
                    <div className="aspect-square w-full rounded-lg border border-slate-100 bg-slate-50 p-2 flex items-center justify-center overflow-hidden">
                      <img
                        src={pg.thumbnailUrl}
                        alt={`Halaman ${idx + 1}`}
                        draggable={false}
                        className="max-h-full max-w-full object-contain shadow-xs transition-transform duration-200"
                        style={{ transform: `rotate(${pg.rotationDelta}deg)` }}
                      />
                    </div>

                    {/* Action Controls */}
                    <div className="mt-2.5 grid grid-cols-5 gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => movePage(idx, -1)}
                        title="Geser ke kiri"
                        aria-label="Geser ke kiri"
                        className="flex items-center justify-center rounded-md border border-slate-200 bg-white py-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === activePages.length - 1}
                        onClick={() => movePage(idx, 1)}
                        title="Geser ke kanan"
                        aria-label="Geser ke kanan"
                        className="flex items-center justify-center rounded-md border border-slate-200 bg-white py-1.5 text-slate-600 hover:bg-slate-50 disabled:opacity-30"
                      >
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => rotatePage(pg.id, -90)}
                        title="Putar kiri 90°"
                        aria-label="Putar kiri 90 derajat"
                        className="flex items-center justify-center rounded-md border border-slate-200 bg-white py-1.5 text-slate-600 hover:bg-slate-50"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => rotatePage(pg.id, 90)}
                        title="Putar kanan 90°"
                        aria-label="Putar kanan 90 derajat"
                        className="flex items-center justify-center rounded-md border border-slate-200 bg-white py-1.5 text-slate-600 hover:bg-slate-50"
                      >
                        <RotateCw className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => deletePage(pg.id)}
                        title="Hapus halaman"
                        aria-label="Hapus halaman"
                        className="flex items-center justify-center rounded-md border border-slate-200 bg-white py-1.5 text-slate-500 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => duplicatePage(idx)}
                      className="mt-1.5 w-full inline-flex items-center justify-center gap-1 rounded-md border border-slate-100 bg-slate-50 py-1 text-[10.5px] font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                    >
                      <CopyPlus className="h-3 w-3" />
                      <span>Duplikat</span>
                    </button>
                  </div>
                );
              })}
            </div>
          </div>

          {notice && (
            <div className="border-t border-slate-100 px-5 py-3 bg-white">
              <p className="text-xs font-medium text-blue-800">{notice}</p>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
