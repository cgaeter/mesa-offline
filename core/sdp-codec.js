// Compresión y limpieza de SDP WebRTC para producir QRs compactos y rápidos de leer.

function toBase64Url(bytes) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function minifySdp(sdp) {
  const lines = sdp.split(/\r?\n/).filter(Boolean);
  const kept = lines.filter((line) => {
    if (line.startsWith('a=candidate:')) {
      // En red local/Hotspot solo conservamos candidatos UDP host útiles (excluye TCP/relay innecesarios)
      return line.includes(' udp ') || line.includes(' UDP ');
    }
    if (line.startsWith('a=extmap:')) return false;
    return true;
  });
  return kept.join('\r\n') + '\r\n';
}

export async function encodeSignal(description) {
  const payloadObj = {
    t: description.type === 'offer' ? 'o' : 'a',
    s: minifySdp(description.sdp)
  };
  const rawBytes = new TextEncoder().encode(JSON.stringify(payloadObj));

  if (typeof CompressionStream !== 'undefined') {
    try {
      const stream = new Blob([rawBytes]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      const compressed = new Uint8Array(await new Response(stream).arrayBuffer());
      return `M1:${toBase64Url(compressed)}`;
    } catch {
      // Fallback sin compresión
    }
  }
  return `M0:${toBase64Url(rawBytes)}`;
}

export async function decodeSignal(code) {
  const clean = String(code || '').trim();
  if (!clean.startsWith('M1:') && !clean.startsWith('M0:')) {
    throw new Error('Código de conexión inválido.');
  }

  const isCompressed = clean.startsWith('M1:');
  const bytes = fromBase64Url(clean.slice(3));
  let jsonBytes = bytes;

  if (isCompressed) {
    if (typeof DecompressionStream === 'undefined') {
      throw new Error('Este navegador no soporta descompresión nativa.');
    }
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    jsonBytes = new Uint8Array(await new Response(stream).arrayBuffer());
  }

  const parsed = JSON.parse(new TextDecoder().decode(jsonBytes));
  return {
    type: parsed.t === 'o' ? 'offer' : 'answer',
    sdp: parsed.s
  };
}

