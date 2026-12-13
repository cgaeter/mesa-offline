export const STOCK_DEFS = [
  { id: 'tech', name: 'Tech', icon: '💻', color: 'blue' },
  { id: 'agro', name: 'Agro', icon: '🌱', color: 'green' },
  { id: 'oro', name: 'Oro', icon: '🪙', color: 'amber' },
  { id: 'energia', name: 'Energía', icon: '⚡', color: 'red' }
];

export const DIFFICULTY_PRESETS = {
  easy: {
    id: 'easy',
    label: '🟢 Fácil',
    truthRate: 0.75,
    minDelta: -3,
    maxDelta: 4,
    feePerTrade: 0
  },
  normal: {
    id: 'normal',
    label: '🟡 Normal',
    truthRate: 0.55,
    minDelta: -5,
    maxDelta: 6,
    feePerTrade: 0
  },
  hard: {
    id: 'hard',
    label: '🔴 Difícil',
    truthRate: 0.5,
    minDelta: -6,
    maxDelta: 7,
    feePerTrade: 1
  }
};

const INITIAL_PRICE = 10;
const INITIAL_CASH = 40;
const MIN_PRICE = 2;
const MAX_PRICE = 30;
const MAX_ROUNDS = 6;

function randomNonZeroInt(min, max) {
  let v = 0;
  while (v === 0) {
    v = Math.floor(Math.random() * (max - min + 1)) + min;
  }
  return v;
}

function generateRoundSecrets(stocks, players, preset) {
  const pendingDeltas = {};
  for (const s of stocks) {
    let delta = randomNonZeroInt(preset.minDelta, preset.maxDelta);
    if (s.price <= MIN_PRICE + 1 && delta < 0) delta = Math.abs(delta);
    if (s.price >= MAX_PRICE - 1 && delta > 0) delta = -Math.abs(delta);
    pendingDeltas[s.id] = delta;
  }

  const tips = {};
  const tipTruths = {};
  const shuffledStocks = [...stocks].sort(() => Math.random() - 0.5);

  players.forEach((p, idx) => {
    const stock = shuffledStocks[idx % shuffledStocks.length];
    const realUp = pendingDeltas[stock.id] > 0;
    const isTrue = Math.random() < preset.truthRate;
    const shownUp = isTrue ? realUp : !realUp;

    tipTruths[p.id] = isTrue;
    tips[p.id] = {
      stockId: stock.id,
      direction: shownUp ? 'up' : 'down',
      text: `${stock.icon} ${stock.name} ${shownUp ? 'SUBIRÁ' : 'BAJARÁ'} esta ronda`
    };
  });

  return { pendingDeltas, tips, tipTruths };
}

function computeNetWorth(playerPriv, stocks) {
  let total = playerPriv.cash;
  for (const s of stocks) {
    total += (playerPriv.holdings?.[s.id] || 0) * s.price;
  }
  return total;
}

export function createInitialState(players, options = {}) {
  const diffId = DIFFICULTY_PRESETS[options.difficulty] ? options.difficulty : 'normal';
  const preset = DIFFICULTY_PRESETS[diffId];

  const stocks = STOCK_DEFS.map((d) => ({
    ...d,
    price: INITIAL_PRICE,
    lastDelta: 0
  }));

  const cleanPlayers = players.map((p) => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    score: INITIAL_CASH
  }));

  const { pendingDeltas, tips, tipTruths } = generateRoundSecrets(stocks, cleanPlayers, preset);
  const privateState = {};
  const submissionStatus = {};

  for (const p of cleanPlayers) {
    privateState[p.id] = {
      cash: INITIAL_CASH,
      holdings: { tech: 0, agro: 0, oro: 0, energia: 0 },
      tip: tips[p.id],
      lastTipWasTrue: null
    };
    submissionStatus[p.id] = 'waiting';
  }

  privateState._host = { pendingDeltas, tipTruths };

  return {
    meta: {
      gameId: 'mercado-bolsillo',
      version: 1,
      phase: 'playing',
      players: cleanPlayers,
      activePlayerId: cleanPlayers[0].id,
      winnerId: null
    },
    publicState: {
      difficulty: diffId,
      difficultyLabel: preset.label,
      feePerTrade: preset.feePerTrade,
      round: 1,
      maxRounds: MAX_ROUNDS,
      stocks,
      submissionStatus,
      marketHeadline: '🔔 ¡Abre la bolsa! Revisa tu dato interno y decide.'
    },
    privateState
  };
}

export function reduceGame(state, action) {
  if (!state || !action || !action.type) return state;

  switch (action.type) {
    case 'SUBMIT_ORDERS': {
      if (state.meta.phase !== 'playing') return state;
      const actorId = action.actorId;
      if (!actorId || state.publicState.submissionStatus[actorId] !== 'waiting') return state;

      const actorPriv = state.privateState[actorId];
      if (!actorPriv) return state;

      const orders = action.payload?.orders || {};
      const fee = state.publicState.feePerTrade || 0;
      const nextHoldings = { ...actorPriv.holdings };
      let cashDelta = 0;

      for (const stock of state.publicState.stocks) {
        const qty = Math.trunc(Number(orders[stock.id] || 0));
        if (Number.isNaN(qty)) return state;
        if ((nextHoldings[stock.id] || 0) + qty < 0) return state;
        nextHoldings[stock.id] = (nextHoldings[stock.id] || 0) + qty;
        cashDelta -= qty * stock.price;
        cashDelta -= Math.abs(qty) * fee;
      }

      const nextCash = actorPriv.cash + cashDelta;
      if (nextCash < 0) return state;

      const nextPrivate = {
        ...state.privateState,
        [actorId]: {
          ...actorPriv,
          cash: nextCash,
          holdings: nextHoldings
        }
      };

      const nextStatus = {
        ...state.publicState.submissionStatus,
        [actorId]: 'ready'
      };

      const nextWaiting = state.meta.players.find((p) => nextStatus[p.id] === 'waiting')?.id || null;

      if (nextWaiting) {
        return {
          ...state,
          meta: {
            ...state.meta,
            activePlayerId: nextWaiting
          },
          publicState: {
            ...state.publicState,
            submissionStatus: nextStatus
          },
          privateState: nextPrivate
        };
      }

      // Todos enviaron órdenes -> Cierre de mercado
      const pendingDeltas = state.privateState._host?.pendingDeltas || {};
      const tipTruths = state.privateState._host?.tipTruths || {};

      const nextStocks = state.publicState.stocks.map((s) => {
        const rawDelta = pendingDeltas[s.id] || 0;
        const newPrice = Math.max(MIN_PRICE, Math.min(MAX_PRICE, s.price + rawDelta));
        return {
          ...s,
          price: newPrice,
          lastDelta: newPrice - s.price
        };
      });

      let biggest = nextStocks[0];
      for (const s of nextStocks) {
        if (Math.abs(s.lastDelta) > Math.abs(biggest.lastDelta)) biggest = s;
      }
      const sign = biggest.lastDelta >= 0 ? `+${biggest.lastDelta}` : `${biggest.lastDelta}`;
      const headline = biggest.lastDelta >= 0
        ? `🚀 ${biggest.icon} ${biggest.name} lideró la subida (${sign})`
        : `📉 ${biggest.icon} ${biggest.name} se desplomó (${sign})`;

      const revealedPrivate = { ...nextPrivate };
      const nextPlayers = state.meta.players.map((p) => {
        const pPriv = {
          ...revealedPrivate[p.id],
          lastTipWasTrue: Boolean(tipTruths[p.id])
        };
        revealedPrivate[p.id] = pPriv;
        return {
          ...p,
          score: computeNetWorth(pPriv, nextStocks)
        };
      });

      return {
        ...state,
        meta: {
          ...state.meta,
          phase: 'reveal',
          players: nextPlayers,
          activePlayerId: null
        },
        publicState: {
          ...state.publicState,
          stocks: nextStocks,
          submissionStatus: nextStatus,
          marketHeadline: headline
        },
        privateState: revealedPrivate
      };
    }

    case 'NEXT_ROUND': {
      if (state.meta.phase !== 'reveal') return state;

      if (state.publicState.round >= state.publicState.maxRounds) {
        const sorted = [...state.meta.players].sort((a, b) => {
          if (b.score !== a.score) return b.score - a.score;
          return (state.privateState[b.id]?.cash || 0) - (state.privateState[a.id]?.cash || 0);
        });

        return {
          ...state,
          meta: {
            ...state.meta,
            phase: 'finished',
            activePlayerId: null,
            winnerId: sorted[0]?.id || null
          }
        };
      }

      const preset = DIFFICULTY_PRESETS[state.publicState.difficulty] || DIFFICULTY_PRESETS.normal;
      const nextRound = state.publicState.round + 1;
      const { pendingDeltas, tips, tipTruths } = generateRoundSecrets(
        state.publicState.stocks,
        state.meta.players,
        preset
      );

      const nextPrivate = { _host: { pendingDeltas, tipTruths } };
      const nextStatus = {};
      for (const p of state.meta.players) {
        nextPrivate[p.id] = {
          ...state.privateState[p.id],
          tip: tips[p.id],
          lastTipWasTrue: null
        };
        nextStatus[p.id] = 'waiting';
      }

      const startIdx = (nextRound - 1) % state.meta.players.length;

      return {
        ...state,
        meta: {
          ...state.meta,
          phase: 'playing',
          activePlayerId: state.meta.players[startIdx].id
        },
        publicState: {
          ...state.publicState,
          round: nextRound,
          submissionStatus: nextStatus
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

