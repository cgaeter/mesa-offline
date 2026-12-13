import { GAMES, getGameById } from './registry.js';
import { PassAndPlayAdapter, getSavedSessionMeta, clearSavedSession } from './transport-local.js';
import { openRulesModal, closeRulesModal } from './rules-modal.js';

const AVATARS = ['🦊', '🐙', '🦉', '🐸', '🦁', '🐼'];

const appEl = document.getElementById('app');

const uiState = {
  screen: 'launcher', // 'launcher' | 'lobby' | 'playing'
  selectedGame: null,
  playerNames: ['Jugador 1', 'Jugador 2'],
  adapter: null,
  unsubscribe: null,
  lastViewState: null
};

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function registerServiceWorker() {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Silent fail on unsupported contexts (e.g. file://)
      });
    });
  }
}

function teardownAdapter() {
  if (uiState.unsubscribe) {
    uiState.unsubscribe();
    uiState.unsubscribe = null;
  }
  if (uiState.adapter) {
    uiState.adapter.destroy();
    uiState.adapter = null;
  }
  uiState.lastViewState = null;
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
  uiState.screen = 'lobby';
  const defaultCount = Math.max(game.minPlayers, 2);
  uiState.playerNames = Array.from({ length: defaultCount }, (_, i) => `Jugador ${i + 1}`);
  render();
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

  await adapter.start(game, { players });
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

function renderLauncher() {
  const saved = getSavedSessionMeta();
  const savedGame = saved ? getGameById(saved.gameId) : null;
  const onlineBadge = navigator.onLine ? '📶 En línea (Listo Offline)' : '✈️ Modo Offline activo';

  appEl.innerHTML = `
    <div class="topbar">
      <div class="topbar-title">🎲 Mesa Offline</div>
      <span class="badge badge-offline">${onlineBadge}</span>
    </div>

    <div class="hero">
      <h1>Juegos de Mesa</h1>
      <p class="muted">Funciona 100% sin internet. Elige un juego para empezar.</p>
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
        <button type="button" class="mode-option selected">
          <strong>📱 1 Teléfono</strong>
          <span class="muted" style="font-size: 0.78rem;">Pass & Play (Modo Avión)</span>
        </button>
        <button type="button" class="mode-option" disabled>
          <strong>📡 Varios (QR)</strong>
          <span class="badge badge-soon" style="align-self: flex-start; margin-top: 2px;">Hito 2</span>
        </button>
      </div>
    </div>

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

    <button type="button" class="btn btn-primary btn-block" id="btn-start-match" style="margin-top: auto; min-height: 56px; font-size: 1.05rem;">
      Comenzar partida
    </button>
  `;

  document.getElementById('btn-back-launcher')?.addEventListener('click', goLauncher);
  document.getElementById('btn-lobby-rules')?.addEventListener('click', () => openRulesModal(game));

  appEl.querySelectorAll('[data-player-index]').forEach((input) => {
    input.addEventListener('input', (e) => {
      const idx = Number(e.target.dataset.playerIndex);
      uiState.playerNames[idx] = e.target.value;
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

  document.getElementById('btn-start-match')?.addEventListener('click', startLocalGame);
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

