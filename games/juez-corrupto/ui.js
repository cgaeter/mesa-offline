function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

let activeTimerId = null;

function stopLocalTimer() {
  if (activeTimerId) {
    clearInterval(activeTimerId);
    activeTimerId = null;
  }
}

export function renderGame(container, viewState, { dispatch, goLauncher }) {
  stopLocalTimer();

  const { meta, publicState, privateState, localPlayerId, mode } = viewState;
  const playerMap = new Map(meta.players.map((p) => [p.id, p]));
  const judge = playerMap.get(publicState.judgeId);
  const lawyerPro = playerMap.get(publicState.lawyerProId);
  const lawyerCon = playerMap.get(publicState.lawyerConId);
  const isJudge = localPlayerId === publicState.judgeId || mode === 'pass-and-play';

  const scoreboardHtml = `
    <div class="scoreboard">
      ${meta.players.map((p) => {
        const isJ = p.id === publicState.judgeId;
        const isWin = meta.phase === 'finished' && p.id === meta.winnerId;
        return `
          <div class="score-pill ${isJ && meta.phase !== 'finished' ? 'active' : ''} ${isWin ? 'winner' : ''}">
            <span class="score-name">${isJ && meta.phase !== 'finished' ? '👨‍⚖️' : escapeHtml(p.avatar)} ${escapeHtml(p.name)}</span>
            <span class="score-pts">${p.score} ★</span>
          </div>
        `;
      }).join('')}
    </div>
  `;

  if (meta.phase === 'finished') {
    const winner = playerMap.get(meta.winnerId);
    const sorted = [...meta.players].sort((a, b) => b.score - a.score);

    container.innerHTML = `
      <div class="curtain-screen" style="gap: 14px;">
        <span class="badge badge-offline">${escapeHtml(publicState.difficultyLabel)} · Fin del Tribunal</span>
        <div class="curtain-avatar">🏆</div>
        <h2 class="curtain-title">¡Gana ${escapeHtml(winner?.avatar || '')} ${escapeHtml(winner?.name || '')}!</h2>
        <div style="width: 100%; max-width: 320px; display: flex; flex-direction: column; gap: 6px; text-align: left;">
          ${sorted.map((p, idx) => `
            <div class="score-pill ${idx === 0 ? 'winner' : ''}">
              <span>${idx + 1}. ${escapeHtml(p.avatar)} ${escapeHtml(p.name)}</span>
              <span class="score-pts">${p.score} pts</span>
            </div>
          `).join('')}
        </div>
        <button type="button" class="btn btn-primary btn-block" id="btn-jc-rematch" style="max-width: 320px; min-height: 54px;">
          Nuevo tribunal (Revancha)
        </button>
        <button type="button" class="btn btn-block" id="btn-jc-menu" style="max-width: 320px;">
          Volver al catálogo
        </button>
      </div>
    `;

    container.querySelector('#btn-jc-rematch')?.addEventListener('click', () => {
      dispatch({ type: 'REMATCH' });
    });
    container.querySelector('#btn-jc-menu')?.addEventListener('click', goLauncher);
    return;
  }

  // Fase 1: Lectura secreta del soborno por el Juez
  if (meta.phase === 'playing') {
    const canSeeBribe = localPlayerId === publicState.judgeId;
    const bribe = privateState?.bribe || '';

    container.innerHTML = `
      ${scoreboardHtml}
      <div class="turn-banner">
        <span>Juicio ${publicState.round} de ${publicState.maxRounds}</span>
        <span>👨‍⚖️ Juez: ${escapeHtml(judge?.name || '')}</span>
      </div>

      ${canSeeBribe ? `
        <div class="jc-bribe-card">
          <span class="badge" style="background: rgba(245,158,11,0.22); color: #fcd34d; margin-bottom: 8px;">💰 Soborno secreto (solo para ti)</span>
          <h2 style="margin: 0 0 10px; font-size: 1.25rem; line-height: 1.3;">${escapeHtml(bribe)}</h2>
          <p class="muted" style="margin: 0; font-size: 0.85rem;">
            Memorízalo bien y disimula. Si nadie adivina tu soborno al final del juicio, ganas <strong>+1 punto</strong> extra.
          </p>
        </div>

        <button type="button" class="btn btn-primary btn-block" id="btn-jc-open" style="margin-top: auto; min-height: 56px; font-size: 1.05rem;">
          ${mode === 'pass-and-play' ? 'Ocultar soborno y abrir juicio' : 'Abrir juicio para todos'}
        </button>
      ` : `
        <div class="panel" style="text-align: center; margin-top: auto;">
          <div style="font-size: 2.5rem; margin-bottom: 8px;">👨‍⚖️💰</div>
          <strong>${escapeHtml(judge?.name || 'El Juez')} está leyendo su soborno secreto...</strong>
          <p class="muted" style="margin: 8px 0 0;">Prepárate para argumentar y descubrir qué regla oculta está usando.</p>
        </div>
      `}
    `;

    container.querySelector('#btn-jc-open')?.addEventListener('click', () => {
      dispatch({ type: 'OPEN_TRIAL' });
    });
    return;
  }

  // Fase 2: Debate en vivo (60 segundos)
  if (meta.phase === 'trial') {
    let secLeft = 60;
    let running = false;

    container.innerHTML = `
      ${scoreboardHtml}
      <div class="turn-banner">
        <span>Juicio ${publicState.round}/${publicState.maxRounds} · ${escapeHtml(publicState.difficultyLabel)}</span>
        <span>👨‍⚖️ ${escapeHtml(judge?.name || '')}</span>
      </div>

      <div class="jc-case-card">
        <span class="badge" style="margin-bottom: 6px;">⚖️ Caso del Tribunal</span>
        <h2 style="margin: 0; font-size: 1.22rem; line-height: 1.3;">${escapeHtml(publicState.caseText)}</h2>
      </div>

      <div class="jc-lawyers-grid">
        <div class="jc-lawyer-box jc-pro">
          <span class="badge" style="color: #86efac; background: rgba(34,197,94,0.16);">✅ A favor</span>
          <strong>${escapeHtml(lawyerPro?.avatar || '')} ${escapeHtml(lawyerPro?.name || '')}</strong>
        </div>
        <div class="jc-lawyer-box jc-con">
          <span class="badge" style="color: #fca5a5; background: rgba(239,68,68,0.16);">❌ En contra</span>
          <strong>${escapeHtml(lawyerCon?.avatar || '')} ${escapeHtml(lawyerCon?.name || '')}</strong>
        </div>
      </div>

      ${mode === 'webrtc-qr' && localPlayerId === publicState.judgeId && privateState?.bribe ? `
        <div class="jc-bribe-mini">
          <strong>💰 Tu soborno:</strong> ${escapeHtml(privateState.bribe)}
        </div>
      ` : ''}

      <div class="panel" style="display: flex; align-items: center; justify-content: space-between; gap: 10px;">
        <div>
          <div class="muted" style="font-size: 0.78rem;">Tiempo de debate</div>
          <div id="jc-clock" class="pc-clock" style="font-size: 1.5rem;">01:00</div>
        </div>
        <button type="button" class="btn" id="btn-jc-timer" style="min-height: 44px; padding: 8px 14px;">
          ▶ Iniciar 60s
        </button>
      </div>

      ${isJudge ? `
        <div class="panel" style="margin-top: auto;">
          <strong style="display: block; margin-bottom: 8px; font-size: 0.9rem;">Veredicto del Juez (+2 pts al ganador):</strong>
          <div style="display: grid; grid-template-columns: 1fr 1fr; gap: 8px;">
            <button type="button" class="btn btn-success" data-verdict="${publicState.lawyerProId}" style="min-height: 52px;">
              ✅ ${escapeHtml(lawyerPro?.name || 'A favor')}
            </button>
            <button type="button" class="btn btn-danger" data-verdict="${publicState.lawyerConId}" style="min-height: 52px;">
              ❌ ${escapeHtml(lawyerCon?.name || 'En contra')}
            </button>
          </div>
        </div>
      ` : `
        <div class="panel" style="text-align: center; margin-top: auto;">
          <strong>🗣️ ¡A debatir en voz alta!</strong>
          <p class="muted" style="margin: 6px 0 0;">El Juez (${escapeHtml(judge?.name || '')}) elegirá al ganador desde su pantalla.</p>
        </div>
      `}
    `;

    const clockEl = container.querySelector('#jc-clock');
    const timerBtn = container.querySelector('#btn-jc-timer');

    const updateClockText = () => {
      if (!clockEl) return;
      const m = Math.floor(secLeft / 60);
      const s = secLeft % 60;
      clockEl.textContent = `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
      clockEl.classList.toggle('urgent', secLeft <= 10);
    };

    timerBtn?.addEventListener('click', () => {
      if (running) {
        stopLocalTimer();
        running = false;
        timerBtn.textContent = secLeft === 0 ? '↺ Reiniciar 60s' : '▶ Seguir';
        return;
      }
      if (secLeft <= 0) {
        secLeft = 60;
        updateClockText();
      }
      running = true;
      timerBtn.textContent = '⏸ Pausar';
      activeTimerId = setInterval(() => {
        secLeft = Math.max(0, secLeft - 1);
        updateClockText();
        if (secLeft <= 0) {
          stopLocalTimer();
          running = false;
          if (timerBtn) timerBtn.textContent = '⏰ ¡Tiempo!';
          if (typeof navigator.vibrate === 'function') navigator.vibrate([100, 60, 100]);
        }
      }, 1000);
    });

    container.querySelectorAll('[data-verdict]').forEach((btn) => {
      btn.addEventListener('click', () => {
        stopLocalTimer();
        dispatch({ type: 'GIVE_VERDICT', payload: { winnerLawyerId: btn.dataset.verdict } });
      });
    });
    return;
  }

  // Fase 3: Revelación del soborno + Bono de corrupción
  if (meta.phase === 'bonus') {
    const verdictWinner = playerMap.get(publicState.verdictWinnerId);

    container.innerHTML = `
      ${scoreboardHtml}
      <div class="jc-bribe-card">
        <span class="badge" style="background: rgba(245,158,11,0.22); color: #fcd34d; margin-bottom: 6px;">💰 ¡Soborno revelado!</span>
        <h2 style="margin: 0 0 8px; font-size: 1.2rem; line-height: 1.3;">${escapeHtml(publicState.revealedBribe)}</h2>
        <div class="muted" style="font-size: 0.88rem;">
          Ganó el juicio: <strong>${escapeHtml(verdictWinner?.avatar || '')} ${escapeHtml(verdictWinner?.name || '')} (+2 pts)</strong>
        </div>
      </div>

      ${isJudge ? `
        <div class="panel" style="margin-top: auto;">
          <strong style="display: block; margin-bottom: 6px;">¿Alguien en la mesa adivinó el soborno antes de revelarlo?</strong>
          <div style="display: flex; flex-direction: column; gap: 8px; margin-top: 10px;">
            <button type="button" class="btn btn-primary btn-block" id="btn-jc-hidden" style="min-height: 52px;">
              🤫 Soborno intacto (+1 pt para ${escapeHtml(judge?.name || 'Juez')})
            </button>
            <button type="button" class="btn btn-success btn-block" id="btn-jc-guessed" style="min-height: 52px;">
              🕵️ ¡Lo adivinaron! (+1 pt para ${escapeHtml(verdictWinner?.name || 'Ganador')})
            </button>
          </div>
        </div>
      ` : `
        <div class="panel" style="text-align: center; margin-top: auto;">
          <strong>Esperando confirmación del bono por ${escapeHtml(judge?.name || 'el Juez')}...</strong>
        </div>
      `}
    `;

    container.querySelector('#btn-jc-hidden')?.addEventListener('click', () => {
      dispatch({ type: 'RESOLVE_BONUS', payload: { guessed: false } });
    });
    container.querySelector('#btn-jc-guessed')?.addEventListener('click', () => {
      dispatch({ type: 'RESOLVE_BONUS', payload: { guessed: true } });
    });
    return;
  }

  // Fase 4: Resumen de ronda
  const verdictWinner = playerMap.get(publicState.verdictWinnerId);
  const isLast = publicState.round >= publicState.maxRounds;

  container.innerHTML = `
    ${scoreboardHtml}
    <div class="jc-bribe-card">
      <span class="badge badge-offline" style="margin-bottom: 6px;">Juicio ${publicState.round} cerrado</span>
      <h3 style="margin: 0 0 8px;">${escapeHtml(publicState.revealedBribe)}</h3>
      <p class="muted" style="margin: 0;">
        ${publicState.bonusOutcome === 'guessed'
          ? `🕵️ ¡Soborno descubierto! ${escapeHtml(verdictWinner?.name || '')} sumó +3 pts en total.`
          : `🤫 ¡Buen disimulo! ${escapeHtml(verdictWinner?.name || '')} sumó +2 pts y ${escapeHtml(judge?.name || '')} sumó +1 pt.`
        }
      </p>
    </div>

    <button type="button" class="btn btn-primary btn-block" id="btn-jc-next" style="margin-top: auto; min-height: 56px; font-size: 1.05rem;">
      ${isLast ? 'Ver ganador final' : 'Siguiente juicio'}
    </button>
  `;

  container.querySelector('#btn-jc-next')?.addEventListener('click', () => {
    dispatch({ type: 'NEXT_TRIAL' });
  });
}

