import type {
  ClientMessage,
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

export interface OnlineSessionInfo {
  code: string;
  role: PlayerId;
  levelIndex: number;
  players: PresenceState;
  playerNames: PlayerNames;
  phase: GamePhase;
  status: NetConnectionStatus;
}

export interface NetClientCallbacks {
  onStatus: (status: NetConnectionStatus) => void;
  onRoomJoined: (info: {
    code: string;
    role: PlayerId;
    levelIndex: number;
    phase: GamePhase;
    players: PresenceState;
    playerNames: PlayerNames;
    snapshot: WorldSnapshot;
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

export class OnlineGameClient {
  private ws: WebSocket | null = null;
  private callbacks: NetClientCallbacks;
  private roomCode: string | null = null;
  private reconnectToken: string | null = null;
  private localName: string | undefined = undefined;
  private pendingAction: ClientMessage | null = null;
  private reconnectTimer: number | null = null;
  private intentionalClose = false;
  private lastSentInput: NetInputState | null = null;
  private lastInputSentAt = 0;

  constructor(callbacks: NetClientCallbacks) {
    this.callbacks = callbacks;
  }

  private getWsUrl(): string {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${protocol}//${window.location.host}/ws`;
  }

  private ensureConnected(initialMessage: ClientMessage): void {
    this.intentionalClose = false;
    this.clearReconnectTimer();

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.sendRaw(initialMessage);
      return;
    }

    this.pendingAction = initialMessage;
    if (this.ws && this.ws.readyState === WebSocket.CONNECTING) {
      return;
    }

    this.openSocket(false);
  }

  private openSocket(isReconnect: boolean): void {
    this.callbacks.onStatus(isReconnect ? 'reconnecting' : 'connecting');
    const ws = new WebSocket(this.getWsUrl());
    this.ws = ws;

    ws.onopen = () => {
      if (this.ws !== ws) return;
      this.callbacks.onStatus('connected');
      if (this.pendingAction) {
        const msg = this.pendingAction;
        this.pendingAction = null;
        this.sendRaw(msg);
      } else if (this.roomCode && this.reconnectToken) {
        this.sendRaw({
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
          this.lastSentInput = null;
          this.callbacks.onRoomJoined({
            code: msg.code,
            role: msg.role,
            levelIndex: msg.levelIndex,
            phase: msg.phase,
            players: msg.players,
            playerNames: msg.playerNames,
            snapshot: msg.snapshot,
          });
          break;
        }
        case 'presence': {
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
      if (this.intentionalClose) {
        this.callbacks.onStatus('disconnected');
        return;
      }
      if (this.roomCode && this.reconnectToken) {
        this.callbacks.onStatus('reconnecting');
        this.clearReconnectTimer();
        this.reconnectTimer = window.setTimeout(() => {
          if (!this.intentionalClose && this.roomCode) {
            this.openSocket(true);
          }
        }, 1200);
      } else {
        this.callbacks.onStatus('disconnected');
      }
    };

    ws.onerror = () => {
      // onclose handles retry or disconnected notification
    };
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      window.clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  private sendRaw(msg: ClientMessage): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  createRoom(levelIndex = 0, name?: string): void {
    this.roomCode = null;
    this.reconnectToken = null;
    this.localName = name;
    this.ensureConnected({ type: 'create_room', levelIndex, name });
  }

  joinRoom(code: string, name?: string): void {
    this.roomCode = null;
    this.reconnectToken = null;
    this.localName = name;
    this.ensureConnected({ type: 'join_room', code, name });
  }

  setName(name: string): void {
    this.localName = name;
    this.sendRaw({ type: 'set_name', name });
  }

  selectLevel(levelIndex: number): void {
    this.sendRaw({ type: 'select_level', levelIndex });
  }

  sendInput(input: NetInputState, now = performance.now()): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const prev = this.lastSentInput;
    const changed =
      !prev ||
      prev.left !== input.left ||
      prev.right !== input.right ||
      prev.jump !== input.jump ||
      prev.action !== input.action;
    if (!changed && now - this.lastInputSentAt < 180) return;

    this.lastSentInput = { ...input };
    this.lastInputSentAt = now;
    this.sendRaw({
      type: 'input',
      left: input.left,
      right: input.right,
      jump: input.jump,
      action: input.action,
    });
  }

  sendControl(action: RoomControlAction): void {
    this.sendRaw({ type: 'control', action });
  }

  disconnect(): void {
    this.intentionalClose = true;
    this.clearReconnectTimer();
    this.roomCode = null;
    this.reconnectToken = null;
    this.pendingAction = null;
    this.lastSentInput = null;
    if (this.ws) {
      const sock = this.ws;
      this.ws = null;
      sock.close();
    }
    this.callbacks.onStatus('disconnected');
  }
}
