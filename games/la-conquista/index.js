import { createInitialState, reduceGame } from './rules.js';
import { renderGame } from './ui.js';

export default {
  id: 'la-conquista',
  name: 'La Conquista',
  icon: '⚔️',
  tagline: 'Estrategia simultánea en tablero 6×6 con energía oculta y choques.',
  minPlayers: 2,
  maxPlayers: 4,
  hasPrivateInfo: true,
  modes: ['pass-and-play', 'webrtc-qr'],
  defaultDifficulty: 'relics',
  difficulties: [
    { id: 'classic', label: '🟢 Clásico', desc: 'Mapa libre · 12⚡' },
    { id: 'relics', label: '🟡 Reliquias', desc: '4 💎 (+2 pts) · 12⚡' },
    { id: 'labyrinth', label: '🔴 Laberinto', desc: 'Muros + 💎 · 9⚡' }
  ],
  rules: {
    objective: 'Conquistar la mayor cantidad de puntos en el tablero 6×6 a lo largo de 8 rondas administrando tu Energía ⚡ secreta.',
    setup: 'Cada jugador parte en una esquina con 1 casilla propia y una reserva de Energía ⚡ que solo tú puedes ver.',
    turnSteps: [
      'Toca una casilla libre adyacente (arriba, abajo, izquierda o derecha) a cualquiera de tus territorios.',
      'Elige cuánta Energía ⚡ sacrificar en secreto (desde 0 hasta tu energía disponible) y pulsa "Fijar movimiento".',
      'Cuando todos confirman, las jugadas se revelan a la vez: si nadie chocó contigo, conquistas la casilla; si 2 o más eligieron la misma casilla, gana quien apostó más ⚡.'
    ],
    winCondition: 'Tras 8 rondas gana quien tenga más puntos (1 punto por casilla + 2 puntos extra por cada Reliquia 💎). En empate, gana quien conserve más Energía ⚡ sobrante.',
    edgeCases: [
      'Si hay empate exacto de Energía ⚡ en un choque, la casilla queda Perdida (🕳️) y nadie podrá conquistarla en el resto de la partida.',
      'Al terminar cada ronda todos recuperan +1 ⚡.',
      'En Modo 2 (QR) todos eligen al mismo tiempo; en Modo 1 (Pass & Play) la Cortina de Privacidad protege tu jugada y tu energía.'
    ]
  },
  createInitialState,
  reduceGame,
  render: renderGame
};

