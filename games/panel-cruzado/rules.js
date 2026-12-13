const CONTROL_BANK = [
  { label: 'Reactor Alfa', icon: '☢️', color: 'red' },
  { label: 'Válvula Fría', icon: '❄️', color: 'blue' },
  { label: 'Turbina Solar', icon: '☀️', color: 'amber' },
  { label: 'Escudo Beta', icon: '🛡️', color: 'green' },
  { label: 'Antena Sur', icon: '📡', color: 'purple' },
  { label: 'Bomba Plasma', icon: '🔥', color: 'orange' },
  { label: 'Núcleo Cero', icon: '⚛️', color: 'blue' },
  { label: 'Filtro O2', icon: '💨', color: 'green' },
  { label: 'Láser Gamma', icon: '⚡', color: 'amber' },
  { label: 'Sensor Norte', icon: '🧭', color: 'purple' },
  { label: 'Compresor X', icon: '⚙️', color: 'red' },
  { label: 'Motor Iónico', icon: '🚀', color: 'orange' },
  { label: 'Bobina Tesla', icon: '🔋', color: 'amber' },
  { label: 'Radar Orbital', icon: '🛰️', color: 'blue' },
  { label: 'Compuerta 4', icon: '🚪', color: 'red' },
  { label: 'Ducto Térmico', icon: '🌡️', color: 'orange' },
  { label: 'Módulo H2O', icon: '💧', color: 'blue' },
  { label: 'Relé Cuántico', icon: '🔮', color: 'purple' },
  { label: 'Freno Inercial', icon: '🛑', color: 'red' },
  { label: 'Panel Auxiliar', icon: '🔌', color: 'green' },
  { label: 'Batería Delta', icon: '⚡', color: 'amber' },
  { label: 'Sello Hermético', icon: '🔒', color: 'green' },
  { label: 'Cámara Vacío', icon: '🌀', color: 'purple' },
  { label: 'Inyector Turbo', icon: '💨', color: 'orange' }
];

export const DIFFICULTY_PRESETS = {
  easy: {
    id: 'easy',
    label: '🟢 Fácil',
    orderMs: 14000,
    integrity: 5,
    ordersPerPlayer: 5,
    wrongPenaltyMs: 0
  },
  normal: {
    id: 'normal',
    label: '🟡 Normal',
    orderMs: 10000,
    integrity: 4,
    ordersPerPlayer: 7,
    wrongPenaltyMs: 0
  },
  hard: {
    id: 'hard',
    label: '🔴 Difícil',
    orderMs: 7000,
    integrity: 3,
    ordersPerPlayer: 9,
    wrongPenaltyMs: 1000
  }
};

function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function pickCrossOrder(forPlayerId, privateState, orderMs, nextSeq) {
  const busyTargets = new Set();
  for (const [pid, pdata] of Object.entries(privateState)) {
    if (pid === forPlayerId || !pdata?.currentOrder) continue;
    busyTargets.add(pdata.currentOrder.targetControlId);
  }

  const candidates = [];
  const fallback = [];
  for (const [pid, pdata] of Object.entries(privateState)) {
    if (pid === forPlayerId || !pdata?.controls) continue;
    for (const ctrl of pdata.controls) {
      if (!busyTargets.has(ctrl.id)) candidates.push(ctrl);
      fallback.push(ctrl);
    }
  }

  const pool = candidates.length > 0 ? candidates : fallback;
  if (pool.length === 0) return null;

  const chosen = pool[Math.floor(Math.random() * pool.length)];
  return {
    orderId: `o${nextSeq}`,
    targetControlId: chosen.id,
    targetLabel: chosen.label,
    targetIcon: chosen.icon,
    targetState: !chosen.isOn,
    remainingMs: orderMs,
    maxMs: orderMs
  };
}

export function createInitialState(players, options = {}) {
  const diffId = DIFFICULTY_PRESETS[options.difficulty] ? options.difficulty : 'normal';
  const preset = DIFFICULTY_PRESETS[diffId];

  const cleanPlayers = players.map((p) => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    score: 0
  }));

  const shuffledBank = shuffle(CONTROL_BANK);
  const privateState = {};
  let ctrlCounter = 1;

  for (const player of cleanPlayers) {
    const assigned = shuffledBank.splice(0, 4).map((item) => ({
      id: `c${ctrlCounter++}`,
      label: item.label,
      icon: item.icon,
      color: item.color,
      isOn: Math.random() < 0.5
    }));
    privateState[player.id] = {
      controls: assigned,
      currentOrder: null
    };
  }

  let orderSeq = 1;
  for (const player of cleanPlayers) {
    privateState[player.id].currentOrder = pickCrossOrder(
      player.id,
      privateState,
      preset.orderMs,
      orderSeq++
    );
  }

  return {
    meta: {
      gameId: 'panel-cruzado',
      version: 1,
      phase: 'playing',
      players: cleanPlayers,
      activePlayerId: null,
      winnerId: null
    },
    publicState: {
      difficulty: diffId,
      difficultyLabel: preset.label,
      timeLeftMs: 90000,
      maxTimeMs: 90000,
      completedOrders: 0,
      targetOrders: preset.ordersPerPlayer * cleanPlayers.length,
      integrity: preset.integrity,
      maxIntegrity: preset.integrity,
      orderMs: preset.orderMs,
      wrongPenaltyMs: preset.wrongPenaltyMs,
      outcome: null,
      lastEvent: {
        kind: 'info',
        text: '¡Grita la orden de tu pantalla al equipo!',
        seq: 1
      },
      orderSeq
    },
    privateState
  };
}

export function reduceGame(state, action) {
  if (!state || !action || !action.type) return state;

  switch (action.type) {
    case 'TOGGLE_CONTROL': {
      if (state.meta.phase !== 'playing') return state;
      const actorId = action.actorId;
      const controlId = action.payload?.controlId;
      const actorData = state.privateState[actorId];
      if (!actorData || !actorData.controls) return state;

      const targetIdx = actorData.controls.findIndex((c) => c.id === controlId);
      if (targetIdx === -1) return state;

      const oldCtrl = actorData.controls[targetIdx];
      const newIsOn = !oldCtrl.isOn;

      // Clonar privateState con el interruptor invertido
      const nextPrivate = { ...state.privateState };
      for (const pid of Object.keys(nextPrivate)) {
        nextPrivate[pid] = {
          controls: nextPrivate[pid].controls.map((c) =>
            c.id === controlId ? { ...c, isOn: newIsOn } : c
          ),
          currentOrder: nextPrivate[pid].currentOrder
            ? { ...nextPrivate[pid].currentOrder }
            : null
        };
      }

      let nextCompleted = state.publicState.completedOrders;
      let nextTimeLeft = state.publicState.timeLeftMs;
      let nextOrderSeq = state.publicState.orderSeq;
      let nextEvent = state.publicState.lastEvent;
      let matchedAny = false;

      // Comprobar si cumple la orden activa de algún otro jugador
      for (const [pid, pdata] of Object.entries(nextPrivate)) {
        const ord = pdata.currentOrder;
        if (ord && ord.targetControlId === controlId && ord.targetState === newIsOn) {
          matchedAny = true;
          nextCompleted += 1;
          pdata.currentOrder = pickCrossOrder(
            pid,
            nextPrivate,
            state.publicState.orderMs,
            nextOrderSeq++
          );
          nextEvent = {
            kind: 'ok',
            text: `✅ ${oldCtrl.label} ${newIsOn ? 'ENCENDIDO' : 'APAGADO'}`,
            seq: (nextEvent?.seq || 0) + 1
          };
        }
      }

      // Penalización en Difícil si nadie pidió ese interruptor
      if (!matchedAny && state.publicState.wrongPenaltyMs > 0) {
        nextTimeLeft = Math.max(0, nextTimeLeft - state.publicState.wrongPenaltyMs);
        nextEvent = {
          kind: 'penalty',
          text: `⏱️ -1s ¡Nadie pidió ${oldCtrl.label}!`,
          seq: (nextEvent?.seq || 0) + 1
        };
      }

      let nextPhase = 'playing';
      let nextOutcome = null;
      if (nextCompleted >= state.publicState.targetOrders) {
        nextPhase = 'finished';
        nextOutcome = 'win';
      } else if (nextTimeLeft <= 0) {
        nextPhase = 'finished';
        nextOutcome = 'lose';
      }

      return {
        ...state,
        meta: {
          ...state.meta,
          phase: nextPhase
        },
        publicState: {
          ...state.publicState,
          timeLeftMs: nextTimeLeft,
          completedOrders: nextCompleted,
          outcome: nextOutcome,
          lastEvent: nextEvent,
          orderSeq: nextOrderSeq
        },
        privateState: nextPrivate
      };
    }

    case 'TICK': {
      if (state.meta.phase !== 'playing') return state;
      const dtMs = Number(action.payload?.dtMs || 500);

      const nextTimeLeft = Math.max(0, state.publicState.timeLeftMs - dtMs);
      let nextIntegrity = state.publicState.integrity;
      let nextOrderSeq = state.publicState.orderSeq;
      let nextEvent = state.publicState.lastEvent;

      const nextPrivate = {};
      for (const [pid, pdata] of Object.entries(state.privateState)) {
        nextPrivate[pid] = {
          controls: pdata.controls,
          currentOrder: pdata.currentOrder ? { ...pdata.currentOrder } : null
        };
      }

      for (const [pid, pdata] of Object.entries(nextPrivate)) {
        if (!pdata.currentOrder) continue;
        pdata.currentOrder.remainingMs = Math.max(0, pdata.currentOrder.remainingMs - dtMs);
        if (pdata.currentOrder.remainingMs <= 0) {
          nextIntegrity = Math.max(0, nextIntegrity - 1);
          pdata.currentOrder = pickCrossOrder(
            pid,
            nextPrivate,
            state.publicState.orderMs,
            nextOrderSeq++
          );
          nextEvent = {
            kind: 'fail',
            text: '💥 ¡Orden vencida! -1 Integridad',
            seq: (nextEvent?.seq || 0) + 1
          };
        }
      }

      let nextPhase = 'playing';
      let nextOutcome = null;
      if (nextIntegrity <= 0 || nextTimeLeft <= 0) {
        nextPhase = 'finished';
        nextOutcome = 'lose';
      }

      return {
        ...state,
        meta: {
          ...state.meta,
          phase: nextPhase
        },
        publicState: {
          ...state.publicState,
          timeLeftMs: nextTimeLeft,
          integrity: nextIntegrity,
          outcome: nextOutcome,
          lastEvent: nextEvent,
          orderSeq: nextOrderSeq
        },
        privateState: nextPrivate
      };
    }

    case 'REMATCH': {
      if (state.meta.phase !== 'finished') return state;
      const nextDiff = action.payload?.difficulty || state.publicState.difficulty;
      return createInitialState(state.meta.players, { difficulty: nextDiff });
    }

    default:
      return state;
  }
}

