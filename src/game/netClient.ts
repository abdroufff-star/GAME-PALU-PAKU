import type {
  ClientMessage,
  HttpPollResponse,
  HttpRoomJoinedResponse,
  NetInputState,
  PresenceState,
  RoomControlAction,
  ServerMessage,
  WorldSnapshot,
} from './netProtocol';
import type { GamePhase, PlayerId, PlayerNames, SoundEvent } from './types';

export type NetConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'reconnecting';

export type NetTransportMode = 'ws' | 'http';

export interface OnlineSessionInfo {
  code: string;
  role: PlayerId;
  levelIndex: number;
  players: PresenceState;
  playerNames: PlayerNames;
  phase: GamePhase;
  status: NetConnectionStatus;
  transport: NetTransportMode;
}

export interface NetClientCallbacks {
  onStatus: (status: NetConnectionStatus, transport?: NetTransportMode) => void;
  onRoomJoined: (info: {
    code: string;
    role: PlayerId;
    levelIndex: number;
    phase: GamePhase;
    players: PresenceState;
    playerNames: PlayerNames;
    snapshot: WorldSnapshot;
    transport: NetTransportMode;
  }) => void;
  onPresence: (info: {
    code: string;
    phase: GamePhase;
    levelIndex: number;
    players: PresenceState;
    playerNames: PlayerNames;
  }) => void;
  onState: (info: {
    phase: GamePhase;
    snapshot: WorldSnapshot;
    sounds: SoundEvent[];
  }) => void;
  onError: (message: string, code: string) => void;
}

const WS_CONNECT_TIMEOUT_MS = 2800;
const WS_PING_INTERVAL_MS = 14_000;
const HTTP_POLL_INTERVAL_PLAYING_MS = 45;
const HTTP_POLL_INTERVAL_LOBBY_MS = 450;

export class OnlineGameClient {
  private ws: WebSocket | null = null;
  private callbacks: NetClientCallbacks;
  private transport: NetTransportMode = 'ws';
  private roomCode: string | null = null;
  private reconnectToken: string | null = null;
  private httpClientToken: string | null = null;
  private localName: string | undefined = undefined;
  private currentPhase: GamePhase = 'title';
  private pendingAction: ClientMessage | null = null;
  private reconnectTimer: number | null = null;
  private wsConnectTimer: number | null = null;
  private wsPingTimer: number | null = null;
  private httpPollTimer: number | null = null;
  private httpPollInFlight = false;
  private wsFailures = 0;
  private httpFailures = 0;
  private intentionalClose = false;
  private lastSentInput: NetInputState | null = null;
  private lastInputSentAt = 0;
  private forceHttp = false;

  private readonly onVisibilityOrOnline = () => {
    if (this.intentionalClose) return;
    if (typeof document !== 'undefined' && document.visibilityState === 'hidden') return;
    if (!this.roomCode || !this.reconnectToken) return;

    if (this.transport === 'ws') {
      if (!this.ws || this.ws.readyState === WebSocket.CLOSED || this.ws.readyState === WebSocket.CLOSING) {
        this.clearReconnectTimer();
        this.openWebSocket(true);
      }
    } else if (this.transport === 'http') {
      this.scheduleHttpPoll(20);
    }
  };

  constructor(callbacks: NetClientCallbacks) {
    this.callbacks = callbacks;
    if (typeof window !== 'undefined') {
      const params = new URLSearchParams(window.location.search);
      this.forceHttp = params.get('transport') === 'http';
      document.addEventListener('visibilitychange', this.onVisibilityOrOnline);
      window.addEventListener('online', this.onVisibilityOrOnline);
      window.addEventListener('pageshow', this.onVisibilityOrOnline);
    }
  }

  private getWsUrl(): string {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws`;
  }

  private clearTimers(): void {
    this.clearReconnectTimer();
    if (this.wsConnectTimer !== null) {
      window.clearTimeout(this.wsConnectTimer);
      this.wsConnectTimer = null;
    }
    if (this.wsPingTimer !== null) {
      window.clearInterval(this.wsPingTimer);
      this.wsPingTimer = null;
    }
    if (this.httpPollTimer !== null) {
      window.clearTimeout(this.httpPollTimer);
      this.httpPollTimer = null;
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private startWsAction(initialMessage: ClientMessage): void {
    this.intentionalClose = false;
    this.clearTimers();

    if (this.forceHttp) {
      void this.executeHttpAction(initialMessage);
      return;
    }

    this.transport = 'ws';
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendWsRaw(initialMessage);
      return;
    }

    this.pendingAction = initialMessage;
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return;
    }

    this.openWebSocket(false);
  }

  private openWebSocket(isReconnect: boolean): void {
    this.callbacks.onStatus(isReconnect ? 'reconnecting' : 'connecting', 'ws');

    let ws: WebSocket;
    try {
      ws = new WebSocket(this.getWsUrl());
    } catch {
      this.fallbackToHttpOrFail();
      return;
    }
    this.ws = ws;

    if (this.wsConnectTimer !== null) {
      window.clearTimeout(this.wsConnectTimer);
    }
    this.wsConnectTimer = window.setTimeout(() => {
      if (this.ws === ws && ws.readyState !== WebSocket.OPEN) {
        try {
          ws.close();
        } catch {
          // ignore
        }
        this.ws = null;
        this.fallbackToHttpOrFail();
      }
    }, WS_CONNECT_TIMEOUT_MS);

    ws.onopen = () => {
      if (this.ws !== ws) return;
      if (this.wsConnectTimer !== null) {
        window.clearTimeout(this.wsConnectTimer);
        this.wsConnectTimer = null;
      }
      this.wsFailures = 0;
      this.transport = 'ws';
      this.callbacks.onStatus('connected', 'ws');

      // Keepalive ping every 14s
      if (this.wsPingTimer !== null) window.clearInterval(this.wsPingTimer);
      this.wsPingTimer = window.setInterval(() => {
        if (this.ws === ws && ws.readyState === WebSocket.OPEN) {
          this.sendWsRaw({ type: 'ping', t: Date.now() });
        }
      }, WS_PING_INTERVAL_MS);

      if (this.pendingAction) {
        const msg = this.pendingAction;
        this.pendingAction = null;
        this.sendWsRaw(msg);
      } else if (this.roomCode && this.reconnectToken) {
        this.sendWsRaw({
          type: 'join_room',
          code: this.roomCode,
          reconnectToken: this.reconnectToken,
          name: this.localName,
        });
      }
    };

    ws.onmessage = (event) => {
      if (this.ws !== ws) return;
      let msg: ServerMessage;
      try {
        msg = JSON.parse(String(event.data)) as ServerMessage;
      } catch {
        return;
      }
      if (!msg || typeof msg.type !== 'string') return;

      switch (msg.type) {
        case 'room_joined': {
          this.roomCode = msg.code;
          this.reconnectToken = msg.reconnectToken;
          this.currentPhase = msg.phase;
          this.lastSentInput = null;
          this.callbacks.onRoomJoined({
            code: msg.code,
            role: msg.role,
            levelIndex: msg.levelIndex,
            phase: msg.phase,
            players: msg.players,
            playerNames: msg.playerNames,
            snapshot: msg.snapshot,
            transport: 'ws',
          });
          break;
        }
        case 'presence': {
          this.currentPhase = msg.phase;
          this.callbacks.onPresence({
            code: msg.code,
            phase: msg.phase,
            levelIndex: msg.levelIndex,
            players: msg.players,
            playerNames: msg.playerNames,
          });
          break;
        }
        case 'state': {
          this.currentPhase = msg.phase;
          this.callbacks.onState({
            phase: msg.phase,
            snapshot: msg.snapshot,
            sounds: msg.sounds,
          });
          break;
        }
        case 'error': {
          this.callbacks.onError(msg.message, msg.code);
          break;
        }
      }
    };

    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.wsConnectTimer !== null) {
        window.clearTimeout(this.wsConnectTimer);
        this.wsConnectTimer = null;
      }
      if (this.wsPingTimer !== null) {
        window.clearInterval(this.wsPingTimer);
        this.wsPingTimer = null;
      }
      if (this.intentionalClose) {
        this.callbacks.onStatus('disconnected', this.transport);
        return;
      }

      this.wsFailures += 1;

      // If WS failed before joining or dropped twice on mobile, automatically switch to HTTP fallback!
      if (!this.roomCode || this.wsFailures >= 2) {
        this.fallbackToHttpOrFail();
        return;
      }

      if (this.roomCode && this.reconnectToken) {
        this.callbacks.onStatus('reconnecting', 'ws');
        this.clearReconnectTimer();
        this.reconnectTimer = window.setTimeout(() => {
          if (!this.intentionalClose && this.roomCode) {
            this.openWebSocket(true);
          }
        }, 900);
      } else {
        this.callbacks.onStatus('disconnected', 'ws');
      }
    };

    ws.onerror = () => {
      // Handled cleanly in onclose / wsConnectTimer
    };
  }

  private fallbackToHttpOrFail(): void {
    if (this.intentionalClose) return;

    if (this.pendingAction) {
      const action = this.pendingAction;
      this.pendingAction = null;
      void this.executeHttpAction(action);
      return;
    }

    if (this.roomCode && this.reconnectToken) {
      void this.executeHttpAction({
        type: 'join_room',
        code: this.roomCode,
        reconnectToken: this.reconnectToken,
        name: this.localName,
      });
      return;
    }

    this.callbacks.onStatus('disconnected', this.transport);
    this.callbacks.onError(
      'Gagal terhubung ke server ruang online. Pastikan koneksi internet aktif lalu coba lagi.',
      'CONNECTION_FAILED'
    );
  }

  private async executeHttpAction(msg: ClientMessage): Promise<void> {
    this.transport = 'http';
    this.callbacks.onStatus('connecting', 'http');

    try {
      let url = '';
      let body: Record<string, unknown> = {};
      if (msg.type === 'create_room') {
        url = '/api/online/create';
        body = { name: msg.name };
      } else if (msg.type === 'join_room') {
        url = '/api/online/join';
        body = {
          code: msg.code,
          reconnectToken: msg.reconnectToken,
          name: msg.name,
        };
      } else {
        return;
      }

      const resp = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = (await resp.json().catch(() => null)) as
        | HttpRoomJoinedResponse
        | { ok: false; code?: string; message?: string }
        | null;

      if (!resp.ok || !data || !data.ok) {
        this.callbacks.onStatus('disconnected', 'http');
        this.callbacks.onError(
          (data && 'message' in data && data.message) ||
            'Tidak bisa masuk ke ruang online. Cek koneksi atau kode ruang.',
          (data && 'code' in data && data.code) || 'HTTP_ERROR'
        );
        return;
      }

      this.httpClientToken = data.clientToken;
      this.roomCode = data.code;
      this.reconnectToken = data.reconnectToken;
      this.currentPhase = data.phase;
      this.lastSentInput = null;
      this.httpFailures = 0;

      this.callbacks.onStatus('connected', 'http');
      this.callbacks.onRoomJoined({
        code: data.code,
        role: data.role,
        levelIndex: data.levelIndex,
        phase: data.phase,
        players: data.players,
        playerNames: data.playerNames,
        snapshot: data.snapshot,
        transport: 'http',
      });

      this.scheduleHttpPoll(HTTP_POLL_INTERVAL_PLAYING_MS);
    } catch {
      this.callbacks.onStatus('disconnected', 'http');
      this.callbacks.onError(
        'Koneksi ke server terputus. Pastikan kedua HP terhubung internet dan membuka link yang sama.',
        'NETWORK_ERROR'
      );
    }
  }

  private scheduleHttpPoll(delayMs: number): void {
    if (this.intentionalClose || this.transport !== 'http' || !this.httpClientToken) return;
    if (this.httpPollTimer !== null) {
      window.clearTimeout(this.httpPollTimer);
    }
    this.httpPollTimer = window.setTimeout(() => {
      void this.pollHttpOnce();
    }, delayMs);
  }

  private async pollHttpOnce(): Promise<void> {
    if (this.intentionalClose || this.transport !== 'http' || !this.httpClientToken) return;
    if (this.httpPollInFlight) {
      this.scheduleHttpPoll(HTTP_POLL_INTERVAL_PLAYING_MS);
      return;
    }

    this.httpPollInFlight = true;
    try {
      const resp = await fetch('/api/online/poll', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${this.httpClientToken}`,
        },
        cache: 'no-store',
      });

      if (resp.status === 401 || resp.status === 404) {
        // Reclaim seat seamlessly if we still have roomCode & reconnectToken
        if (this.roomCode && this.reconnectToken) {
          this.httpPollInFlight = false;
          void this.executeHttpAction({
            type: 'join_room',
            code: this.roomCode,
            reconnectToken: this.reconnectToken,
            name: this.localName,
          });
          return;
        }
      }

      if (!resp.ok) {
        throw new Error(`HTTP ${resp.status}`);
      }

      const data = (await resp.json()) as HttpPollResponse;
      if (data && data.ok) {
        this.httpFailures = 0;
        this.currentPhase = data.phase;
        this.callbacks.onPresence({
          code: data.code,
          phase: data.phase,
          levelIndex: data.levelIndex,
          players: data.players,
          playerNames: data.playerNames,
        });
        this.callbacks.onState({
          phase: data.phase,
          snapshot: data.snapshot,
          sounds: data.sounds,
        });
      }
    } catch {
      this.httpFailures += 1;
      if (this.httpFailures >= 3) {
        this.callbacks.onStatus('reconnecting', 'http');
      }
    } finally {
      this.httpPollInFlight = false;
      if (!this.intentionalClose && this.transport === 'http' && this.httpClientToken) {
        const nextDelay =
          this.currentPhase === 'playing'
            ? HTTP_POLL_INTERVAL_PLAYING_MS
            : HTTP_POLL_INTERVAL_LOBBY_MS;
        this.scheduleHttpPoll(this.httpFailures > 0 ? 700 : nextDelay);
      }
    }
  }

  private sendWsRaw(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  createRoom(name?: string): void {
    this.roomCode = null;
    this.reconnectToken = null;
    this.httpClientToken = null;
    this.localName = name;
    this.wsFailures = 0;
    this.startWsAction({ type: 'create_room', name });
  }

  joinRoom(code: string, name?: string): void {
    this.roomCode = null;
    this.reconnectToken = null;
    this.httpClientToken = null;
    this.localName = name;
    this.wsFailures = 0;
    this.startWsAction({ type: 'join_room', code, name });
  }

  setName(name: string): void {
    this.localName = name;
    if (this.transport === 'ws') {
      this.sendWsRaw({ type: 'set_name', name });
    } else if (this.httpClientToken) {
      void fetch('/api/online/name', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.httpClientToken}`,
        },
        body: JSON.stringify({ name }),
      }).catch(() => {});
    }
  }

  sendInput(input: NetInputState, now = performance.now()): void {
    const prev = this.lastSentInput;
    const changed =
      !prev ||
      prev.left !== input.left ||
      prev.right !== input.right ||
      prev.jump !== input.jump ||
      prev.action !== input.action;

    if (this.transport === 'ws') {
      if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
      if (!changed && now - this.lastInputSentAt < 180) return;
      this.lastSentInput = { ...input };
      this.lastInputSentAt = now;
      this.sendWsRaw({
        type: 'input',
        left: input.left,
        right: input.right,
        jump: input.jump,
        action: input.action,
      });
    } else if (this.httpClientToken) {
      if (!changed && now - this.lastInputSentAt < 240) return;
      this.lastSentInput = { ...input };
      this.lastInputSentAt = now;
      void fetch('/api/online/input', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.httpClientToken}`,
        },
        body: JSON.stringify(input),
      }).catch(() => {});
    }
  }

  sendControl(action: RoomControlAction): void {
    if (this.transport === 'ws') {
      this.sendWsRaw({ type: 'control', action });
    } else if (this.httpClientToken) {
      void fetch('/api/online/control', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${this.httpClientToken}`,
        },
        body: JSON.stringify({ action }),
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: HttpPollResponse | null) => {
          if (data && data.ok) {
            this.currentPhase = data.phase;
            this.callbacks.onPresence({
              code: data.code,
              phase: data.phase,
              levelIndex: data.levelIndex,
              players: data.players,
              playerNames: data.playerNames,
            });
            this.callbacks.onState({
              phase: data.phase,
              snapshot: data.snapshot,
              sounds: data.sounds,
            });
          }
        })
        .catch(() => {});
    }
  }

  disconnect(): void {
    this.intentionalClose = true;
    this.clearTimers();

    if (this.transport === 'http' && this.httpClientToken) {
      const token = this.httpClientToken;
      void fetch('/api/online/leave', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      }).catch(() => {});
    }

    this.roomCode = null;
    this.reconnectToken = null;
    this.httpClientToken = null;
    this.pendingAction = null;
    this.lastSentInput = null;
    if (this.ws) {
      const sock = this.ws;
      this.ws = null;
      sock.close();
    }
    this.callbacks.onStatus('disconnected', this.transport);
  }

  destroy(): void {
    this.disconnect();
    if (typeof window !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityOrOnline);
      window.removeEventListener('online', this.onVisibilityOrOnline);
      window.removeEventListener('pageshow', this.onVisibilityOrOnline);
    }
  }
}
