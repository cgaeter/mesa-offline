# MDD — Código Robado

## 1. Ficha rápida
- **ID:** `codigo-robado`
- **Nombre:** Código Robado
- **Ícono:** 🔐
- **Jugadores:** 2 a 5 jugadores
- **Modos compatibles:** Modo 1 (*Pass & Play* con Cortina de Privacidad) y Modo 2 (Multiteléfono WebRTC QR)
- **Duración:** 4–8 minutos
- **Información oculta:** Código secreto (`_host`), historial de intentos y pistas por jugador, espionaje **100% silencioso** y color bloqueado.

## 2. Reglas y niveles de dificultad
En tu turno eliges **1 de 3 acciones**:
1. **🔓 Descifrar:** Ingresas una combinación de colores. Recibes en secreto `🎯 Exactos` (color y posición) y `🔁 Casi` (color en otra posición). Si todos son exactos, ganas al instante.
2. **🕵️ Espiar (100% silencioso):** Eliges a un rival con al menos 1 intento y copias en tu cuaderno privado su último intento + pistas, sin avisar a nadie.
3. **🔒 Bloquear color:** Eliges a un rival y 1 color para bloquearlo en su próximo turno (sin poder bloquear al mismo rival dos turnos seguidos).

**Niveles:**
- **🟢 Fácil:** 4 posiciones · 6 colores · sin repetición.
- **🟡 Normal:** 4 posiciones · 6 colores · con repetición.
- **🔴 Difícil:** 5 posiciones · 7 colores · con repetición + límite de 10 rondas (desempate por mejor intento).

## 3. Visibilidad
- **`publicState`**: ronda, turno activo, cantidad de intentos por jugador (`attemptCounts`), código revelado solo al finalizar.
- **`privateState[playerId]`**: cuaderno privado (`history`), color bloqueado este turno (`lockedColor`), `lastBlockedTargetId` (para impedir bloqueos repetidos al mismo rival).
- **`privateState._host`**: `secretCode` (nunca enviado a invitados).

