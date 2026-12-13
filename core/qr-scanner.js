// Lector de códigos QR con cámara 100% offline.
// Usa BarcodeDetector nativo (Android Chrome) y soporta fallback a jsQR local si está presente.

export function isCameraQrSupported() {
  const hasCamera = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const hasDetector = typeof window.BarcodeDetector !== 'undefined' || typeof window.jsQR === 'function';
  return hasCamera && hasDetector;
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
  } catch (err) {
    stop();
    onError?.('No se pudo abrir la cámara. Verifica permisos o usa "Pegar código".');
    return { stop };
  }

  const detector = typeof window.BarcodeDetector !== 'undefined'
    ? new window.BarcodeDetector({ formats: ['qr_code'] })
    : null;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  const scanFrame = async () => {
    if (!active) return;

    try {
      if (videoEl.readyState >= 2) {
        if (detector) {
          const codes = await detector.detect(videoEl);
          if (codes && codes.length > 0 && codes[0].rawValue) {
            const value = codes[0].rawValue;
            stop();
            onCode?.(value);
            return;
          }
        } else if (typeof window.jsQR === 'function') {
          canvas.width = videoEl.videoWidth;
          canvas.height = videoEl.videoHeight;
          ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
          const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
          const result = window.jsQR(img.data, img.width, img.height);
          if (result && result.data) {
            stop();
            onCode?.(result.data);
            return;
          }
        }
      }
    } catch {
      // Continuar intentando en el siguiente frame
    }

    if (active) {
      rafId = requestAnimationFrame(scanFrame);
    }
  };

  rafId = requestAnimationFrame(scanFrame);
  return { stop };
}

