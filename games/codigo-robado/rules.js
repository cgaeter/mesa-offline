export const PALETTE = [
  { id: 'red', name: 'Rojo', symbol: '●' },
  { id: 'blue', name: 'Azul', symbol: '▲' },
  { id: 'green', name: 'Verde', symbol: '■' },
  { id: 'yellow', name: 'Amarillo', symbol: '★' },
  { id: 'purple', name: 'Morado', symbol: '◆' },
  { id: 'orange', name: 'Naranja', symbol: '✚' },
  { id: 'cyan', name: 'Cian', symbol: '❖' }
];

export const DIFFICULTY_PRESETS = {
  easy: {
    id: 'easy',
    label: '🟢 Fácil',
    codeLength: 4,
    colorCount: 6,
    allowRepeats: false,
    maxRounds: null
  },
  normal: {
    id: 'normal',
    label: '🟡 Normal',
    codeLength: 4,
    colorCount: 6,
    allowRepeats: true,
    maxRounds: null
  },
  hard: {
    id: 'hard',
    label: '🔴 Difícil',
    codeLength: 5,
    colorCount: 7,
    allowRepeats: true,
    maxRounds: 10
  }
};

function generateSecret({ codeLength, colorCount, allowRepeats }) {
  const colors = PALETTE.slice(0, colorCount).map((c) => c.id);
  const code = [];

  if (allowRepeats) {
    for (let i = 0; i < codeLength; i += 1) {
      code.push(colors[Math.floor(Math.random() * colors.length)]);
    }
    return code;
  }

  const pool = [...colors];
  for (let i = 0; i < codeLength; i += 1) {
    const idx = Math.floor(Math.random() * pool.length);
    code.push(pool.splice(idx, 1)[0]);
  }
  return code;
}

export function evaluateGuess(secret, guess) {
  let exact = 0;
  const secretRem = {};
  const guessRem = [];

  for (let i = 0; i < secret.length; i += 1) {
    if (guess[i] === secret[i]) {
      exact += 1;
    } else {
      secretRem[secret[i]] = (secretRem[secret[i]] || 0) + 1;
      guessRem.push(guess[i]);
    }
  }

  let near = 0;
  for (const color of guessRem) {
    if (secretRem[color] > 0) {
      near += 1;
      secretRem[color] -= 1;
    }
  }

  return { exact, near };
}

function advanceTurn(state, nextPrivate, nextAttemptCounts, actorName, actorAvatar) {
  const players = state.meta.players;
  const curIdx = players.findIndex((p) => p.id === state.meta.activePlayerId);
  const nextIdx = (curIdx + 1) % players.length;
  const wrappedRound = nextIdx === 0;
  const nextRound = wrappedRound ? state.publicState.round + 1 : state.publicState.round;
  const maxRounds = state.publicState.maxRounds;

  // Si en Difícil se agotaron las rondas, gana quien logró el intento más cercano
  if (maxRounds && wrappedRound && state.publicState.round >= maxRounds) {
    let bestPlayerId = players[0].id;
    let bestScore = -1;

    for (const p of players) {
      const ownAttempts = (nextPrivate[p.id]?.history || []).filter((h) => h.source === 'own');
      let pBest = 0;
      for (const h of ownAttempts) {
        pBest = Math.max(pBest, h.exact * 10 + h.near);
      }
      if (pBest > bestScore) {
        bestScore = pBest;
        bestPlayerId = p.id;
      }
    }

    return {
      ...state,
      meta: {
        ...state.meta,
        phase: 'finished',
        activePlayerId: null,
        winnerId: bestPlayerId
      },
      publicState: {
        ...state.publicState,
        attemptCounts: nextAttemptCounts,
        revealedSecret: [...state.privateState._host.secretCode],
        lastNotice: '⏱️ Límite de rondas alcanzado. Ganó el intento más cercano.'
      },
      privateState: nextPrivate
    };
  }

  return {
    ...state,
    meta: {
      ...state.meta,
      activePlayerId: players[nextIdx].id
    },
    publicState: {
      ...state.publicState,
      round: nextRound,
      attemptCounts: nextAttemptCounts,
      lastNotice: `${actorAvatar} ${actorName} terminó su turno.`
    },
    privateState: nextPrivate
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

  const privateState = {};
  const attemptCounts = {};

  for (const p of cleanPlayers) {
    privateState[p.id] = {
      history: [],
      lockedColor: null,
      lastBlockedTargetId: null
    };
    attemptCounts[p.id] = 0;
  }

  privateState._host = {
    secretCode: generateSecret(preset)
  };

  return {
    meta: {
      gameId: 'codigo-robado',
      version: 1,
      phase: 'playing',
      players: cleanPlayers,
      activePlayerId: cleanPlayers[0].id,
      winnerId: null
    },
    publicState: {
      difficulty: diffId,
      difficultyLabel: preset.label,
      codeLength: preset.codeLength,
      colorCount: preset.colorCount,
      allowRepeats: preset.allowRepeats,
      round: 1,
      maxRounds: preset.maxRounds,
      attemptCounts,
      revealedSecret: null,
      lastNotice: '¡El código secreto está listo! Empieza el descifrado.'
    },
    privateState
  };
}

export function reduceGame(state, action) {
  if (!state || !action || !action.type) return state;

  if (action.type === 'REMATCH') {
    if (state.meta.phase !== 'finished') return state;
    const nextDiff = action.payload?.difficulty || state.publicState.difficulty;
    return createInitialState(state.meta.players, { difficulty: nextDiff });
  }

  if (state.meta.phase !== 'playing') return state;
  const actorId = action.actorId;
  if (!actorId || actorId !== state.meta.activePlayerId) return state;

  const actorPlayer = state.meta.players.find((p) => p.id === actorId);
  const actorPriv = state.privateState[actorId];
  if (!actorPlayer || !actorPriv) return state;

  const validColors = new Set(PALETTE.slice(0, state.publicState.colorCount).map((c) => c.id));

  switch (action.type) {
    case 'GUESS': {
      const guess = Array.isArray(action.payload?.guess) ? action.payload.guess : [];
      if (guess.length !== state.publicState.codeLength) return state;
      if (guess.some((c) => !validColors.has(c))) return state;
      if (actorPriv.lockedColor && guess.includes(actorPriv.lockedColor)) return state;
      if (!state.publicState.allowRepeats && new Set(guess).size !== guess.length) return state;

      const secret = state.privateState._host.secretCode;
      const { exact, near } = evaluateGuess(secret, guess);

      const nextPrivate = {
        ...state.privateState,
        [actorId]: {
          ...actorPriv,
          history: [
            { guess: [...guess], exact, near, source: 'own' },
            ...actorPriv.history
          ],
          lockedColor: null,
          lastBlockedTargetId: null
        }
      };

      const nextAttemptCounts = {
        ...state.publicState.attemptCounts,
        [actorId]: (state.publicState.attemptCounts[actorId] || 0) + 1
      };

      if (exact === state.publicState.codeLength) {
        return {
          ...state,
          meta: {
            ...state.meta,
            phase: 'finished',
            activePlayerId: null,
            winnerId: actorId
          },
          publicState: {
            ...state.publicState,
            attemptCounts: nextAttemptCounts,
            revealedSecret: [...secret],
            lastNotice: `🔓 ¡${actorPlayer.avatar} ${actorPlayer.name} descifró el código!`
          },
          privateState: nextPrivate
        };
      }

      return advanceTurn(state, nextPrivate, nextAttemptCounts, actorPlayer.name, actorPlayer.avatar);
    }

    case 'SPY': {
      const targetId = action.payload?.targetPlayerId;
      if (!targetId || targetId === actorId) return state;
      const targetPlayer = state.meta.players.find((p) => p.id === targetId);
      const targetPriv = state.privateState[targetId];
      if (!targetPlayer || !targetPriv) return state;

      const lastOwn = targetPriv.history.find((h) => h.source === 'own');
      if (!lastOwn) return state;

      const nextPrivate = {
        ...state.privateState,
        [actorId]: {
          ...actorPriv,
          history: [
            {
              guess: [...lastOwn.guess],
              exact: lastOwn.exact,
              near: lastOwn.near,
              source: 'spy',
              fromName: `${targetPlayer.avatar} ${targetPlayer.name}`
            },
            ...actorPriv.history
          ],
          lockedColor: null,
          lastBlockedTargetId: null
        }
      };

      // 100% silencioso: el aviso público es idéntico al de cualquier turno normal
      return advanceTurn(
        state,
        nextPrivate,
        state.publicState.attemptCounts,
        actorPlayer.name,
        actorPlayer.avatar
      );
    }

    case 'BLOCK': {
      const targetId = action.payload?.targetPlayerId;
      const color = action.payload?.color;
      if (!targetId || targetId === actorId) return state;
      if (targetId === actorPriv.lastBlockedTargetId) return state;
      if (!validColors.has(color)) return state;
      const targetPriv = state.privateState[targetId];
      if (!targetPriv) return state;

      const nextPrivate = {
        ...state.privateState,
        [actorId]: {
          ...actorPriv,
          lockedColor: null,
          lastBlockedTargetId: targetId
        },
        [targetId]: {
          ...targetPriv,
          lockedColor: color
        }
      };

      return advanceTurn(
        state,
        nextPrivate,
        state.publicState.attemptCounts,
        actorPlayer.name,
        actorPlayer.avatar
      );
    }

    default:
      return state;
  }
}

