import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PDFDocument, rgb } from 'pdf-lib';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  PenTool,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { formatBytes } from '../utils/format';
import { renderPdfPagePreview } from '../utils/pdfCompress';

interface PdfSignPanelProps {
  isActive?: boolean;
  onDownloadReady?: (action: { label: string; onClick: () => void } | null) => void;
}

interface LoadedSignPdf {
  name: string;
  size: number;
  bytes: Uint8Array;
  pageCount: number;
}

type SignatureInputTab = 'draw' | 'upload';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Converts a white-paper uploaded signature photo into a crisp transparent PNG data URL.
 */
function stripWhiteBackgroundFromSignature(img: HTMLImageElement, threshold = 215): string {
  const maxW = 900;
  const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';
  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  for (let i = 0; i < d.length; i += 4) {
    const brightness = (d[i] + d[i + 1] + d[i + 2]) / 3;
    if (brightness >= threshold) {
      d[i + 3] = 0;
    } else if (brightness > threshold - 45) {
      const alpha = Math.round(((threshold - brightness) / 45) * 255);
      d[i + 3] = Math.min(d[i + 3], alpha);
    }
  }
  ctx.putImageData(imgData, 0, 0);
  return canvas.toDataURL('image/png');
}

export const PdfSignPanel: React.FC<PdfSignPanelProps> = ({
  isActive = true,
  onDownloadReady,
}) => {
  const [pdfFile, setPdfFile] = useState<LoadedSignPdf | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pagePreview, setPagePreview] = useState<{
    dataUrl: string;
    widthPt: number;
    heightPt: number;
  } | null>(null);

  // Signature state
  const [sigMode, setSigMode] = useState<SignatureInputTab>('draw');
  const [penColor, setPenColor] = useState('#0f172a');
  const [penWidth, setPenWidth] = useState(3);
  const [sigDataUrl, setSigDataUrl] = useState<string | null>(null);
  const [hasDrawnInk, setHasDrawnInk] = useState(false);

  // Placement state (percentage relative to page center of signature box)
  const [posXPercent, setPosXPercent] = useState(74);
  const [posYPercent, setPosYPercent] = useState(80);
  const [sigWidthPercent, setSigWidthPercent] = useState(24);
  const [signerCaption, setSignerCaption] = useState('');
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [noticeMsg, setNoticeMsg] = useState<string | null>(null);

  const pdfInputRef = useRef<HTMLInputElement | null>(null);
  const sigUploadRef = useRef<HTMLInputElement | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const pageContainerRef = useRef<HTMLDivElement | null>(null);
  const isDrawingRef = useRef(false);
  const lastPointRef = useRef<{ x: number; y: number } | null>(null);
  const isDraggingSigRef = useRef(false);

  // Render preview of active PDF page
  useEffect(() => {
    if (!pdfFile) {
      setPagePreview(null);
      return;
    }
    let cancelled = false;
    renderPdfPagePreview(pdfFile.bytes, currentPage, 1.5).then((res) => {
      if (!cancelled && res) {
        setPagePreview({
          dataUrl: res.dataUrl,
          widthPt: res.widthPt,
          heightPt: res.heightPt,
        });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [pdfFile, currentPage]);

  const handleLoadPdf = async (files: FileList | null) => {
    if (!files || !files[0]) return;
    const file = files[0];
    if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
      setErrorMsg('Pilih file berformat PDF (.pdf).');
      return;
    }
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const pageCount = doc.getPageCount();
      setPdfFile({
        name: file.name,
        size: file.size,
        bytes,
        pageCount,
      });
      setCurrentPage(1);
    } catch {
      setErrorMsg('File PDF tidak dapat dibuka atau dilindungi sandi.');
    }
  };

  // --- Drawing Pad Handlers ---
  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const syncCanvasToDataUrl = () => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    setSigDataUrl(canvas.toDataURL('image/png'));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    isDrawingRef.current = true;
    const pt = getCanvasPoint(e);
    lastPointRef.current = pt;

    const canvas = drawCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (ctx) {
      ctx.fillStyle = penColor;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, penWidth * 0.75, 0, Math.PI * 2);
      ctx.fill();
    }
    setHasDrawnInk(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current || !lastPointRef.current) return;
    const canvas = drawCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return;

    const pt = getCanvasPoint(e);
    ctx.strokeStyle = penColor;
    ctx.lineWidth = penWidth * 1.8;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(lastPointRef.current.x, lastPointRef.current.y);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();

    lastPointRef.current = pt;
  };

  const handlePointerUp = () => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    lastPointRef.current = null;
    syncCanvasToDataUrl();
  };

  const clearDrawingPad = () => {
    const canvas = drawCanvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    }
    setHasDrawnInk(false);
    setSigDataUrl(null);
  };

  const handleUploadSignatureImage = (files: FileList | null) => {
    if (!files || !files[0]) return;
    const file = files[0];
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Pilih file gambar tanda tangan (PNG atau JPG).');
      return;
    }
    setErrorMsg(null);
    const reader = new FileReader();
    reader.onload = () => {
      const src = typeof reader.result === 'string' ? reader.result : '';
      if (!src) return;
      const img = new Image();
      img.onload = () => {
        const cleaned = stripWhiteBackgroundFromSignature(img);
        if (cleaned) {
          setSigDataUrl(cleaned);
          setSigMode('upload');
        }
      };
      img.src = src;
    };
    reader.readAsDataURL(file);
  };

  // Click or drag on PDF page preview to position signature
  const updatePositionFromPointer = (clientX: number, clientY: number) => {
    const container = pageContainerRef.current;
    if (!container) return;
    const rect = container.getBoundingClientRect();
    const rx = ((clientX - rect.left) / rect.width) * 100;
    const ry = ((clientY - rect.top) / rect.height) * 100;
    setPosXPercent(Math.max(8, Math.min(92, Math.round(rx))));
    setPosYPercent(Math.max(8, Math.min(94, Math.round(ry))));
  };

  const handleApplyAndDownloadPdf = useCallback(async () => {
    if (!pdfFile || !sigDataUrl) return;
    setBusy(true);
    setErrorMsg(null);
    setNoticeMsg(null);
    try {
      const doc = await PDFDocument.load(pdfFile.bytes, { ignoreEncryption: true });
      const pngBytes = await fetch(sigDataUrl).then((r) => r.arrayBuffer());
      const embeddedSig = await doc.embedPng(pngBytes);

      const page = doc.getPage(Math.max(0, Math.min(currentPage - 1, doc.getPageCount() - 1)));
      const { width: pageW, height: pageH } = page.getSize();

      const drawW = (sigWidthPercent / 100) * pageW;
      const aspect = embeddedSig.height / Math.max(1, embeddedSig.width);
      const drawH = drawW * aspect;

      const centerX = (posXPercent / 100) * pageW;
      const centerYTopDown = (posYPercent / 100) * pageH;
      const pdfBottomLeftX = Math.max(8, Math.min(pageW - drawW - 8, centerX - drawW / 2));
      const pdfBottomLeftY = Math.max(
        16,
        Math.min(pageH - drawH - 8, pageH - centerYTopDown - drawH / 2)
      );

      page.drawImage(embeddedSig, {
        x: pdfBottomLeftX,
        y: pdfBottomLeftY,
        width: drawW,
        height: drawH,
      });

      if (signerCaption.trim()) {
        page.drawText(signerCaption.trim(), {
          x: pdfBottomLeftX,
          y: Math.max(6, pdfBottomLeftY - 12),
          size: 9.5,
          color: rgb(0.15, 0.2, 0.28),
        });
      }

      const signedBytes = await doc.save({ useObjectStreams: true });
      const blob = new Blob([new Uint8Array(signedBytes)], { type: 'application/pdf' });
      const baseName = pdfFile.name.replace(/\.pdf$/i, '');
      triggerDownload(blob, `${baseName}-ttd.pdf`);
      setNoticeMsg(`Tanda tangan berhasil dibubuhkan di halaman ${currentPage} dan diunduh.`);
    } catch {
      setErrorMsg('Gagal membubuhkan tanda tangan ke file PDF ini.');
    } finally {
      setBusy(false);
    }
  }, [pdfFile, sigDataUrl, currentPage, posXPercent, posYPercent, sigWidthPercent, signerCaption]);

  useEffect(() => {
    if (!onDownloadReady || !isActive) return;
    if (pdfFile && sigDataUrl) {
      onDownloadReady({
        label: 'Simpan PDF Bertanda Tangan',
        onClick: handleApplyAndDownloadPdf,
      });
    } else {
      onDownloadReady(null);
    }
    return () => onDownloadReady(null);
  }, [isActive, pdfFile, sigDataUrl, handleApplyAndDownloadPdf, onDownloadReady]);

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-12 items-start">
      <input
        ref={pdfInputRef}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => {
          handleLoadPdf(e.target.files);
          e.target.value = '';
        }}
      />
      <input
        ref={sigUploadRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          handleUploadSignatureImage(e.target.files);
          e.target.value = '';
        }}
      />

      {/* Left: PDF Page Preview & Interactive Signature Placement */}
      <div className="space-y-4 xl:col-span-7">
        {!pdfFile ? (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleLoadPdf(e.dataTransfer.files);
            }}
            className="studio-dots rounded-2xl border-2 border-dashed border-slate-300/90 px-6 py-16 text-center shadow-sm"
          >
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-slate-200/80 bg-white text-blue-700 shadow-sm">
              <PenTool className="h-6 w-6" />
            </div>
            <h2 className="mt-4 text-base font-semibold text-slate-900">
              Bubuhkan Tanda Tangan di PDF Secara Lokal
            </h2>
            <p className="mt-1 text-sm text-slate-500 max-w-md mx-auto">
              Aman untuk kontrak, surat pernyataan, ijazah, atau dokumen penting karena file PDF diproses 100% di browser tanpa diunggah ke server mana pun.
            </p>
            <div className="mt-6 flex justify-center">
              <button
                type="button"
                onClick={() => pdfInputRef.current?.click()}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 whitespace-nowrap transition-colors shadow-xs"
              >
                <Upload className="h-4 w-4" />
                <span>Pilih Dokumen PDF</span>
              </button>
            </div>
          </div>
        ) : (
          <section className="card-elevated overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold text-slate-900">{pdfFile.name}</p>
                  <span className="inline-flex items-center gap-1 rounded-md border border-emerald-200/70 bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
                    <ShieldCheck className="h-3 w-3" />
                    <span>Lokal Privat</span>
                  </span>
                </div>
                <p className="mt-0.5 font-mono text-xs text-slate-500 tabular-nums">
                  {pdfFile.pageCount} halaman · {formatBytes(pdfFile.size)}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => pdfInputRef.current?.click()}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap"
                >
                  Ganti PDF
                </button>
                <button
                  type="button"
                  disabled={!sigDataUrl || busy}
                  onClick={handleApplyAndDownloadPdf}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>{busy ? 'Menyimpan...' : 'Simpan PDF'}</span>
                </button>
              </div>
            </div>

            {/* Page Navigation */}
            {pdfFile.pageCount > 1 && (
              <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 text-xs">
                <span className="font-medium text-slate-600">
                  Pilih halaman tempat tanda tangan akan ditempel:
                </span>
                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                    aria-label="Halaman sebelumnya"
                    className="rounded border border-slate-200 bg-white p-1 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    Hal {currentPage} / {pdfFile.pageCount}
                  </span>
                  <button
                    type="button"
                    disabled={currentPage >= pdfFile.pageCount}
                    onClick={() => setCurrentPage((p) => Math.min(pdfFile.pageCount, p + 1))}
                    aria-label="Halaman berikutnya"
                    className="rounded border border-slate-200 bg-white p-1 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}

            {/* Interactive PDF Page Stage */}
            <div className="studio-mat p-5 flex flex-col items-center justify-center">
              {pagePreview ? (
                <div
                  ref={pageContainerRef}
                  onPointerDown={(e) => {
                    if (!sigDataUrl) return;
                    isDraggingSigRef.current = true;
                    e.currentTarget.setPointerCapture(e.pointerId);
                    updatePositionFromPointer(e.clientX, e.clientY);
                  }}
                  onPointerMove={(e) => {
                    if (!isDraggingSigRef.current || !sigDataUrl) return;
                    updatePositionFromPointer(e.clientX, e.clientY);
                  }}
                  onPointerUp={() => {
                    isDraggingSigRef.current = false;
                  }}
                  className="relative inline-block cursor-crosshair select-none overflow-hidden rounded shadow-xl bg-white"
                >
                  <img
                    src={pagePreview.dataUrl}
                    alt={`Halaman ${currentPage}`}
                    referrerPolicy="no-referrer"
                    draggable={false}
                    className="block max-h-[540px] w-auto max-w-full"
                  />

                  {sigDataUrl && (
                    <div
                      style={{
                        left: `${posXPercent}%`,
                        top: `${posYPercent}%`,
                        width: `${sigWidthPercent}%`,
                        transform: 'translate(-50%, -50%)',
                      }}
                      className="pointer-events-none absolute border border-dashed border-blue-600/80 bg-blue-500/5 rounded p-1"
                    >
                      <img
                        src={sigDataUrl}
                        alt="Pratinjau tanda tangan"
                        className="w-full h-auto object-contain"
                      />
                      {signerCaption.trim() && (
                        <p className="mt-0.5 text-[10px] font-medium text-slate-800 truncate">
                          {signerCaption.trim()}
                        </p>
                      )}
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-20 text-xs text-slate-300">Memuat pratinjau halaman PDF...</div>
              )}
              <p className="mt-3 text-xs text-slate-300 text-center">
                {sigDataUrl
                  ? 'Klik atau geser di atas dokumen untuk memindahkan posisi tanda tangan.'
                  : 'Buat atau unggah tanda tangan di panel kanan terlebih dahulu.'}
              </p>
            </div>
          </section>
        )}

        {errorMsg && <p className="text-xs font-medium text-red-600">{errorMsg}</p>}
        {noticeMsg && (
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5" />
            <span>{noticeMsg}</span>
          </p>
        )}
      </div>

      {/* Right: Signature Creator & Placement Settings */}
      <aside className="card-elevated p-6 space-y-5 xl:col-span-5">
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-50 font-mono text-xs font-bold text-blue-700">
                1
              </span>
              <h3 className="text-sm font-semibold text-slate-900">Buat Tanda Tangan</h3>
            </div>
            <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setSigMode('draw')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  sigMode === 'draw' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Gambar
              </button>
              <button
                type="button"
                onClick={() => setSigMode('upload')}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  sigMode === 'upload' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                Unggah Foto
              </button>
            </div>
          </div>

          {sigMode === 'draw' ? (
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-2">
                <canvas
                  ref={drawCanvasRef}
                  width={560}
                  height={210}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerCancel={handlePointerUp}
                  className="w-full h-36 rounded-lg bg-white border border-slate-200/80 touch-none cursor-crosshair"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {[
                    { hex: '#0f172a', label: 'Hitam' },
                    { hex: '#1d4ed8', label: 'Biru' },
                    { hex: '#334155', label: 'Abu' },
                  ].map((ink) => (
                    <button
                      key={ink.hex}
                      type="button"
                      onClick={() => setPenColor(ink.hex)}
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium ${
                        penColor === ink.hex
                          ? 'border-blue-700 bg-blue-50 text-blue-900'
                          : 'border-slate-200 bg-white text-slate-700'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ backgroundColor: ink.hex }}
                      />
                      <span>{ink.label}</span>
                    </button>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={clearDrawingPad}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 hover:text-red-600"
                >
                  <Eraser className="h-3.5 w-3.5" />
                  <span>Bersihkan</span>
                </button>
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1">
                  <span className="text-slate-600">Ketebalan Tinta</span>
                  <span className="font-mono font-semibold tabular-nums">{penWidth} px</span>
                </div>
                <input
                  type="range"
                  min={1.5}
                  max={6}
                  step={0.5}
                  value={penWidth}
                  onChange={(e) => setPenWidth(parseFloat(e.target.value))}
                  className="w-full accent-blue-700"
                />
              </div>
              {!hasDrawnInk && !sigDataUrl && (
                <p className="text-xs text-slate-500">
                  Coretkan tanda tangan langsung di kotak putih di atas.
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4 text-center">
                <p className="text-xs text-slate-600 mb-3">
                  Unggah foto tanda tangan di kertas putih (atau PNG transparan). Latar putih otomatis dibersihkan.
                </p>
                <button
                  type="button"
                  onClick={() => sigUploadRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 hover:bg-slate-50"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Pilih Gambar TTD / Stempel</span>
                </button>
              </div>
              {sigDataUrl && (
                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-white p-2.5">
                  <img
                    src={sigDataUrl}
                    alt="Tanda tangan terpilih"
                    className="h-12 max-w-[180px] object-contain"
                  />
                  <button
                    type="button"
                    onClick={() => setSigDataUrl(null)}
                    className="p-1.5 text-slate-400 hover:text-red-600"
                    aria-label="Hapus gambar tanda tangan"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="pt-4 border-t border-slate-100 space-y-4">
          <div className="flex items-center gap-2">
            <span className="flex h-6 w-6 items-center justify-center rounded-md bg-blue-50 font-mono text-xs font-bold text-blue-700">
              2
            </span>
            <h3 className="text-sm font-semibold text-slate-900">Ukuran & Keterangan</h3>
          </div>

          <div>
            <div className="flex justify-between text-xs mb-1">
              <span className="font-medium text-slate-600">Lebar Tanda Tangan di Halaman</span>
              <span className="font-mono font-semibold tabular-nums">{sigWidthPercent}%</span>
            </div>
            <input
              type="range"
              min={10}
              max={45}
              step={1}
              value={sigWidthPercent}
              onChange={(e) => setSigWidthPercent(Number(e.target.value))}
              className="w-full accent-blue-700"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1.5">
              Nama / Tanggal di Bawah TTD (Opsional)
            </label>
            <input
              type="text"
              value={signerCaption}
              onChange={(e) => setSignerCaption(e.target.value)}
              placeholder="Contoh: Jakarta, 12 Des 2026 — Nadia Putri"
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
            />
          </div>

          <button
            type="button"
            disabled={!pdfFile || !sigDataUrl || busy}
            onClick={handleApplyAndDownloadPdf}
            className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-40 whitespace-nowrap transition-colors"
          >
            <Download className="h-4 w-4" />
            <span>{busy ? 'Memproses PDF...' : 'Tempelkan & Unduh PDF'}</span>
          </button>
        </div>
      </aside>
    </div>
  );
};
