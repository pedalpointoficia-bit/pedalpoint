import React, { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import jsQR from 'jsqr';
import {
  Camera,
  CheckCircle2,
  QrCode,
  RefreshCw,
  RotateCcw,
  SwitchCamera,
  Upload,
} from 'lucide-react';
import { useKeyShortcut } from '../hooks/useKeyShortcut';

export interface CameraColumnHandle {
  capturePhoto: () => string | null;
}

interface CameraColumnProps {
  capturedPhoto: string | null;
  onCapturePhoto: (dataUrl: string | null) => void;
  onCaptureAndRegister: (dataUrl: string | null) => void;
  onQrScanned: (code: string) => void;
  isSubmitting: boolean;
  shortcutsDisabled?: boolean;
}

export const CameraColumn = React.forwardRef<CameraColumnHandle, CameraColumnProps>(({
  capturedPhoto,
  onCapturePhoto,
  onCaptureAndRegister,
  onQrScanned,
  isSubmitting,
  shortcutsDisabled = false,
}, ref) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');
  const [qrMode, setQrMode] = useState(false);
  const [manualQrInput, setManualQrInput] = useState('');
  const [lastQrFeedback, setLastQrFeedback] = useState<string | null>(null);
  const [nowClock, setNowClock] = useState(() => new Date());

  // Live clock for camera feed metadata
  useEffect(() => {
    const id = window.setInterval(() => setNowClock(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(async (mode: 'environment' | 'user') => {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Câmera não suportada neste navegador. Você pode enviar uma foto manualmente.');
      setCameraActive(false);
      return;
    }
    try {
      stopCamera();
      setCameraError(null);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: mode },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }
      setCameraActive(true);
    } catch {
      setCameraActive(false);
      setCameraError('Permissão de câmera indisponível ou dispositivo sem webcam. Use o botão de upload ou ative a câmera.');
    }
  }, [stopCamera]);

  useEffect(() => {
    void startCamera(facingMode);
    return () => stopCamera();
  }, [facingMode, startCamera, stopCamera]);

  // Continuous QR Code Scanner loop when qrMode is enabled
  useEffect(() => {
    if (!qrMode || !cameraActive) return;
    let cancelled = false;
    let lastCode = '';
    let lastTime = 0;

    const scanFrame = () => {
      if (cancelled) return;
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (video && canvas && video.readyState >= 2 && video.videoWidth > 0) {
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          try {
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoder = typeof jsQR === 'function' ? jsQR : (jsQR as any)?.default;
            if (typeof decoder === 'function') {
              const code = decoder(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: 'dontInvert',
              });
              if (code && code.data) {
                const now = Date.now();
                if (code.data !== lastCode || now - lastTime > 2500) {
                  lastCode = code.data;
                  lastTime = now;
                  setLastQrFeedback(code.data);
                  onQrScanned(code.data.trim());
                }
              }
            }
          } catch {
            // ignora falha de decodificação pontual do frame
          }
        }
      }
      if (!cancelled) {
        window.setTimeout(() => requestAnimationFrame(scanFrame), 180);
      }
    };

    const rafId = requestAnimationFrame(scanFrame);
    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [qrMode, cameraActive, onQrScanned]);

  const snapPhotoFromVideo = (): string | null => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || !cameraActive || video.videoWidth === 0) {
      return capturedPhoto;
    }
    const maxW = 960;
    const scale = Math.min(1, maxW / video.videoWidth);
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return capturedPhoto;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.84);
  };

  useImperativeHandle(
    ref,
    () => ({
      capturePhoto: () => {
        const photo = capturedPhoto || snapPhotoFromVideo();
        if (photo && !capturedPhoto) {
          onCapturePhoto(photo);
        }
        return photo;
      },
    }),
    [capturedPhoto, onCapturePhoto, cameraActive],
  );

  const handleCaptureEntry = () => {
    const photo = capturedPhoto || snapPhotoFromVideo();
    if (photo && !capturedPhoto) {
      onCapturePhoto(photo);
    }
    onCaptureAndRegister(photo);
  };

  useKeyShortcut('F2', handleCaptureEntry, isSubmitting || shortcutsDisabled);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        onCapturePhoto(reader.result);
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleManualQrSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualQrInput.trim()) return;
    onQrScanned(manualQrInput.trim());
    setLastQrFeedback(manualQrInput.trim());
    setManualQrInput('');
  };

  const formattedClock = nowClock.toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

  return (
    <section className="lg:col-span-6 flex flex-col gap-3 min-h-[420px] lg:min-h-0">
      {/* Toolbar de Modo da Câmera e Leitor QR */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-3.5 py-2.5 rounded-xl border border-slate-200 shadow-xs">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => setQrMode(false)}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              !qrMode ? 'bg-blue-900 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Camera className="w-3.5 h-3.5" />
            Câmera Entrada
          </button>
          <button
            type="button"
            onClick={() => setQrMode(true)}
            className={`flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
              qrMode ? 'bg-emerald-600 text-white shadow-xs' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <QrCode className="w-3.5 h-3.5" />
            Leitor QR Code
          </button>
        </div>

        {/* Leitor USB / Digitação Rápida de QR */}
        <form onSubmit={handleManualQrSubmit} className="flex items-center gap-1.5 flex-1 max-w-xs">
          <input
            type="text"
            value={manualQrInput}
            onChange={(e) => setManualQrInput(e.target.value)}
            placeholder="Bipar QR / Série (ex: PP-2026-...)"
            className="w-full px-2.5 py-1.5 text-xs font-mono bg-slate-50 border border-slate-300 rounded-lg focus:ring-2 focus:ring-emerald-500 outline-none"
          />
          <button
            type="submit"
            className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-white text-xs font-bold rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            Ler
          </button>
        </form>
      </div>

      {/* Viewport Principal da Câmera */}
      <div className="flex-1 bg-slate-900 rounded-xl relative overflow-hidden flex flex-col border-4 border-slate-800 shadow-inner min-h-[260px]">
        <video
          ref={videoRef}
          playsInline
          muted
          className={`w-full h-full object-cover ${cameraActive && !capturedPhoto ? 'block' : 'hidden'}`}
        />
        <canvas ref={canvasRef} className="hidden" />
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={handleFileUpload}
          className="hidden"
        />

        {/* Preview da Foto Capturada */}
        {capturedPhoto && (
          <div className="relative w-full h-full flex items-center justify-center bg-slate-950">
            <img
              src={capturedPhoto}
              alt="Foto capturada da bicicleta"
              className="w-full h-full object-contain"
            />
            <div className="absolute top-3 right-3 flex items-center gap-2">
              <button
                type="button"
                onClick={() => onCapturePhoto(null)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-900/85 hover:bg-slate-800 text-white text-xs font-bold rounded-lg border border-slate-700 backdrop-blur-md cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Nova Foto
              </button>
            </div>
          </div>
        )}

        {/* Fallback quando câmera não disponível */}
        {!cameraActive && !capturedPhoto && (
          <div className="flex-1 flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-slate-800 to-slate-900">
            <Camera className="w-12 h-12 text-emerald-400 mb-3 opacity-80" />
            <p className="text-slate-200 font-semibold text-sm max-w-sm">
              {cameraError || 'Inicializando visualização da câmera...'}
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => void startCamera(facingMode)}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-blue-700 hover:bg-blue-600 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Tentar Câmera
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                Enviar Foto
              </button>
            </div>
          </div>
        )}

        {/* Viewfinder Overlay */}
        {!capturedPhoto && cameraActive && (
          <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
            <div
              className={`border-2 rounded-3xl transition-all ${
                qrMode
                  ? 'w-56 h-56 border-emerald-400 shadow-[0_0_24px_rgba(16,185,129,0.35)]'
                  : 'w-64 h-48 border-emerald-500/60'
              }`}
            />
            {qrMode && (
              <div className="absolute w-52 h-[2px] bg-emerald-400 shadow-[0_0_14px_rgba(52,211,153,0.9)] animate-pulse" />
            )}
          </div>
        )}

        {/* Camera Metadata Overlays */}
        <div className="absolute top-3 left-3 flex items-center gap-2 pointer-events-none">
          <span className="px-2 py-1 bg-black/60 text-white text-[10px] font-mono rounded backdrop-blur-md">
            {qrMode ? 'SCANNER QR ATIVO' : 'CAM 01 (ENTRADA)'}
          </span>
          {capturedPhoto && (
            <span className="px-2 py-1 bg-emerald-600/90 text-white text-[10px] font-mono rounded backdrop-blur-md">
              FOTO VINCULADA
            </span>
          )}
        </div>

        {/* Controles rápidos dentro do visor */}
        <div className="absolute top-3 right-3 flex items-center gap-1.5">
          {!capturedPhoto && (
            <>
              <button
                type="button"
                onClick={() => setFacingMode((m) => (m === 'environment' ? 'user' : 'environment'))}
                title="Alternar câmera frontal/traseira"
                className="p-2 bg-black/55 hover:bg-black/75 text-white rounded-lg backdrop-blur-md transition-colors cursor-pointer"
              >
                <SwitchCamera className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                title="Selecionar imagem do dispositivo"
                className="p-2 bg-black/55 hover:bg-black/75 text-white rounded-lg backdrop-blur-md transition-colors cursor-pointer"
              >
                <Upload className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between gap-2 pointer-events-none">
          {lastQrFeedback ? (
            <span className="px-2.5 py-1 bg-emerald-600/90 text-white text-[11px] font-mono rounded backdrop-blur-md">
              QR lido: {lastQrFeedback}
            </span>
          ) : (
            <span />
          )}
          <span className="text-emerald-400 text-[10px] font-mono bg-black/60 px-2.5 py-1 rounded backdrop-blur-md tabular-nums">
            AO VIVO: {formattedClock}
          </span>
        </div>
      </div>

      {/* Botão Principal da Coluna Central */}
      <div className="h-20 shrink-0">
        <button
          type="button"
          onClick={handleCaptureEntry}
          disabled={isSubmitting}
          title="Capturar Entrada como Pagamento Pendente (Atalho: F2)"
          aria-keyshortcuts="F2"
          className="w-full h-full bg-emerald-600 hover:bg-emerald-500 disabled:opacity-60 text-white rounded-xl flex flex-col items-center justify-center gap-1 transition-all border-b-4 border-emerald-800 cursor-pointer shadow-sm"
        >
          <CheckCircle2 className="w-5 h-5" />
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider">
              {isSubmitting ? 'Registrando...' : 'Capturar Entrada'}
            </span>
            <kbd className="px-1.5 py-0.5 text-[10px] font-mono font-bold bg-emerald-800/80 border border-emerald-400/50 rounded text-emerald-100">
              F2
            </kbd>
          </div>
        </button>
      </div>
    </section>
  );
});

CameraColumn.displayName = 'CameraColumn';
