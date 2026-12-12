import React, { useEffect, useRef, useState } from 'react';
import {
  Download,
  Music,
  Pause,
  Play,
  RotateCcw,
  Scissors,
  Upload,
  Volume2,
} from 'lucide-react';

interface AudioTrimmerPanelProps {
  isActive: boolean;
  onDownloadReady?: (action: { label: string; onClick: () => void } | null) => void;
}

function formatTimeSec(sec: number): string {
  const safe = Math.max(0, sec);
  const mins = Math.floor(safe / 60);
  const rem = safe - mins * 60;
  return `${mins}:${rem < 10 ? '0' : ''}${rem.toFixed(1)}`;
}

function writeString(view: DataView, offset: number, str: string) {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

function encodeAudioBufferToWav(
  buffer: AudioBuffer,
  startSec: number,
  endSec: number,
  fadeInSec: number,
  fadeOutSec: number,
  gainFactor: number
): Blob {
  const sampleRate = buffer.sampleRate;
  const numChannels = Math.min(2, buffer.numberOfChannels);
  const startSample = Math.max(0, Math.floor(startSec * sampleRate));
  const endSample = Math.min(buffer.length, Math.ceil(endSec * sampleRate));
  const frameCount = Math.max(1, endSample - startSample);

  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataByteLength = frameCount * blockAlign;
  const arrayBuffer = new ArrayBuffer(44 + dataByteLength);
  const view = new DataView(arrayBuffer);

  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataByteLength, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, dataByteLength, true);

  const channels: Float32Array[] = [];
  for (let c = 0; c < numChannels; c++) {
    channels.push(buffer.getChannelData(c));
  }

  const fadeInSamples = Math.round(fadeInSec * sampleRate);
  const fadeOutSamples = Math.round(fadeOutSec * sampleRate);

  let offset = 44;
  for (let i = 0; i < frameCount; i++) {
    let env = gainFactor;
    if (fadeInSamples > 0 && i < fadeInSamples) {
      env *= i / fadeInSamples;
    }
    const distFromEnd = frameCount - 1 - i;
    if (fadeOutSamples > 0 && distFromEnd < fadeOutSamples) {
      env *= distFromEnd / fadeOutSamples;
    }

    for (let c = 0; c < numChannels; c++) {
      const sampleVal = Math.max(-1, Math.min(1, channels[c][startSample + i] * env));
      view.setInt16(offset, sampleVal < 0 ? sampleVal * 0x8000 : sampleVal * 0x7fff, true);
      offset += 2;
    }
  }

  return new Blob([arrayBuffer], { type: 'audio/wav' });
}

export const AudioTrimmerPanel: React.FC<AudioTrimmerPanelProps> = ({
  isActive,
  onDownloadReady,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const sourceNodeRef = useRef<AudioBufferSourceNode | null>(null);
  const rafRef = useRef<number | null>(null);

  const [audioName, setAudioName] = useState<string>('');
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [peaks, setPeaks] = useState<number[]>([]);
  const [startSec, setStartSec] = useState<number>(0);
  const [endSec, setEndSec] = useState<number>(0);
  const [fadeInSec, setFadeInSec] = useState<number>(0.5);
  const [fadeOutSec, setFadeOutSec] = useState<number>(1.0);
  const [volumePct, setVolumePct] = useState<number>(100);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playheadSec, setPlayheadSec] = useState<number>(0);
  const [isDecoding, setIsDecoding] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const stopPlayback = () => {
    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.stop();
        sourceNodeRef.current.disconnect();
      } catch {
        // Ignore already stopped
      }
      sourceNodeRef.current = null;
    }
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setIsPlaying(false);
  };

  useEffect(() => {
    return () => {
      stopPlayback();
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
      }
    };
  }, []);

  useEffect(() => {
    if (!isActive && isPlaying) {
      stopPlayback();
    }
  }, [isActive, isPlaying]);

  const computePeaks = (buf: AudioBuffer, bars = 140): number[] => {
    const ch = buf.getChannelData(0);
    const step = Math.max(1, Math.floor(ch.length / bars));
    const out: number[] = [];
    for (let i = 0; i < bars; i++) {
      let maxVal = 0;
      const base = i * step;
      for (let j = 0; j < step && base + j < ch.length; j += Math.max(1, Math.floor(step / 24))) {
        const v = Math.abs(ch[base + j]);
        if (v > maxVal) maxVal = v;
      }
      out.push(maxVal);
    }
    return out;
  };

  const handleLoadAudio = async (file: File | undefined) => {
    if (!file) return;
    stopPlayback();
    setIsDecoding(true);
    setErrorMsg(null);
    try {
      const arrayBuf = await file.arrayBuffer();
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
        audioCtxRef.current = new Ctx();
      }
      const decoded = await audioCtxRef.current.decodeAudioData(arrayBuf);
      setAudioBuffer(decoded);
      setAudioName(file.name.replace(/\.[^/.]+$/, '') || 'audio-beresin');
      setPeaks(computePeaks(decoded));
      setStartSec(0);
      setEndSec(Number(decoded.duration.toFixed(1)));
      setPlayheadSec(0);
    } catch {
      setErrorMsg('Format audio tidak didukung atau file rusak. Gunakan MP3, WAV, M4A, atau OGG.');
    } finally {
      setIsDecoding(false);
    }
  };

  // Draw waveform canvas
  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas || !audioBuffer || peaks.length === 0) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, 0, w, h);

    const dur = audioBuffer.duration || 1;
    const xStart = (startSec / dur) * w;
    const xEnd = (endSec / dur) * w;

    // Highlight selected region
    ctx.fillStyle = 'rgba(37, 99, 235, 0.22)';
    ctx.fillRect(xStart, 0, Math.max(2, xEnd - xStart), h);

    const barW = w / peaks.length;
    for (let i = 0; i < peaks.length; i++) {
      const x = i * barW;
      const barCenterT = ((i + 0.5) / peaks.length) * dur;
      const inSelection = barCenterT >= startSec && barCenterT <= endSec;
      const barH = Math.max(4, peaks[i] * (h * 0.78));
      const y = (h - barH) / 2;
      ctx.fillStyle = inSelection ? '#60A5FA' : '#475569';
      ctx.fillRect(x + 1, y, Math.max(2, barW - 2), barH);
    }

    // Start & End markers
    ctx.fillStyle = '#22C55E';
    ctx.fillRect(xStart, 0, 3, h);
    ctx.fillStyle = '#F59E0B';
    ctx.fillRect(Math.max(0, xEnd - 3), 0, 3, h);

    // Playhead
    if (isPlaying || playheadSec > startSec) {
      const xPlay = (playheadSec / dur) * w;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(xPlay, 0, 2, h);
    }
  }, [audioBuffer, peaks, startSec, endSec, playheadSec, isPlaying]);

  const handleTogglePlay = async () => {
    if (!audioBuffer) return;
    if (isPlaying) {
      stopPlayback();
      return;
    }

    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!audioCtxRef.current || audioCtxRef.current.state === 'closed') {
      audioCtxRef.current = new Ctx();
    }
    const ctx = audioCtxRef.current;
    if (ctx.state === 'suspended') {
      await ctx.resume();
    }

    const clipDur = Math.max(0.1, endSec - startSec);
    const src = ctx.createBufferSource();
    src.buffer = audioBuffer;

    const gainNode = ctx.createGain();
    const baseGain = volumePct / 100;
    const now = ctx.currentTime;
    const safeFadeIn = Math.min(fadeInSec, clipDur / 2);
    const safeFadeOut = Math.min(fadeOutSec, clipDur / 2);

    if (safeFadeIn > 0) {
      gainNode.gain.setValueAtTime(0.001, now);
      gainNode.gain.linearRampToValueAtTime(baseGain, now + safeFadeIn);
    } else {
      gainNode.gain.setValueAtTime(baseGain, now);
    }

    if (safeFadeOut > 0) {
      gainNode.gain.setValueAtTime(baseGain, now + clipDur - safeFadeOut);
      gainNode.gain.linearRampToValueAtTime(0.001, now + clipDur);
    }

    src.connect(gainNode);
    gainNode.connect(ctx.destination);
    src.start(0, startSec, clipDur);
    sourceNodeRef.current = src;
    setIsPlaying(true);

    const startedAt = performance.now();
    const tick = () => {
      const elapsed = (performance.now() - startedAt) / 1000;
      if (elapsed >= clipDur) {
        stopPlayback();
        setPlayheadSec(startSec);
        return;
      }
      setPlayheadSec(startSec + elapsed);
      rafRef.current = requestAnimationFrame(tick);
    };
    rafRef.current = requestAnimationFrame(tick);

    src.onended = () => {
      stopPlayback();
      setPlayheadSec(startSec);
    };
  };

  const handleDownloadWav = () => {
    if (!audioBuffer) return;
    const clipDur = Math.max(0.1, endSec - startSec);
    const safeFadeIn = Math.min(fadeInSec, clipDur / 2);
    const safeFadeOut = Math.min(fadeOutSec, clipDur / 2);
    const wavBlob = encodeAudioBufferToWav(
      audioBuffer,
      startSec,
      endSec,
      safeFadeIn,
      safeFadeOut,
      volumePct / 100
    );
    const url = URL.createObjectURL(wavBlob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${audioName || 'potongan-audio'}-trimmed.wav`;
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);
  };

  useEffect(() => {
    if (!isActive || !onDownloadReady) return;
    if (audioBuffer) {
      onDownloadReady({
        label: 'Unduh Potongan Audio (.WAV)',
        onClick: handleDownloadWav,
      });
    } else {
      onDownloadReady(null);
    }
  }, [isActive, audioBuffer, startSec, endSec, fadeInSec, fadeOutSec, volumePct, audioName, onDownloadReady]);

  const totalDur = audioBuffer?.duration || 0;
  const clipDur = Math.max(0, endSec - startSec);

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="audio/*"
        className="hidden"
        onChange={(e) => handleLoadAudio(e.target.files?.[0])}
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 card-elevated p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
                <Scissors className="h-5 w-5 text-blue-700" />
                Waveform & Area Potong Audio
              </h2>
              <p className="text-xs text-slate-500">
                {audioBuffer
                  ? `${audioName} · Durasi asli ${formatTimeSec(totalDur)} · ${audioBuffer.sampleRate} Hz`
                  : 'Unggah MP3, WAV, M4A, atau rekaman suara untuk dipotong menjadi nada dering.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {audioBuffer ? 'Ganti File Audio' : 'Pilih File Audio'}
            </button>
          </div>

          {!audioBuffer ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="cursor-pointer rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 hover:bg-blue-50/40 hover:border-blue-400 transition-colors p-12 text-center space-y-2.5"
            >
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-100 text-blue-700">
                <Music className="h-7 w-7" />
              </div>
              <p className="font-display text-base font-bold text-slate-900">
                {isDecoding ? 'Membaca gelombang audio...' : 'Unggah Lagu atau Rekaman Suara'}
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                Mendukung MP3, WAV, M4A, OGG. Potong bagian reff untuk nada dering atau pangkas hening pada rekaman suara 100% lokal di browser.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="rounded-2xl overflow-hidden border border-slate-800 bg-slate-950 p-2">
                <canvas
                  ref={waveCanvasRef}
                  width={900}
                  height={170}
                  onClick={(e) => {
                    if (!audioBuffer) return;
                    const rect = e.currentTarget.getBoundingClientRect();
                    const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
                    const clickedTime = Number((ratio * totalDur).toFixed(1));
                    if (Math.abs(clickedTime - startSec) <= Math.abs(clickedTime - endSec)) {
                      setStartSec(Math.min(clickedTime, Math.max(0, endSec - 0.5)));
                    } else {
                      setEndSec(Math.max(clickedTime, Math.min(totalDur, startSec + 0.5)));
                    }
                  }}
                  className="w-full h-40 cursor-pointer rounded-xl block"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-emerald-700">Titik Mulai (Hijau)</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {formatTimeSec(startSec)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={Math.max(0, endSec - 0.5)}
                    step={0.1}
                    value={startSec}
                    onChange={(e) => setStartSec(Number(e.target.value))}
                    className="w-full accent-emerald-600"
                  />
                </div>

                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-amber-700">Titik Selesai (Kuning)</span>
                    <span className="font-bold text-slate-900 tabular-nums">
                      {formatTimeSec(endSec)}
                    </span>
                  </div>
                  <input
                    type="range"
                    min={Math.min(totalDur, startSec + 0.5)}
                    max={totalDur}
                    step={0.1}
                    value={endSec}
                    onChange={(e) => setEndSec(Number(e.target.value))}
                    className="w-full accent-amber-600"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleTogglePlay}
                    className="inline-flex items-center gap-2 rounded-xl bg-blue-700 px-4 py-2.5 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                    {isPlaying ? 'Hentikan Putar' : 'Putar Bagian Terpilih'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStartSec(0);
                      setEndSec(Number(Math.min(totalDur, 30).toFixed(1)));
                    }}
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    30 dtk (Nada Dering)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStartSec(0);
                      setEndSec(Number(totalDur.toFixed(1)));
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Reset
                  </button>
                </div>

                <span className="rounded-md bg-blue-50 border border-blue-200 px-3 py-1.5 text-xs font-bold text-blue-800 tabular-nums">
                  Durasi Potongan: {formatTimeSec(clipDur)}
                </span>
              </div>
            </div>
          )}

          {errorMsg && (
            <p className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700">
              {errorMsg}
            </p>
          )}
        </div>

        {/* Right: Audio Fades, Volume & Export */}
        <div className="xl:col-span-4 card-elevated p-5 space-y-5">
          <h3 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
            <Volume2 className="h-5 w-5 text-blue-700" />
            Efek Halus & Ekspor
          </h3>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700">Fade In (Masuk Halus)</span>
                <span className="font-bold text-slate-900 tabular-nums">{fadeInSec} dtk</span>
              </div>
              <input
                type="range"
                min={0}
                max={4}
                step={0.5}
                value={fadeInSec}
                onChange={(e) => setFadeInSec(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700">Fade Out (Akhiran Halus)</span>
                <span className="font-bold text-slate-900 tabular-nums">{fadeOutSec} dtk</span>
              </div>
              <input
                type="range"
                min={0}
                max={4}
                step={0.5}
                value={fadeOutSec}
                onChange={(e) => setFadeOutSec(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="font-semibold text-slate-700">Penguat Volume</span>
                <span className="font-bold text-slate-900 tabular-nums">{volumePct}%</span>
              </div>
              <input
                type="range"
                min={50}
                max={200}
                step={10}
                value={volumePct}
                onChange={(e) => setVolumePct(Number(e.target.value))}
                className="w-full accent-blue-700"
              />
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 text-xs text-slate-600 leading-relaxed">
            Hasil diekspor ke format <strong className="text-slate-900">.WAV</strong> berkualitas penuh langsung dari Web Audio browser—bisa dipakai di Android, iOS, atau editor video CapCut/Canva.
          </div>

          <button
            type="button"
            onClick={handleDownloadWav}
            disabled={!audioBuffer}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-40 transition-colors"
          >
            <Download className="h-4 w-4" />
            Unduh Potongan Audio (.WAV)
          </button>
        </div>
      </div>
    </div>
  );
};
