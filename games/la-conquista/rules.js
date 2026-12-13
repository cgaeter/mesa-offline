const BOARD_SIZE = 6;
const MAX_ROUNDS = 8;
const PLAYER_COLORS = ['cyan', 'amber', 'rose', 'green'];
const CORNERS = [
  [0, 0],
  [5, 5],
  [0, 5],
  [5, 0]
];

export const MAP_PRESETS = {
  classic: {
    id: 'classic',
    label: '🟢 Clásico',
    initialEnergy: 12,
    relics: [],
    walls: []
  },
  relics: {
    id: 'relics',
    label: '🟡 Reliquias',
    initialEnergy: 12,
    relics: [[1, 4], [4, 1], [2, 2], [3, 3]],
    walls: []
  },
  labyrinth: {
    id: 'labyrinth',
    label: '🔴 Laberinto',
    initialEnergy: 9,
    relics: [[2, 2], [3, 3], [2, 3], [3, 2]],
    walls: [[1, 2], [4, 3], [2, 4], [3, 1]]
  }
};

export function getValidTargets(board, playerId) {
  const valid = [];
  const dirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];

  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      const cell = board[r][c];
      if (cell.owner !== null || cell.type === 'wall' || cell.type === 'lost') continue;
      const adjacent = dirs.some(([dr, dc]) => {
        const nr = r + dr;
        const nc = c + dc;
        return nr >= 0 && nr < BOARD_SIZE && nc >= 0 && nc < BOARD_SIZE && board[nr][nc].owner === playerId;
      });
      if (adjacent) valid.push({ row: r, col: c });
    }
  }
  return valid;
}

function cloneBoard(board) {
  return board.map((row) => row.map((cell) => ({ ...cell })));
}

function computeScores(board, players) {
  const counts = {};
  for (const p of players) counts[p.id] = 0;
  for (let r = 0; r < BOARD_SIZE; r += 1) {
    for (let c = 0; c < BOARD_SIZE; c += 1) {
      const cell = board[r][c];
      if (cell.owner && counts[cell.owner] !== undefined) {
        counts[cell.owner] += cell.type === 'relic' ? 3 : 1;
      }
    }
  }
  return players.map((p) => ({ ...p, score: counts[p.id] }));
}

function buildSubmissionStatus(board, players) {
  const status = {};
  for (const p of players) {
    const moves = getValidTargets(board, p.id);
    status[p.id] = moves.length > 0 ? 'waiting' : 'skipped';
  }
  return status;
}

export function createInitialState(players, options = {}) {
  const diffId = MAP_PRESETS[options.difficulty] ? options.difficulty : 'classic';
  const preset = MAP_PRESETS[diffId];

  const cleanPlayers = players.map((p, idx) => ({
    id: p.id,
    name: p.name,
    avatar: p.avatar,
    color: PLAYER_COLORS[idx % PLAYER_COLORS.length],
    score: 1
  }));

  const board = Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => ({ owner: null, type: 'normal' }))
  );

  for (const [r, c] of preset.relics) {
    board[r][c].type = 'relic';
  }
  for (const [r, c] of preset.walls) {
    board[r][c].type = 'wall';
  }

  const privateState = {};
  cleanPlayers.forEach((p, idx) => {
    const [r, c] = CORNERS[idx % CORNERS.length];
    board[r][c] = { owner: p.id, type: 'normal' };
    privateState[p.id] = {
      energy: preset.initialEnergy,
      pendingMove: null
    };
  });

  const scoredPlayers = computeScores(board, cleanPlayers);
  const submissionStatus = buildSubmissionStatus(board, scoredPlayers);
  const firstWaiting = scoredPlayers.find((p) => submissionStatus[p.id] === 'waiting')?.id || null;

  return {
    meta: {
      gameId: 'la-conquista',
      version: 1,
      phase: 'playing',
      players: scoredPlayers,
      activePlayerId: firstWaiting,
      winnerId: null
    },
    publicState: {
      difficulty: diffId,
      difficultyLabel: preset.label,
      round: 1,
      maxRounds: MAX_ROUNDS,
      board,
      submissionStatus,
      lastRoundReport: [],
      recentCells: [],
      finalEnergies: null
    },
    privateState
  };
}

function finalizeGame(state, board, privateState) {
  const scoredPlayers = computeScores(board, state.meta.players);
  const finalEnergies = {};
  for (const p of scoredPlayers) {
    finalEnergies[p.id] = privateState[p.id]?.energy ?? 0;
  }

  const sorted = [...scoredPlayers].sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    return (finalEnergies[b.id] || 0) - (finalEnergies[a.id] || 0);
  });

  return {
    ...state,
    meta: {
      ...state.meta,
      phase: 'finished',
      players: scoredPlayers,
      activePlayerId: null,
      winnerId: sorted[0]?.id || null
    },
    publicState: {
      ...state.publicState,
      board,
      finalEnergies
    },
    privateState
  };
}

export function reduceGame(state, action) {
  if (!state || !action || !action.type) return state;

  switch (action.type) {
    case 'SUBMIT_MOVE': {
      if (state.meta.phase !== 'playing') return state;
      const actorId = action.actorId;
      if (!actorId || state.publicState.submissionStatus[actorId] !== 'waiting') return state;

      const row = Number(action.payload?.row);
      const col = Number(action.payload?.col);
      const bid = Math.floor(Number(action.payload?.bid ?? 0));

      const actorPriv = state.privateState[actorId];
      if (!actorPriv) return state;
      if (Number.isNaN(bid) || bid < 0 || bid > actorPriv.energy) return state;

      const validTargets = getValidTargets(state.publicState.board, actorId);
      const isLegal = validTargets.some((t) => t.row === row && t.col === col);
      if (!isLegal) return state;

      const nextPrivate = {
        ...state.privateState,
        [actorId]: {
          ...actorPriv,
          pendingMove: { row, col, bid }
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

      // Todos enviaron -> Resolver ronda simultáneamente
      const nextBoard = cloneBoard(state.publicState.board);
      const grouped = new Map();

      for (const p of state.meta.players) {
        const move = nextPrivate[p.id]?.pendingMove;
        if (!move) continue;
        // Descontar energía apostada y limpiar jugada pendiente
        nextPrivate[p.id] = {
          energy: Math.max(0, nextPrivate[p.id].energy - move.bid),
          pendingMove: null
        };
        const key = `${move.row},${move.col}`;
        if (!grouped.has(key)) grouped.set(key, []);
        grouped.get(key).push({ player: p, bid: move.bid, row: move.row, col: move.col });
      }

      const report = [];
      const recentCells = [];

      for (const contenders of grouped.values()) {
        const { row: r, col: c } = contenders[0];
        recentCells.push(`${r},${c}`);

        if (contenders.length === 1) {
          const { player } = contenders[0];
          nextBoard[r][c].owner = player.id;
          const relicBonus = nextBoard[r][c].type === 'relic' ? ' 💎 (+3 pts)' : '';
          report.push({
            row: r,
            col: c,
            result: 'captured',
            text: `${player.avatar} ${player.name} conquistó una casilla${relicBonus}.`
          });
        } else {
          contenders.sort((a, b) => b.bid - a.bid);
          const top = contenders[0];
          const second = contenders[1];
          if (top.bid > second.bid) {
            nextBoard[r][c].owner = top.player.id;
            report.push({
              row: r,
              col: c,
              result: 'clash-win',
              text: `⚔️ Choque: ${top.player.avatar} ${top.player.name} ganó con ${top.bid}⚡ (vs ${second.bid}⚡).`
            });
          } else {
            nextBoard[r][c] = { owner: null, type: 'lost' };
            report.push({
              row: r,
              col: c,
              result: 'lost',
              text: `🕳️ Empate con ${top.bid}⚡ — la casilla quedó Perdida.`
            });
          }
        }
      }

      const scoredPlayers = computeScores(nextBoard, state.meta.players);

      return {
        ...state,
        meta: {
          ...state.meta,
          phase: 'reveal',
          players: scoredPlayers,
          activePlayerId: null
        },
        publicState: {
          ...state.publicState,
          board: nextBoard,
          submissionStatus: nextStatus,
          lastRoundReport: report,
          recentCells
        },
        privateState: nextPrivate
      };
    }

    case 'NEXT_ROUND': {
      if (state.meta.phase !== 'reveal') return state;

      // Recarga pasiva +1 ⚡ al cierre de ronda
      const nextPrivate = {};
      for (const p of state.meta.players) {
        const cur = state.privateState[p.id];
        nextPrivate[p.id] = {
          energy: (cur?.energy ?? 0) + 1,
          pendingMove: null
        };
      }

      const nextStatus = buildSubmissionStatus(state.publicState.board, state.meta.players);
      const anyCanMove = Object.values(nextStatus).some((s) => s === 'waiting');

      if (state.publicState.round >= state.publicState.maxRounds || !anyCanMove) {
        return finalizeGame(state, state.publicState.board, nextPrivate);
      }

      const nextRound = state.publicState.round + 1;
      const startIdx = (nextRound - 1) % state.meta.players.length;
      const ordered = [
        ...state.meta.players.slice(startIdx),
        ...state.meta.players.slice(0, startIdx)
      ];
      const firstWaiting = ordered.find((p) => nextStatus[p.id] === 'waiting')?.id || null;

      return {
        ...state,
        meta: {
          ...state.meta,
          phase: 'playing',
          activePlayerId: firstWaiting
        },
        publicState: {
          ...state.publicState,
          round: nextRound,
          submissionStatus: nextStatus,
          lastRoundReport: [],
          recentCells: []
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

