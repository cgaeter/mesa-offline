import { createInitialState, reduceGame } from './rules.js';
import { renderGame } from './ui.js';

export default {
  id: 'juez-corrupto',
  name: 'El Juez Corrupto',
  icon: '⚖️',
  tagline: 'Juicios absurdos y sobornos secretos: defiende tu postura y deduce qué busca el Juez.',
  minPlayers: 3,
  maxPlayers: 8,
  hasPrivateInfo: true,
  modes: ['pass-and-play', 'webrtc-qr'],
  defaultDifficulty: 'normal',
  difficulties: [
    { id: 'easy', label: '🟢 Descarado', desc: 'Sobornos evidentes' },
    { id: 'normal', label: '🟡 Astuto', desc: 'Retórica y engaño' },
    { id: 'hard', label: '🔴 Retorcido', desc: 'Reglas sutiles' }
  ],
  rules: {
    objective: 'Sumar más puntos ganando juicios absurdos como Abogado o disimulando bien tu Soborno Secreto como Juez.',
    setup: 'Cada ronda rota el Juez (👨‍⚖️) y dos jugadores actúan como Abogados (✅ A favor vs ❌ En contra).',
    turnSteps: [
      'El Juez lee en secreto su Soborno (una condición oculta para elegir ganador) y abre el juicio.',
      'Los 2 Abogados debaten en voz alta durante 60 segundos intentando deducir la regla oculta del Juez.',
      'El Juez da su veredicto (+2 pts al Abogado ganador) y revela el Soborno Secreto.',
      'Si la mesa adivinó el soborno, el Abogado ganador suma +1 pt extra; si nadie lo adivinó, el Juez gana +1 pt.'
    ],
    winCondition: 'Quien tenga más puntos al completar todos los juicios gana el tribunal.',
    edgeCases: [
      'En Modo 1 (Pass & Play) solo se necesita un teléfono para grupos de hasta 8 personas: el Juez oculta su soborno antes de dejar el celular en la mesa.',
      'En Modo 2 (QR) el Juez conserva un recordatorio privado de su soborno en su propia pantalla.'
    ]
  },
  createInitialState,
  reduceGame,
  render: renderGame
};

