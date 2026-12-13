import { createInitialState, reduceGame } from './rules.js';
import { renderGame } from './ui.js';

export default {
  id: 'panel-cruzado',
  name: 'Panel Cruzado',
  icon: '🚨',
  tagline: 'Cooperativo caótico de 90s: grita las órdenes cruzadas antes del colapso.',
  minPlayers: 2,
  maxPlayers: 6,
  hasPrivateInfo: true,
  modes: ['webrtc-qr'],
  tickIntervalMs: 500,
  defaultDifficulty: 'normal',
  difficulties: [
    { id: 'easy', label: '🟢 Fácil', desc: '14s · 5 ❤️' },
    { id: 'normal', label: '🟡 Normal', desc: '10s · 4 ❤️' },
    { id: 'hard', label: '🔴 Difícil', desc: '7s · 3 ❤️ · -1s error' }
  ],
  rules: {
    objective: 'Cooperar entre todos para completar la meta de reparaciones antes de que se acaben los 90 segundos o la Integridad llegue a 0.',
    setup: 'Cada teléfono recibe 4 interruptores propios únicos. Las órdenes que aparecen arriba en tu pantalla SIEMPRE son para el panel de otro jugador.',
    turnSteps: [
      'Lee en voz alta la orden urgente de tu pantalla (ej. "¡ENCIENDE Válvula Fría!").',
      'Escucha a tus compañeros: si gritan el nombre de uno de tus 4 interruptores, tócalo rápido para encenderlo o apagarlo.',
      'Cada acierto suma +1 reparación y genera una nueva orden cruzada. Si una orden vence sin cumplirse, pierden 1 corazón de Integridad.'
    ],
    winCondition: 'Todos ganan si llenan la barra de Reparación antes de los 90 segundos. Pierden si el reloj o la Integridad llegan a 0.',
    edgeCases: [
      'Este juego es en tiempo real simultáneo, por lo que requiere al menos 2 teléfonos conectados en Modo 2 (QR).',
      'En dificultad Difícil, apretar un interruptor que nadie pidió descuenta 1 segundo del reloj global.'
    ]
  },
  createInitialState,
  reduceGame,
  render: renderGame
};

