// Códec SDP ultracompacto para WebRTC DataChannel offline.
// Reduce el QR de ~500 caracteres (v14) a ~100 caracteres (v4-v5) para lectura instantánea.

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

function hexFpToB64(hexColon) {
  const parts = hexColon.trim().split(':');
  const bytes = new Uint8Array(parts.length);
  for (let i = 0; i < parts.length; i += 1) {
    bytes[i] = parseInt(parts[i], 16);
  }
  return toBase64Url(bytes);
}

function b64ToHexFp(b64) {
  const bytes = fromBase64Url(b64);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0').toUpperCase()).join(':');
}

function extractCompactFields(sdp) {
  const lines = sdp.split(/\r?\n/).filter(Boolean);
  let ufrag = '';
  let pwd = '';
  let fp = '';
  const candidates = [];

  for (const line of lines) {
    if (!ufrag && line.startsWith('a=ice-ufrag:')) {
      ufrag = line.slice('a=ice-ufrag:'.length).trim();
    } else if (!pwd && line.startsWith('a=ice-pwd:')) {
      pwd = line.slice('a=ice-pwd:'.length).trim();
    } else if (!fp && line.startsWith('a=fingerprint:sha-256 ')) {
      fp = line.slice('a=fingerprint:sha-256 '.length).trim();
    } else if (line.startsWith('a=candidate:')) {
      // Formato: a=candidate:<foundation> <component> <protocol> <priority> <ip> <port> typ <type> ...
      const parts = line.slice('a=candidate:'.length).trim().split(/\s+/);
      const proto = (parts[2] || '').toLowerCase();
      const ip = parts[4] || '';
      const port = parts[5] || '';
      const typIdx = parts.indexOf('typ');
      const typ = typIdx >= 0 ? parts[typIdx + 1] : '';

      if (proto === 'udp' && typ === 'host' && ip && port) {
        candidates.push({ ip, port });
      }
    }
  }

  // Priorizar IPv4 locales primero, luego .local (mDNS), luego IPv6 (máximo 3 candidatos)
  const scoreIp = (ip) => {
    if (/^\d+\.\d+\.\d+\.\d+$/.test(ip)) return 0;
    if (ip.endsWith('.local')) return 1;
    return 2;
  };
  candidates.sort((a, b) => scoreIp(a.ip) - scoreIp(b.ip));

  const unique = [];
  const seen = new Set();
  for (const c of candidates) {
    const key = `${c.ip},${c.port}`;
    if (!seen.has(key)) {
      seen.add(key);
      unique.push(key);
    }
    if (unique.length >= 3) break;
  }

  return { ufrag, pwd, fp, cands: unique };
}

function rebuildSdp({ type, ufrag, pwd, fp, cands }) {
  const setup = type === 'offer' ? 'actpass' : 'active';
  const candLines = cands.map((entry, idx) => {
    const [ip, port] = entry.split(',');
    return `a=candidate:${idx + 1} 1 udp ${2122260223 - idx} ${ip} ${port} typ host`;
  });

  return [
    'v=0',
    'o=- 0 2 IN IP4 127.0.0.1',
    's=-',
    't=0 0',
    'a=group:BUNDLE 0',
    'a=msid-semantic: WMS',
    'm=application 9 UDP/DTLS/SCTP webrtc-datachannel',
    'c=IN IP4 0.0.0.0',
    `a=ice-ufrag:${ufrag}`,
    `a=ice-pwd:${pwd}`,
    `a=fingerprint:sha-256 ${fp}`,
    `a=setup:${setup}`,
    'a=mid:0',
    'a=sctp-port:5000',
    'a=max-message-size:262144',
    ...candLines,
    ''
  ].join('\r\n');
}

export async function encodeSignal(description) {
  const { ufrag, pwd, fp, cands } = extractCompactFields(description.sdp);
  if (ufrag && pwd && fp && cands.length > 0) {
    const t = description.type === 'offer' ? 'o' : 'a';
    const fpB64 = hexFpToB64(fp);
    // ~95-140 caracteres -> QR Versión 4-6 (cuadros grandes y lectura instantánea)
    return `M2|${t}|${ufrag}|${pwd}|${fpB64}|${cands.join(';')}`;
  }

  // Fallback si no se encontraron candidatos host estándar
  const payloadObj = {
    t: description.type === 'offer' ? 'o' : 'a',
    s: description.sdp
  };
  const rawBytes = new TextEncoder().encode(JSON.stringify(payloadObj));
  return `M0:${toBase64Url(rawBytes)}`;
}

export async function decodeSignal(code) {
  const clean = String(code || '').trim();

  if (clean.startsWith('M2|')) {
    const parts = clean.split('|');
    if (parts.length < 6) throw new Error('Código QR incompleto.');
    const type = parts[1] === 'o' ? 'offer' : 'answer';
    const ufrag = parts[2];
    const pwd = parts[3];
    const fp = b64ToHexFp(parts[4]);
    const cands = parts[5].split(';').filter(Boolean);
    return {
      type,
      sdp: rebuildSdp({ type, ufrag, pwd, fp, cands })
    };
  }

  if (clean.startsWith('M0:')) {
    const bytes = fromBase64Url(clean.slice(3));
    const parsed = JSON.parse(new TextDecoder().decode(bytes));
    return {
      type: parsed.t === 'o' ? 'offer' : 'answer',
      sdp: parsed.s
    };
  }

  throw new Error('Código de conexión inválido.');
}
