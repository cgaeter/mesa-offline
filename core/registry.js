import dueloCartas from '../games/duelo-cartas/index.js';
import panelCruzado from '../games/panel-cruzado/index.js';
import laConquista from '../games/la-conquista/index.js';
import codigoRobado from '../games/codigo-robado/index.js';

export const GAMES = [
  dueloCartas,
  panelCruzado,
  laConquista,
  codigoRobado
];

export function getGameById(gameId) {
  return GAMES.find((g) => g.id === gameId) || null;
}
