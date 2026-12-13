import dueloCartas from '../games/duelo-cartas/index.js';
import panelCruzado from '../games/panel-cruzado/index.js';

export const GAMES = [
  dueloCartas,
  panelCruzado
];

export function getGameById(gameId) {
  return GAMES.find((g) => g.id === gameId) || null;
}
