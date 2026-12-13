import { createInitialState, reduceGame } from './rules.js';
import { renderGame } from './ui.js';

export default {
  id: 'mercado-bolsillo',
  name: 'Mercado de Bolsillo',
  icon: '📈',
  tagline: 'Bolsa rápida de 6 rondas: compra, vende y descifra si tu dato interno es real o humo.',
  minPlayers: 2,
  maxPlayers: 6,
  hasPrivateInfo: true,
  modes: ['pass-and-play', 'webrtc-qr'],
  defaultDifficulty: 'normal',
  difficulties: [
    { id: 'easy', label: '🟢 Fácil', desc: '75% datos reales' },
    { id: 'normal', label: '🟡 Normal', desc: '55% reales · volátil' },
    { id: 'hard', label: '🔴 Difícil', desc: '50% humo · comisión' }
  ],
  rules: {
    objective: 'Terminar la ronda 6 con el mayor Patrimonio Total (efectivo + valor de tus acciones).',
    setup: 'Las 4 acciones (Tech, Agro, Oro y Energía) empiezan a $10 y cada jugador arranca con $40 en efectivo.',
    turnSteps: [
      'Lee tu Dato Interno secreto de la ronda (puede ser verdadero o falso).',
      'Compra o vende acciones con los botones + / − dentro de tu efectivo disponible y confirma tus órdenes.',
      'Cuando todos confirman, el mercado cierra: las barras suben o bajan, descubres si tu dato era real o humo y se actualiza el ranking.'
    ],
    winCondition: 'Quien tenga el mayor Patrimonio Total al cerrar la ronda 6 gana la partida (en empate, gana quien tenga más efectivo).',
    edgeCases: [
      'En Modo 2 (QR) todos operan al mismo tiempo; pueden hablar o engañarse en voz alta antes de confirmar.',
      'En dificultad Difícil cada compra o venta cobra $1 de comisión.'
    ]
  },
  createInitialState,
  reduceGame,
  render: renderGame
};

