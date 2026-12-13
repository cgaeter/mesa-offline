const ABSURD_CASES = [
  '¿Debería ser delito ponerle piña a la pizza?',
  '¿Es el cereal con leche técnicamente una sopa?',
  '¿Deberían los perros poder votar en elecciones municipales?',
  '¿Es mejor pelear contra 1 pato del tamaño de un caballo o 100 caballos del tamaño de un pato?',
  '¿Debería prohibirse mandar audios de WhatsApp de más de 1 minuto?',
  '¿Es el hot-dog / completo un sándwich?',
  '¿Debería existir una multa por aplaudir cuando aterriza un avión?',
  '¿Es aceptable usar calcetines con sandalias en verano?',
  '¿Debería ser feriado nacional el lunes después de cualquier final deportiva?',
  '¿Tienen los gatos un plan secreto para dominar la humanidad?',
  '¿Debería ser obligatorio que el baño tenga música de ascensor?',
  '¿Es trampa comer helado con tenedor?',
  '¿Debería ser ilegal despertarse antes de las 8:00 AM en invierno?',
  '¿Merece cárcel quien muerde un helado en vez de lamerlo?',
  '¿Deberían los adultos tener recreo de 15 minutos en el trabajo?',
  '¿Es una empanada básicamente un ravioli gigante?',
  '¿Debería prohibirse contestar un mensaje con solo un "ok"?',
  '¿Son mejores las vacaciones en la playa que en la montaña?',
  '¿Debería existir un carril rápido en la vereda para gente que camina apurada?',
  '¿Es válido comer pizza fría de desayuno?',
  '¿Deberían los supermercados poner carritos con bocina?',
  '¿Es más útil teletransportarse 3 metros o leer mentes de palomas?',
  '¿Debería ser delito dejar el carrito de compras suelto en el estacionamiento?',
  '¿Debería ser obligatorio ponerle nombre a todas las plantas de la casa?'
];

const BRIBES_BY_DIFFICULTY = {
  easy: [
    'Dale la razón a quien mencione una fruta.',
    'Dale la razón a quien hable más fuerte.',
    'Dale la razón a quien hable más lento y pausado.',
    'Dale la razón a quien mencione a un animal.',
    'Dale la razón a quien gesticule más con las manos.',
    'Dale la razón a quien diga el nombre de un país.',
    'Dale la razón a quien se ría primero mientras argumenta.',
    'Dale la razón a quien señale al otro abogado.',
    'Dale la razón a quien mencione un color.',
    'Dale la razón a quien use la palabra "obviamente".',
    'Dale la razón a quien hable de comida o bebida.',
    'Dale la razón a quien diga un número mayor a 100.'
  ],
  normal: [
    'Dale la razón a quien invente una estadística falsa.',
    'Dale la razón a quien mencione a un familiar (mamá, abuelo, tío...).',
    'Dale la razón a quien haga una pregunta retórica.',
    'Dale la razón a quien use una metáfora o comparación.',
    'Dale la razón a quien hable con tono más dramático o teatral.',
    'Dale la razón a quien use una palabra en inglés.',
    'Dale la razón a quien diga "Su Señoría" o se dirija directamente a ti.',
    'Dale la razón a quien invente una ley o artículo falso.',
    'Dale la razón a quien termine su argumento con una frase épica.',
    'Dale la razón a quien dé un ejemplo de la vida cotidiana.',
    'Dale la razón a quien interrumpa o responda directo al otro abogado.',
    'Dale la razón a quien hable del futuro (ej. año 2050).'
  ],
  hard: [
    'Dale la razón a quien NO diga la palabra "porque" en todo su discurso.',
    'Dale la razón a quien logre elogiarte a ti (el Juez) sin que suene obvio.',
    'Dale la razón a quien empiece su primer argumento con una pregunta.',
    'Dale la razón a quien hable MENOS tiempo en total.',
    'Dale la razón a quien mencione algo histórico o antiguo.',
    'Dale la razón a quien nunca mire a los ojos al otro abogado.',
    'Dale la razón a quien use el argumento más absurdo e ilógico.',
    'Dale la razón a quien mencione el clima o una estación del año.',
    'Dale la razón a quien diga una palabra que empiece con la letra "P" al final.',
    'Dale la razón a quien admita aunque sea un punto a favor del rival.',
    'Dale la razón a quien mantenga la cara más seria sin sonreír.',
    'Dale la razón a quien incluya una película, serie o famoso en su defensa.'
  ]
};

export const DIFFICULTY_PRESETS = {
  easy: { id: 'easy', label: '🟢 Descarado' },
  normal: { id: 'normal', label: '🟡 Astuto' },
  hard: { id: 'hard', label: '🔴 Retorcido' }
};

function pickUnusedIndex(total, used) {
  const available = [];
  for (let i = 0; i < total; i += 1) {
    if (!used.includes(i)) available.push(i);
  }
  const pool = available.length > 0 ? available : Array.from({ length: total }, (_, i) => i);
  return pool[Math.floor(Math.random() * pool.length)];
}

function buildRoundAssignment(players, roundIndex, difficulty, usedCaseIdx, usedBribeIdx) {
  const n = players.length;
  const judge = players[roundIndex % n];
  const lawyerPro = players[(roundIndex + 1) % n];
  const lawyerCon = players[(roundIndex + 2) % n];

  const bribes = BRIBES_BY_DIFFICULTY[difficulty] || BRIBES_BY_DIFFICULTY.normal;
  const cIdx = pickUnusedIndex(ABSURD_CASES.length, usedCaseIdx);
  const bIdx = pickUnusedIndex(bribes.length, usedBribeIdx);

  return {
    judgeId: judge.id,
    lawyerProId: lawyerPro.id,
    lawyerConId: lawyerCon.id,
    caseText: ABSURD_CASES[cIdx],
    bribeText: bribes[bIdx],
    nextUsedCaseIdx: [...usedCaseIdx, cIdx],
    nextUsedBribeIdx: [...usedBribeIdx, bIdx]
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

  const maxRounds = Math.min(cleanPlayers.length, 6);
  const assignment = buildRoundAssignment(cleanPlayers, 0, diffId, [], []);

  const privateState = {
    [assignment.judgeId]: { bribe: assignment.bribeText },
    _host: {
      usedCaseIdx: assignment.nextUsedCaseIdx,
      usedBribeIdx: assignment.nextUsedBribeIdx,
      currentBribe: assignment.bribeText
    }
  };

  return {
    meta: {
      gameId: 'juez-corrupto',
      version: 1,
      phase: 'playing',
      players: cleanPlayers,
      activePlayerId: assignment.judgeId,
      winnerId: null
    },
    publicState: {
      difficulty: diffId,
      difficultyLabel: preset.label,
      round: 1,
      maxRounds,
      judgeId: assignment.judgeId,
      lawyerProId: assignment.lawyerProId,
      lawyerConId: assignment.lawyerConId,
      caseText: assignment.caseText,
      verdictWinnerId: null,
      revealedBribe: null,
      bonusOutcome: null
    },
    privateState
  };
}

export function reduceGame(state, action) {
  if (!state || !action || !action.type) return state;

  switch (action.type) {
    case 'OPEN_TRIAL': {
      if (state.meta.phase !== 'playing') return state;
      if (action.actorId && action.actorId !== state.publicState.judgeId) return state;
      return {
        ...state,
        meta: {
          ...state.meta,
          phase: 'trial',
          activePlayerId: state.publicState.judgeId
        }
      };
    }

    case 'GIVE_VERDICT': {
      if (state.meta.phase !== 'trial') return state;
      const winnerId = action.payload?.winnerLawyerId;
      if (winnerId !== state.publicState.lawyerProId && winnerId !== state.publicState.lawyerConId) {
        return state;
      }

      const nextPlayers = state.meta.players.map((p) =>
        p.id === winnerId ? { ...p, score: p.score + 2 } : p
      );

      return {
        ...state,
        meta: {
          ...state.meta,
          phase: 'bonus',
          players: nextPlayers
        },
        publicState: {
          ...state.publicState,
          verdictWinnerId: winnerId,
          revealedBribe: state.privateState._host?.currentBribe || ''
        }
      };
    }

    case 'RESOLVE_BONUS': {
      if (state.meta.phase !== 'bonus') return state;
      const guessed = Boolean(action.payload?.guessed);
      const bonusTargetId = guessed ? state.publicState.verdictWinnerId : state.publicState.judgeId;

      const nextPlayers = state.meta.players.map((p) =>
        p.id === bonusTargetId ? { ...p, score: p.score + 1 } : p
      );

      return {
        ...state,
        meta: {
          ...state.meta,
          phase: 'reveal',
          players: nextPlayers
        },
        publicState: {
          ...state.publicState,
          bonusOutcome: guessed ? 'guessed' : 'hidden'
        }
      };
    }

    case 'NEXT_TRIAL': {
      if (state.meta.phase !== 'reveal') return state;

      if (state.publicState.round >= state.publicState.maxRounds) {
        const sorted = [...state.meta.players].sort((a, b) => b.score - a.score);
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

      const nextRound = state.publicState.round + 1;
      const assignment = buildRoundAssignment(
        state.meta.players,
        nextRound - 1,
        state.publicState.difficulty,
        state.privateState._host?.usedCaseIdx || [],
        state.privateState._host?.usedBribeIdx || []
      );

      return {
        ...state,
        meta: {
          ...state.meta,
          phase: 'playing',
          activePlayerId: assignment.judgeId
        },
        publicState: {
          ...state.publicState,
          round: nextRound,
          judgeId: assignment.judgeId,
          lawyerProId: assignment.lawyerProId,
          lawyerConId: assignment.lawyerConId,
          caseText: assignment.caseText,
          verdictWinnerId: null,
          revealedBribe: null,
          bonusOutcome: null
        },
        privateState: {
          [assignment.judgeId]: { bribe: assignment.bribeText },
          _host: {
            usedCaseIdx: assignment.nextUsedCaseIdx,
            usedBribeIdx: assignment.nextUsedBribeIdx,
            currentBribe: assignment.bribeText
          }
        }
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

