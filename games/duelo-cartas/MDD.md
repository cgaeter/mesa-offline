# MDD — Duelo de Cartas (Juego Semilla)

## 1. Ficha rápida
- **ID:** `duelo-cartas`
- **Nombre:** Duelo de Cartas
- **Jugadores:** 2 a 4 jugadores
- **Duración:** 2–3 minutos (3 rondas + muerte súbita si hay empate)
- **Información oculta:** Sí — mano de 3 cartas por jugador + carta elegida boca abajo hasta revelar la ronda.

## 2. Reglas y ciclo de turno
1. Se baraja un mazo de 16 cartas únicas (`1` al `16`) y se reparten **3 cartas secretas** a cada jugador.
2. En cada ronda (1 a 3), por turnos, cada jugador elige 1 carta de su mano y confirma **"Bajar carta"**.
3. Cuando todos bajaron su carta, la mesa revela todas a la vez; la carta más alta gana la ronda (**+1 punto**).
4. Tras 3 rondas gana quien tenga más puntos.
5. **Empate final:** Si dos o más jugadores empatan el primer lugar, se juega 1 ronda de **muerte súbita** repartiendo 1 carta nueva del mazo restante a los empatados (al ser cartas únicas, siempre hay un ganador).

## 3. Tabla de visibilidad
- **`publicState`**: jugadores, avatares, puntajes, ronda, turno actual, estado de mesa (`ready` / `waiting`), cartas reveladas de la ronda y ganador.
- **`privateState[playerId]`**: mano actual (`hand`) y carta bajada antes de revelar (`stagedCard`).
- **`privateState._host`**: mazo restante (`deck`, nunca enviado a invitados).

## 4. Pantallas móviles (vertical, una mano, `safe-area` iOS/Android)
1. **Cortina de Privacidad (solo Modo 1):** Pantalla opaca con botón de **toque simple** (`>= 56px`): *"Soy [Nombre], ver mis cartas"*.
2. **Mesa + Mano:** Marcador y mesa arriba; mano táctil (`>= 44x44px`) y botón **"Confirmar carta"** abajo.
3. **Revelación / Resultado Final:** Cartas descubiertas, ganador destacado y botón **"Siguiente ronda"** / **"Revancha"**.

## 5. Piezas visuales (100% locales)
- Cartas en CSS puro con código de color por rango (`1–5` azul, `6–11` ámbar, `12–16` rojo) y dorso con `repeating-linear-gradient`.
- Avatares e íconos con emojis estándar (`🦊`, `🐙`, `🦉`, `🐸`, `🏆`, `⏳`, `✅`).

