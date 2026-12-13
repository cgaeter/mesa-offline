import { encodeSignal, decodeSignal } from './sdp-codec.js';

const ICE_TIMEOUT_MS = 2000;

function waitForIceComplete(pc) {
  return new Promise((resolve) => {
    if (pc.iceGatheringState === 'complete') {
      resolve();
      return;
    }
    const timer = setTimeout(() => {
      pc.removeEventListener('icegatheringstatechange', onChange);
      resolve();
    }, ICE_TIMEOUT_MS);

    const onChange = () => {
      if (pc.iceGatheringState === 'complete') {
        clearTimeout(timer);
        pc.removeEventListener('icegatheringstatechange', onChange);
        resolve();
      }
    };
    pc.addEventListener('icegatheringstatechange', onChange);
  });
}

export class WebRTCQRAdapter {
  constructor({ role, localName, localAvatar }) {
    this.role = role; // 'host' | 'guest'
    this.localName = localName;
    this.localAvatar = localAvatar;
    this.localPlayerId = role === 'host' ? 'p1' : null;

    this.gameModule = null;
    this.state = null; // Estado completo (solo Host)
    this.guestView = null; // Vista filtrada (solo Guest)

    this.lobbyPlayers = role === 'host'
      ? [{ id: 'p1', name: localName, avatar: localAvatar, score: 0 }]
      : [];

    // Host: Map<playerId, { pc, channel, connected }>
    this.peers = new Map();
    this.pendingPeer = null; // { id, pc, channel }

    // Guest: conexión única al Host
    this.hostPc = null;
    this.hostChannel = null;

    // Reloj autoritativo del Host (para juegos en tiempo real con tickIntervalMs)
    this.tickTimer = null;

    this.listeners = new Set();
    this.lobbyListeners = new Set();
  }

  getMode() {
    return 'webrtc-qr';
  }

  subscribe(listener) {
    this.listeners.add(listener);
    if (this.role === 'host' && this.state) {
      listener(this._buildHostView());
    } else if (this.role === 'guest' && this.guestView) {
      listener(this.guestView);
    }
    return () => this.listeners.delete(listener);
  }

  subscribeLobby(listener) {
    this.lobbyListeners.add(listener);
    listener({
      players: [...this.lobbyPlayers],
      connected: this.role === 'host' ? true : Boolean(this.hostChannel && this.hostChannel.readyState === 'open'),
      localPlayerId: this.localPlayerId
    });
    return () => this.lobbyListeners.delete(listener);
  }

  // --- HOST: Emparejar nuevo jugador en topología estrella ---
  async createInviteOffer(avatars) {
    if (this.role !== 'host') throw new Error('Solo el Anfitrión puede invitar.');
    this.cancelPendingInvite();

    const nextIndex = this.lobbyPlayers.length + 1;
    const guestId = `p${nextIndex}`;
    const pc = new RTCPeerConnection({ iceServers: [] });
    const channel = pc.createDataChannel('game', { ordered: true });

    this.pendingPeer = {
      id: guestId,
      avatar: avatars[(nextIndex - 1) % avatars.length],
      pc,
      channel
    };

    channel.onopen = () => {
      this._onPeerConnected(guestId);
    };
    channel.onmessage = (ev) => {
      this._handleHostMessage(guestId, ev.data);
    };
    channel.onclose = () => {
      const peer = this.peers.get(guestId);
      if (peer) peer.connected = false;
      this._emitLobby();
    };

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    await waitForIceComplete(pc);

    return encodeSignal(pc.localDescription);
  }

  async acceptGuestAnswer(answerCode) {
    if (!this.pendingPeer) throw new Error('No hay invitación pendiente.');
    const desc = await decodeSignal(answerCode);
    if (desc.type !== 'answer') {
      throw new Error('Ese código es una Oferta, necesitas escanear la Respuesta del invitado.');
    }
    await this.pendingPeer.pc.setRemoteDescription(desc);
  }

  cancelPendingInvite() {
    if (this.pendingPeer) {
      try {
        this.pendingPeer.channel?.close();
        this.pendingPeer.pc?.close();
      } catch {
        // ignore
      }
      this.pendingPeer = null;
    }
  }

  _onPeerConnected(guestId) {
    if (this.pendingPeer && this.pendingPeer.id === guestId) {
      const { pc, channel, avatar } = this.pendingPeer;
      this.peers.set(guestId, { pc, channel, connected: true, avatar });
      this.pendingPeer = null;

      if (!this.lobbyPlayers.some((p) => p.id === guestId)) {
        this.lobbyPlayers.push({
          id: guestId,
          name: `Jugador ${this.lobbyPlayers.length + 1}`,
          avatar,
          score: 0
        });
      }
      this._broadcastLobby();
      this._emitLobby();
    }
  }

  // --- GUEST: Aceptar oferta del Host y generar Respuesta ---
  async acceptHostOffer(offerCode, gameModule) {
    this.gameModule = gameModule;
    const desc = await decodeSignal(offerCode);
    if (desc.type !== 'offer') {
      throw new Error('Ese código no es una Oferta del Anfitrión.');
    }

    const pc = new RTCPeerConnection({ iceServers: [] });
    this.hostPc = pc;

    pc.ondatachannel = (event) => {
      const channel = event.channel;
      this.hostChannel = channel;
      channel.onopen = () => {
        channel.send(JSON.stringify({
          type: 'HELLO',
          name: this.localName
        }));
        this._emitLobby();
      };
      channel.onmessage = (ev) => {
        this._handleGuestMessage(ev.data);
      };
      channel.onclose = () => {
        this._emitLobby();
      };
    };

    await pc.setRemoteDescription(desc);
    const answer = await pc.createAnswer();
    await pc.setLocalDescription(answer);
    await waitForIceComplete(pc);

    return encodeSignal(pc.localDescription);
  }

  // --- Inicio y ejecución de partida ---
  async start(gameModule, options = {}) {
    if (this.role !== 'host') return;
    this.cancelPendingInvite();
    this.gameModule = gameModule;
    this.state = gameModule.createInitialState(this.lobbyPlayers, options);
    this._syncAll();
    this._startTickLoop();
  }

  _startTickLoop() {
    this._stopTickLoop();
    const interval = Number(this.gameModule?.tickIntervalMs || 0);
    if (this.role !== 'host' || interval <= 0) return;

    this.tickTimer = setInterval(() => {
      if (this.state && this.state.meta?.phase === 'playing') {
        this._applyHostAction('_host', { type: 'TICK', payload: { dtMs: interval } });
      }
    }, interval);
  }

  _stopTickLoop() {
    if (this.tickTimer) {
      clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  dispatch(action) {
    if (this.role === 'host') {
      this._applyHostAction(this.localPlayerId, action);
    } else if (this.hostChannel && this.hostChannel.readyState === 'open') {
      this.hostChannel.send(JSON.stringify({ type: 'ACTION', action }));
    }
  }

  confirmPrivacyReveal() {
    // En Modo 2 cada jugador ve su propia pantalla; nunca hay Cortina de Privacidad
  }

  _applyHostAction(actorId, action) {
    if (!this.gameModule || !this.state) return;
    const nextState = this.gameModule.reduceGame(this.state, {
      ...action,
      actorId
    });
    if (!nextState || nextState === this.state) return;
    this.state = nextState;
    this._syncAll();
  }

  _handleHostMessage(guestId, raw) {
    try {
      const msg = JSON.parse(raw);
      if (msg.type === 'HELLO') {
        const name = String(msg.name || '').trim() || `Jugador ${guestId.slice(1)}`;
        this.lobbyPlayers = this.lobbyPlayers.map((p) =>
          p.id === guestId ? { ...p, name } : p
        );
        this._broadcastLobby();
        this._emitLobby();
      } else if (msg.type === 'ACTION' && msg.action && msg.action.type !== 'TICK') {
        this._applyHostAction(guestId, msg.action);
      }
    } catch {
      // Ignorar mensajes malformados
    }
  }

  _handleGuestMessage(raw) {
    try {
      const msg = JSON.parse(raw);
      if (msg.type === 'LOBBY_SYNC') {
        this.localPlayerId = msg.yourId;
        this.lobbyPlayers = msg.players || [];
        this._emitLobby();
      } else if (msg.type === 'STATE_SYNC') {
        this.guestView = {
          meta: msg.meta,
          publicState: msg.publicState,
          privateState: msg.privateState,
          localPlayerId: this.localPlayerId,
          needsCurtain: false,
          mode: this.getMode()
        };
        for (const listener of this.listeners) {
          listener(this.guestView);
        }
      }
    } catch {
      // Ignorar mensajes malformados
    }
  }

  _broadcastLobby() {
    for (const [guestId, peer] of this.peers.entries()) {
      if (peer.channel && peer.channel.readyState === 'open') {
        peer.channel.send(JSON.stringify({
          type: 'LOBBY_SYNC',
          yourId: guestId,
          players: this.lobbyPlayers
        }));
      }
    }
  }

  _syncAll() {
    // 1. Actualizar Host local
    const hostView = this._buildHostView();
    for (const listener of this.listeners) {
      listener(hostView);
    }

    // 2. Enviar estado estrictamente filtrado a cada invitado (jamás enviar privateState ajeno ni _host)
    for (const [guestId, peer] of this.peers.entries()) {
      if (peer.channel && peer.channel.readyState === 'open') {
        peer.channel.send(JSON.stringify({
          type: 'STATE_SYNC',
          meta: this.state.meta,
          publicState: this.state.publicState,
          privateState: this.state.privateState?.[guestId] ?? null
        }));
      }
    }
  }

  _buildHostView() {
    return {
      meta: this.state.meta,
      publicState: this.state.publicState,
      privateState: this.state.privateState?.[this.localPlayerId] ?? null,
      localPlayerId: this.localPlayerId,
      needsCurtain: false,
      mode: this.getMode()
    };
  }

  _emitLobby() {
    const snapshot = {
      players: [...this.lobbyPlayers],
      connected: this.role === 'host' ? true : Boolean(this.hostChannel && this.hostChannel.readyState === 'open'),
      localPlayerId: this.localPlayerId
    };
    for (const listener of this.lobbyListeners) {
      listener(snapshot);
    }
  }

  destroy() {
    this._stopTickLoop();
    this.cancelPendingInvite();
    for (const peer of this.peers.values()) {
      try {
        peer.channel?.close();
        peer.pc?.close();
      } catch {
        // ignore
      }
    }
    this.peers.clear();
    try {
      this.hostChannel?.close();
      this.hostPc?.close();
    } catch {
      // ignore
    }
    this.listeners.clear();
    this.lobbyListeners.clear();
  }
}

