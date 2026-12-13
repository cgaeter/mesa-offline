import { getValidTargets } from './rules.js';

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderGame(container, viewState, { dispatch, goLauncher }) {
  const { meta, publicState, privateState, localPlayerId, mode } = viewState;
  const playerMap = new Map(meta.players.map((p) => [p.id, p]));
  const localPlayer = playerMap.get(localPlayerId);
  const myStatus = publicState.submissionStatus?.[localPlayerId];
  const canActNow = meta.phase === 'playing' && myStatus === 'waiting' && (mode === 'webrtc-qr' || localPlayerId === meta.activePlayerId);

  const validTargets = canActNow ? getValidTargets(publicState.board, localPlayerId) : [];
  const validSet = new Set(validTargets.map((t) => `${t.row},${t.col}`));
  const recentSet = new Set(publicState.recentCells || []);

  const myEnergy = privateState?.energy ?? 0;
  let selectedCell = null;
  let currentBid = 0;

  const scoreboardHtml = `
    <div class="scoreboard">
      ${meta.players.map((p) => {
        const isActive = meta.phase === 'playing' && mode === 'pass-and-play' && p.id === meta.activePlayerId;
        const isWinner = meta.phase === 'finished' && p.id === meta.winnerId;
        const st = publicState.submissionStatus?.[p.id];
        const statusMark = meta.phase === 'playing'
          ? (st === 'ready' ? '✅' : st === 'skipped' ? '🚫' : '⏳')
          : '';
        return `
          <div class="score-pill cq-p-${escapeHtml(p.color)} ${isActive ? 'active' : ''} ${isWinner ? 'winner' : ''}">
            <span class="score-name">${escapeHtml(p.avatar)} ${escapeHtml(p.name)}</span>
            <span class="score-pts">${p.score} ${statusMark}</span>
          </div>
        `;
      }).join('')}
    </div>
  `;

  const renderBoardHtml = () => `
    <div class="cq-board">
      ${publicState.board.map((rowArr, r) =>
        rowArr.map((cell, c) => {
          const key = `${r},${c}`;
          const isValid = validSet.has(key);
          const isRecent = meta.phase === 'reveal' && recentSet.has(key);
          const owner = cell.owner ? playerMap.get(cell.owner) : null;

          let classes = 'cq-cell';
          let content = '';

          if (cell.type === 'wall') {
            classes += ' cq-wall';
            content = '🧱';
          } else if (cell.type === 'lost') {
            classes += ' cq-lost';
            content = '🕳️';
          } else if (owner) {
            classes += ` cq-p-${owner.color}`;
            content = cell.type === 'relic' ? `${owner.avatar}<span style="font-size:0.65rem;line-height:1;">💎</span>` : owner.avatar;
          } else if (cell.type === 'relic') {
            content = '💎';
          }

          if (isValid) classes += ' cq-valid';
          if (isRecent) classes += ' cq-recent';

          return `
            <button
              type="button"
              class="${classes}"
              data-cell="${key}"
              ${isValid ? '' : 'disabled'}
              aria-label="Fila ${r + 1} Columna ${c + 1}"
            >${content}</button>
          `;
        }).join('')
      ).join('')}
    </div>
  `;

  if (meta.phase === 'finished') {
    const winner = playerMap.get(meta.winnerId);
    const energies = publicState.finalEnergies || {};
    const sorted = [...meta.players].sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (energies[b.id] || 0) - (energies[a.id] || 0);
    });

    container.innerHTML = `
      ${renderBoardHtml()}
      <div class="panel" style="text-align: center;">
        <span class="badge badge-offline">${escapeHtml(publicState.difficultyLabel)} · Fin</span>
        <h2 style="margin: 8px 0 10px;">🏆 ¡Gana ${escapeHtml(winner?.avatar || '')} ${escapeHtml(winner?.name || '')}!</h2>
        <div style="display: flex; flex-direction: column; gap: 6px; margin-bottom: 14px; text-align: left;">
          ${sorted.map((p, idx) => `
            <div class="score-pill ${idx === 0 ? 'winner' : ''}">
              <span>${idx + 1}. ${escapeHtml(p.avatar)} ${escapeHtml(p.name)}</span>
              <span class="score-pts">${p.score} pts · ${energies[p.id] ?? 0}⚡</span>
            </div>
          `).join('')}
        </div>
        <div style="display: flex; flex-direction: column; gap: 8px;">
          <button type="button" class="btn btn-primary btn-block" id="btn-cq-rematch" style="min-height: 52px;">
            Jugar revancha
          </button>
          <button type="button" class="btn btn-block" id="btn-cq-menu">
            Volver al catálogo
          </button>
        </div>
      </div>
    `;

    container.querySelector('#btn-cq-rematch')?.addEventListener('click', () => {
      dispatch({ type: 'REMATCH' });
    });
    container.querySelector('#btn-cq-menu')?.addEventListener('click', goLauncher);
    return;
  }

  if (meta.phase === 'reveal') {
    const isLast = publicState.round >= publicState.maxRounds;
    container.innerHTML = `
      ${scoreboardHtml}
      <div class="turn-banner">
        <span>Ronda ${publicState.round} de ${publicState.maxRounds}</span>
        <span>Resolución simultánea</span>
      </div>
      ${renderBoardHtml()}
      <div class="cq-report-list">
        ${(publicState.lastRoundReport || []).map((item) => `
          <div class="cq-report-item">${escapeHtml(item.text)}</div>
        `).join('')}
      </div>
      <button type="button" class="btn btn-primary btn-block" id="btn-cq-next" style="margin-top: auto; min-height: 54px; font-size: 1.02rem;">
        ${isLast ? 'Ver resultado final' : 'Siguiente ronda (+1⚡ a todos)'}
      </button>
    `;

    container.querySelector('#btn-cq-next')?.addEventListener('click', () => {
      dispatch({ type: 'NEXT_ROUND' });
    });
    return;
  }

  // Fase: playing
  container.innerHTML = `
    ${scoreboardHtml}
    <div class="turn-banner">
      <span>Ronda ${publicState.round}/${publicState.maxRounds} · ${escapeHtml(publicState.difficultyLabel)}</span>
      <span>Tu energía: <strong>${myEnergy} ⚡</strong></span>
    </div>
    ${renderBoardHtml()}

    ${canActNow ? `
      <div class="cq-bid-box">
        <div style="display: flex; justify-content: space-between; align-items: center;">
          <strong style="font-size: 0.9rem;">${escapeHtml(localPlayer?.avatar || '')} ${escapeHtml(localPlayer?.name || '')}: elige casilla y apuesta</strong>
          <span class="badge" style="color: var(--warning);">Máx. ${myEnergy}⚡</span>
        </div>
        <div class="cq-stepper">
          <button type="button" class="btn" id="btn-bid-minus" style="min-height: 48px; font-size: 1.3rem;">−</button>
          <div class="cq-bid-display" id="cq-bid-val">0 ⚡</div>
          <button type="button" class="btn" id="btn-bid-plus" style="min-height: 48px; font-size: 1.3rem;">+</button>
        </div>
        <button type="button" class="btn btn-primary btn-block" id="btn-cq-submit" disabled style="min-height: 52px; font-size: 1rem;">
          Toca una casilla punteada arriba
        </button>
      </div>
    ` : `
      <div class="panel" style="text-align: center; margin-top: auto;">
        <strong>${myStatus === 'skipped' ? '🚫 Sin salidas disponibles esta ronda' : '✅ Movimiento fijado en secreto'}</strong>
        <p class="muted" style="margin: 6px 0 0;">Esperando a que los demás confirmen su jugada...</p>
      </div>
    `}
  `;

  if (!canActNow) return;

  const bidValEl = container.querySelector('#cq-bid-val');
  const submitBtn = container.querySelector('#btn-cq-submit');
  const cellBtns = container.querySelectorAll('[data-cell].cq-valid');

  const syncControls = () => {
    if (bidValEl) bidValEl.textContent = `${currentBid} ⚡`;
    if (submitBtn) {
      submitBtn.disabled = !selectedCell;
      submitBtn.textContent = selectedCell
        ? `Fijar movimiento (${currentBid} ⚡)`
        : 'Toca una casilla punteada arriba';
    }
  };

  cellBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const [r, c] = btn.dataset.cell.split(',').map(Number);
      selectedCell = { row: r, col: c };
      cellBtns.forEach((b) => b.classList.toggle('cq-selected', b === btn));
      syncControls();
    });
  });

  container.querySelector('#btn-bid-minus')?.addEventListener('click', () => {
    if (currentBid > 0) {
      currentBid -= 1;
      syncControls();
    }
  });

  container.querySelector('#btn-bid-plus')?.addEventListener('click', () => {
    if (currentBid < myEnergy) {
      currentBid += 1;
      syncControls();
    }
  });

  submitBtn?.addEventListener('click', () => {
    if (!selectedCell) return;
    dispatch({
      type: 'SUBMIT_MOVE',
      payload: {
        row: selectedCell.row,
        col: selectedCell.col,
        bid: currentBid
      }
    });
  });
}

