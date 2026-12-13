import { PALETTE } from './rules.js';

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

const COLOR_MAP = new Map(PALETTE.map((c) => [c.id, c]));

function renderPeg(colorId, size = 'sm') {
  const c = COLOR_MAP.get(colorId);
  if (!c) return `<span class="cr-peg cr-peg-${size} cr-peg-empty">·</span>`;
  return `<span class="cr-peg cr-peg-${size} cr-col-${c.id}" title="${c.name}">${c.symbol}</span>`;
}

export function renderGame(container, viewState, { dispatch, goLauncher }) {
  const { meta, publicState, privateState, localPlayerId } = viewState;
  const activePlayer = meta.players.find((p) => p.id === meta.activePlayerId);
  const isMyTurn = meta.phase === 'playing' && localPlayerId === meta.activePlayerId;
  const activePalette = PALETTE.slice(0, publicState.colorCount);

  if (meta.phase === 'finished') {
    const winner = meta.players.find((p) => p.id === meta.winnerId);
    const secret = publicState.revealedSecret || [];

    container.innerHTML = `
      <div class="curtain-screen" style="gap: 14px;">
        <span class="badge badge-offline">${escapeHtml(publicState.difficultyLabel)}</span>
        <div class="curtain-avatar">🔓</div>
        <h2 class="curtain-title">¡Gana ${escapeHtml(winner?.avatar || '')} ${escapeHtml(winner?.name || '')}!</h2>
        <p class="muted" style="margin: 0;">${escapeHtml(publicState.lastNotice)}</p>
        <div class="panel" style="width: 100%; max-width: 320px;">
          <div class="muted" style="margin-bottom: 8px; font-size: 0.82rem;">Código secreto revelado:</div>
          <div style="display: flex; justify-content: center; gap: 8px;">
            ${secret.map((cid) => renderPeg(cid, 'md')).join('')}
          </div>
        </div>
        <button type="button" class="btn btn-primary btn-block" id="btn-cr-rematch" style="max-width: 320px; min-height: 54px;">
          Jugar revancha
        </button>
        <button type="button" class="btn btn-block" id="btn-cr-menu" style="max-width: 320px;">
          Volver al catálogo
        </button>
      </div>
    `;

    container.querySelector('#btn-cr-rematch')?.addEventListener('click', () => {
      dispatch({ type: 'REMATCH' });
    });
    container.querySelector('#btn-cr-menu')?.addEventListener('click', goLauncher);
    return;
  }

  // Estado UI local para este turno
  let activeTab = 'guess'; // 'guess' | 'spy' | 'block'
  const slots = Array(publicState.codeLength).fill(null);
  let selectedSpyTarget = null;
  let selectedBlockTarget = null;
  let selectedBlockColor = null;

  const history = privateState?.history || [];
  const lockedColor = privateState?.lockedColor || null;
  const lockedObj = lockedColor ? COLOR_MAP.get(lockedColor) : null;
  const lastBlockedTargetId = privateState?.lastBlockedTargetId || null;
  const rivals = meta.players.filter((p) => p.id !== localPlayerId);

  const roundText = publicState.maxRounds
    ? `Ronda ${publicState.round}/${publicState.maxRounds}`
    : `Ronda ${publicState.round}`;

  const renderInner = () => {
    container.innerHTML = `
      <div class="scoreboard">
        ${meta.players.map((p) => {
          const isAct = p.id === meta.activePlayerId;
          const cnt = publicState.attemptCounts?.[p.id] || 0;
          return `
            <div class="score-pill ${isAct ? 'active' : ''}">
              <span class="score-name">${escapeHtml(p.avatar)} ${escapeHtml(p.name)}</span>
              <span class="score-pts" style="color: var(--muted); font-size: 0.82rem;">${cnt} int.</span>
            </div>
          `;
        }).join('')}
      </div>

      <div class="turn-banner">
        <span>${roundText} · ${escapeHtml(publicState.difficultyLabel)}</span>
        <span>Turno: ${escapeHtml(activePlayer?.avatar || '')} ${escapeHtml(activePlayer?.name || '')}</span>
      </div>

      ${lockedObj && isMyTurn ? `
        <div class="status-banner status-err" style="padding: 8px 10px; font-size: 0.84rem;">
          🔒 ¡Sabotaje! Alguien bloqueó el color <strong>${escapeHtml(lockedObj.name)} (${lockedObj.symbol})</strong> en este turno.
        </div>
      ` : ''}

      <div class="cr-history">
        ${history.length === 0
          ? `<div class="muted" style="text-align: center; padding: 14px 8px;">Tu cuaderno secreto está vacío. Haz tu primer intento o espía a un rival.</div>`
          : history.map((entry) => `
              <div class="cr-history-row ${entry.source === 'spy' ? 'is-spy' : ''}">
                <div class="cr-row-pegs">
                  ${entry.guess.map((cid) => renderPeg(cid, 'sm')).join('')}
                </div>
                <div class="cr-row-clues">
                  <span class="badge" style="color: #86efac;">🎯 ${entry.exact}</span>
                  <span class="badge" style="color: #fcd34d;">🔁 ${entry.near}</span>
                  ${entry.source === 'spy' ? `<span class="badge" style="color: #c4b5fd;">🕵️ ${escapeHtml(entry.fromName || '')}</span>` : ''}
                </div>
              </div>
            `).join('')
        }
      </div>

      ${isMyTurn ? `
        <div class="cr-action-panel">
          <div class="cr-tabs">
            <button type="button" class="cr-tab ${activeTab === 'guess' ? 'selected' : ''}" data-tab="guess">🔓 Descifrar</button>
            <button type="button" class="cr-tab ${activeTab === 'spy' ? 'selected' : ''}" data-tab="spy">🕵️ Espiar</button>
            <button type="button" class="cr-tab ${activeTab === 'block' ? 'selected' : ''}" data-tab="block">🔒 Bloquear</button>
          </div>

          ${activeTab === 'guess' ? `
            <div class="cr-slots">
              ${slots.map((cid, idx) => `
                <button type="button" class="cr-slot-btn" data-slot-idx="${idx}" aria-label="Posición ${idx + 1}">
                  ${renderPeg(cid, 'md')}
                </button>
              `).join('')}
            </div>
            <div class="cr-palette">
              ${activePalette.map((c) => {
                const isLocked = c.id === lockedColor;
                const isDup = !publicState.allowRepeats && slots.includes(c.id);
                return `
                  <button
                    type="button"
                    class="cr-peg cr-peg-md cr-col-${c.id} ${isLocked || isDup ? 'cr-peg-disabled' : ''}"
                    data-pick-color="${c.id}"
                    ${isLocked || isDup ? 'disabled' : ''}
                    title="${c.name}"
                  >${isLocked ? '🔒' : c.symbol}</button>
                `;
              }).join('')}
            </div>
            <button type="button" class="btn btn-primary btn-block" id="btn-cr-guess" ${slots.includes(null) ? 'disabled' : ''} style="min-height: 50px;">
              Probar código
            </button>
          ` : activeTab === 'spy' ? `
            <p class="muted" style="margin: 0; font-size: 0.82rem;">Espionaje 100% silencioso: copia el último intento y pistas de un rival.</p>
            <div style="display: flex; flex-direction: column; gap: 6px;">
              ${rivals.map((r) => {
                const cnt = publicState.attemptCounts?.[r.id] || 0;
                const sel = selectedSpyTarget === r.id;
                return `
                  <button type="button" class="mode-option ${sel ? 'selected' : ''}" data-spy-id="${r.id}" ${cnt === 0 ? 'disabled' : ''} style="flex-direction: row; justify-content: space-between; align-items: center;">
                    <strong>${escapeHtml(r.avatar)} ${escapeHtml(r.name)}</strong>
                    <span class="muted" style="font-size: 0.78rem;">${cnt === 0 ? 'Sin intentos aún' : `${cnt} intentos`}</span>
                  </button>
                `;
              }).join('')}
            </div>
            <button type="button" class="btn btn-primary btn-block" id="btn-cr-spy" ${selectedSpyTarget ? '' : 'disabled'} style="min-height: 50px;">
              🕵️ Espiar en silencio
            </button>
          ` : `
            <p class="muted" style="margin: 0; font-size: 0.82rem;">Elige un rival y bloquea 1 color en su próximo turno:</p>
            <div style="display: flex; flex-wrap: wrap; gap: 6px;">
              ${rivals.map((r) => {
                const blockedLast = r.id === lastBlockedTargetId;
                const sel = selectedBlockTarget === r.id;
                return `
                  <button type="button" class="btn ${sel ? 'btn-primary' : ''}" data-block-target="${r.id}" ${blockedLast ? 'disabled' : ''} style="min-height: 40px; padding: 6px 12px; font-size: 0.85rem;">
                    ${escapeHtml(r.avatar)} ${escapeHtml(r.name)}${blockedLast ? ' (espera)' : ''}
                  </button>
                `;
              }).join('')}
            </div>
            <div class="cr-palette">
              ${activePalette.map((c) => `
                <button
                  type="button"
                  class="cr-peg cr-peg-md cr-col-${c.id} ${selectedBlockColor === c.id ? 'cr-peg-selected' : ''}"
                  data-block-color="${c.id}"
                  title="${c.name}"
                >${c.symbol}</button>
              `).join('')}
            </div>
            <button type="button" class="btn btn-primary btn-block" id="btn-cr-block" ${selectedBlockTarget && selectedBlockColor ? '' : 'disabled'} style="min-height: 50px;">
              🔒 Bloquear color
            </button>
          `}
        </div>
      ` : `
        <div class="panel" style="text-align: center; margin-top: auto;">
          <strong>Turno de ${escapeHtml(activePlayer?.avatar || '')} ${escapeHtml(activePlayer?.name || '')}</strong>
          <p class="muted" style="margin: 6px 0 0;">${escapeHtml(publicState.lastNotice)}</p>
        </div>
      `}
    `;

    if (!isMyTurn) return;

    container.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeTab = btn.dataset.tab;
        renderInner();
      });
    });

    container.querySelectorAll('[data-slot-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.slotIdx);
        slots[idx] = null;
        renderInner();
      });
    });

    container.querySelectorAll('[data-pick-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const emptyIdx = slots.indexOf(null);
        if (emptyIdx !== -1) {
          slots[emptyIdx] = btn.dataset.pickColor;
          renderInner();
        }
      });
    });

    container.querySelector('#btn-cr-guess')?.addEventListener('click', () => {
      if (slots.includes(null)) return;
      dispatch({ type: 'GUESS', payload: { guess: [...slots] } });
    });

    container.querySelectorAll('[data-spy-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedSpyTarget = btn.dataset.spyId;
        renderInner();
      });
    });

    container.querySelector('#btn-cr-spy')?.addEventListener('click', () => {
      if (!selectedSpyTarget) return;
      dispatch({ type: 'SPY', payload: { targetPlayerId: selectedSpyTarget } });
    });

    container.querySelectorAll('[data-block-target]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedBlockTarget = btn.dataset.blockTarget;
        renderInner();
      });
    });

    container.querySelectorAll('[data-block-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedBlockColor = btn.dataset.blockColor;
        renderInner();
      });
    });

    container.querySelector('#btn-cr-block')?.addEventListener('click', () => {
      if (!selectedBlockTarget || !selectedBlockColor) return;
      dispatch({
        type: 'BLOCK',
        payload: { targetPlayerId: selectedBlockTarget, color: selectedBlockColor }
      });
    });
  };

  renderInner();
}

