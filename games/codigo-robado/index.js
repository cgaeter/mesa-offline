import { createInitialState, reduceGame } from './rules.js';
import { renderGame } from './ui.js';

export default {
  id: 'codigo-robado',
  name: 'Código Robado',
  icon: '🔐',
  tagline: 'Mastermind competitivo: descifra el código secreto, espía en silencio o sabotea.',
  minPlayers: 2,
  maxPlayers: 5,
  hasPrivateInfo: true,
  modes: ['pass-and-play', 'webrtc-qr'],
  defaultDifficulty: 'normal',
  difficulties: [
    { id: 'easy', label: '🟢 Fácil', desc: '4 pos · sin repetir' },
    { id: 'normal', label: '🟡 Normal', desc: '4 pos · repetibles' },
    { id: 'hard', label: '🔴 Difícil', desc: '5 pos · 10 rondas' }
  ],
  rules: {
    objective: 'Ser el primero en descifrar la secuencia secreta de colores antes que tus rivales.',
    setup: 'El sistema genera un código oculto. Cada jugador lleva su propio cuaderno secreto de intentos y pistas.',
    turnSteps: [
      'En tu turno elige 1 de 3 acciones: Descifrar, Espiar o Bloquear.',
      'Descifrar: prueba una combinación y recibe en secreto cuántos colores son 🎯 Exactos (posición correcta) y 🔁 Casi (en otra posición).',
      'Espiar (100% silencioso): copia en tu cuaderno el último intento y pistas de un rival sin que nadie se entere.',
      'Bloquear: impide que un rival use 1 color específico en su siguiente turno.'
    ],
    winCondition: 'Gana al instante quien acierte todos los colores en su posición exacta. En Difícil, si nadie acierta en 10 rondas, gana quien logró el intento más cercano.',
    edgeCases: [
      'No puedes espiar a un rival que todavía no haya hecho ningún intento.',
      'No puedes bloquear al mismo rival dos turnos seguidos.',
      'Cada color incluye un símbolo geométrico distinto para jugar cómodamente sin confusión de tonos.'
    ]
  },
  createInitialState,
  reduceGame,
  render: renderGame
};

