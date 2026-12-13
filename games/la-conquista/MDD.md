# MDD — La Conquista

## 1. Ficha rápida
- **ID:** `la-conquista`
- **Nombre:** La Conquista
- **Ícono:** ⚔️
- **Jugadores:** 2 a 4 jugadores
- **Modos compatibles:** Modo 1 (*Pass & Play* con Cortina de Privacidad) y Modo 2 (Multiteléfono WebRTC QR — selección simultánea)
- **Duración:** 4–6 minutos (8 rondas)
- **Información oculta:** Energía ⚡ restante de cada jugador + casilla destino y apuesta secreta de la ronda.

## 2. Reglas y niveles de mapa
- Tablero `6 × 6` (36 casillas). Cada jugador inicia en una esquina distinta con 1 casilla propia y su Energía ⚡ secreta.
- En cada ronda, cada jugador elige 1 casilla vacía adyacente (ortogonal) a cualquiera de sus territorios y apuesta en secreto entre `0` y su Energía ⚡ disponible.
- **Resolución simultánea:**
  - Sin choque: conquista la casilla y gasta la energía apostada.
  - Choque (2+ jugadores en la misma casilla): gana quien apostó más ⚡ (todos los que chocaron gastan su apuesta).
  - Empate exacto en choque: la casilla queda **Perdida (`🕳️`)** permanentemente y nadie la gana.
- Al cierre de cada ronda todos recuperan **+1 ⚡**.
- **Niveles:**
  - **🟢 Clásico:** Mapa despejado `6×6`, `12 ⚡` iniciales, 8 rondas.
  - **🟡 Reliquias:** 4 Reliquias (`💎`, +2 pts extra cada una), `12 ⚡` iniciales.
  - **🔴 Laberinto:** 4 Muros (`🧱`) + 4 Reliquias (`💎`) + `9 ⚡` iniciales.
- **Victoria:** Mayor puntaje tras 8 rondas (`1 pt` por casilla + `2 pts` extra por `💎`). Desempate: mayor ⚡ sobrante.

## 3. Visibilidad
- **`publicState`**: grilla `6×6` (dueños, `🧱`, `💎`, `🕳️ Perdida`), ronda, puntajes, estado de envío (`ready`/`waiting`/`skipped`) y reporte de choques de la ronda.
- **`privateState[playerId]`**: su propia `energy` ⚡ (oculta para rivales) y su `pendingMove` (`{ row, col, bid }`) antes de revelar.

