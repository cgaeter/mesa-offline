// Wrapper liviano sobre la librería oficial local qrcode-generator (MIT, ISO/IEC 18004).
// Cero CDNs: se carga desde ./vendor/qrcode.min.js

export function generateQrSvg(text) {
  if (typeof window.qrcode !== 'function') {
    throw new Error('No se cargó la librería local qrcode.min.js. Recarga la app.');
  }

  const qr = window.qrcode(0, 'L');
  qr.addData(String(text), 'Byte');
  qr.make();

  const svg = qr.createSvgTag({ scalable: true, margin: 4 });
  return svg.replace(
    '<svg ',
    '<svg style="width:100%;height:auto;display:block;border-radius:12px;background:#ffffff;" '
  );
}
