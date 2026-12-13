// Lector de códigos QR con cámara 100% offline.
// Funciona en Android Chrome, iPhone Safari y PC usando jsQR local (./vendor/jsQR.js) + BarcodeDetector.

export function isCameraQrSupported() {
  const hasCamera = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const hasDecoder = typeof window.jsQR === 'function' || typeof window.BarcodeDetector !== 'undefined';
  return hasCamera && hasDecoder;
}

export async function startQrScanner(videoEl, { onCode, onError }) {
  let stream = null;
  let active = true;
  let rafId = null;

  const stop = () => {
    active = false;
    if (rafId) cancelAnimationFrame(rafId);
    if (stream) {
      stream.getTracks().forEach((t) => t.stop());
      stream = null;
    }
    if (videoEl) {
      videoEl.srcObject = null;
    }
  };

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: 'environment' },
        width: { ideal: 1280 },
        height: { ideal: 720 }
      },
      audio: false
    });
    videoEl.srcObject = stream;
    videoEl.setAttribute('playsinline', 'true');
    await videoEl.play();
  } catch {
    stop();
    onError?.('No se pudo abrir la cámara. Verifica permisos o usa "Pegar código".');
    return { stop };
  }

  const detector = typeof window.BarcodeDetector !== 'undefined'
    ? new window.BarcodeDetector({ formats: ['qr_code'] })
    : null;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let lastScanMs = 0;

  const scanFrame = async (now) => {
    if (!active) return;

    // Escanear ~10 veces por segundo para no sobrecargar móviles
    if (now - lastScanMs >= 100 && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
      lastScanMs = now;
      try {
        // 1. Intento universal con jsQR (funciona en Android, iPhone Safari y PC)
        if (typeof window.jsQR === 'function') {
          const maxDim = 640;
          const scale = Math.min(1, maxDim / Math.max(videoEl.videoWidth, videoEl.videoHeight));
          const w = Math.floor(videoEl.videoWidth * scale);
          const h = Math.floor(videoEl.videoHeight * scale);
          if (canvas.width !== w || canvas.height !== h) {
            canvas.width = w;
            canvas.height = h;
          }
          ctx.drawImage(videoEl, 0, 0, w, h);
          const img = ctx.getImageData(0, 0, w, h);
          const result = window.jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' });
          if (result && result.data) {
            stop();
            onCode?.(result.data);
            return;
          }
        }

        // 2. Respaldo nativo BarcodeDetector
        if (detector) {
          const codes = await detector.detect(videoEl);
          if (codes && codes.length > 0 && codes[0].rawValue) {
            stop();
            onCode?.(codes[0].rawValue);
            return;
          }
        }
      } catch {
        // Seguir intentando en el siguiente frame
      }
    }

    if (active) {
      rafId = requestAnimationFrame(scanFrame);
    }
  };

  rafId = requestAnimationFrame(scanFrame);
  return { stop };
}
