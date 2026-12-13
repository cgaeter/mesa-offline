const modalRoot = () => document.getElementById('rules-modal-root');

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function closeRulesModal() {
  const root = modalRoot();
  if (root) root.innerHTML = '';
}

export function openRulesModal(game) {
  const root = modalRoot();
  if (!root || !game || !game.rules) return;

  const { objective, setup, turnSteps = [], winCondition, edgeCases = [] } = game.rules;

  root.innerHTML = `
    <div class="modal-backdrop" id="rules-backdrop" role="dialog" aria-modal="true" aria-label="Reglas de ${escapeHtml(game.name)}">
      <div class="modal-sheet">
        <div class="modal-header">
          <h3>${escapeHtml(game.icon)} Reglas — ${escapeHtml(game.name)}</h3>
          <button type="button" class="btn-icon" id="btn-close-rules" aria-label="Cerrar reglas">✕</button>
        </div>
        <div class="modal-body">
          <div class="rules-block">
            <h4>Objetivo</h4>
            <p>${escapeHtml(objective)}</p>
          </div>
          <div class="rules-block">
            <h4>Preparación</h4>
            <p>${escapeHtml(setup)}</p>
          </div>
          <div class="rules-block">
            <h4>Cómo se juega un turno</h4>
            <ol>
              ${turnSteps.map((step) => `<li>${escapeHtml(step)}</li>`).join('')}
            </ol>
          </div>
          <div class="rules-block">
            <h4>Cómo se gana</h4>
            <p>${escapeHtml(winCondition)}</p>
          </div>
          ${edgeCases.length ? `
          <div class="rules-block">
            <h4>Casos especiales</h4>
            <ul>
              ${edgeCases.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
            </ul>
          </div>` : ''}
          <button type="button" class="btn btn-primary btn-block" id="btn-close-rules-bottom">Entendido, volver</button>
        </div>
      </div>
    </div>
  `;

  document.getElementById('btn-close-rules')?.addEventListener('click', closeRulesModal);
  document.getElementById('btn-close-rules-bottom')?.addEventListener('click', closeRulesModal);
  document.getElementById('rules-backdrop')?.addEventListener('click', (e) => {
    if (e.target.id === 'rules-backdrop') closeRulesModal();
  });
}

