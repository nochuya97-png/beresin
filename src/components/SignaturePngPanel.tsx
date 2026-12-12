import React, { useEffect, useRef, useState } from 'react';
import { Download, Eraser, PenTool, RotateCcw } from 'lucide-react';

interface SignaturePngPanelProps {
  isActive: boolean;
  onDownloadReady?: (action: { label: string; onClick: () => void } | null) => void;
}

interface StrokePt {
  x: number;
  y: number;
}

interface DrawnStroke {
  color: string;
  width: number;
  points: StrokePt[];
}

const PEN_COLORS = [
  { id: 'ink', label: 'Hitam Tinta', hex: '#0F172A' },
  { id: 'blue', label: 'Biru Pena', hex: '#1D4ED8' },
  { id: 'navy', label: 'Biru Resmi', hex: '#1E3A8A' },
  { id: 'red', label: 'Merah Stempel', hex: '#991B1B' },
];

export const SignaturePngPanel: React.FC<SignaturePngPanelProps> = ({
  isActive,
  onDownloadReady,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const [strokes, setStrokes] = useState<DrawnStroke[]>([]);
  const [activeStroke, setActiveStroke] = useState<DrawnStroke | null>(null);
  const [penColor, setPenColor] = useState<string>('#0F172A');
  const [penWidth, setPenWidth] = useState<number>(4);
  const [autoTrim, setAutoTrim] = useState<boolean>(true);
  const [showGuideLine, setShowGuideLine] = useState<boolean>(true);

  const drawAllStrokes = (
    ctx: CanvasRenderingContext2D,
    width: number,
    height: number,
    allStrokes: DrawnStroke[]
  ) => {
    ctx.clearRect(0, 0, width, height);
    for (const s of allStrokes) {
      if (s.points.length === 0) continue;
      ctx.save();
      ctx.strokeStyle = s.color;
      ctx.fillStyle = s.color;
      ctx.lineWidth = s.width;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      if (s.points.length === 1) {
        ctx.beginPath();
        ctx.arc(s.points[0].x * width, s.points[0].y * height, s.width / 2, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(s.points[0].x * width, s.points[0].y * height);
        for (let i = 1; i < s.points.length - 1; i++) {
          const xc = ((s.points[i].x + s.points[i + 1].x) / 2) * width;
          const yc = ((s.points[i].y + s.points[i + 1].y) / 2) * height;
          ctx.quadraticCurveTo(s.points[i].x * width, s.points[i].y * height, xc, yc);
        }
        const last = s.points[s.points.length - 1];
        ctx.lineTo(last.x * width, last.y * height);
        ctx.stroke();
      }
      ctx.restore();
    }
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const list = activeStroke ? [...strokes, activeStroke] : strokes;
    drawAllStrokes(ctx, canvas.width, canvas.height, list);
  }, [strokes, activeStroke]);

  const getPt = (e: React.PointerEvent<HTMLCanvasElement>): StrokePt => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const handleDownloadPng = () => {
    if (strokes.length === 0) return;
    const hiCanvas = document.createElement('canvas');
    const W = 1400;
    const H = 640;
    hiCanvas.width = W;
    hiCanvas.height = H;
    const ctx = hiCanvas.getContext('2d');
    if (!ctx) return;

    const scaledStrokes = strokes.map((s) => ({
      ...s,
      width: s.width * 1.75,
    }));
    drawAllStrokes(ctx, W, H, scaledStrokes);

    let outCanvas = hiCanvas;

    if (autoTrim) {
      const imgData = ctx.getImageData(0, 0, W, H).data;
      let minX = W;
      let minY = H;
      let maxX = 0;
      let maxY = 0;
      let found = false;

      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const alpha = imgData[(y * W + x) * 4 + 3];
          if (alpha > 8) {
            found = true;
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }

      if (found) {
        const pad = 28;
        const sx = Math.max(0, minX - pad);
        const sy = Math.max(0, minY - pad);
        const sw = Math.min(W - sx, maxX - minX + pad * 2);
        const sh = Math.min(H - sy, maxY - minY + pad * 2);
        const trimmed = document.createElement('canvas');
        trimmed.width = sw;
        trimmed.height = sh;
        const tCtx = trimmed.getContext('2d');
        if (tCtx) {
          tCtx.drawImage(hiCanvas, sx, sy, sw, sh, 0, 0, sw, sh);
          outCanvas = trimmed;
        }
      }
    }

    const link = document.createElement('a');
    link.href = outCanvas.toDataURL('image/png');
    link.download = `beresin-ttd-transparan-${Date.now()}.png`;
    link.click();
  };

  useEffect(() => {
    if (!isActive || !onDownloadReady) return;
    if (strokes.length > 0) {
      onDownloadReady({
        label: 'Unduh TTD PNG Transparan',
        onClick: handleDownloadPng,
      });
    } else {
      onDownloadReady(null);
    }
  }, [isActive, strokes, autoTrim, onDownloadReady]);

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
      <div className="xl:col-span-8 card-elevated p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <PenTool className="h-4 w-4 text-blue-700" />
              Papan Tanda Tangan PNG Transparan
            </h2>
            <p className="text-xs text-slate-500">
              Goreskan tanda tangan pakai jari, mouse, atau stylus. Latar otomatis transparan tanpa kotak putih.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={strokes.length === 0}
              onClick={() => setStrokes((prev) => prev.slice(0, -1))}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Urungkan
            </button>
            <button
              type="button"
              disabled={strokes.length === 0}
              onClick={() => setStrokes([])}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-40"
            >
              <Eraser className="h-3.5 w-3.5" />
              Hapus
            </button>
          </div>
        </div>

        {/* Transparent checkerboard canvas box */}
        <div
          className="relative rounded-2xl border border-slate-200 overflow-hidden"
          style={{
            backgroundColor: '#ffffff',
            backgroundImage:
              'linear-gradient(45deg, #f1f5f9 25%, transparent 25%), linear-gradient(-45deg, #f1f5f9 25%, transparent 25%), linear-gradient(45deg, transparent 75%, #f1f5f9 75%), linear-gradient(-45deg, transparent 75%, #f1f5f9 75%)',
            backgroundSize: '20px 20px',
            backgroundPosition: '0 0, 0 10px, 10px -10px, -10px 0',
          }}
        >
          {showGuideLine && (
            <div className="pointer-events-none absolute inset-x-10 bottom-[26%] border-b border-dashed border-slate-300" />
          )}
          {strokes.length === 0 && !activeStroke && (
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <p className="text-xs font-medium text-slate-400">
                Tulis tanda tangan Anda di area ini...
              </p>
            </div>
          )}
          <canvas
            ref={canvasRef}
            width={900}
            height={420}
            onPointerDown={(e) => {
              e.currentTarget.setPointerCapture(e.pointerId);
              const pt = getPt(e);
              setActiveStroke({ color: penColor, width: penWidth, points: [pt] });
            }}
            onPointerMove={(e) => {
              if (!activeStroke) return;
              const pt = getPt(e);
              setActiveStroke((prev) =>
                prev ? { ...prev, points: [...prev.points, pt] } : null
              );
            }}
            onPointerUp={() => {
              if (activeStroke) {
                setStrokes((prev) => [...prev, activeStroke]);
                setActiveStroke(null);
              }
            }}
            className="block w-full h-auto cursor-crosshair touch-none"
          />
        </div>
      </div>

      <aside className="xl:col-span-4 card-elevated p-5 space-y-5">
        <div>
          <label className="block text-xs font-bold text-slate-800 mb-2">Warna Tinta</label>
          <div className="grid grid-cols-2 gap-2">
            {PEN_COLORS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setPenColor(c.hex)}
                className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
                  penColor === c.hex
                    ? 'border-blue-600 bg-blue-50 text-blue-900'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                <span
                  className="h-3.5 w-3.5 rounded-full border border-slate-300 shrink-0"
                  style={{ backgroundColor: c.hex }}
                />
                {c.label}
              </button>
            ))}
          </div>
        </div>

        <div>
          <div className="flex justify-between text-xs mb-1">
            <span className="font-bold text-slate-800">Ketebalan Goresan</span>
            <span className="font-mono tabular-nums text-slate-600">{penWidth} px</span>
          </div>
          <input
            type="range"
            min={2}
            max={12}
            step={0.5}
            value={penWidth}
            onChange={(e) => setPenWidth(parseFloat(e.target.value))}
            className="w-full accent-blue-700"
          />
        </div>

        <div className="space-y-2.5 border-t border-slate-100 pt-4">
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={autoTrim}
              onChange={(e) => setAutoTrim(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            Potong otomatis ruang kosong di tepi tanda tangan (Auto-Trim)
          </label>
          <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={showGuideLine}
              onChange={(e) => setShowGuideLine(e.target.checked)}
              className="rounded border-slate-300 text-blue-600"
            />
            Tampilkan garis bantu dasar (tidak ikut terekspor)
          </label>
        </div>

        <button
          type="button"
          disabled={strokes.length === 0}
          onClick={handleDownloadPng}
          className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-blue-700 px-4 py-3 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-40"
        >
          <Download className="h-4 w-4" />
          Unduh PNG Tanpa Latar Belakang
        </button>
        <p className="text-[11px] text-slate-500 leading-relaxed">
          File PNG transparan ini siap langsung disisipkan ke Microsoft Word, Google Docs, maupun Canva.
        </p>
      </aside>
    </div>
  );
};
