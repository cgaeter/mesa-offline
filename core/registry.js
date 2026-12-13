import dueloCartas from '../games/duelo-cartas/index.js';
import panelCruzado from '../games/panel-cruzado/index.js';
import laConquista from '../games/la-conquista/index.js';
import codigoRobado from '../games/codigo-robado/index.js';
import mercadoBolsillo from '../games/mercado-bolsillo/index.js';
import juezCorrupto from '../games/juez-corrupto/index.js';

export const GAMES = [
  dueloCartas,
  panelCruzado,
  laConquista,
  codigoRobado,
  mercadoBolsillo,
  juezCorrupto
];

export function getGameById(gameId) {
  return GAMES.find((g) => g.id === gameId) || null;
}
