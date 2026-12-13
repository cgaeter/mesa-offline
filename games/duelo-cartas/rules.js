function shuffle(list) {
  const arr = [...list];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function buildDeck() {
  return shuffle(Array.from({ length: 16 }, (_, i) => i + 1));
}

export function createInitialState(players) {
  const cleanPlayers = players.map((p) => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    score: 0
  }));

  const deck = buildDeck();
  const privateState = {};
  const tableStatus = {};

  for (const player of cleanPlayers) {
    const hand = deck.splice(0, 3).sort((a, b) => a - b);
    privateState[player.id] = {
      hand,
      stagedCard: null
    };
    tableStatus[player.id] = 'waiting';
  }

  privateState._host = { deck };

  return {
    meta: {
      gameId: 'duelo-cartas',
      version: 1,
      phase: 'playing',
      players: cleanPlayers,
      activePlayerId: cleanPlayers[0].id,
      winnerId: null
    },
    publicState: {
      round: 1,
      maxRounds: 3,
      isTieBreaker: false,
      eligiblePlayerIds: cleanPlayers.map((p) => p.id),
      tableStatus,
      revealedCards: null,
      lastRoundWinnerId: null
    },
    privateState
  };
}

export function reduceGame(state, action) {
  if (!state || !action || !action.type) return state;

  switch (action.type) {
    case 'PLAY_CARD': {
      if (state.meta.phase !== 'playing') return state;
      const actorId = action.actorId;
      if (!actorId || actorId !== state.meta.activePlayerId) return state;

      const card = Number(action.payload?.card);
      const actorPrivate = state.privateState[actorId];
      if (!actorPrivate || !actorPrivate.hand.includes(card)) return state;

      const nextPrivate = {
        ...state.privateState,
        [actorId]: {
          hand: actorPrivate.hand.filter((c) => c !== card),
          stagedCard: card
        }
      };

      const nextTableStatus = {
        ...state.publicState.tableStatus,
        [actorId]: 'ready'
      };

      const eligible = state.publicState.eligiblePlayerIds;
      const nextWaiting = eligible.find((id) => nextTableStatus[id] === 'waiting') || null;

      if (nextWaiting) {
        return {
          ...state,
          meta: {
            ...state.meta,
            activePlayerId: nextWaiting
          },
          publicState: {
            ...state.publicState,
            tableStatus: nextTableStatus
          },
          privateState: nextPrivate
        };
      }

      // Todos los jugadores elegibles bajaron su carta -> Revelar ronda
      const revealedCards = {};
      let roundWinnerId = null;
      let highestCard = -1;

      for (const pid of eligible) {
        const played = nextPrivate[pid].stagedCard;
        revealedCards[pid] = played;
        if (played > highestCard) {
          highestCard = played;
          roundWinnerId = pid;
        }
      }

      const nextPlayers = state.meta.players.map((p) =>
        p.id === roundWinnerId ? { ...p, score: p.score + 1 } : p
      );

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
          tableStatus: nextTableStatus,
          revealedCards,
          lastRoundWinnerId: roundWinnerId
        },
        privateState: nextPrivate
      };
    }

    case 'NEXT_ROUND': {
      if (state.meta.phase !== 'reveal') return state;

      const clearedPrivate = { ...state.privateState };
      for (const p of state.meta.players) {
        clearedPrivate[p.id] = {
          ...clearedPrivate[p.id],
          stagedCard: null
        };
      }

      // Si veníamos de muerte súbita, quien ganó esta ronda gana la partida
      if (state.publicState.isTieBreaker) {
        return {
          ...state,
          meta: {
            ...state.meta,
            phase: 'finished',
            winnerId: state.publicState.lastRoundWinnerId,
            activePlayerId: null
          },
          privateState: clearedPrivate
        };
      }

      // Si quedan rondas normales
      if (state.publicState.round < state.publicState.maxRounds) {
        const nextRound = state.publicState.round + 1;
        const allIds = state.meta.players.map((p) => p.id);
        const startIdx = (nextRound - 1) % allIds.length;
        const nextTableStatus = {};
        for (const pid of allIds) nextTableStatus[pid] = 'waiting';

        return {
          ...state,
          meta: {
            ...state.meta,
            phase: 'playing',
            activePlayerId: allIds[startIdx]
          },
          publicState: {
            ...state.publicState,
            round: nextRound,
            eligiblePlayerIds: allIds,
            tableStatus: nextTableStatus,
            revealedCards: null
          },
          privateState: clearedPrivate
        };
      }

      // Fin de la ronda 3: comprobar si hay ganador único o empate
      const maxScore = Math.max(...state.meta.players.map((p) => p.score));
      const leaders = state.meta.players.filter((p) => p.score === maxScore);

      if (leaders.length === 1) {
        return {
          ...state,
          meta: {
            ...state.meta,
            phase: 'finished',
            winnerId: leaders[0].id,
            activePlayerId: null
          },
          privateState: clearedPrivate
        };
      }

      // Empate en el 1.er lugar -> Muerte súbita con 1 carta del mazo restante
      const deckCopy = [...(clearedPrivate._host?.deck || [])];
      const tiedIds = leaders.map((p) => p.id);
      const nextTableStatus = {};

      for (const p of state.meta.players) {
        if (tiedIds.includes(p.id)) {
          const extraCard = deckCopy.shift();
          clearedPrivate[p.id] = {
            hand: extraCard !== undefined ? [extraCard] : [],
            stagedCard: null
          };
          nextTableStatus[p.id] = 'waiting';
        } else {
          nextTableStatus[p.id] = 'out';
        }
      }
      clearedPrivate._host = { deck: deckCopy };

      return {
        ...state,
        meta: {
          ...state.meta,
          phase: 'playing',
          activePlayerId: tiedIds[0]
        },
        publicState: {
          ...state.publicState,
          isTieBreaker: true,
          eligiblePlayerIds: tiedIds,
          tableStatus: nextTableStatus,
          revealedCards: null
        },
        privateState: clearedPrivate
      };
    }

    case 'REMATCH': {
      if (state.meta.phase !== 'finished') return state;
      return createInitialState(state.meta.players);
    }

    default:
      return state;
  }
}

