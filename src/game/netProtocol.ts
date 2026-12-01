import { TOTAL_LEVELS } from './levels.ts';
import { createWorld } from './physics.ts';
import type {
  BridgeState,
  ButtonState,
  CheckpointState,
  CrackedBlock,
  GamePhase,
  Nail,
  PlayerId,
  PlayerNames,
  PlayerState,
  RunStats,
  SoundEvent,
  WorldState,
} from './types.ts';

export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LENGTH = 5;
export const MAX_PLAYER_NAME_LENGTH = 16;

export const DEFAULT_PLAYER_NAMES: Readonly<PlayerNames> = {
  cody: 'Cody',
  may: 'May',
};

export interface NetInputState {
  left: boolean;
  right: boolean;
  jump: boolean;
  action: boolean;
}

export type RoomControlAction =
  | 'start'
  | 'restart'
  | 'next_level'
  | 'pause'
  | 'resume'
  | 'play_again';

export const VALID_CONTROL_ACTIONS: ReadonlySet<string> = new Set<RoomControlAction>([
  'start',
  'restart',
  'next_level',
  'pause',
  'resume',
  'play_again',
]);

export interface PresenceState {
  cody: boolean;
  may: boolean;
}

export interface CrackedBlockSnapshot {
  id: string;
  broken: boolean;
  breakTimer: number;
  hitFlash: number;
}

export interface ButtonSnapshot {
  id: string;
  pressed: boolean;
  latched: boolean;
  pressAnim: number;
}

export interface BridgeSnapshot {
  id: string;
  openAmount: number;
  active: boolean;
}

export interface CheckpointSnapshot {
  id: string;
  activated: boolean;
  glow: number;
}

export interface WorldSnapshot {
  levelIndex: number;
  playerNames: PlayerNames;
  cody: PlayerState;
  may: PlayerState;
  nails: Nail[];
  nextNailId: number;
  crackedBlocks: CrackedBlockSnapshot[];
  buttons: ButtonSnapshot[];
  bridges: BridgeSnapshot[];
  checkpoints: CheckpointSnapshot[];
  spawnCody: { x: number; y: number };
  spawnMay: { x: number; y: number };
  hitstop: number;
  shakeTrauma: number;
  shakeOffsetX: number;
  shakeOffsetY: number;
  respawnTimer: number;
  exitHoldTimer: number;
  levelCompleted: boolean;
  mayTargetNailId: number | null;
  stats: RunStats;
}

export type ClientMessage =
  | { type: 'create_room'; levelIndex?: number; name?: string }
  | { type: 'join_room'; code: string; reconnectToken?: string; name?: string }
  | { type: 'set_name'; name: string }
  | { type: 'select_level'; levelIndex: number }
  | { type: 'input'; left: boolean; right: boolean; jump: boolean; action: boolean }
  | { type: 'control'; action: RoomControlAction }
  | { type: 'ping'; t: number };

export type ServerMessage =
  | {
      type: 'room_joined';
      code: string;
      role: PlayerId;
      reconnectToken: string;
      phase: GamePhase;
      levelIndex: number;
      players: PresenceState;
      playerNames: PlayerNames;
      snapshot: WorldSnapshot;
    }
  | {
      type: 'presence';
      code: string;
      phase: GamePhase;
      levelIndex: number;
      players: PresenceState;
      playerNames: PlayerNames;
    }
  | {
      type: 'state';
      phase: GamePhase;
      snapshot: WorldSnapshot;
      sounds: SoundEvent[];
    }
  | {
      type: 'error';
      code: string;
      message: string;
    }
  | {
      type: 'pong';
      t: number;
    };

export function normalizeRoomCode(raw: string): string {
  return raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .slice(0, 8);
}

export function isValidRoomCode(code: string): boolean {
  return /^[A-Z2-9]{4,8}$/.test(code);
}

/**
 * Sanitizes untrusted player display names: removes ASCII/Unicode control
 * characters, collapses whitespace, limits to 16 chars, and falls back safely.
 */
export function sanitizePlayerName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_PLAYER_NAME_LENGTH);
  return cleaned.length > 0 ? cleaned : fallback;
}

export function clampLevelIndex(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isFinite(raw)) return 0;
  return Math.max(0, Math.min(TOTAL_LEVELS - 1, Math.floor(raw)));
}

export function createEmptyNetInput(): NetInputState {
  return { left: false, right: false, jump: false, action: false };
}

export function parseClientMessage(raw: unknown): ClientMessage | null {
  if (!raw || typeof raw !== 'object') return null;
  const msg = raw as Record<string, unknown>;
  const type = msg.type;
  if (typeof type !== 'string') return null;

  switch (type) {
    case 'create_room': {
      const levelIndex =
        typeof msg.levelIndex === 'number' &&
        Number.isInteger(msg.levelIndex) &&
        msg.levelIndex >= 0 &&
        msg.levelIndex < TOTAL_LEVELS
          ? msg.levelIndex
          : undefined;
      const name = typeof msg.name === 'string' ? msg.name.slice(0, 32) : undefined;
      return { type: 'create_room', levelIndex, name };
    }
    case 'join_room': {
      if (typeof msg.code !== 'string') return null;
      const code = normalizeRoomCode(msg.code);
      if (!isValidRoomCode(code)) return null;
      const reconnectToken =
        typeof msg.reconnectToken === 'string' &&
        /^[a-f0-9]{16,64}$/i.test(msg.reconnectToken)
          ? msg.reconnectToken
          : undefined;
      const name = typeof msg.name === 'string' ? msg.name.slice(0, 32) : undefined;
      return { type: 'join_room', code, reconnectToken, name };
    }
    case 'set_name': {
      if (typeof msg.name !== 'string') return null;
      return { type: 'set_name', name: msg.name.slice(0, 32) };
    }
    case 'select_level': {
      if (
        typeof msg.levelIndex !== 'number' ||
        !Number.isInteger(msg.levelIndex) ||
        msg.levelIndex < 0 ||
        msg.levelIndex >= TOTAL_LEVELS
      ) {
        return null;
      }
      return { type: 'select_level', levelIndex: msg.levelIndex };
    }
    case 'input': {
      return {
        type: 'input',
        left: Boolean(msg.left),
        right: Boolean(msg.right),
        jump: Boolean(msg.jump),
        action: Boolean(msg.action),
      };
    }
    case 'control': {
      if (typeof msg.action !== 'string' || !VALID_CONTROL_ACTIONS.has(msg.action)) {
        return null;
      }
      return { type: 'control', action: msg.action as RoomControlAction };
    }
    case 'ping': {
      const t = typeof msg.t === 'number' && Number.isFinite(msg.t) ? msg.t : 0;
      return { type: 'ping', t };
    }
    default:
      return null;
  }
}

export function serializeWorldSnapshot(world: WorldState): WorldSnapshot {
  return {
    levelIndex: world.levelIndex,
    playerNames: { ...world.playerNames },
    cody: { ...world.cody },
    may: { ...world.may },
    nails: world.nails.map((n) => ({
      ...n,
      platformRect: { ...n.platformRect },
    })),
    nextNailId: world.nextNailId,
    crackedBlocks: world.crackedBlocks.map((b: CrackedBlock) => ({
      id: b.id,
      broken: b.broken,
      breakTimer: b.breakTimer,
      hitFlash: b.hitFlash,
    })),
    buttons: world.buttons.map((btn: ButtonState) => ({
      id: btn.id,
      pressed: btn.pressed,
      latched: btn.latched,
      pressAnim: btn.pressAnim,
    })),
    bridges: world.bridges.map((br: BridgeState) => ({
      id: br.id,
      openAmount: br.openAmount,
      active: br.active,
    })),
    checkpoints: world.checkpoints.map((cp: CheckpointState) => ({
      id: cp.id,
      activated: cp.activated,
      glow: cp.glow,
    })),
    spawnCody: { ...world.spawnCody },
    spawnMay: { ...world.spawnMay },
    hitstop: world.hitstop,
    shakeTrauma: world.shakeTrauma,
    shakeOffsetX: world.shakeOffsetX,
    shakeOffsetY: world.shakeOffsetY,
    respawnTimer: world.respawnTimer,
    exitHoldTimer: world.exitHoldTimer,
    levelCompleted: world.levelCompleted,
    mayTargetNailId: world.mayTargetNailId,
    stats: { ...world.stats },
  };
}

function emitLocalBurst(
  world: WorldState,
  x: number,
  y: number,
  count: number,
  color: string,
  shape: 'square' | 'circle' | 'spark' | 'splinter' | 'dust',
  speed = 180
): void {
  const pool = world.particles;
  for (let i = 0; i < count; i++) {
    const p = pool[world.particleCursor];
    world.particleCursor = (world.particleCursor + 1) % pool.length;
    const angle = (Math.PI * 2 * i) / count + ((i * 37) % 10) * 0.06;
    const mag = speed * (0.45 + ((i * 29) % 10) * 0.08);
    p.active = true;
    p.x = x;
    p.y = y;
    p.vx = Math.cos(angle) * mag;
    p.vy = Math.sin(angle) * mag - 50;
    p.size = shape === 'splinter' ? 8 : shape === 'spark' ? 4 : 5;
    p.color = color;
    p.alpha = 1;
    p.life = 0.48;
    p.maxLife = 0.48;
    p.gravity = shape === 'spark' ? 420 : 720;
    p.rotation = angle;
    p.vRot = ((i % 2 === 0 ? 1 : -1) * 7);
    p.shape = shape;
  }
}

export function applyWorldSnapshot(
  current: WorldState,
  snapshot: WorldSnapshot
): WorldState {
  const world =
    current.levelIndex !== snapshot.levelIndex
      ? createWorld(snapshot.levelIndex, snapshot.stats, snapshot.playerNames)
      : current;

  world.playerNames = {
    cody: sanitizePlayerName(snapshot.playerNames?.cody, DEFAULT_PLAYER_NAMES.cody),
    may: sanitizePlayerName(snapshot.playerNames?.may, DEFAULT_PLAYER_NAMES.may),
  };

  const prevRespawn = world.respawnTimer;
  const prevStuckIds = new Set(
    world.nails.filter((n) => n.state === 'stuck').map((n) => n.id)
  );

  const prevCodyDust = world.cody.dustStepAccum;
  const prevMayDust = world.may.dustStepAccum;
  world.cody = { ...snapshot.cody, dustStepAccum: prevCodyDust };
  world.may = { ...snapshot.may, dustStepAccum: prevMayDust };

  world.nails = snapshot.nails.map((n) => ({
    ...n,
    platformRect: { ...n.platformRect },
  }));
  world.nextNailId = snapshot.nextNailId;
  for (let i = 0; i < world.nails.length; i++) {
    const n = world.nails[i];
    if (n.state === 'stuck' && !prevStuckIds.has(n.id)) {
      emitLocalBurst(world, n.anchorX, n.anchorY, 9, '#fef08a', 'spark', 155);
    }
  }

  for (let i = 0; i < snapshot.crackedBlocks.length; i++) {
    const sb = snapshot.crackedBlocks[i];
    const tb = world.crackedBlocks[i];
    if (tb && tb.id === sb.id) {
      if (!tb.broken && sb.broken) {
        emitLocalBurst(world, tb.x + tb.w * 0.5, tb.y + tb.h * 0.5, 16, '#c4834b', 'splinter', 230);
      }
      tb.broken = sb.broken;
      tb.breakTimer = sb.breakTimer;
      tb.hitFlash = sb.hitFlash;
    }
  }

  for (let i = 0; i < snapshot.buttons.length; i++) {
    const sbtn = snapshot.buttons[i];
    const tbtn = world.buttons[i];
    if (tbtn && tbtn.id === sbtn.id) {
      tbtn.pressed = sbtn.pressed;
      tbtn.latched = sbtn.latched;
      tbtn.pressAnim = sbtn.pressAnim;
    }
  }

  for (let i = 0; i < snapshot.bridges.length; i++) {
    const sbr = snapshot.bridges[i];
    const tbr = world.bridges[i];
    if (tbr && tbr.id === sbr.id) {
      tbr.openAmount = sbr.openAmount;
      tbr.active = sbr.active;
    }
  }

  for (let i = 0; i < snapshot.checkpoints.length; i++) {
    const scp = snapshot.checkpoints[i];
    const tcp = world.checkpoints[i];
    if (tcp && tcp.id === scp.id) {
      if (!tcp.activated && scp.activated) {
        emitLocalBurst(world, tcp.x, tcp.y - 36, 12, '#6ee7b7', 'spark', 165);
      }
      tcp.activated = scp.activated;
      tcp.glow = scp.glow;
    }
  }

  if (prevRespawn <= 0 && snapshot.respawnTimer > 0) {
    emitLocalBurst(world, world.cody.x + world.cody.w * 0.5, world.cody.y + world.cody.h * 0.5, 12, '#60a5fa', 'circle', 190);
    emitLocalBurst(world, world.may.x + world.may.w * 0.5, world.may.y + world.may.h * 0.5, 12, '#f87171', 'circle', 190);
  }

  world.spawnCody = { ...snapshot.spawnCody };
  world.spawnMay = { ...snapshot.spawnMay };
  world.hitstop = snapshot.hitstop;
  world.shakeTrauma = snapshot.shakeTrauma;
  world.shakeOffsetX = snapshot.shakeOffsetX;
  world.shakeOffsetY = snapshot.shakeOffsetY;
  world.respawnTimer = snapshot.respawnTimer;
  world.exitHoldTimer = snapshot.exitHoldTimer;
  world.levelCompleted = snapshot.levelCompleted;
  world.mayTargetNailId = snapshot.mayTargetNailId;
  world.stats = { ...snapshot.stats };

  return world;
}

export function stepClientParticles(world: WorldState, dt: number): void {
  const pool = world.particles;
  for (let i = 0; i < pool.length; i++) {
    const p = pool[i];
    if (!p.active) continue;
    p.life -= dt;
    if (p.life <= 0) {
      p.active = false;
      continue;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rotation += p.vRot * dt;
    p.alpha = Math.max(0, p.life / p.maxLife);
  }
}
