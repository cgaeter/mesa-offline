import dueloCartas from '../games/duelo-cartas/index.js';

export const GAMES = [
  dueloCartas
];

export function getGameById(gameId) {
  return GAMES.find((g) => g.id === gameId) || null;
}

