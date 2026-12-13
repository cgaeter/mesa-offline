# MDD — Mercado de Bolsillo

## 1. Ficha rápida
- **ID:** `mercado-bolsillo`
- **Nombre:** Mercado de Bolsillo
- **Ícono:** 📈
- **Jugadores:** 2 a 6 jugadores
- **Modos compatibles:** Modo 1 (*Pass & Play* con Cortina de Privacidad) y Modo 2 (Multiteléfono WebRTC QR — órdenes simultáneas)
- **Duración:** 4–5 minutos (6 rondas)
- **Información oculta:** Dato interno secreto (verdadero o falso), cartera y órdenes antes del cierre, y variaciones reales en `_host`.

## 2. Reglas y niveles de dificultad
- 4 acciones con barras de colores (`tech`, `agro`, `oro`, `energia`), precio inicial `10` (rango `2..30`). Capital inicial: `40`.
- Cada ronda el Host calcula en secreto las variaciones reales y envía 1 dato interno a cada jugador (parte verdaderos, parte falsos).
- Todos compran/venden en secreto y confirman sus órdenes.
- Al confirmar todos, el mercado cierra: se aplican las variaciones reales, se actualizan las barras y se muestra el **Patrimonio Total** de todos al cierre de cada ronda.
- **Niveles:**
  - **🟢 Fácil (Alcista):** 75% datos verdaderos · cambios `-3..+4` · sin comisión.
  - **🟡 Normal (Volátil):** 55% datos verdaderos · cambios `-5..+6` · sin comisión.
  - **🔴 Difícil (Tiburón):** 50% datos verdaderos · cambios `-6..+7` · comisión de `1` por cada operación.
- **Victoria:** Mayor Patrimonio Total al cerrar la ronda 6 (desempate por mayor efectivo).

