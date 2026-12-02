import crypto from 'node:crypto';
import { LEVELS } from './levels.ts';
import {
  createEmptyNetInput,
  DEFAULT_PLAYER_NAMES,
  isValidRoomCode,
  normalizeRoomCode,
  ROOM_CODE_ALPHABET,
  ROOM_CODE_LENGTH,
  sanitizePlayerName,
  serializeWorldSnapshot,
  type NetInputState,
  type PresenceState,
  type RoomControlAction,
  type WorldSnapshot,
} from './netProtocol.ts';
import { createEmptyInput, createWorld, stepWorld } from './physics.ts';
import type { CoOpInput, GamePhase, PlayerId, PlayerNames, SoundEvent, WorldState } from './types.ts';

export const MAX_ROOMS = 200;
export const EMPTY_ROOM_GRACE_MS = 10 * 60 * 1000; // 10 min grace while sharing invite on WhatsApp
export const ROOM_IDLE_TTL_MS = 30 * 60 * 1000;

export interface RoomSeat {
  clientId: string | null;
  reconnectToken: string;
  connected: boolean;
  displayName: string;
  heldInput: NetInputState;
  prevInput: NetInputState;
  pendingJumpPulse: boolean;
  pendingActionPulse: boolean;
  lastActiveAt: number;
}

export interface OnlineRoom {
  code: string;
  phase: GamePhase;
  world: WorldState;
  seats: Record<PlayerId, RoomSeat | null>;
  createdAt: number;
  lastActiveAt: number;
  tickCounter: number;
}

export interface JoinRoomResult {
  ok: true;
  room: OnlineRoom;
  role: PlayerId;
  reconnectToken: string;
  snapshot: WorldSnapshot;
  players: PresenceState;
  playerNames: PlayerNames;
}

export interface WaitingRoomSummary {
  code: string;
  hostName: string;
  createdAt: number;
  levelNumber: number;
}

export interface RoomErrorResult {
  ok: false;
  errorCode: 'ROOM_FULL' | 'ROOM_NOT_FOUND' | 'INVALID_CODE' | 'SERVER_CAPACITY';
  message: string;
}

function generateRoomCode(existing: Map<string, OnlineRoom>): string {
  for (let attempt = 0; attempt < 40; attempt++) {
    const bytes = crypto.randomBytes(ROOM_CODE_LENGTH);
    let code = '';
    for (let i = 0; i < ROOM_CODE_LENGTH; i++) {
      code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
    }
    if (!existing.has(code)) return code;
  }
  return `R${crypto.randomBytes(3).toString('hex').toUpperCase().slice(0, 4)}`;
}

function createSeat(clientId: string, role: PlayerId, rawName: string | undefined, now: number): RoomSeat {
  return {
    clientId,
    reconnectToken: crypto.randomBytes(16).toString('hex'),
    connected: true,
    displayName: sanitizePlayerName(rawName, DEFAULT_PLAYER_NAMES[role]),
    heldInput: createEmptyNetInput(),
    prevInput: createEmptyNetInput(),
    pendingJumpPulse: false,
    pendingActionPulse: false,
    lastActiveAt: now,
  };
}

export function getRoomPresence(room: OnlineRoom): PresenceState {
  return {
    cody: Boolean(room.seats.cody?.connected),
    may: Boolean(room.seats.may?.connected),
  };
}

export function getRoomPlayerNames(room: OnlineRoom): PlayerNames {
  return {
    cody: room.seats.cody?.displayName ?? DEFAULT_PLAYER_NAMES.cody,
    may: room.seats.may?.displayName ?? DEFAULT_PLAYER_NAMES.may,
  };
}

export class RoomManager {
  private readonly rooms = new Map<string, OnlineRoom>();
  private readonly clientRoom = new Map<string, { code: string; role: PlayerId }>();

  getRoomCount(): number {
    return this.rooms.size;
  }

  getRoom(code: string): OnlineRoom | undefined {
    return this.rooms.get(normalizeRoomCode(code));
  }

  getRoomForClient(clientId: string): OnlineRoom | undefined {
    const assignment = this.clientRoom.get(clientId);
    if (!assignment) return undefined;
    return this.rooms.get(assignment.code);
  }

  getAllRooms(): IterableIterator<OnlineRoom> {
    return this.rooms.values();
  }

  getClientAssignment(clientId: string): { code: string; role: PlayerId } | undefined {
    return this.clientRoom.get(clientId);
  }

  /**
   * Lists open rooms currently waiting for Player 2 (HP 2), exposing ONLY
   * non-sensitive lobby metadata (no tokens or internal client IDs).
   */
  listWaitingRooms(limit = 6): WaitingRoomSummary[] {
    const safeLimit = Math.max(1, Math.min(20, Math.floor(limit)));
    const waiting: WaitingRoomSummary[] = [];
    for (const room of this.rooms.values()) {
      const codyOnline = Boolean(room.seats.cody?.connected);
      const mayOnline = Boolean(room.seats.may?.connected);
      if (codyOnline && !mayOnline) {
        waiting.push({
          code: room.code,
          hostName: room.seats.cody?.displayName ?? DEFAULT_PLAYER_NAMES.cody,
          createdAt: room.createdAt,
          levelNumber: room.world.levelIndex + 1,
        });
      }
    }
    waiting.sort((a, b) => b.createdAt - a.createdAt);
    return waiting.slice(0, safeLimit);
  }

  /**
   * Creates a new sequential co-op room starting strictly at Level 1 (index 0).
   */
  createRoom(
    clientId: string,
    now = Date.now(),
    rawName?: string
  ): JoinRoomResult | RoomErrorResult {
    this.detachClient(clientId, now);
    this.pruneStaleRooms(now);

    if (this.rooms.size >= MAX_ROOMS) {
      return {
        ok: false,
        errorCode: 'SERVER_CAPACITY',
        message: 'Server ruang sedang penuh. Coba beberapa saat lagi.',
      };
    }

    const code = generateRoomCode(this.rooms);
    const codySeat = createSeat(clientId, 'cody', rawName, now);
    const playerNames: PlayerNames = {
      cody: codySeat.displayName,
      may: DEFAULT_PLAYER_NAMES.may,
    };

    const room: OnlineRoom = {
      code,
      phase: 'title',
      world: createWorld(0, undefined, playerNames),
      seats: {
        cody: codySeat,
        may: null,
      },
      createdAt: now,
      lastActiveAt: now,
      tickCounter: 0,
    };

    this.rooms.set(code, room);
    this.clientRoom.set(clientId, { code, role: 'cody' });

    return {
      ok: true,
      room,
      role: 'cody',
      reconnectToken: codySeat.reconnectToken,
      snapshot: serializeWorldSnapshot(room.world),
      players: getRoomPresence(room),
      playerNames: getRoomPlayerNames(room),
    };
  }

  joinRoom(
    clientId: string,
    rawCode: string,
    reconnectToken?: string,
    now = Date.now(),
    rawName?: string
  ): JoinRoomResult | RoomErrorResult {
    const code = normalizeRoomCode(rawCode);
    if (!isValidRoomCode(code)) {
      return {
        ok: false,
        errorCode: 'INVALID_CODE',
        message: 'Kode ruang tidak valid. Masukkan 5 huruf/angka dari temanmu.',
      };
    }

    const room = this.rooms.get(code);
    if (!room) {
      return {
        ok: false,
        errorCode: 'ROOM_NOT_FOUND',
        message: `Ruang "${code}" tidak ditemukan. Pastikan kedua HP membuka link aplikasi yang sama dan cek kembali kodenya.`,
      };
    }

    this.detachClient(clientId, now);
    room.lastActiveAt = now;

    // 1. Reclaim previous seat via matching reconnectToken
    if (reconnectToken) {
      for (const role of ['cody', 'may'] as const) {
        const seat = room.seats[role];
        if (seat && seat.reconnectToken === reconnectToken) {
          if (seat.clientId && seat.clientId !== clientId) {
            this.clientRoom.delete(seat.clientId);
          }
          seat.clientId = clientId;
          seat.connected = true;
          if (rawName !== undefined) {
            seat.displayName = sanitizePlayerName(rawName, DEFAULT_PLAYER_NAMES[role]);
            room.world.playerNames[role] = seat.displayName;
          }
          seat.lastActiveAt = now;
          this.clientRoom.set(clientId, { code, role });
          return {
            ok: true,
            room,
            role,
            reconnectToken: seat.reconnectToken,
            snapshot: serializeWorldSnapshot(room.world),
            players: getRoomPresence(room),
            playerNames: getRoomPlayerNames(room),
          };
        }
      }
    }

    // 2. Assign open May seat first (standard friend join)
    if (!room.seats.may || !room.seats.may.connected) {
      const seat = createSeat(clientId, 'may', rawName, now);
      room.seats.may = seat;
      room.world.playerNames.may = seat.displayName;
      this.clientRoom.set(clientId, { code, role: 'may' });
      return {
        ok: true,
        room,
        role: 'may',
        reconnectToken: seat.reconnectToken,
        snapshot: serializeWorldSnapshot(room.world),
        players: getRoomPresence(room),
        playerNames: getRoomPlayerNames(room),
      };
    }

    // 3. Fallback: if Cody seat was temporarily disconnected (e.g. host reloaded after WhatsApp), let joiner take Cody
    if (!room.seats.cody || !room.seats.cody.connected) {
      const seat = createSeat(clientId, 'cody', rawName, now);
      room.seats.cody = seat;
      room.world.playerNames.cody = seat.displayName;
      this.clientRoom.set(clientId, { code, role: 'cody' });
      return {
        ok: true,
        room,
        role: 'cody',
        reconnectToken: seat.reconnectToken,
        snapshot: serializeWorldSnapshot(room.world),
        players: getRoomPresence(room),
        playerNames: getRoomPlayerNames(room),
      };
    }

    return {
      ok: false,
      errorCode: 'ROOM_FULL',
      message: `Ruang "${code}" sudah penuh (kedua pemain sudah terisi).`,
    };
  }

  setClientName(clientId: string, rawName: string, now = Date.now()): OnlineRoom | null {
    const assignment = this.clientRoom.get(clientId);
    if (!assignment) return null;
    const room = this.rooms.get(assignment.code);
    if (!room) return null;
    const seat = room.seats[assignment.role];
    if (!seat || seat.clientId !== clientId) return null;

    const safeName = sanitizePlayerName(rawName, DEFAULT_PLAYER_NAMES[assignment.role]);
    seat.displayName = safeName;
    room.world.playerNames[assignment.role] = safeName;
    seat.lastActiveAt = now;
    room.lastActiveAt = now;
    return room;
  }

  setClientInput(clientId: string, next: NetInputState, now = Date.now()): boolean {
    const assignment = this.clientRoom.get(clientId);
    if (!assignment) return false;
    const room = this.rooms.get(assignment.code);
    if (!room) return false;
    const seat = room.seats[assignment.role];
    if (!seat || seat.clientId !== clientId) return false;

    if (next.jump && !seat.heldInput.jump) {
      seat.pendingJumpPulse = true;
    }
    if (next.action && !seat.heldInput.action) {
      seat.pendingActionPulse = true;
    }

    seat.heldInput = {
      left: next.left,
      right: next.right,
      jump: next.jump,
      action: next.action,
    };
    seat.lastActiveAt = now;
    room.lastActiveAt = now;
    return true;
  }

  handleControl(
    clientId: string,
    action: RoomControlAction,
    now = Date.now()
  ): OnlineRoom | null {
    const assignment = this.clientRoom.get(clientId);
    if (!assignment) return null;
    const room = this.rooms.get(assignment.code);
    if (!room) return null;

    room.lastActiveAt = now;
    this.clearRoomInputs(room);
    const names = getRoomPlayerNames(room);

    switch (action) {
      case 'start': {
        if (room.phase === 'title') {
          room.world = createWorld(room.world.levelIndex, undefined, names);
          room.phase = 'playing';
        }
        break;
      }
      case 'pause': {
        if (room.phase === 'playing') {
          room.phase = 'paused';
        }
        break;
      }
      case 'resume': {
        if (room.phase === 'paused') {
          room.phase = 'playing';
        }
        break;
      }
      case 'restart': {
        const prev = room.world;
        room.world = createWorld(
          prev.levelIndex,
          {
            elapsedTime: prev.stats.elapsedTime,
            respawns: prev.stats.respawns,
            nailsFired: prev.stats.nailsFired,
            cratesSmashed: prev.stats.cratesSmashed,
            swingsPerformed: prev.stats.swingsPerformed,
          },
          names
        );
        room.phase = 'playing';
        break;
      }
      case 'next_level': {
        if (room.phase === 'levelclear') {
          const nextIdx = Math.min(LEVELS.length - 1, room.world.levelIndex + 1);
          room.world = createWorld(nextIdx, room.world.stats, names);
          room.phase = 'playing';
        }
        break;
      }
      case 'play_again': {
        room.world = createWorld(0, undefined, names);
        room.phase = 'playing';
        break;
      }
    }

    return room;
  }

  detachClient(clientId: string, now = Date.now()): OnlineRoom | null {
    const assignment = this.clientRoom.get(clientId);
    if (!assignment) return null;
    this.clientRoom.delete(clientId);

    const room = this.rooms.get(assignment.code);
    if (!room) return null;

    const seat = room.seats[assignment.role];
    if (seat && seat.clientId === clientId) {
      seat.connected = false;
      seat.clientId = null;
      seat.heldInput = createEmptyNetInput();
      seat.pendingJumpPulse = false;
      seat.pendingActionPulse = false;
      seat.lastActiveAt = now;
    }
    room.lastActiveAt = now;
    return room;
  }

  tickRoom(room: OnlineRoom, dt: number): { sounds: SoundEvent[]; phaseChanged: boolean } {
    if (room.phase !== 'playing') {
      return { sounds: [], phaseChanged: false };
    }

    const input: CoOpInput = createEmptyInput();
    for (const role of ['cody', 'may'] as const) {
      const seat = room.seats[role];
      if (!seat || !seat.connected) continue;
      const cur = seat.heldInput;
      const prev = seat.prevInput;

      const jumpJustPressed = (cur.jump && !prev.jump) || seat.pendingJumpPulse;
      const actionJustPressed = (cur.action && !prev.action) || seat.pendingActionPulse;

      input[role] = {
        left: cur.left,
        right: cur.right,
        jumpHeld: cur.jump || seat.pendingJumpPulse,
        jumpJustPressed,
        jumpJustReleased: !cur.jump && prev.jump,
        actionHeld: cur.action || seat.pendingActionPulse,
        actionJustPressed,
        actionJustReleased: !cur.action && prev.action,
      };

      seat.prevInput = { ...cur };
      seat.pendingJumpPulse = false;
      seat.pendingActionPulse = false;
    }

    stepWorld(room.world, input, dt);
    room.tickCounter += 1;

    const sounds = room.world.soundEvents.splice(0, room.world.soundEvents.length);
    let phaseChanged = false;
    if (room.world.levelCompleted) {
      room.phase = room.world.levelIndex >= LEVELS.length - 1 ? 'victory' : 'levelclear';
      phaseChanged = true;
    }

    return { sounds, phaseChanged };
  }

  pruneStaleRooms(now = Date.now()): number {
    let removed = 0;
    for (const [code, room] of this.rooms.entries()) {
      const anyConnected = Boolean(room.seats.cody?.connected || room.seats.may?.connected);
      const idleMs = now - room.lastActiveAt;
      if ((!anyConnected && idleMs > EMPTY_ROOM_GRACE_MS) || idleMs > ROOM_IDLE_TTL_MS) {
        if (room.seats.cody?.clientId) this.clientRoom.delete(room.seats.cody.clientId);
        if (room.seats.may?.clientId) this.clientRoom.delete(room.seats.may.clientId);
        this.rooms.delete(code);
        removed += 1;
      }
    }
    return removed;
  }

  private clearRoomInputs(room: OnlineRoom): void {
    for (const role of ['cody', 'may'] as const) {
      const seat = room.seats[role];
      if (!seat) continue;
      seat.heldInput = createEmptyNetInput();
      seat.prevInput = createEmptyNetInput();
      seat.pendingJumpPulse = false;
      seat.pendingActionPulse = false;
    }
  }
}
