# MDD — Panel Cruzado

## 1. Ficha rápida
- **ID:** `panel-cruzado`
- **Nombre:** Panel Cruzado
- **Jugadores:** 2 a 6 jugadores (cooperativo en tiempo real)
- **Modo compatible:** Exclusivo **Modo 2 (Multiteléfono WebRTC QR)**
- **Duración:** 90 segundos
- **Información cruzada:** Cada jugador tiene 4 interruptores propios únicos y recibe órdenes dirigidas al panel de otro jugador.

## 2. Reglas y niveles de dificultad
- Cada jugador recibe 4 interruptores únicos (de un banco local de 24 nombres distintos con color e ícono).
- Durante 90 segundos, cada pantalla muestra arriba una orden urgente (`ENCENDER` o `APAGAR` un interruptor de **otro** jugador) con su barra de tiempo.
- Acierto: `+1` reparación + nueva orden cruzada.
- Orden vencida: `-1` Integridad del sistema + nueva orden.
- **Niveles:**
  - **🟢 Fácil (Cadete):** 14s por orden, 5 Integridad, meta `5 × jugadores`.
  - **🟡 Normal (Ingeniero):** 10s por orden, 4 Integridad, meta `7 × jugadores`.
  - **🔴 Difícil (Caos Total):** 7s por orden, 3 Integridad, meta `9 × jugadores` + **penalización de -1s al reloj global** si alguien pulsa un interruptor que nadie pidió.

## 3. Visibilidad
- **`publicState`**: reloj global (`timeLeftMs`), `completedOrders`, `targetOrders`, `integrity`, `maxIntegrity`, `difficulty`, `outcome` (`win` | `lose`), `lastEvent`.
- **`privateState[playerId]`**: sus 4 interruptores (`controls`) y la orden que debe gritar (`currentOrder`).

## 4. Pantallas móviles
1. **Panel de Control en vivo:** reloj + progreso + corazones arriba; orden gigante con barra de tiempo al centro; grilla `2×2` de 4 interruptores táctiles grandes (`>= 96px`) abajo.
2. **Resultado Final:** victoria o falla crítica, estadísticas y revancha.

