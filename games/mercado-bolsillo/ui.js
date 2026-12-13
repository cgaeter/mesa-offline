function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function barWidthPct(price) {
  return Math.max(8, Math.min(100, Math.round((price / 30) * 100)));
}

function deltaBadge(delta) {
  if (!delta) return '<span class="badge">—</span>';
  if (delta > 0) return `<span class="badge" style="color:#86efac;background:rgba(34,197,94,0.16);">▲ +${delta}</span>`;
  return `<span class="badge" style="color:#fca5a5;background:rgba(239,68,68,0.16);">▼ ${delta}</span>`;
}

export function renderGame(container, viewState, { dispatch, goLauncher }) {
  const { meta, publicState, privateState, localPlayerId, mode } = viewState;
  const localPlayer = meta.players.find((p) => p.id === localPlayerId);
  const myStatus = publicState.submissionStatus?.[localPlayerId];
  const canActNow = meta.phase === 'playing' && myStatus === 'waiting' && (mode === 'webrtc-qr' || localPlayerId === meta.activePlayerId);
  const fee = publicState.feePerTrade || 0;

  if (meta.phase === 'finished') {
    const winner = meta.players.find((p) => p.id === meta.winnerId);
    const sorted = [...meta.players].sort((a, b) => b.score - a.score);

    container.innerHTML = `
      <div class="curtain-screen" style="gap: 14px;">
        <span class="badge badge-offline">${escapeHtml(publicState.difficultyLabel)} · Cierre Final</span>
        <div class="curtain-avatar">🏆</div>
        <h2 class="curtain-title">¡Gana ${escapeHtml(winner?.avatar || '')} ${escapeHtml(winner?.name || '')}!</h2>
        <div style="width: 100%; max-width: 320px; display: flex; flex-direction: column; gap: 6px; text-align: left;">
          ${sorted.map((p, idx) => `
            <div class="score-pill ${idx === 0 ? 'winner' : ''}">
              <span>${idx + 1}. ${escapeHtml(p.avatar)} ${escapeHtml(p.name)}</span>
              <span class="score-pts">$${p.score}</span>
            </div>
          `).join('')}
        </div>
        <button type="button" class="btn btn-primary btn-block" id="btn-mb-rematch" style="max-width: 320px; min-height: 54px;">
          Jugar revancha
        </button>
        <button type="button" class="btn btn-block" id="btn-mb-menu" style="max-width: 320px;">
          Volver al catálogo
        </button>
      </div>
    `;

    container.querySelector('#btn-mb-rematch')?.addEventListener('click', () => {
      dispatch({ type: 'REMATCH' });
    });
    container.querySelector('#btn-mb-menu')?.addEventListener('click', goLauncher);
    return;
  }

  if (meta.phase === 'reveal') {
    const sorted = [...meta.players].sort((a, b) => b.score - a.score);
    const isLast = publicState.round >= publicState.maxRounds;
    const myTipTrue = privateState?.lastTipWasTrue;

    container.innerHTML = `
      <div class="turn-banner">
        <span>Cierre Ronda ${publicState.round}/${publicState.maxRounds}</span>
        <span>${escapeHtml(publicState.difficultyLabel)}</span>
      </div>

      <div class="status-banner status-info" style="font-size: 0.86rem;">
        ${escapeHtml(publicState.marketHeadline)}
      </div>

      ${myTipTrue !== null && myTipTrue !== undefined ? `
        <div class="status-banner ${myTipTrue ? 'status-ok' : 'status-err'}" style="font-size: 0.84rem; padding: 8px 10px;">
          ${myTipTrue ? '✅ Tu dato interno de esta ronda era VERDADERO.' : '💨 Tu dato interno de esta ronda era HUMO (falso).'}
        </div>
      ` : ''}

      <div class="panel" style="display: flex; flex-direction: column; gap: 10px;">
        ${publicState.stocks.map((s) => `
          <div class="mb-stock-row">
            <div class="mb-stock-top">
              <strong>${escapeHtml(s.icon)} ${escapeHtml(s.name)}</strong>
              <div style="display: flex; align-items: center; gap: 6px;">
                <strong>$${s.price}</strong>
                ${deltaBadge(s.lastDelta)}
              </div>
            </div>
            <div class="mb-bar-track">
              <div class="mb-bar-fill mb-col-${escapeHtml(s.color)}" style="width: ${barWidthPct(s.price)}%;"></div>
            </div>
          </div>
        `).join('')}
      </div>

      <div class="panel">
        <strong style="display: block; margin-bottom: 8px;">Ranking de Patrimonio</strong>
        <div style="display: flex; flex-direction: column; gap: 6px;">
          ${sorted.map((p, idx) => `
            <div class="score-pill ${idx === 0 ? 'winner' : ''}">
              <span>${idx + 1}. ${escapeHtml(p.avatar)} ${escapeHtml(p.name)}</span>
              <span class="score-pts">$${p.score}</span>
            </div>
          `).join('')}
        </div>
      </div>

      <button type="button" class="btn btn-primary btn-block" id="btn-mb-next" style="margin-top: auto; min-height: 54px; font-size: 1.02rem;">
        ${isLast ? 'Ver ganador final' : 'Siguiente ronda'}
      </button>
    `;

    container.querySelector('#btn-mb-next')?.addEventListener('click', () => {
      dispatch({ type: 'NEXT_ROUND' });
    });
    return;
  }

  // Fase: playing
  const baseCash = privateState?.cash ?? 0;
  const baseHoldings = privateState?.holdings || { tech: 0, agro: 0, oro: 0, energia: 0 };
  const tip = privateState?.tip;
  const orders = { tech: 0, agro: 0, oro: 0, energia: 0 };

  const computeProjectedCash = () => {
    let cash = baseCash;
    for (const s of publicState.stocks) {
      const q = orders[s.id] || 0;
      cash -= q * s.price;
      cash -= Math.abs(q) * fee;
    }
    return cash;
  };

  const renderTrading = () => {
    const projCash = computeProjectedCash();
    let projNet = projCash;
    for (const s of publicState.stocks) {
      projNet += ((baseHoldings[s.id] || 0) + (orders[s.id] || 0)) * s.price;
    }

    container.innerHTML = `
      <div class="scoreboard">
        ${meta.players.map((p) => {
          const st = publicState.submissionStatus?.[p.id];
          const isAct = mode === 'pass-and-play' && p.id === meta.activePlayerId;
          return `
            <div class="score-pill ${isAct ? 'active' : ''}">
              <span class="score-name">${escapeHtml(p.avatar)} ${escapeHtml(p.name)}</span>
              <span class="score-pts" style="font-size: 0.85rem;">$${p.score} ${st === 'ready' ? '✅' : '⏳'}</span>
            </div>
          `;
        }).join('')}
      </div>

      <div class="turn-banner">
        <span>Ronda ${publicState.round}/${publicState.maxRounds}</span>
        <span>Efectivo: <strong>$${projCash}</strong> · Total: $${projNet}</span>
      </div>

      ${canActNow && tip ? `
        <div class="mb-tip-card">
          <span class="badge" style="background: rgba(245,158,11,0.2); color: #fcd34d; margin-bottom: 4px;">📩 Dato interno secreto</span>
          <div style="font-weight: 800; font-size: 1rem;">${escapeHtml(tip.text)}</div>
          <div class="muted" style="font-size: 0.76rem; margin-top: 2px;">¿Verdadero o humo? Decide cuánto confiar.${fee ? ` Comisión: $${fee}/op.` : ''}</div>
        </div>
      ` : ''}

      <div class="panel" style="display: flex; flex-direction: column; gap: 12px;">
        ${publicState.stocks.map((s) => {
          const curQty = baseHoldings[s.id] || 0;
          const ord = orders[s.id] || 0;
          const nextQty = curQty + ord;
          const canSell = canActNow && nextQty > 0 && (projCash + s.price - fee >= 0);
          const canBuy = canActNow && (projCash - s.price - fee >= 0);

          return `
            <div class="mb-stock-row">
              <div class="mb-stock-top">
                <div>
                  <strong>${escapeHtml(s.icon)} ${escapeHtml(s.name)}</strong>
                  <span class="muted" style="font-size: 0.8rem; margin-left: 6px;">Tienes: <strong>${nextQty}</strong>${ord !== 0 ? ` (${ord > 0 ? `+${ord}` : ord})` : ''}</span>
                </div>
                <div style="display: flex; align-items: center; gap: 6px;">
                  <strong>$${s.price}</strong>
                  ${deltaBadge(s.lastDelta)}
                </div>
              </div>
              <div class="mb-bar-track">
                <div class="mb-bar-fill mb-col-${escapeHtml(s.color)}" style="width: ${barWidthPct(s.price)}%;"></div>
              </div>
              ${canActNow ? `
                <div class="mb-trade-btns">
                  <button type="button" class="btn btn-danger mb-trade-btn" data-sell="${s.id}" ${canSell ? '' : 'disabled'}>− Vender</button>
                  <button type="button" class="btn btn-success mb-trade-btn" data-buy="${s.id}" ${canBuy ? '' : 'disabled'}>+ Comprar</button>
                </div>
              ` : ''}
            </div>
          `;
        }).join('')}
      </div>

      ${canActNow ? `
        <button type="button" class="btn btn-primary btn-block" id="btn-mb-submit" style="margin-top: auto; min-height: 54px; font-size: 1.02rem;">
          Confirmar órdenes (${escapeHtml(localPlayer?.name || '')})
        </button>
      ` : `
        <div class="panel" style="text-align: center; margin-top: auto;">
          <strong>✅ Órdenes enviadas en secreto</strong>
          <p class="muted" style="margin: 6px 0 0;">Esperando el cierre de mercado de los demás jugadores...</p>
        </div>
      `}
    `;

    if (!canActNow) return;

    container.querySelectorAll('[data-buy]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.buy;
        orders[sid] = (orders[sid] || 0) + 1;
        renderTrading();
      });
    });

    container.querySelectorAll('[data-sell]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sid = btn.dataset.sell;
        orders[sid] = (orders[sid] || 0) - 1;
        renderTrading();
      });
    });

    container.querySelector('#btn-mb-submit')?.addEventListener('click', () => {
      dispatch({ type: 'SUBMIT_ORDERS', payload: { orders: { ...orders } } });
    });
  };

  renderTrading();
}

