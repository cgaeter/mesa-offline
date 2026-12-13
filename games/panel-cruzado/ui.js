function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatClock(ms) {
  const totalSec = Math.ceil(Math.max(0, ms) / 1000);
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

let lastVibratedSeq = -1;

export function renderGame(container, viewState, { dispatch, goLauncher }) {
  const { meta, publicState, privateState } = viewState;

  // Vibración háptica suave en Android ante eventos nuevos
  const evt = publicState.lastEvent;
  if (evt && evt.seq !== lastVibratedSeq) {
    lastVibratedSeq = evt.seq;
    if (typeof navigator.vibrate === 'function') {
      if (evt.kind === 'ok') navigator.vibrate(35);
      else if (evt.kind === 'penalty' || evt.kind === 'fail') navigator.vibrate([70, 40, 70]);
    }
  }

  if (meta.phase === 'finished') {
    const won = publicState.outcome === 'win';
    container.innerHTML = `
      <div class="curtain-screen" style="gap: 14px;">
        <span class="badge ${won ? 'badge-offline' : ''}">${escapeHtml(publicState.difficultyLabel)}</span>
        <div class="curtain-avatar">${won ? '🚀' : '💥'}</div>
        <h2 class="curtain-title">${won ? '¡Sistema Salvado!' : '¡Falla Crítica!'}</h2>
        <p class="muted" style="margin: 0; max-width: 290px;">
          ${won
            ? `Completaron ${publicState.completedOrders} reparaciones con ${formatClock(publicState.timeLeftMs)} de sobra.`
            : `Lograron ${publicState.completedOrders} de ${publicState.targetOrders} reparaciones antes del colapso.`
          }
        </p>
        <div style="display: flex; flex-direction: column; gap: 8px; width: 100%; max-width: 300px; margin-top: 6px;">
          <button type="button" class="btn btn-primary btn-block" id="btn-pc-rematch" style="min-height: 54px;">
            Jugar de nuevo (${escapeHtml(publicState.difficultyLabel)})
          </button>
          <button type="button" class="btn btn-block" id="btn-pc-menu">
            Volver al catálogo
          </button>
        </div>
      </div>
    `;

    container.querySelector('#btn-pc-rematch')?.addEventListener('click', () => {
      dispatch({ type: 'REMATCH' });
    });
    container.querySelector('#btn-pc-menu')?.addEventListener('click', goLauncher);
    return;
  }

  const progressPct = Math.min(100, Math.round((publicState.completedOrders / Math.max(1, publicState.targetOrders)) * 100));
  const hearts = '❤️'.repeat(publicState.integrity) + '🤍'.repeat(Math.max(0, publicState.maxIntegrity - publicState.integrity));
  const urgentClock = publicState.timeLeftMs <= 15000;

  const order = privateState?.currentOrder;
  const orderPct = order ? Math.max(0, Math.round((order.remainingMs / Math.max(1, order.maxMs)) * 100)) : 0;
  const orderDanger = orderPct <= 30;
  const controls = privateState?.controls || [];

  const evtClass = evt?.kind === 'ok'
    ? 'status-ok'
    : (evt?.kind === 'penalty' || evt?.kind === 'fail')
      ? 'status-err'
      : 'status-info';

  container.innerHTML = `
    <div class="pc-hud">
      <div class="pc-clock ${urgentClock ? 'urgent' : ''}">${formatClock(publicState.timeLeftMs)}</div>
      <div>
        <div style="display: flex; justify-content: space-between; font-size: 0.75rem; font-weight: 700; margin-bottom: 4px;">
          <span>Reparación</span>
          <span>${publicState.completedOrders}/${publicState.targetOrders}</span>
        </div>
        <div class="pc-bar-track">
          <div class="pc-bar-fill" style="width: ${progressPct}%;"></div>
        </div>
      </div>
      <div class="pc-hearts" aria-label="Integridad">${hearts}</div>
    </div>

    ${evt ? `<div class="status-banner ${evtClass}" style="padding: 7px 10px; font-size: 0.82rem; margin-bottom: 10px;">${escapeHtml(evt.text)}</div>` : ''}

    ${order ? `
      <div class="pc-order-card">
        <span class="pc-order-action ${order.targetState ? 'pc-order-on' : 'pc-order-off'}">
          ${order.targetState ? '🟢 ¡ENCIENDE!' : '🔴 ¡APAGA!'}
        </span>
        <h2 class="pc-order-title">${escapeHtml(order.targetIcon)} ${escapeHtml(order.targetLabel)}</h2>
        <div class="pc-order-timer">
          <div class="pc-order-timer-fill ${orderDanger ? 'danger' : ''}" style="width: ${orderPct}%;"></div>
        </div>
      </div>
    ` : ''}

    <div class="pc-grid">
      ${controls.map((ctrl) => `
        <button
          type="button"
          class="pc-switch pc-c-${escapeHtml(ctrl.color)} ${ctrl.isOn ? 'is-on' : ''}"
          data-control-id="${escapeHtml(ctrl.id)}"
        >
          <span class="pc-switch-icon">${escapeHtml(ctrl.icon)}</span>
          <span class="pc-switch-label">${escapeHtml(ctrl.label)}</span>
          <span class="pc-switch-led">${ctrl.isOn ? 'ENCENDIDO' : 'APAGADO'}</span>
        </button>
      `).join('')}
    </div>
  `;

  container.querySelectorAll('[data-control-id]').forEach((btn) => {
    btn.addEventListener('click', () => {
      dispatch({
        type: 'TOGGLE_CONTROL',
        payload: { controlId: btn.dataset.controlId }
      });
    });
  });
}

