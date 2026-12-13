import { createInitialState, reduceGame } from './rules.js';
import { renderGame } from './ui.js';

export default {
  id: 'duelo-cartas',
  name: 'Duelo de Cartas',
  icon: '🃏',
  tagline: '3 rondas tácticas de carta alta con mano secreta y muerte súbita.',
  minPlayers: 2,
  maxPlayers: 4,
  hasPrivateInfo: true,
  rules: {
    objective: 'Sumar más puntos que los demás jugadores a lo largo de 3 rondas jugando tus cartas secretas en el mejor momento.',
    setup: 'Se baraja un mazo de 16 cartas únicas (del 1 al 16) y cada jugador recibe 3 cartas secretas en su mano.',
    turnSteps: [
      'En tu turno, toca la carta de tu mano que quieras jugar boca abajo.',
      'Pulsa "Bajar carta" para confirmar tu jugada secreta.',
      'Cuando todos bajaron su carta, la mesa las revela a la vez y la carta más alta gana la ronda (+1 punto).'
    ],
    winCondition: 'Quien tenga más puntos al terminar la ronda 3 gana la partida.',
    edgeCases: [
      'Como las 16 cartas son únicas, nunca hay empate dentro de una ronda.',
      'Si dos o más jugadores empatan el 1.er lugar tras la ronda 3, se juega automáticamente una ronda de Muerte Súbita con 1 carta nueva del mazo para los empatados.'
    ]
  },
  createInitialState,
  reduceGame,
  render: renderGame
};

