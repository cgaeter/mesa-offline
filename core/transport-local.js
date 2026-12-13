const STORAGE_KEY = 'mesa_offline_session_v1';

export function getSavedSessionMeta() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !parsed.gameId || !parsed.state) return null;
    return {
      gameId: parsed.gameId,
      mode: parsed.mode || 'pass-and-play',
      playersCount: parsed.state.meta?.players?.length || 0,
      phase: parsed.state.meta?.phase || 'playing',
      updatedAt: parsed.updatedAt || Date.now()
    };
  } catch {
    return null;
  }
}

export function clearSavedSession() {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore storage quota / private mode errors
  }
}

export class PassAndPlayAdapter {
  constructor() {
    this.gameModule = null;
    this.state = null;
    this.needsCurtain = false;
    this.listeners = new Set();
  }

  getMode() {
    return 'pass-and-play';
  }

  async start(gameModule, { players, ...options }) {
    this.gameModule = gameModule;
    this.state = gameModule.createInitialState(players, options);
    this.needsCurtain = Boolean(gameModule.hasPrivateInfo && this.state.meta.phase === 'playing');
    this._persist();
    this._emit();
  }

  async resume(gameModule) {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return false;
    try {
      const parsed = JSON.parse(raw);
      if (parsed.gameId !== gameModule.id || !parsed.state) return false;
      this.gameModule = gameModule;
      this.state = parsed.state;
      // Al reanudar (tras bloqueo de pantalla o cierre), protegemos la privacidad automáticamente
      this.needsCurtain = Boolean(gameModule.hasPrivateInfo && this.state.meta.phase === 'playing');
      this._emit();
      return true;
    } catch {
      return false;
    }
  }

  dispatch(action) {
    if (!this.gameModule || !this.state) return;

    const prevPlayerId = this.state.meta.activePlayerId;
    const prevPhase = this.state.meta.phase;
    const actorId = action.actorId ?? prevPlayerId;

    const nextState = this.gameModule.reduceGame(this.state, {
      ...action,
      actorId
    });

    if (!nextState || nextState === this.state) return;
    this.state = nextState;

    const nextPhase = this.state.meta.phase;
    const nextPlayerId = this.state.meta.activePlayerId;

    if (this.gameModule.hasPrivateInfo && nextPhase === 'playing') {
      if (prevPhase !== 'playing' || nextPlayerId !== prevPlayerId) {
        this.needsCurtain = true;
      }
    } else {
      this.needsCurtain = false;
    }

    this._persist();
    this._emit();
  }

  confirmPrivacyReveal() {
    if (!this.needsCurtain) return;
    this.needsCurtain = false;
    this._emit();
  }

  subscribe(listener) {
    this.listeners.add(listener);
    if (this.state) {
      listener(this._buildViewState());
    }
    return () => this.listeners.delete(listener);
  }

  destroy() {
    this.listeners.clear();
  }

  _buildViewState() {
    const activePlayerId = this.state.meta.activePlayerId;
    const playerPrivate = activePlayerId ? this.state.privateState?.[activePlayerId] ?? null : null;

    return {
      meta: this.state.meta,
      publicState: this.state.publicState,
      privateState: this.needsCurtain ? null : playerPrivate,
      localPlayerId: activePlayerId,
      needsCurtain: this.needsCurtain,
      mode: this.getMode()
    };
  }

  _persist() {
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          gameId: this.gameModule.id,
          mode: this.getMode(),
          state: this.state,
          updatedAt: Date.now()
        })
      );
    } catch {
      // Ignore storage errors
    }
  }

  _emit() {
    const view = this._buildViewState();
    for (const listener of this.listeners) {
      listener(view);
    }
  }
}

