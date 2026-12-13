function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getCardTier(value) {
  if (value <= 5) return { cls: 'card-low', label: 'Baja' };
  if (value <= 11) return { cls: 'card-mid', label: 'Media' };
  return { cls: 'card-high', label: 'Alta' };
}

export function renderGame(container, viewState, { dispatch, goLauncher }) {
  const { meta, publicState, privateState, localPlayerId } = viewState;
  const activePlayer = meta.players.find((p) => p.id === meta.activePlayerId);
  const roundLabel = publicState.isTieBreaker
    ? '⚡ Muerte Súbita'
    : `Ronda ${publicState.round} de ${publicState.maxRounds}`;

  let selectedCard = null;

  const scoreboardHtml = `
    <div class="scoreboard">
      ${meta.players.map((p) => {
        const isActive = meta.phase === 'playing' && p.id === meta.activePlayerId;
        const isWinner = meta.phase === 'finished' && p.id === meta.winnerId;
        return `
          <div class="score-pill ${isActive ? 'active' : ''} ${isWinner ? 'winner' : ''}">
            <span class="score-name">${escapeHtml(p.avatar)} ${escapeHtml(p.name)}</span>
            <span class="score-pts">${p.score} ★</span>
          </div>
        `;
      }).join('')}
    </div>
  `;

  if (meta.phase === 'finished') {
    const winner = meta.players.find((p) => p.id === meta.winnerId);
    const sorted = [...meta.players].sort((a, b) => b.score - a.score);

    container.innerHTML = `
      ${scoreboardHtml}
      <div class="curtain-screen" style="gap: 14px;">
        <span class="badge badge-offline">Partida terminada</span>
        <div class="curtain-avatar">🏆</div>
        <h2 class="curtain-title">¡Gana ${escapeHtml(winner?.name || 'Jugador')}!</h2>
        <div style="width: 100%; max-width: 300px; text-align: left; display: flex; flex-direction: column; gap: 6px;">
          ${sorted.map((p, idx) => `
            <div class="score-pill ${idx === 0 ? 'winner' : ''}">
              <span>${idx + 1}. ${escapeHtml(p.avatar)} ${escapeHtml(p.name)}</span>
              <span class="score-pts">${p.score} pts</span>
            </div>
          `).join('')}
        </div>
        <button type="button" class="btn btn-primary btn-block" id="btn-rematch" style="max-width: 300px; min-height: 54px;">
          Jugar revancha
        </button>
        <button type="button" class="btn btn-block" id="btn-back-menu" style="max-width: 300px;">
          Volver al catálogo
        </button>
      </div>
    `;

    container.querySelector('#btn-rematch')?.addEventListener('click', () => {
      dispatch({ type: 'REMATCH' });
    });
    container.querySelector('#btn-back-menu')?.addEventListener('click', goLauncher);
    return;
  }

  if (meta.phase === 'reveal') {
    const roundWinner = meta.players.find((p) => p.id === publicState.lastRoundWinnerId);
    const isFinalStep = publicState.isTieBreaker || publicState.round >= publicState.maxRounds;

    container.innerHTML = `
      ${scoreboardHtml}
      <div class="turn-banner">
        <span>${roundLabel}</span>
        <span>🏆 ${escapeHtml(roundWinner?.name || '')} (+1)</span>
      </div>

      <div class="table-slots">
        ${publicState.eligiblePlayerIds.map((pid) => {
          const p = meta.players.find((x) => x.id === pid);
          const cardVal = publicState.revealedCards?.[pid];
          const tier = getCardTier(cardVal);
          const isWinCard = pid === publicState.lastRoundWinnerId;
          return `
            <div class="table-slot ${isWinCard ? 'winner-card' : 'ready'}">
              <strong style="font-size: 0.85rem;">${escapeHtml(p?.avatar || '')} ${escapeHtml(p?.name || '')}</strong>
              <div class="card-face ${tier.cls}">${cardVal}</div>
              <span class="muted" style="font-size: 0.78rem;">${isWinCard ? '🏆 Ganó' : tier.label}</span>
            </div>
          `;
        }).join('')}
      </div>

      <div class="hand-zone">
        <button type="button" class="btn btn-primary btn-block" id="btn-next-round" style="min-height: 56px; font-size: 1.05rem;">
          ${isFinalStep ? 'Ver resultado final' : 'Siguiente ronda'}
        </button>
      </div>
    `;

    container.querySelector('#btn-next-round')?.addEventListener('click', () => {
      dispatch({ type: 'NEXT_ROUND' });
    });
    return;
  }

  // Fase: playing
  const hand = privateState?.hand || [];
  const isMyTurn = localPlayerId === meta.activePlayerId;

  container.innerHTML = `
    ${scoreboardHtml}
    <div class="turn-banner">
      <span>${roundLabel}</span>
      <span>Turno: ${escapeHtml(activePlayer?.avatar || '')} ${escapeHtml(activePlayer?.name || '')}</span>
    </div>

    <div class="table-slots">
      ${publicState.eligiblePlayerIds.map((pid) => {
        const p = meta.players.find((x) => x.id === pid);
        const status = publicState.tableStatus[pid];
        const isReady = status === 'ready';
        return `
          <div class="table-slot ${isReady ? 'ready' : ''}">
            <strong style="font-size: 0.85rem;">${escapeHtml(p?.avatar || '')} ${escapeHtml(p?.name || '')}</strong>
            ${isReady
              ? '<div class="card-back" aria-label="Carta boca abajo"></div><span class="badge badge-offline">Listo</span>'
              : '<div style="height: 74px; display: flex; align-items: center; font-size: 1.8rem;">⏳</div><span class="badge">Esperando</span>'
            }
          </div>
        `;
      }).join('')}
    </div>

    <div class="hand-zone">
      <div class="muted" style="text-align: center;">
        ${isMyTurn ? 'Toca una carta secreta de tu mano y confirma:' : `Esperando a ${escapeHtml(activePlayer?.name || '')}...`}
      </div>
      <div class="hand-cards" style="grid-template-columns: repeat(${Math.max(hand.length, 1)}, 1fr);">
        ${hand.map((cardVal) => {
          const tier = getCardTier(cardVal);
          return `
            <button type="button" class="hand-card-btn ${tier.cls}" data-card="${cardVal}" ${isMyTurn ? '' : 'disabled'}>
              <span>${cardVal}</span>
              <span class="hand-card-tier">${tier.label}</span>
            </button>
          `;
        }).join('')}
      </div>
      <button type="button" class="btn btn-primary btn-block" id="btn-confirm-card" disabled style="min-height: 56px; font-size: 1.05rem;">
        Confirmar carta
      </button>
    </div>
  `;

  const confirmBtn = container.querySelector('#btn-confirm-card');
  const cardBtns = container.querySelectorAll('[data-card]');

  cardBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedCard = Number(btn.dataset.card);
      cardBtns.forEach((b) => b.classList.toggle('selected', Number(b.dataset.card) === selectedCard));
      if (confirmBtn) {
        confirmBtn.disabled = false;
        confirmBtn.textContent = `Bajar carta ${selectedCard}`;
      }
    });
  });

  confirmBtn?.addEventListener('click', () => {
    if (selectedCard === null) return;
    dispatch({
      type: 'PLAY_CARD',
      payload: { card: selectedCard }
    });
  });
}

