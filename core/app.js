import { GAMES, getGameById } from './registry.js';
import { PassAndPlayAdapter, getSavedSessionMeta, clearSavedSession } from './transport-local.js';
import { WebRTCQRAdapter } from './transport-webrtc-qr.js';
import { generateQrSvg } from '../vendor/qr-gen.js';
import { isCameraQrSupported, startQrScanner } from './qr-scanner.js';
import { openRulesModal, closeRulesModal } from './rules-modal.js';

const AVATARS = ['🦊', '🐙', '🦉', '🐸', '🦁', '🐼'];
const APP_VERSION = 'v11';

const appEl = document.getElementById('app');

const uiState = {
  screen: 'launcher', // 'launcher' | 'lobby' | 'qr-host' | 'qr-guest' | 'playing'
  selectedGame: null,
  selectedMode: 'pass-and-play', // 'pass-and-play' | 'webrtc-qr'
  selectedDifficulty: 'normal',
  playerNames: ['Jugador 1', 'Jugador 2'],
  localName: 'Jugador 1',
  updateStatus: '',
  updateType: 'info',
  checkingUpdate: false,
  adapter: null,
  unsubscribe: null,
  unsubscribeLobby: null,
  lastViewState: null,
  // Estado del asistente QR (Modo 2)
  qr: {
    players: [],
    connected: false,
    offerCode: '',
    answerCode: '',
    scanning: false,
    scannerHandle: null,
    statusMsg: '',
    statusType: 'info' // 'info' | 'ok' | 'err'
  }
};

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let swRegistration = null;

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').then((reg) => {
        swRegistration = reg;
      }).catch(() => {});
    });
  }
}

async function checkAndApplyUpdate() {
  if (uiState.checkingUpdate) return;
  if (!navigator.onLine) {
    uiState.updateStatus = '✈️ Sin internet. Conéctate un momento para buscar actualizaciones.';
    uiState.updateType = 'err';
    renderLauncher();
    return;
  }

  uiState.checkingUpdate = true;
  uiState.updateStatus = 'Buscando nueva versión...';
  uiState.updateType = 'info';
  renderLauncher();

  try {
    const res = await fetch(`./sw.js?t=${Date.now()}`, { cache: 'no-store' });
    if (!res.ok) throw new Error('No se pudo consultar el servidor.');
    const swText = await res.text();
    const match = swText.match(/CACHE_NAME\s*=\s*['"]mesa-offline-(v\d+)['"]/);
    const remoteVersion = match ? match[1] : null;

    if (remoteVersion && remoteVersion === APP_VERSION) {
      uiState.checkingUpdate = false;
      uiState.updateStatus = `✅ Ya tienes la última versión (${APP_VERSION}).`;
      uiState.updateType = 'ok';
      renderLauncher();
      return;
    }

    uiState.updateStatus = `⬇️ Nueva versión ${remoteVersion || ''} encontrada. Actualizando...`;
    uiState.updateType = 'ok';
    renderLauncher();

    // 1. Anular todos los Service Workers viejos (equivale a "Anular registro" manual)
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => r.unregister()));
    }

    // 2. Vaciar todas las cachés locales
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }

    // 3. Navegación limpia con cache-buster para forzar descarga fresca desde GitHub Pages
    const cleanUrl = `${window.location.origin}${window.location.pathname}?v=${Date.now()}`;
    setTimeout(() => {
      window.location.replace(cleanUrl);
    }, 400);
  } catch {
    uiState.checkingUpdate = false;
    uiState.updateStatus = '⚠️ No se pudo comprobar actualizaciones. Intenta de nuevo.';
    uiState.updateType = 'err';
    renderLauncher();
  }
}

function stopActiveScanner() {
  if (uiState.qr.scannerHandle) {
    uiState.qr.scannerHandle.stop();
    uiState.qr.scannerHandle = null;
  }
  uiState.qr.scanning = false;
}

function teardownAdapter() {
  stopActiveScanner();
  if (uiState.unsubscribe) {
    uiState.unsubscribe();
    uiState.unsubscribe = null;
  }
  if (uiState.unsubscribeLobby) {
    uiState.unsubscribeLobby();
    uiState.unsubscribeLobby = null;
  }
  if (uiState.adapter) {
    uiState.adapter.destroy();
    uiState.adapter = null;
  }
  uiState.lastViewState = null;
  uiState.qr = {
    players: [],
    connected: false,
    offerCode: '',
    answerCode: '',
    scanning: false,
    scannerHandle: null,
    statusMsg: '',
    statusType: 'info'
  };
}

function goLauncher() {
  closeRulesModal();
  teardownAdapter();
  uiState.screen = 'launcher';
  uiState.selectedGame = null;
  render();
}

function openLobby(game) {
  closeRulesModal();
  teardownAdapter();
  uiState.selectedGame = game;
  const supportedModes = game.modes || ['pass-and-play', 'webrtc-qr'];
  uiState.selectedMode = supportedModes.includes('pass-and-play') ? 'pass-and-play' : 'webrtc-qr';
  uiState.selectedDifficulty = game.defaultDifficulty || game.difficulties?.[0]?.id || 'normal';
  uiState.screen = 'lobby';
  const defaultCount = Math.max(game.minPlayers, 2);
  uiState.playerNames = Array.from({ length: defaultCount }, (_, i) => `Jugador ${i + 1}`);
  render();
}

async function copyText(text, onDone) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
    } else {
      const ta = document.createElement('textarea');
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
    }
    onDone?.(true);
  } catch {
    onDone?.(false);
  }
}

async function startLocalGame() {
  const game = uiState.selectedGame;
  if (!game) return;

  const players = uiState.playerNames.map((rawName, idx) => ({
    id: `p${idx + 1}`,
    name: rawName.trim() || `Jugador ${idx + 1}`,
    avatar: AVATARS[idx % AVATARS.length],
    score: 0
  }));

  const adapter = new PassAndPlayAdapter();
  uiState.adapter = adapter;
  uiState.screen = 'playing';

  uiState.unsubscribe = adapter.subscribe((viewState) => {
    uiState.lastViewState = viewState;
    renderPlaying();
  });

  await adapter.start(game, { players, difficulty: uiState.selectedDifficulty });
}

async function resumeSavedGame() {
  const saved = getSavedSessionMeta();
  if (!saved) return;
  const game = getGameById(saved.gameId);
  if (!game) {
    clearSavedSession();
    render();
    return;
  }

  const adapter = new PassAndPlayAdapter();
  uiState.selectedGame = game;
  uiState.adapter = adapter;
  uiState.screen = 'playing';

  uiState.unsubscribe = adapter.subscribe((viewState) => {
    uiState.lastViewState = viewState;
    renderPlaying();
  });

  const ok = await adapter.resume(game);
  if (!ok) {
    clearSavedSession();
    goLauncher();
  }
}

// --- Modo 2: WebRTC QR (Host / Guest) ---
function startQrHost() {
  const game = uiState.selectedGame;
  if (!game) return;
  teardownAdapter();

  const hostName = uiState.localName.trim() || 'Anfitrión';
  const adapter = new WebRTCQRAdapter({
    role: 'host',
    localName: hostName,
    localAvatar: AVATARS[0]
  });

  uiState.adapter = adapter;
  uiState.screen = 'qr-host';
  uiState.qr.statusMsg = 'Conecta a todos al mismo Wi-Fi o a tu Hotspot (sin datos) y pulsa "+ Invitar jugador".';
  uiState.qr.statusType = 'info';

  uiState.unsubscribeLobby = adapter.subscribeLobby((lobby) => {
    const prevCount = uiState.qr.players.length;
    uiState.qr.players = lobby.players;
    if (lobby.players.length > prevCount && uiState.qr.offerCode) {
      stopActiveScanner();
      uiState.qr.offerCode = '';
      uiState.qr.statusMsg = `✅ ¡Nuevo jugador conectado! (${lobby.players.length}/${game.maxPlayers})`;
      uiState.qr.statusType = 'ok';
    }
    if (uiState.screen === 'qr-host') renderQrHost();
  });

  uiState.unsubscribe = adapter.subscribe((viewState) => {
    stopActiveScanner();
    uiState.lastViewState = viewState;
    uiState.screen = 'playing';
    renderPlaying();
  });

  renderQrHost();
}

function startQrGuest() {
  const game = uiState.selectedGame;
  if (!game) return;
  teardownAdapter();

  const guestName = uiState.localName.trim() || 'Invitado';
  const adapter = new WebRTCQRAdapter({
    role: 'guest',
    localName: guestName,
    localAvatar: AVATARS[1]
  });

  uiState.adapter = adapter;
  uiState.screen = 'qr-guest';
  uiState.qr.statusMsg = 'Paso 1: Escanea el QR del Anfitrión (o pega su código).';
  uiState.qr.statusType = 'info';

  uiState.unsubscribeLobby = adapter.subscribeLobby((lobby) => {
    uiState.qr.players = lobby.players;
    uiState.qr.connected = lobby.connected;
    if (lobby.connected) {
      stopActiveScanner();
      uiState.qr.answerCode = '';
      uiState.qr.statusMsg = '✅ ¡Conectado! Esperando a que el Anfitrión inicie la partida...';
      uiState.qr.statusType = 'ok';
    }
    if (uiState.screen === 'qr-guest') renderQrGuest();
  });

  uiState.unsubscribe = adapter.subscribe((viewState) => {
    stopActiveScanner();
    uiState.lastViewState = viewState;
    uiState.screen = 'playing';
    renderPlaying();
  });

  renderQrGuest();
}

// --- Vistas ---
function renderLauncher() {
  const saved = getSavedSessionMeta();
  const savedGame = saved ? getGameById(saved.gameId) : null;
  const onlineBadge = navigator.onLine ? '📶 Online' : '✈️ Offline';

  appEl.innerHTML = `
    <div class="topbar">
      <div class="topbar-title">🎲 Mesa Offline</div>
      <span class="badge badge-offline" style="white-space: nowrap;">${onlineBadge}</span>
    </div>

    <div class="version-bar">
      <span class="muted" style="font-size: 0.85rem;">Versión instalada: <strong>${APP_VERSION}</strong></span>
      <button type="button" class="btn btn-update" id="btn-check-update" ${uiState.checkingUpdate ? 'disabled' : ''}>
        ${uiState.checkingUpdate ? '⏳ Revisando...' : '🔄 Actualizar'}
      </button>
    </div>

    ${uiState.updateStatus ? `<div class="status-banner status-${uiState.updateType}" style="padding: 8px 12px; font-size: 0.84rem;">${escapeHtml(uiState.updateStatus)}</div>` : ''}

    <div class="hero">
      <h1>Juegos de Mesa</h1>
      <p class="muted">Funciona 100% sin internet en 1 teléfono o varios por QR.</p>
    </div>

    ${saved && savedGame ? `
      <div class="panel">
        <div class="game-card-header" style="margin-bottom: 10px;">
          <div>
            <strong>Partida en curso</strong>
            <div class="muted">${escapeHtml(savedGame.icon)} ${escapeHtml(savedGame.name)} · ${saved.playersCount} jugadores</div>
          </div>
          <span class="badge">Pass & Play</span>
        </div>
        <div class="game-card-actions">
          <button type="button" class="btn btn-success" id="btn-resume-session">Reanudar partida</button>
          <button type="button" class="btn btn-danger" id="btn-discard-session" aria-label="Descartar partida">✕</button>
        </div>
      </div>
    ` : ''}

    ${GAMES.map((game) => `
      <div class="panel game-card">
        <div class="game-card-header">
          <div class="game-card-title">
            <span class="game-card-emoji">${escapeHtml(game.icon)}</span>
            <div>
              <h2>${escapeHtml(game.name)}</h2>
              <span class="badge">${game.minPlayers}–${game.maxPlayers} jugadores</span>
            </div>
          </div>
          <button type="button" class="btn-icon btn-rules" data-rules-id="${escapeHtml(game.id)}" aria-label="Ver reglas de ${escapeHtml(game.name)}">?</button>
        </div>
        <p class="muted" style="margin: 0;">${escapeHtml(game.tagline)}</p>
        <button type="button" class="btn btn-primary btn-block" data-play-id="${escapeHtml(game.id)}">Preparar mesa</button>
      </div>
    `).join('')}
  `;

  document.getElementById('btn-check-update')?.addEventListener('click', checkAndApplyUpdate);
  document.getElementById('btn-resume-session')?.addEventListener('click', resumeSavedGame);
  document.getElementById('btn-discard-session')?.addEventListener('click', () => {
    clearSavedSession();
    render();
  });

  appEl.querySelectorAll('[data-rules-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const game = getGameById(btn.dataset.rulesId);
      if (game) openRulesModal(game);
    });
  });

  appEl.querySelectorAll('[data-play-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const game = getGameById(btn.dataset.playId);
      if (game) openLobby(game);
    });
  });
}

function renderLobby() {
  const game = uiState.selectedGame;
  if (!game) return goLauncher();

  const supportedModes = game.modes || ['pass-and-play', 'webrtc-qr'];
  const supportsLocal = supportedModes.includes('pass-and-play');
  const supportsQr = supportedModes.includes('webrtc-qr');
  const isLocal = uiState.selectedMode === 'pass-and-play' && supportsLocal;
  const canAdd = uiState.playerNames.length < game.maxPlayers;
  const canRemove = uiState.playerNames.length > game.minPlayers;

  appEl.innerHTML = `
    <div class="topbar">
      <button type="button" class="btn-icon" id="btn-back-launcher" aria-label="Volver">←</button>
      <div class="topbar-title">${escapeHtml(game.icon)} ${escapeHtml(game.name)}</div>
      <div class="topbar-actions">
        <button type="button" class="btn-icon btn-rules" id="btn-lobby-rules" aria-label="Ver reglas">?</button>
      </div>
    </div>

    <div class="panel">
      <strong>Modo de juego</strong>
      <div class="mode-grid">
        <button type="button" class="mode-option ${isLocal ? 'selected' : ''}" id="btn-mode-local" ${supportsLocal ? '' : 'disabled'}>
          <strong>📱 1 Teléfono</strong>
          <span class="muted" style="font-size: 0.78rem;">${supportsLocal ? 'Pass & Play (Modo Avión)' : 'Solo multiteléfono'}</span>
        </button>
        <button type="button" class="mode-option ${!isLocal ? 'selected' : ''}" id="btn-mode-qr" ${supportsQr ? '' : 'disabled'}>
          <strong>📡 Varios (QR)</strong>
          <span class="muted" style="font-size: 0.78rem;">Hotspot / Wi-Fi sin internet</span>
        </button>
      </div>
    </div>

    ${isLocal ? `
      <div class="panel">
        <div class="game-card-header">
          <strong>Jugadores (${uiState.playerNames.length}/${game.maxPlayers})</strong>
          <button type="button" class="btn" style="min-height: 38px; padding: 4px 12px; font-size: 0.85rem;" id="btn-add-player" ${canAdd ? '' : 'disabled'}>+ Agregar</button>
        </div>

        <div class="player-list">
          ${uiState.playerNames.map((name, idx) => `
            <div class="player-row">
              <div class="avatar-chip">${AVATARS[idx % AVATARS.length]}</div>
              <input
                type="text"
                class="text-input"
                maxlength="16"
                value="${escapeHtml(name)}"
                data-player-index="${idx}"
                placeholder="Jugador ${idx + 1}"
              />
              ${canRemove ? `<button type="button" class="btn-icon btn-danger" data-remove-index="${idx}" aria-label="Quitar jugador">✕</button>` : ''}
            </div>
          `).join('')}
        </div>
      </div>

      ${game.difficulties?.length ? `
        <div class="panel">
          <strong>Nivel de dificultad</strong>
          <div class="diff-grid">
            ${game.difficulties.map((d) => `
              <button type="button" class="mode-option ${uiState.selectedDifficulty === d.id ? 'selected' : ''}" data-local-diff="${escapeHtml(d.id)}" style="padding: 10px 8px;">
                <strong style="font-size: 0.9rem;">${escapeHtml(d.label)}</strong>
                <span class="muted" style="font-size: 0.72rem;">${escapeHtml(d.desc)}</span>
              </button>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <button type="button" class="btn btn-primary btn-block" id="btn-start-match" style="margin-top: auto; min-height: 56px; font-size: 1.05rem;">
        Comenzar partida
      </button>
    ` : `
      <div class="panel">
        <strong>Tu nombre en esta mesa</strong>
        <div class="player-row" style="margin-top: 10px;">
          <div class="avatar-chip">👤</div>
          <input
            type="text"
            class="text-input"
            id="input-local-name"
            maxlength="16"
            value="${escapeHtml(uiState.localName)}"
            placeholder="Tu nombre"
          />
        </div>
        <p class="muted" style="margin: 10px 0 0; font-size: 0.84rem;">
          Sin internet: un teléfono activa su <strong>Hotspot Wi-Fi</strong> (con datos apagados) y los demás se conectan a ese Wi-Fi.
        </p>
      </div>

      <div style="display: flex; flex-direction: column; gap: 10px; margin-top: auto;">
        <button type="button" class="btn btn-primary btn-block" id="btn-qr-host" style="min-height: 56px; font-size: 1.02rem;">
          👑 Crear mesa (Anfitrión)
        </button>
        <button type="button" class="btn btn-block" id="btn-qr-guest" style="min-height: 54px; font-size: 1.02rem;">
          📷 Unirse a mesa (Invitado)
        </button>
      </div>
    `}
  `;

  document.getElementById('btn-back-launcher')?.addEventListener('click', goLauncher);
  document.getElementById('btn-lobby-rules')?.addEventListener('click', () => openRulesModal(game));

  document.getElementById('btn-mode-local')?.addEventListener('click', () => {
    uiState.selectedMode = 'pass-and-play';
    renderLobby();
  });
  document.getElementById('btn-mode-qr')?.addEventListener('click', () => {
    uiState.selectedMode = 'webrtc-qr';
    renderLobby();
  });

  if (isLocal) {
    appEl.querySelectorAll('[data-player-index]').forEach((input) => {
      input.addEventListener('input', (e) => {
        uiState.playerNames[Number(e.target.dataset.playerIndex)] = e.target.value;
      });
    });

    appEl.querySelectorAll('[data-remove-index]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.removeIndex);
        if (uiState.playerNames.length > game.minPlayers) {
          uiState.playerNames.splice(idx, 1);
          renderLobby();
        }
      });
    });

    document.getElementById('btn-add-player')?.addEventListener('click', () => {
      if (uiState.playerNames.length < game.maxPlayers) {
        uiState.playerNames.push(`Jugador ${uiState.playerNames.length + 1}`);
        renderLobby();
      }
    });

    appEl.querySelectorAll('[data-local-diff]').forEach((btn) => {
      btn.addEventListener('click', () => {
        uiState.selectedDifficulty = btn.dataset.localDiff;
        renderLobby();
      });
    });

    document.getElementById('btn-start-match')?.addEventListener('click', startLocalGame);
  } else {
    document.getElementById('input-local-name')?.addEventListener('input', (e) => {
      uiState.localName = e.target.value;
    });
    document.getElementById('btn-qr-host')?.addEventListener('click', startQrHost);
    document.getElementById('btn-qr-guest')?.addEventListener('click', startQrGuest);
  }
}

function renderQrHost() {
  const game = uiState.selectedGame;
  if (!game || !uiState.adapter) return goLauncher();

  const { players, offerCode, scanning, statusMsg, statusType } = uiState.qr;
  const canInviteMore = players.length < game.maxPlayers;
  const canStart = players.length >= game.minPlayers;
  const camSupported = isCameraQrSupported();

  let qrSvgHtml = '';
  if (offerCode) {
    try {
      qrSvgHtml = `<div class="qr-box">${generateQrSvg(offerCode)}</div>`;
    } catch (err) {
      qrSvgHtml = `<div class="status-banner status-err">${escapeHtml(err.message)}</div>`;
    }
  }

  appEl.innerHTML = `
    <div class="topbar">
      <button type="button" class="btn-icon" id="btn-qr-back" aria-label="Volver">←</button>
      <div class="topbar-title">👑 Mesa Anfitrión</div>
      <button type="button" class="btn-icon btn-rules" id="btn-qr-rules" aria-label="Ver reglas">?</button>
    </div>

    ${statusMsg ? `<div class="status-banner status-${statusType}">${escapeHtml(statusMsg)}</div>` : ''}

    <div class="panel">
      <div class="game-card-header" style="margin-bottom: 10px;">
        <strong>Conectados (${players.length}/${game.maxPlayers})</strong>
        <span class="badge badge-offline">Sin internet</span>
      </div>
      <div class="player-list" style="margin: 0;">
        ${players.map((p, i) => `
          <div class="score-pill">
            <span>${escapeHtml(p.avatar)} ${escapeHtml(p.name)}</span>
            <span class="badge ${i === 0 ? '' : 'badge-offline'}">${i === 0 ? '👑 Tú' : '✅ Conectado'}</span>
          </div>
        `).join('')}
      </div>
    </div>

    ${!offerCode ? `
      ${game.difficulties?.length ? `
        <div class="panel">
          <strong>Nivel de dificultad</strong>
          <div class="diff-grid">
            ${game.difficulties.map((d) => `
              <button type="button" class="mode-option ${uiState.selectedDifficulty === d.id ? 'selected' : ''}" data-diff-id="${escapeHtml(d.id)}" style="padding: 10px 8px;">
                <strong style="font-size: 0.9rem;">${escapeHtml(d.label)}</strong>
                <span class="muted" style="font-size: 0.72rem;">${escapeHtml(d.desc)}</span>
              </button>
            `).join('')}
          </div>
        </div>
      ` : ''}
      <div style="display: flex; flex-direction: column; gap: 10px; margin-top: auto;">
        ${canInviteMore ? `
          <button type="button" class="btn btn-primary btn-block" id="btn-gen-offer" style="min-height: 54px;">
            + Invitar jugador por QR
          </button>
        ` : ''}
        <button type="button" class="btn btn-success btn-block" id="btn-host-start" ${canStart ? '' : 'disabled'} style="min-height: 56px; font-size: 1.05rem;">
          Comenzar partida (${players.length} jugadores)
        </button>
      </div>
    ` : `
      <div class="panel">
        <strong>Paso 1: Muestra este QR al Invitado</strong>
        ${qrSvgHtml}
        <button type="button" class="btn btn-block" id="btn-copy-offer" style="min-height: 44px; font-size: 0.9rem;">
          📋 Copiar código de Oferta (respaldo)
        </button>
      </div>

      <div class="panel">
        <strong>Paso 2: Escanea o pega la Respuesta del Invitado</strong>
        ${scanning ? `
          <div class="camera-box">
            <video id="qr-video" class="camera-video" muted playsinline></video>
          </div>
          <button type="button" class="btn btn-danger btn-block" id="btn-stop-scan">Detener cámara</button>
        ` : `
          <div style="display: flex; flex-direction: column; gap: 8px; margin-top: 10px;">
            ${camSupported ? `
              <button type="button" class="btn btn-primary btn-block" id="btn-scan-answer">📷 Escanear QR de Respuesta</button>
            ` : `
              <p class="muted" style="margin: 0; font-size: 0.82rem;">Este navegador no soporta lectura QR directa en cámara. Pega abajo el código de respuesta del invitado (por AirDrop / portapapeles).</p>
            `}
            <textarea class="code-textarea" id="input-answer-code" placeholder="O pega aquí el código de Respuesta (M1:...)"></textarea>
            <div class="game-card-actions">
              <button type="button" class="btn btn-success" id="btn-apply-answer">Conectar invitado</button>
              <button type="button" class="btn btn-danger" id="btn-cancel-invite">Cancelar</button>
            </div>
          </div>
        `}
      </div>
    `}
  `;

  document.getElementById('btn-qr-back')?.addEventListener('click', () => openLobby(game));
  document.getElementById('btn-qr-rules')?.addEventListener('click', () => openRulesModal(game));

  document.getElementById('btn-gen-offer')?.addEventListener('click', async () => {
    uiState.qr.statusMsg = 'Generando código QR local...';
    uiState.qr.statusType = 'info';
    renderQrHost();
    try {
      const code = await uiState.adapter.createInviteOffer(AVATARS);
      uiState.qr.offerCode = code;
      uiState.qr.statusMsg = 'QR listo. Que tu amigo lo escanee y luego escanea su QR de respuesta.';
      uiState.qr.statusType = 'info';
    } catch (err) {
      uiState.qr.statusMsg = err.message || 'No se pudo generar la oferta.';
      uiState.qr.statusType = 'err';
    }
    renderQrHost();
  });

  document.getElementById('btn-copy-offer')?.addEventListener('click', () => {
    copyText(uiState.qr.offerCode, (ok) => {
      uiState.qr.statusMsg = ok ? '📋 Código de Oferta copiado.' : 'No se pudo copiar automáticamente.';
      uiState.qr.statusType = ok ? 'ok' : 'err';
      renderQrHost();
    });
  });

  const handleAnswer = async (code) => {
    try {
      uiState.qr.statusMsg = 'Conectando por red local...';
      uiState.qr.statusType = 'info';
      renderQrHost();
      await uiState.adapter.acceptGuestAnswer(code);
    } catch (err) {
      uiState.qr.statusMsg = err.message || 'Código de respuesta inválido.';
      uiState.qr.statusType = 'err';
      renderQrHost();
    }
  };

  document.getElementById('btn-scan-answer')?.addEventListener('click', async () => {
    uiState.qr.scanning = true;
    renderQrHost();
    const videoEl = document.getElementById('qr-video');
    uiState.qr.scannerHandle = await startQrScanner(videoEl, {
      onCode: (code) => {
        uiState.qr.scanning = false;
        handleAnswer(code);
      },
      onError: (msg) => {
        uiState.qr.scanning = false;
        uiState.qr.statusMsg = msg;
        uiState.qr.statusType = 'err';
        renderQrHost();
      }
    });
  });

  document.getElementById('btn-stop-scan')?.addEventListener('click', () => {
    stopActiveScanner();
    renderQrHost();
  });

  document.getElementById('btn-apply-answer')?.addEventListener('click', () => {
    const val = document.getElementById('input-answer-code')?.value || '';
    if (!val.trim()) return;
    handleAnswer(val);
  });

  document.getElementById('btn-cancel-invite')?.addEventListener('click', () => {
    stopActiveScanner();
    uiState.adapter.cancelPendingInvite();
    uiState.qr.offerCode = '';
    uiState.qr.statusMsg = 'Invitación cancelada.';
    uiState.qr.statusType = 'info';
    renderQrHost();
  });

  appEl.querySelectorAll('[data-diff-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      uiState.selectedDifficulty = btn.dataset.diffId;
      renderQrHost();
    });
  });

  document.getElementById('btn-host-start')?.addEventListener('click', () => {
    uiState.adapter.start(game, { difficulty: uiState.selectedDifficulty });
  });
}

function renderQrGuest() {
  const game = uiState.selectedGame;
  if (!game || !uiState.adapter) return goLauncher();

  const { players, connected, answerCode, scanning, statusMsg, statusType } = uiState.qr;
  const camSupported = isCameraQrSupported();

  let qrSvgHtml = '';
  if (answerCode) {
    try {
      qrSvgHtml = `<div class="qr-box">${generateQrSvg(answerCode)}</div>`;
    } catch (err) {
      qrSvgHtml = `<div class="status-banner status-err">${escapeHtml(err.message)}</div>`;
    }
  }

  appEl.innerHTML = `
    <div class="topbar">
      <button type="button" class="btn-icon" id="btn-guest-back" aria-label="Volver">←</button>
      <div class="topbar-title">📷 Unirse por QR</div>
      <button type="button" class="btn-icon btn-rules" id="btn-guest-rules" aria-label="Ver reglas">?</button>
    </div>

    ${statusMsg ? `<div class="status-banner status-${statusType}">${escapeHtml(statusMsg)}</div>` : ''}

    ${connected ? `
      <div class="panel">
        <div class="game-card-header" style="margin-bottom: 10px;">
          <strong>Jugadores en la mesa (${players.length})</strong>
          <span class="badge badge-offline">Conectado</span>
        </div>
        <div class="player-list" style="margin: 0;">
          ${players.map((p) => `
            <div class="score-pill">
              <span>${escapeHtml(p.avatar)} ${escapeHtml(p.name)}</span>
              <span class="badge badge-offline">Listo</span>
            </div>
          `).join('')}
        </div>
      </div>
    ` : !answerCode ? `
      <div class="panel">
        <strong>Paso 1: Escanea el QR del Anfitrión</strong>
        ${scanning ? `
          <div class="camera-box">
            <video id="qr-video" class="camera-video" muted playsinline></video>
          </div>
          <button type="button" class="btn btn-danger btn-block" id="btn-stop-scan">Detener cámara</button>
        ` : `
          <div style="display: flex; flex-direction: column; gap: 10px; margin-top: 10px;">
            ${camSupported ? `
              <button type="button" class="btn btn-primary btn-block" id="btn-scan-offer" style="min-height: 54px;">
                📷 Abrir cámara y escanear QR
              </button>
            ` : `
              <p class="muted" style="margin: 0; font-size: 0.84rem;">En Safari iOS, escanea el QR con la cámara normal o recíbelo por AirDrop y pégalo aquí:</p>
            `}
            <textarea class="code-textarea" id="input-offer-code" placeholder="Pega aquí el código de Oferta (M1:...)"></textarea>
            <button type="button" class="btn btn-success btn-block" id="btn-apply-offer">Generar mi QR de Respuesta</button>
          </div>
        `}
      </div>
    ` : `
      <div class="panel">
        <strong>Paso 2: Muestra este QR al Anfitrión</strong>
        ${qrSvgHtml}
        <p class="muted" style="text-align: center; margin: 6px 0 10px;">
          Cuando el Anfitrión lo escanee, entrarás automáticamente a la mesa.
        </p>
        <button type="button" class="btn btn-block" id="btn-copy-answer" style="min-height: 44px; font-size: 0.9rem;">
          📋 Copiar código de Respuesta (respaldo)
        </button>
      </div>
    `}
  `;

  document.getElementById('btn-guest-back')?.addEventListener('click', () => openLobby(game));
  document.getElementById('btn-guest-rules')?.addEventListener('click', () => openRulesModal(game));

  const handleOffer = async (code) => {
    try {
      uiState.qr.statusMsg = 'Generando QR de respuesta...';
      uiState.qr.statusType = 'info';
      renderQrGuest();
      const answer = await uiState.adapter.acceptHostOffer(code, game);
      uiState.qr.answerCode = answer;
      uiState.qr.statusMsg = 'Paso 2: Muestra este QR al Anfitrión para completar la conexión.';
      uiState.qr.statusType = 'info';
    } catch (err) {
      uiState.qr.statusMsg = err.message || 'No se pudo procesar el código de oferta.';
      uiState.qr.statusType = 'err';
    }
    renderQrGuest();
  };

  document.getElementById('btn-scan-offer')?.addEventListener('click', async () => {
    uiState.qr.scanning = true;
    renderQrGuest();
    const videoEl = document.getElementById('qr-video');
    uiState.qr.scannerHandle = await startQrScanner(videoEl, {
      onCode: (code) => {
        uiState.qr.scanning = false;
        handleOffer(code);
      },
      onError: (msg) => {
        uiState.qr.scanning = false;
        uiState.qr.statusMsg = msg;
        uiState.qr.statusType = 'err';
        renderQrGuest();
      }
    });
  });

  document.getElementById('btn-stop-scan')?.addEventListener('click', () => {
    stopActiveScanner();
    renderQrGuest();
  });

  document.getElementById('btn-apply-offer')?.addEventListener('click', () => {
    const val = document.getElementById('input-offer-code')?.value || '';
    if (!val.trim()) return;
    handleOffer(val);
  });

  document.getElementById('btn-copy-answer')?.addEventListener('click', () => {
    copyText(uiState.qr.answerCode, (ok) => {
      uiState.qr.statusMsg = ok ? '📋 Código de Respuesta copiado.' : 'No se pudo copiar automáticamente.';
      uiState.qr.statusType = ok ? 'ok' : 'err';
      renderQrGuest();
    });
  });
}

function renderPlaying() {
  const game = uiState.selectedGame;
  const viewState = uiState.lastViewState;
  if (!game || !viewState) return;

  appEl.innerHTML = `
    <div class="topbar">
      <button type="button" class="btn-icon" id="btn-exit-game" aria-label="Salir al menú">←</button>
      <div class="topbar-title">${escapeHtml(game.icon)} ${escapeHtml(game.name)}</div>
      <div class="topbar-actions">
        <button type="button" class="btn-icon btn-rules" id="btn-game-rules" aria-label="Ver reglas">?</button>
      </div>
    </div>
    <div id="game-stage" style="flex: 1; display: flex; flex-direction: column;"></div>
  `;

  document.getElementById('btn-exit-game')?.addEventListener('click', goLauncher);
  document.getElementById('btn-game-rules')?.addEventListener('click', () => openRulesModal(game));

  const stage = document.getElementById('game-stage');

  if (viewState.needsCurtain) {
    const activePlayer = viewState.meta.players.find((p) => p.id === viewState.meta.activePlayerId);
    const pName = activePlayer ? activePlayer.name : 'Siguiente jugador';
    const pAvatar = activePlayer ? activePlayer.avatar : '🎲';

    stage.innerHTML = `
      <div class="curtain-screen">
        <span class="badge">Cortina de privacidad</span>
        <div class="curtain-avatar">${escapeHtml(pAvatar)}</div>
        <h2 class="curtain-title">Pásale el teléfono a ${escapeHtml(pName)}</h2>
        <p class="muted" style="max-width: 280px; margin: 0;">
          Asegúrate de que nadie más esté mirando la pantalla antes de revelar tus cartas.
        </p>
        <button type="button" class="btn btn-primary curtain-btn" id="btn-reveal-curtain">
          Soy ${escapeHtml(pName)}, ver mis cartas
        </button>
      </div>
    `;

    document.getElementById('btn-reveal-curtain')?.addEventListener('click', () => {
      uiState.adapter?.confirmPrivacyReveal();
    });
    return;
  }

  game.render(stage, viewState, {
    dispatch: (action) => uiState.adapter?.dispatch(action),
    goLauncher
  });
}

function render() {
  if (uiState.screen === 'launcher') renderLauncher();
  else if (uiState.screen === 'lobby') renderLobby();
  else if (uiState.screen === 'qr-host') renderQrHost();
  else if (uiState.screen === 'qr-guest') renderQrGuest();
  else if (uiState.screen === 'playing') renderPlaying();
}

window.addEventListener('online', () => {
  if (uiState.screen === 'launcher') renderLauncher();
});
window.addEventListener('offline', () => {
  if (uiState.screen === 'launcher') renderLauncher();
});

registerServiceWorker();
render();
